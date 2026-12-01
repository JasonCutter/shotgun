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
import { chainFixture } from '../helpers/surfer-chain-fixture.js';
import {
  chainRefs,
  readSurferChainState,
} from '../../modules/surfer-learning/src/rule-chain-state.js';
import { SurferScopedRuleMemoryService } from '../../modules/surfer-learning/src/rule-memory.js';
import { ShotgunSurferScopedRuleMemorySession } from '../../adapters/surfer-shotgun-bridge/src/rule-memory.js';
import { PostgresSurferSourceSession } from '../../adapters/surfer-shotgun-source-postgres/src/index.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL,
  base = path.resolve('docs/implementation/surfer-2026-10-27/execution/r2-08-chain-evidence'),
  out = path.join(base, 'diagnostic'),
  hash = (x: string | Buffer) => 'sha256:' + createHash('sha256').update(x).digest('hex');
describe.skipIf(!target)('Sealed authored bounded three-generation diagnostic', () => {
  let pool: Pool, principalId: string, root: string;
  const save = (n: string, v: unknown) =>
    writeFile(path.join(out, n), JSON.stringify(v, null, 2) + '\n', 'utf8');
  beforeAll(async () => {
    const u = new URL(target!);
    if (u.hostname !== '127.0.0.1' || u.username !== 'surfer_test' || u.pathname !== '/shotgun_test_surfer')
      throw Error('Disposable DB only');
    await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
    buildBoundedWorker();
    pool = new Pool({ connectionString: target, max: 4, statement_timeout: 10000 });
    await migrateSurferSourceDatabase(pool);
    principalId = (
      await new PostgresAuthRepository(pool).bootstrapLocalOwnerPrincipal({
        accountId: 'chain-sealed-diagnostic',
      })
    ).principalId;
    root = await mkdtemp(path.join(os.tmpdir(), 'surfer-chain-diag-'));
  }, 60000);
  afterAll(async () => {
    await pool?.end();
    if (root) {
      if (
        path.dirname(path.resolve(root)) !== path.resolve(os.tmpdir()) ||
        !path.basename(root).startsWith('surfer-chain-diag-')
      )
        throw Error('Unexpected cleanup');
      await rm(root, { recursive: true, force: true });
    }
  });
  it('qualifies two fresh successors,retains all lineage and reopens without search or future', async () => {
    const seal = JSON.parse(await readFile(path.join(base, 'diagnostic-seal.json'), 'utf8')) as {
      generationId: string;
      expiresAtMs: number;
      privateGenerationDigest: string;
      sourcePins: Record<string, string>;
      compositionPins: Record<string, string>;
    };
    if (Date.now() >= seal.expiresAtMs) throw Error('Diagnostic seal expired');
    for (const [file, pin] of Object.entries({ ...seal.sourcePins, ...seal.compositionPins }))
      expect(hash(await readFile(path.resolve(file)))).toBe(pin);
    const bytes = await readFile(
      path.resolve('.data/surfer-chain-private', seal.generationId, 'generation.json'),
    );
    expect(hash(bytes)).toBe(seal.privateGenerationDigest);
    const generation = JSON.parse(bytes.toString('utf8')) as {
      originalSeed: string;
      firstFutureSeed: string;
      secondFutureSeed: string;
      thirdFutureSeed: string;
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
    const f = await chainFixture(
      pool,
      principalId,
      root,
      generation.originalSeed,
      generation.firstFutureSeed,
    );
    try {
      const first = await f.state(),
        baselineDigest = surferDigest(first.baseline);
      await save('baseline.json', first.baseline);
      await save('first-result.json', f.first);
      const stages = [];
      for (const [grade, seed, g] of [
        ['C', generation.secondFutureSeed, 2],
        ['D', generation.thirdFutureSeed, 3],
      ] as const) {
        const before = (await f.askGrade(grade)).answers[0]?.outcome;
        expect(before).toBe('UNKNOWN');
        const review = await f.reviewNext(grade),
          p = await f.prepareNext(seed),
          worker = vi.spyOn(p.worker, 'run'),
          original = p.dataset.read.bind(p.dataset),
          reads = vi.spyOn(p.dataset, 'read').mockImplementation(async (...a) => {
            const budget = await p.execution.snapshot();
            expect(budget.state.records).toHaveLength(1);
            expect(budget.state.records[0]?.state).toBe('SETTLED');
            const d = await original(...a);
            await save('generation' + g + '-future.json', d);
            return d;
          }),
          r = await p.run();
        expect(r).toMatchObject({
          status: 'PUBLISHED',
          generation: g,
          regression: { total: 39 + g, correct: 39 + g, unknown: 0 },
          receipt: { total: 16, correct: 16, unknown: 0 },
        });
        if (r.status !== 'PUBLISHED') throw Error('Generation failed');
        await save('generation' + g + '-review.json', review);
        await save('generation' + g + '-result.json', r);
        await save('generation' + g + '-budget.json', await p.execution.snapshot());
        expect(worker).toHaveBeenCalledTimes(1);
        expect(reads).toHaveBeenCalledTimes(1);
        expect((await f.askGrade(grade)).answers[0]?.outcome).toBe('FALSE');
        const replay = await p.run();
        expect(replay).toMatchObject({ replayed: true, artifact: r.artifact });
        expect(worker).toHaveBeenCalledTimes(1);
        expect(reads).toHaveBeenCalledTimes(1);
        await save('generation' + g + '-replay.json', replay);
        await writeFile(
          path.join(out, 'generation' + g + '-experiments.jsonl'),
          await readFile(path.join(p.journal, 'experiments.jsonl')),
        );
        stages.push({
          generation: g,
          before,
          after: 'FALSE',
          regression: r.regression,
          workerExecutions: worker.mock.calls.length,
          futureReads: reads.mock.calls.length,
          replayWorkerExecutions: 0,
          replayFutureReads: 0,
        });
      }
      const current = await f.state();
      expect(current.cases.slice(0, 40)).toEqual(first.cases);
      expect(surferDigest(current.baseline)).toBe(baselineDigest);
      expect(current.history.features).toHaveLength(48);
      expect(current.history.groups).toHaveLength(32);
      await save('state.json', current);
      await save('storage.json', await f.metrics());
      await f.sessions.withSession(f.actual.request, async (s) => {
        await save('manifest.json', await s.readArtifact(f.current().artifact));
        const capsules = [];
        for (const ref of chainRefs(current.manifest!)) capsules.push(await s.readArtifact(ref));
        await save('capsules.json', capsules);
      });
      const other = new Pool({ connectionString: target, max: 2, statement_timeout: 10000 });
      const answers: unknown[] = [];
      try {
        const sessions = new ShotgunSurferScopedRuleMemorySession(
            new PostgresSurferSourceSession(other),
          ),
          memory = new SurferScopedRuleMemoryService(sessions);
        for (const grade of ['A', 'B', 'C', 'D', 'E'])
          answers.push(
            await memory.ask(f.actual.request, {
              ...f.question,
              memoryId: f.current().artifact.artifactId,
              features: { ...f.question.features, materialGrade: { value: grade } },
            }),
          );
        expect(
          answers.map((a) => (a as { answers: { outcome: string }[] }).answers[0]?.outcome),
        ).toEqual(['TRUE', 'FALSE', 'FALSE', 'FALSE', 'UNKNOWN']);
        const loaded = await sessions.withSession(f.actual.request, async (s) =>
          readSurferChainState(s, f.actual.request, await s.readArtifact(f.current().artifact)),
        );
        expect(loaded.cases).toEqual(current.cases);
      } finally {
        await other.end();
      }
      await save('answers-reopened.json', answers);
      await save('checks.json', {
        stages,
        baselineDigest,
        preservedCases: 42,
        futureFeatureTuples: 48,
        newFutureDeclaredGroups: 32,
        legacyFutureGroupsRecorded: false,
        queryOutcomes: ['TRUE', 'FALSE', 'FALSE', 'FALSE', 'UNKNOWN'],
        providerCalls: 0,
        accountDatabaseAccess: false,
        priorSealedGenerationsReopened: false,
        workerOldGenerationMb: 64,
        workerUnitMaxMs: 5000,
      });
      await writeFile(
        path.join(out, 'worker-build-manifest.json'),
        await readFile('.data/surfer-bounded-worker-build/build-manifest.json'),
      );
      await save('run-state.json', {
        stage: 'COMPLETED',
        generationId: seal.generationId,
        providerCalls: 0,
        accountDatabaseAccess: false,
        productionChanged: false,
      });
    } finally {
      f.close();
    }
  });
});
