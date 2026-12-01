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
import { empiricalMissFixture } from '../helpers/surfer-empirical-miss-fixture.js';
import { chainNovelValues, chainRefs } from '../../modules/surfer-learning/src/rule-chain-state.js';
import { applySurferObservedRule } from '../../modules/surfer-learning/src/scoped-rule-application.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { SurferScopedRuleMemoryService } from '../../modules/surfer-learning/src/rule-memory.js';
import { ShotgunSurferScopedRuleMemorySession } from '../../adapters/surfer-shotgun-bridge/src/rule-memory.js';
import { PostgresSurferSourceSession } from '../../adapters/surfer-shotgun-source-postgres/src/index.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL,
  base = path.resolve('docs/implementation/surfer-2026-10-27/execution/r2-08-miss-evidence'),
  out = path.join(base, 'diagnostic'),
  hash = (x: string | Buffer) => 'sha256:' + createHash('sha256').update(x).digest('hex');
describe.skipIf(!target)('Sealed supported-scope empirical correction diagnostic', () => {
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
        accountId: 'sealed-empirical-miss',
      })
    ).principalId;
    root = await mkdtemp(path.join(os.tmpdir(), 'surfer-miss-diag-'));
  }, 60000);
  afterAll(async () => {
    await pool?.end();
    if (root) {
      if (
        path.dirname(path.resolve(root)) !== path.resolve(os.tmpdir()) ||
        !path.basename(root).startsWith('surfer-miss-diag-')
      )
        throw Error('Unexpected cleanup');
      await rm(root, { recursive: true, force: true });
    }
  });
  it('changes a wrong supported prediction after Source review,without relabeling or new values', async () => {
    const seal = JSON.parse(await readFile(path.join(base, 'diagnostic-seal.json'), 'utf8')) as {
      generationId: string;
      expiresAtMs: number;
      privateGenerationDigest: string;
      sourcePins: Record<string, string>;
      compositionPins: Record<string, string>;
    };
    if (Date.now() >= seal.expiresAtMs) throw Error('Seal expired');
    for (const [f, pin] of Object.entries({ ...seal.sourcePins, ...seal.compositionPins }))
      expect(hash(await readFile(path.resolve(f)))).toBe(pin);
    const bytes = await readFile(
      path.resolve('.data/surfer-miss-private', seal.generationId, 'generation.json'),
    );
    expect(hash(bytes)).toBe(seal.privateGenerationDigest);
    const generation = JSON.parse(bytes.toString('utf8')) as {
      originalSeed: string;
      firstSeed: string;
      correctionSeed: string;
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
    const f = await empiricalMissFixture(
        pool,
        principalId,
        root,
        generation.originalSeed,
        generation.firstSeed,
      ),
      timings: { stage: string; elapsedMs: number }[] = [
        { stage: 'source32_locked_memory_review8_first_future', elapsedMs: f.setupMs },
      ];
    try {
      const before = await f.state();
      await save('initial.json', f.trial);
      await save('baseline.json', before.baseline);
      await save('first-result.json', f.first);
      await save('first-future.json', f.firstData());
      expect(f.firstReads()).toBe(1);
      const oldExpressionDigest = surferDigest(before.candidate.expression),
        initial = await f.ask();
      expect(initial.answers[0]?.outcome).toBe('TRUE');
      await save('answer-before.json', initial);
      let started = performance.now();
      const review = await f.reviewChallenge();
      timings.push({ stage: 'ground_and_review', elapsedMs: performance.now() - started });
      expect(review.result).toMatchObject({
        state: 'QUARANTINED',
        diagnosis: {
          classification: 'EMPIRICAL_PREDICTION_MISS',
          guardedPrediction: 'TRUE',
          comparability: 'SUPPORTED_FEATURE_SCENARIO',
        },
      });
      await save('review.json', review);
      const quarantined = await f.ask();
      expect(quarantined.answers[0]).toMatchObject({ state: 'QUARANTINED', outcome: 'UNKNOWN' });
      await save('answer-quarantined.json', quarantined);
      started = performance.now();
      const p = await f.prepareCorrection(generation.correctionSeed),
        worker = vi.spyOn(p.worker, 'run'),
        original = p.dataset.read.bind(p.dataset),
        reads = vi.spyOn(p.dataset, 'read').mockImplementation(async (...args) => {
          const state = await p.execution.snapshot();
          expect(state.state.records).toHaveLength(1);
          expect(state.state.records[0]?.state).toBe('SETTLED');
          const data = await original(...args);
          await save('correction-future.json', data);
          return data;
        }),
        result = await p.run();
      timings.push({
        stage: 'prepare_local_regression_future_publish',
        elapsedMs: performance.now() - started,
      });
      expect(result).toMatchObject({
        status: 'PUBLISHED',
        generation: 2,
        regression: { total: 41, correct: 41, unknown: 0 },
        receipt: { correct: 16, total: 16, unknown: 0 },
      });
      if (result.status !== 'PUBLISHED') throw Error('No correction');
      await save('result.json', result);
      await save('budget.json', await p.execution.snapshot());
      started = performance.now();
      const state = await f.state();
      expect(state.cases.slice(0, 40)).toEqual(before.cases);
      expect(chainNovelValues(before.cases, state.cases)).toEqual([]);
      expect(surferDigest(state.candidate.expression)).not.toBe(oldExpressionDigest);
      expect(state.baseline).toEqual(before.baseline);
      await save('state.json', state);
      await f.sessions.withSession(f.actual.request, async (s) => {
        await save('manifest.json', await s.readArtifact(f.current().artifact));
        const caps = [];
        for (const ref of chainRefs(state.manifest!)) caps.push(await s.readArtifact(ref));
        await save('capsules.json', caps);
      });
      timings.push({ stage: 'read_lineage_and_archive', elapsedMs: performance.now() - started });
      const archived = JSON.parse(
          await readFile(path.join(out, 'correction-future.json'), 'utf8'),
        ) as Awaited<ReturnType<typeof p.dataset.read>>,
        baselineCorrect = archived.inputs.filter((r) => {
          const prediction = applySurferObservedRule(
            before.candidate,
            before.cases,
            r.features,
          ).outcome;
          return (
            prediction !== 'UNKNOWN' &&
            (prediction === 'TRUE') ===
              archived.expected.find((x) => x.caseId === r.caseId)!.outcome
          );
        }).length;
      expect(baselineCorrect).toBe(8);
      started = performance.now();
      const other = new Pool({ connectionString: target, max: 2, statement_timeout: 10000 });
      try {
        const memory = new SurferScopedRuleMemoryService(
            new ShotgunSurferScopedRuleMemorySession(new PostgresSurferSourceSession(other)),
          ),
          answer = await memory.ask(f.actual.request, {
            ...f.question,
            memoryId: f.current().artifact.artifactId,
            features: f.challenge.features,
          });
        expect(answer.answers[0]).toMatchObject({ state: 'ACTIVE', outcome: 'FALSE' });
        await save('answer-reopened.json', answer);
      } finally {
        await other.end();
      }
      timings.push({ stage: 'reopened_answer', elapsedMs: performance.now() - started });
      started = performance.now();
      const replay = await p.run();
      expect(replay).toMatchObject({ replayed: true, artifact: result.artifact });
      timings.push({
        stage: 'replay_without_worker_or_future',
        elapsedMs: performance.now() - started,
      });
      expect(worker).toHaveBeenCalledTimes(1);
      expect(reads).toHaveBeenCalledTimes(1);
      await save('replay.json', replay);
      await writeFile(
        path.join(out, 'experiments.jsonl'),
        await readFile(path.join(p.journal, 'experiments.jsonl')),
      );
      await writeFile(
        path.join(out, 'worker-build-manifest.json'),
        await readFile('.data/surfer-bounded-worker-build/build-manifest.json'),
      );
      await save('checks.json', {
        baselineCorrectOnNewFuture: 8,
        correctedCorrectOnNewFuture: 16,
        futureTotal: 16,
        regressionCorrect: 41,
        retainedOriginalCases: 40,
        novelValues: 0,
        oldExpressionDigest,
        newExpressionDigest: surferDigest(state.candidate.expression),
        originalCandidateAndReceiptsPreserved: true,
        firstFutureReads: f.firstReads(),
        workerExecutions: worker.mock.calls.length,
        newFutureReads: reads.mock.calls.length,
        replayWorkerExecutions: 0,
        replayFutureReads: 0,
        answerSequence: ['TRUE', 'UNKNOWN', 'FALSE'],
        timings,
        providerCalls: 0,
        accountDatabaseAccess: false,
        semanticAssessment: 'NOT_EVALUATED',
        commissioningSamplingGapDeliberate: true,
      });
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
