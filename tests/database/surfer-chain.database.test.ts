import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { beforeAll, afterAll, afterEach, describe, it, expect, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PostgresAuthRepository } from '../../adapters/postgres-auth/src/index.js';
import { migrateSurferSourceDatabase } from '../helpers/surfer-source-database.js';
import { chainFixture, type ChainFixture } from '../helpers/surfer-chain-fixture.js';
import { buildBoundedWorker } from '../helpers/surfer-bounded-induction-fixture.js';
import { SurferRuleChainTrial } from '../../adapters/surfer-document-memory/src/rule-chain.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import type { SurferScopedRuleMemorySessionPort } from '../../packages/contracts/src/surfer-rule-memory.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL;
describe.skipIf(!target)('Bounded multi-generation rule chain PostgreSQL', () => {
  let pool: Pool, principalId: string, root: string;
  const active: ChainFixture[] = [];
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
        accountId: 'chain-contract',
      })
    ).principalId;
    root = await mkdtemp(path.join(os.tmpdir(), 'surfer-chain-'));
  }, 60000);
  afterEach(() => {
    for (const f of active.splice(0)) f.close();
  });
  afterAll(async () => {
    await pool?.end();
    if (root) {
      if (
        path.dirname(path.resolve(root)) !== path.resolve(os.tmpdir()) ||
        !path.basename(root).startsWith('surfer-chain-')
      )
        throw Error('Unexpected cleanup');
      await rm(root, { recursive: true, force: true });
    }
  });
  const setup = async () => {
    const f = await chainFixture(pool, principalId, root);
    active.push(f);
    return f;
  };
  it('retains all cases through generations2 and3 with non-reused future support and bounded storage', async () => {
    const f = await setup(),
      base = await f.state(),
      baseDigest = surferDigest(base.baseline);
    for (const [grade, generation, total] of [
      ['C', 2, 41],
      ['D', 3, 42],
    ] as const) {
      expect((await f.askGrade(grade)).answers[0]?.outcome).toBe('UNKNOWN');
      await f.reviewNext(grade);
      const p = await f.prepareNext(),
        read = vi.spyOn(p.dataset, 'read'),
        worker = vi.spyOn(p.worker, 'run'),
        r = await p.run();
      expect(r).toMatchObject({
        status: 'PUBLISHED',
        generation,
        regression: { total, correct: total, unknown: 0 },
        receipt: { total: 16, correct: 16, unknown: 0, applicationSupport: { supported: 16 } },
      });
      expect(worker).toHaveBeenCalledTimes(1);
      expect(read).toHaveBeenCalledTimes(1);
      expect((await f.askGrade(grade)).answers[0]).toMatchObject({
        state: 'ACTIVE',
        outcome: 'FALSE',
      });
      const replay = await p.run();
      expect(replay).toMatchObject({ replayed: true });
      expect(worker).toHaveBeenCalledTimes(1);
      expect(read).toHaveBeenCalledTimes(1);
    }
    const s = await f.state();
    expect(s.generation).toBe(3);
    expect(s.cases).toHaveLength(42);
    expect(s.cases.slice(0, 40)).toEqual(base.cases);
    expect(surferDigest(s.baseline)).toBe(baseDigest);
    expect(s.qualifications).toHaveLength(2);
    expect(s.history.caseIds).toHaveLength(48);
    expect(s.history.features).toHaveLength(48);
    expect(s.history.groups).toHaveLength(32);
    expect((await f.metrics()).entries).toBeLessThan(50000);
    expect((await f.askGrade('E')).answers[0]?.outcome).toBe('UNKNOWN');
    await f.reviewNext('E');
    const p = await f.prepareNext(),
      describe = vi.spyOn(p.dataset, 'describe');
    await expect(p.run()).rejects.toThrow('generation capacity');
    expect(describe).not.toHaveBeenCalled();
    expect((await f.state()).cases).toHaveLength(42);
  });
  it('diagnoses a supported B miss using the current successor,not original32 support', async () => {
    const f = await setup(),
      r = await f.reviewNext('B', true);
    expect(r.result).toMatchObject({
      state: 'QUARANTINED',
      diagnosis: { classification: 'EMPIRICAL_PREDICTION_MISS', guardedPrediction: 'FALSE' },
    });
    expect((await f.askGrade('A')).answers[0]).toMatchObject({
      state: 'QUARANTINED',
      outcome: 'UNKNOWN',
    });
  });
  it('binds review replay and duplicate delivery identity without appending another observation', async () => {
    const f = await setup(),
      r = await f.reviewNext('C');
    expect(await f.review.review(f.actual.request, r.command)).toMatchObject({
      status: 'REPLAYED',
    });
    const cmd = {
      ...r.command,
      operationId: 'review:' + randomUUID(),
      expectedArtifact: r.result.artifact,
      expectedActiveSnapshotId: r.result.snapshotId,
    };
    expect(await f.review.review(f.actual.request, cmd)).toMatchObject({
      status: 'DUPLICATE_EVENT',
    });
    expect(await f.review.review(f.actual.request, cmd)).toMatchObject({
      status: 'DUPLICATE_EVENT',
      replayed: true,
    });
    expect((await f.state()).observations).toHaveLength(1);
    await expect(
      f.review.review(f.actual.request, { ...r.command, action: 'RETRACT' }),
    ).rejects.toThrow('changed meaning');
  });
  it('records explicit retraction and refuses unrelated retraction', async () => {
    const f = await setup(),
      b = await f.state(),
      g = await f.ground(
        f.observation({
          datasetId: b.datasetId,
          features: { ...f.question.features, materialGrade: { value: 'B' } },
          observedOutcome: true,
        }),
      ),
      r = await f.review.review(f.actual.request, {
        ...f.command(g, f.current()),
        action: 'RETRACT',
      });
    expect(r.state).toBe('RETRACTED');
    expect(
      (await f.memory.ask(f.actual.request, { ...f.question, memoryId: r.artifact.artifactId }))
        .answers[0],
    ).toMatchObject({ state: 'RETRACTED', outcome: 'UNKNOWN' });
  });
  it('rolls the complete generation publication back and resumes without worker or future repetition', async () => {
    const f = await setup();
    await f.reviewNext('C');
    const old = f.current(),
      p = await f.prepareNext(),
      worker = vi.spyOn(p.worker, 'run'),
      read = vi.spyOn(p.dataset, 'read'),
      failing: SurferScopedRuleMemorySessionPort = {
        withSession: (a, apply) =>
          f.sessions.withSession(a, (s) =>
            apply({
              ...s,
              commit: async (e) => {
                if (e.command.action === 'PUBLISH_SNAPSHOT')
                  throw Error('chain publication failed');
                return s.commit(e);
              },
            }),
          ),
      };
    await expect(
      new SurferRuleChainTrial({ ...p.options, sessions: failing }).run(
        f.actual.request,
        p.command,
      ),
    ).rejects.toThrow('publication failed');
    expect(f.current()).toEqual(old);
    expect((await f.state()).qualifications).toHaveLength(0);
    expect(await p.run()).toMatchObject({ status: 'PUBLISHED' });
    expect(worker).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledTimes(1);
  });
  it('blocks changed Source before future opening and exposes no stale answer', async () => {
    const f = await setup(),
      review = await f.reviewNext('C'),
      p = await f.prepareNext(),
      generate = p.proposer.propose.bind(p.proposer),
      read = vi.spyOn(p.dataset, 'read');
    vi.spyOn(p.proposer, 'propose').mockImplementation(async (...a) => {
      const r = await generate(...a);
      await f.actual.source('changed', { sourceId: review.ground.stored.sourceId });
      return r;
    });
    await expect(p.run()).rejects.toThrow();
    expect(read).not.toHaveBeenCalled();
    expect((await f.askGrade('B')).answers).toEqual([]);
  });
  it('rejects old future identity before candidate generation', async () => {
    const f = await setup();
    await f.reviewNext('C');
    const p = await f.prepareNext(),
      describe = p.dataset.describe.bind(p.dataset),
      worker = vi.spyOn(p.worker, 'run');
    vi.spyOn(p.dataset, 'describe').mockImplementation(async (c) => ({
      ...(await describe(c)),
      datasetId: p.before.history.datasets[0]!,
    }));
    await expect(p.run()).rejects.toThrow('fresh future identity');
    expect(worker).not.toHaveBeenCalled();
  });
  it('blocks evaluated feature tuple reuse even under fresh future IDs', async () => {
    const f = await setup();
    await f.reviewNext('C');
    const p = await f.prepareNext(),
      old = await f.dataset.read(f.context, 'future'),
      read = p.dataset.read.bind(p.dataset);
    vi.spyOn(p.dataset, 'read').mockImplementation(async (...a) => {
      const data = await read(...a);
      return {
        ...data,
        inputs: data.inputs.map((row, i) =>
          i === 0 ? { ...row, features: old.inputs[0]!.features } : row,
        ),
      };
    });
    await expect(p.run()).rejects.toThrow('overlaps previous');
    expect((await f.state()).qualifications).toHaveLength(0);
  });
  it('allows only current immutable chain capsules as premises', async () => {
    const f = await setup();
    await f.reviewNext('C');
    const s = await f.state(),
      m = s.manifest!,
      sourceIds = m.knowledgeBasis.sources.map((x) => x.sourceId);
    await expect(
      f.sessions.withSession(f.actual.request, (s) =>
        s.captureChain({
          schemaVersion: '2.0.0',
          sourceIds,
          artifacts: [f.current().artifact],
          queries: [{ kind: 'EXPLICIT_SOURCE_SET', sourceIds }],
        }),
      ),
    ).rejects.toThrow();
    expect(
      await f.sessions.withSession(f.actual.request, (s) =>
        s.captureChain({
          schemaVersion: '2.0.0',
          sourceIds,
          artifacts: [m.baseline, ...m.observations],
          queries: [{ kind: 'EXPLICIT_SOURCE_SET', sourceIds }],
        }),
      ),
    ).toHaveProperty('basis');
  });
  it('preserves state on stale parent CAS and rejects ordinary overwrite', async () => {
    const f = await setup();
    await f.reviewNext('C');
    const p = await f.prepareNext();
    await f.reviewNext('D');
    const worker = vi.spyOn(p.worker, 'run');
    await expect(p.run()).rejects.toThrow();
    expect(worker).not.toHaveBeenCalled();
    await expect(
      f.memory.remember(f.actual.request, {
        ...f.remember,
        memoryId: f.current().artifact.artifactId,
        operationId: 'remember:' + randomUUID(),
        expectedRevision: f.current().artifact.revision,
        expectedActiveSnapshotId: f.current().snapshotId,
      }),
    ).rejects.toThrow('erase their history');
    expect((await f.state()).observations).toHaveLength(2);
  });
});
