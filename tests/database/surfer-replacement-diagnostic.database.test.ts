import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import { Pool } from 'pg';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { PostgresAuthRepository } from '../../adapters/postgres-auth/src/index.js';
import { migrateSurferSourceDatabase } from '../helpers/surfer-source-database.js';
import { buildBoundedWorker } from '../helpers/surfer-bounded-induction-fixture.js';
import { replacementFixture } from '../helpers/surfer-replacement-fixture.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { validateSurferReplacementMemory } from '../../modules/surfer-learning/src/replacement-proof.js';
import { readSurferRuleReviewViews } from '../../modules/surfer-learning/src/rule-memory-state.js';
import { SurferScopedRuleMemoryService } from '../../modules/surfer-learning/src/rule-memory.js';
import { ShotgunSurferScopedRuleMemorySession } from '../../adapters/surfer-shotgun-bridge/src/rule-memory.js';
import { PostgresSurferSourceSession } from '../../adapters/surfer-shotgun-source-postgres/src/index.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL,
  base = path.resolve('docs/implementation/surfer-2026-10-27/execution/r2-08-replacement-evidence'),
  out = path.join(base, 'diagnostic'),
  hash = (s: string | Buffer) => createHash('sha256').update(s).digest('hex');
describe.skipIf(!target)('Sealed fresh authored local replacement diagnostic', () => {
  let pool: Pool, principalId: string, root: string;
  const save = async (name: string, value: unknown) =>
    writeFile(path.join(out, name), JSON.stringify(value, null, 2) + '\n', 'utf8');
  beforeAll(async () => {
    const u = new URL(target!);
    if (u.hostname !== '127.0.0.1' || u.username !== 'surfer_test' || u.pathname !== '/shotgun_test_surfer')
      throw Error('Disposable DB only.');
    await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
    buildBoundedWorker();
    pool = new Pool({ connectionString: target, max: 4, statement_timeout: 10000 });
    await migrateSurferSourceDatabase(pool);
    principalId = (
      await new PostgresAuthRepository(pool).bootstrapLocalOwnerPrincipal({
        accountId: 'replacement-sealed-diagnostic',
      })
    ).principalId;
    root = await mkdtemp(path.join(os.tmpdir(), 'surfer-replacement-diag-'));
  }, 60000);
  afterAll(async () => {
    await pool?.end();
    if (root) {
      if (
        path.dirname(path.resolve(root)) !== path.resolve(os.tmpdir()) ||
        !path.basename(root).startsWith('surfer-replacement-diag-')
      )
        throw Error('Unexpected cleanup.');
      await rm(root, { recursive: true, force: true });
    }
  });
  it('executes one sealed Source→review→replacement→fresh future→query/replay cycle', async () => {
    const seal = JSON.parse(await readFile(path.join(base, 'diagnostic-seal.json'), 'utf8')) as {
      generationId: string;
      privateGenerationDigest: string;
      expiresAtMs: number;
      sourcePins: Record<string, string>;
      compositionPins: Record<string, string>;
    };
    if (Date.now() >= seal.expiresAtMs) throw Error('Diagnostic seal expired.');
    for (const [file, pin] of Object.entries({ ...seal.sourcePins, ...seal.compositionPins }))
      expect('sha256:' + hash(await readFile(path.resolve(file)))).toBe(pin);
    const privateFile = path.resolve(
        '.data/surfer-replacement-private',
        seal.generationId,
        'generation.json',
      ),
      bytes = await readFile(privateFile);
    expect('sha256:' + hash(bytes)).toBe(seal.privateGenerationDigest);
    const generation = JSON.parse(bytes.toString('utf8')) as {
      originalSeed: string;
      futureSeed: string;
    };
    await mkdir(out, { recursive: true });
    await writeFile(
      path.join(out, 'run-state.json'),
      JSON.stringify({
        stage: 'PREPARING',
        generationId: seal.generationId,
        providerCalls: 0,
        accountDatabaseAccess: false,
        productionChanged: false,
      }) + '\n',
      { flag: 'wx' },
    );
    const f = await replacementFixture(
      pool,
      principalId,
      root,
      generation.originalSeed,
      generation.futureSeed,
    );
    try {
      await save('parent-initial.json', f.trial);
      await save('parent-reviewed.json', f.parent);
      await save('development.json', f.development);
      await save('descriptor.json', await f.dataset.describe(f.context));
      const views = await f.sessions.withSession(f.actual.request, async (s) => {
        const p = f.parent.payload as unknown as Parameters<typeof readSurferRuleReviewViews>[2];
        return {
          training: await s.source.withCurrent(
            f.actual.request,
            p.proof.basis,
            p.proof.selections,
            (v) => v,
          ),
          reviews: await readSurferRuleReviewViews(s.source, f.actual.request, p),
        };
      });
      await save('source-views.json', views);
      await save('prepared.json', {
        command: f.replacementCommand,
        context: f.context,
        developmentDigest: surferDigest(f.development),
        descriptorDigest: surferDigest(await f.dataset.describe(f.context)),
        privateGenerationDigest: seal.privateGenerationDigest,
      });
      const actualRead = f.dataset.read.bind(f.dataset),
        read = vi.spyOn(f.dataset, 'read').mockImplementation(async (...args) => {
          const state = await f.execution.snapshot();
          expect(state.state.records).toHaveLength(1);
          expect(state.state.records[0]?.state).toBe('SETTLED');
          expect(state.state.records[0]?.outcome).toBe('SUCCEEDED');
          const data = await actualRead(...args);
          await save('future-read.json', data);
          return data;
        }),
        worker = vi.spyOn(f.worker, 'run'),
        claim = vi.spyOn(f.experiments, 'claim'),
        result = await f.replacement().run(f.actual.request, f.replacementCommand);
      expect(result.status).toBe('PUBLISHED');
      if (result.status !== 'PUBLISHED') throw Error('Fresh diagnostic replacement failed.');
      expect(result.regression).toMatchObject({
        total: 40,
        correct: 40,
        originalCorrect: 32,
        reviewCorrect: 8,
        unknown: 0,
      });
      expect(result.receipt).toMatchObject({
        total: 16,
        correct: 16,
        unknown: 0,
        coverage: 1,
        applicationSupport: { supported: 16 },
      });
      expect(worker).toHaveBeenCalledTimes(1);
      expect(read).toHaveBeenCalledTimes(1);
      expect(claim.mock.invocationCallOrder[0]).toBeLessThan(read.mock.invocationCallOrder[0]!);
      await save('result.json', result);
      const stored = await f.sessions.withSession(f.actual.request, (s) =>
          s.readArtifact(result.artifact),
        ),
        memory = validateSurferReplacementMemory(stored.payload);
      await save('memory.json', stored);
      expect(memory.prepared.parent.proof.candidate).toEqual(f.trial.candidate);
      expect(memory.prepared.parent.proof.receipt).toEqual(f.trial.evaluation?.receipt);
      const p = new Pool({ connectionString: target, max: 2, statement_timeout: 10000 });
      try {
        const service = new SurferScopedRuleMemoryService(
            new ShotgunSurferScopedRuleMemorySession(new PostgresSurferSourceSession(p)),
          ),
          baseQuestion = { ...f.question, memoryId: result.artifact.artifactId },
          queries = [
            baseQuestion,
            {
              ...baseQuestion,
              features: { ...baseQuestion.features, materialGrade: { value: 'B' } },
            },
            {
              ...baseQuestion,
              features: { ...baseQuestion.features, materialGrade: { value: 'C' } },
            },
            {
              ...baseQuestion,
              features: { ...baseQuestion.features, temperature: { value: 99999, unit: 'Cel' } },
            },
          ],
          answers = [];
        for (const q of queries) answers.push(await service.ask(f.actual.request, q));
        expect(answers.map((a) => a.answers[0]?.outcome)).toEqual([
          'TRUE',
          'FALSE',
          'UNKNOWN',
          'UNKNOWN',
        ]);
        await save('queries.json', queries);
        await save('answers.json', answers);
      } finally {
        await p.end();
      }
      const replay = await f.replacement().run(f.actual.request, f.replacementCommand);
      expect(replay).toMatchObject({
        status: 'PUBLISHED',
        replayed: true,
        artifact: result.artifact,
      });
      expect(worker).toHaveBeenCalledTimes(1);
      expect(read).toHaveBeenCalledTimes(1);
      await save('replay.json', replay);
      await save('parent-budget.json', await f.ledger.snapshot());
      await save('replacement-budget.json', await f.execution.snapshot());
      await writeFile(
        path.join(out, 'experiments.jsonl'),
        await readFile(
          path.join(root, 'replacement-' + f.replacementCommand.runId, 'experiments.jsonl'),
        ),
      );
      await writeFile(
        path.join(out, 'worker-build-manifest.json'),
        await readFile('.data/surfer-bounded-worker-build/build-manifest.json'),
      );
      await save('checks.json', {
        originalCandidatePreserved: true,
        originalLockedReceiptPreserved: true,
        originalRegressionCorrect: 32,
        reviewRegressionCorrect: 8,
        futureCorrect: 16,
        futureTotal: 16,
        futureSupported: 16,
        repairWorkerExecutions: worker.mock.calls.length,
        futureReads: read.mock.calls.length,
        replayWorkerExecutions: 0,
        replayFutureReads: 0,
        queryOutcomes: ['TRUE', 'FALSE', 'UNKNOWN', 'UNKNOWN'],
        providerCalls: 0,
        accountDatabaseAccess: false,
        productionChanged: false,
        semanticAssessment: 'NOT_EVALUATED',
      });
      await save('run-state.json', {
        stage: 'COMPLETED',
        generationId: seal.generationId,
        providerCalls: 0,
        accountDatabaseAccess: false,
        productionChanged: false,
      });
    } catch (error) {
      await save('run-state.json', {
        stage: 'FAILED',
        generationId: seal.generationId,
        providerCalls: 0,
        accountDatabaseAccess: false,
        productionChanged: false,
      });
      throw error;
    } finally {
      f.proposer.close();
    }
  }, 120000);
});
