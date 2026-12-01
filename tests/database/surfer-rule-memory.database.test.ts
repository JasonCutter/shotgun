import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import { Pool } from 'pg';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PostgresAuthRepository } from '../../adapters/postgres-auth/src/index.js';
import {
  migrateSurferSourceDatabase,
  createSurferSourceFixture,
} from '../helpers/surfer-source-database.js';
import { boundedSourceFixture } from '../helpers/surfer-bounded-source-fixture.js';
import { buildBoundedWorker } from '../helpers/surfer-bounded-induction-fixture.js';
import { SurferBoundedRuleProofReader } from '../../adapters/surfer-document-memory/src/bounded-rule-proof.js';
import { ShotgunSurferScopedRuleMemorySession } from '../../adapters/surfer-shotgun-bridge/src/rule-memory.js';
import { PostgresSurferSourceSession } from '../../adapters/surfer-shotgun-source-postgres/src/index.js';
import { SurferScopedRuleMemoryService } from '../../modules/surfer-learning/src/rule-memory.js';
import type { SurferScopedRuleMemorySessionPort } from '../../packages/contracts/src/surfer-rule-memory.js';
import { SurferKnowledgeService } from '../../modules/surfer-core/src/index.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL;
describe.skipIf(!target)('Scoped learned-rule persistence on actual Source PostgreSQL', () => {
  let pool: Pool, principalId: string, root: string;
  const sessions = (p = pool) =>
    new ShotgunSurferScopedRuleMemorySession(new PostgresSurferSourceSession(p));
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
        accountId: 'rule-memory-contract',
      })
    ).principalId;
    root = await mkdtemp(path.join(os.tmpdir(), 'surfer-rule-memory-'));
  }, 60000);
  afterAll(async () => {
    await pool?.end();
    if (root) {
      if (
        path.dirname(path.resolve(root)) !== path.resolve(os.tmpdir()) ||
        !path.basename(root).startsWith('surfer-rule-memory-')
      )
        throw Error('Unexpected cleanup.');
      await rm(root, { recursive: true, force: true });
    }
  });
  async function setup() {
    const f = await boundedSourceFixture(pool, principalId, root),
      read = vi.spyOn(f.corpus.evaluation, 'read');
    let trial;
    try {
      trial = await f.trial().run(f.actual.request, f.task);
    } finally {
      f.proposer.close();
    }
    expect(trial.evaluation?.receipt.status).toBe('SCOPE_VALIDATED');
    expect(read).toHaveBeenCalledTimes(1);
    const reader = new SurferBoundedRuleProofReader(
        {
          task: f.task,
          development: f.development,
          descriptor: await f.corpus.evaluation.describe(f.context),
        },
        f.ledger,
        f.experiments,
      ),
      service = new SurferScopedRuleMemoryService(sessions(), reader),
      command = {
        schemaVersion: '1.0.0',
        contract: 'surfer.scoped-rule-memory.v1',
        operationId: 'remember:' + randomUUID(),
        memoryId: 'rule:' + randomUUID(),
        proofId: reader.proofId,
        expectedRevision: null,
        expectedActiveSnapshotId: null,
      },
      question = {
        schemaVersion: '1.0.0',
        contract: 'surfer.scoped-rule-question.v1',
        snapshotId: null,
        memoryId: command.memoryId,
        kind: 'APPLY',
        features: structuredClone(f.development.cases[0]!.features),
      };
    return { ...f, reader, service, command, question, read, trial };
  }
  it('stores the verified candidate and reopens it with fresh DB/service instances', async () => {
    const f = await setup(),
      saved = await f.service.remember(f.actual.request, f.command),
      secondPool = new Pool({ connectionString: target, max: 2, statement_timeout: 10000 });
    try {
      const answer = await new SurferScopedRuleMemoryService(sessions(secondPool)).ask(
        f.actual.request,
        f.question,
      );
      expect(answer.status).toBe('ANSWER');
      expect(answer.answers[0]?.outcome).toBe('TRUE');
      expect(answer.answers[0]?.candidate).toEqual(f.trial.candidate);
      expect(answer.answers[0]?.citations).toHaveLength(16);
      expect(answer.answers[0]?.citations[0]?.sourceId).toBe(f.stored.sourceId);
      expect(answer.answers[0]?.memory).toEqual(saved.artifact);
      expect(answer).toMatchObject({
        semanticAssessment: 'NOT_EVALUATED',
        execution: 'ADVISORY_NOT_ACTION',
        modelCalls: 0,
      });
      expect(f.read).toHaveBeenCalledTimes(1);
      const budget = await f.ledger.snapshot();
      expect(budget.state.records).toHaveLength(1);
      expect(budget.accounted.calls).toBe(0);
    } finally {
      await secondPool.end();
    }
  });
  it('recalls provenance and evaluates new combinations of observed values', async () => {
    const f = await setup();
    await f.service.remember(f.actual.request, f.command);
    const recall = await f.service.ask(f.actual.request, {
      ...f.question,
      kind: 'RECALL',
      features: {},
    });
    expect(recall.answers[0]?.outcome).toBe('RECALLED');
    expect(recall.answers[0]?.proofId).toBe(f.reader.proofId);
    const cases = f.development.cases,
      temps = cases.map((c) => Number(c.features.temperature!.value)),
      humidity = cases.map((c) => Number(c.features.humidity!.value)),
      a = Math.min(
        ...cases.filter((c) => c.observedOutcome).map((c) => Number(c.features.temperature!.value)),
      ),
      b = Math.min(
        ...cases.filter((c) => c.observedOutcome).map((c) => Number(c.features.humidity!.value)),
      );
    let newCombinations = 0;
    for (const [x, y] of [
      [Math.max(...temps), Math.max(...humidity)],
      [Math.min(...temps), Math.min(...humidity)],
      [Math.max(...temps), Math.min(...humidity)],
      [Math.min(...temps), Math.max(...humidity)],
    ]) {
      const features = {
        temperature: { value: x!, unit: 'Cel' },
        humidity: { value: y!, unit: '%' },
        materialGrade: { value: 'A' },
      };
      if (
        !cases.some((c) => c.features.temperature!.value === x && c.features.humidity!.value === y)
      )
        newCombinations++;
      const answer = await f.service.ask(f.actual.request, { ...f.question, features });
      expect(answer.answers[0]?.outcome).toBe(x! >= a && y! >= b ? 'TRUE' : 'FALSE');
    }
    expect(newCombinations).toBeGreaterThan(0);
    expect(f.read).toHaveBeenCalledTimes(1);
  });
  it('abstains on missing category,novel grade,unit mismatch and new numbers', async () => {
    const f = await setup();
    await f.service.remember(f.actual.request, f.command);
    const base = f.question.features;
    for (const features of [
      { temperature: base.temperature, humidity: base.humidity },
      { ...base, materialGrade: { value: 'B' } },
      { ...base, temperature: { value: base.temperature!.value, unit: 'K' } },
      { ...base, temperature: { value: 100000, unit: 'Cel' } },
    ]) {
      const answer = await f.service.ask(f.actual.request, { ...f.question, features });
      expect(answer.status).toBe('UNKNOWN');
      expect(answer.answers[0]?.outcome).toBe('UNKNOWN');
    }
    expect(f.read).toHaveBeenCalledTimes(1);
  });
  it('preserves other active entries and replays old publication without reactivation', async () => {
    const f = await setup(),
      first = await f.service.remember(f.actual.request, f.command),
      secondCommand = {
        ...f.command,
        memoryId: 'rule:' + randomUUID(),
        operationId: 'remember:' + randomUUID(),
        expectedActiveSnapshotId: first.snapshotId,
      },
      second = await f.service.remember(f.actual.request, secondCommand);
    expect(second.memoryCount).toBe(2);
    const replay = await f.service.remember(f.actual.request, f.command);
    expect(replay.replayed).toBe(true);
    expect(replay.snapshotId).toBe(first.snapshotId);
    const active = await f.service.ask(f.actual.request, f.question);
    expect('snapshot' in active && active.snapshot.snapshotId).toBe(second.snapshotId);
    expect(
      (await f.service.ask(f.actual.request, { ...f.question, memoryId: secondCommand.memoryId }))
        .status,
    ).toBe('ANSWER');
  });
  it('rolls append back when publication fails', async () => {
    const f = await setup(),
      base = sessions(),
      failing: SurferScopedRuleMemorySessionPort = {
        withSession: (a, apply) =>
          base.withSession(a, (s) =>
            apply({
              ...s,
              commit: async (e) => {
                if (e.command.action === 'PUBLISH_SNAPSHOT')
                  throw Error('injected publish failure');
                return s.commit(e);
              },
            }),
          ),
      };
    await expect(
      new SurferScopedRuleMemoryService(failing, f.reader).remember(f.actual.request, f.command),
    ).rejects.toThrow('injected publish');
    await base.withSession(f.actual.request, async (s) => {
      expect(await s.findCommit(f.command.operationId + ':append')).toBeNull();
      expect((await s.read(null)).status).toBe('UNAVAILABLE');
    });
    const saved = await f.service.remember(f.actual.request, f.command);
    expect(saved.artifact.revision).toBe(1);
  });
  it('serializes competing initial CAS and rolls back the losing append', async () => {
    const f = await setup(),
      other = {
        ...f.command,
        memoryId: 'rule:' + randomUUID(),
        operationId: 'remember:' + randomUUID(),
      },
      results = await Promise.allSettled([
        f.service.remember(f.actual.request, f.command),
        f.service.remember(f.actual.request, other),
      ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
    await sessions().withSession(f.actual.request, async (s) => {
      const read = await s.read(null);
      expect(read.status === 'CURRENT' && read.result.artifacts.length).toBe(1);
      const loser = results[0]!.status === 'rejected' ? f.command : other;
      expect(await s.findCommit(loser.operationId + ':append')).toBeNull();
    });
  });
  it('returns no payload after Source revision changes and refuses new admission', async () => {
    const f = await setup();
    await f.service.remember(f.actual.request, f.command);
    await f.actual.source(f.pages.join('\n') + '\nrevised', { sourceId: f.stored.sourceId });
    const answer = await f.service.ask(f.actual.request, f.question);
    expect(answer).toMatchObject({ status: 'SOURCE_UNAVAILABLE', answers: [], modelCalls: 0 });
    await expect(
      f.service.remember(f.actual.request, {
        ...f.command,
        operationId: 'remember:' + randomUUID(),
      }),
    ).rejects.toThrow();
  });
  it('returns no payload after membership revocation', async () => {
    const f = await setup();
    await f.service.remember(f.actual.request, f.command);
    await pool.query(
      'DELETE FROM auth.project_memberships WHERE project_id=$1 AND principal_id=$2',
      [f.actual.projectId, principalId],
    );
    expect(await f.service.ask(f.actual.request, f.question)).toMatchObject({
      status: 'BLOCKED',
      answers: [],
      modelCalls: 0,
    });
  });
  it('cannot admit or read another project proof', async () => {
    const f = await setup();
    const saved = await f.service.remember(f.actual.request, f.command),
      other = await createSurferSourceFixture(pool, principalId);
    await expect(
      f.service.remember(other.request, { ...f.command, operationId: 'remember:' + randomUUID() }),
    ).rejects.toThrow();
    const answer = await f.service.ask(other.request, {
      ...f.question,
      snapshotId: saved.snapshotId,
    });
    expect(answer.answers).toEqual([]);
  });
  it('keeps a consumed rule snapshot detached from returned caller mutations', async () => {
    const f = await setup();
    await f.service.remember(f.actual.request, f.command);
    const first = await f.service.ask(f.actual.request, f.question);
    Object.assign(first.answers[0]!.candidate, { description: 'mutated' });
    const second = await new SurferScopedRuleMemoryService(sessions()).ask(
      f.actual.request,
      f.question,
    );
    expect(second.answers[0]?.candidate).toEqual(f.trial.candidate);
  });
  it('adds a scoped footprint while ordinary capture remains unchanged', async () => {
    const f = await setup();
    expect(f.view.basis.coreBasis.footprints).toEqual([]);
    const saved = await f.service.remember(f.actual.request, f.command);
    await sessions().withSession(f.actual.request, async (s) => {
      const artifact = await s.readArtifact(saved.artifact);
      expect(artifact.kind).toBe('RULE');
      expect(artifact.basis.footprints).toEqual([
        expect.objectContaining({
          domain: 'surfer.scoped-rule-memory.v1',
          predicate: surferDigest({ sourceIds: [f.stored.sourceId] }),
        }),
      ]);
    });
    await f.actual.source('unrelated new document');
    expect((await f.service.ask(f.actual.request, f.question)).status).toBe('ANSWER');
  });
  it('invalidates the stored rule when its scoped new-evidence footprint advances', async () => {
    const f = await setup();
    await f.service.remember(f.actual.request, f.command);
    await f.sessions.withSnapshotV2(f.actual.request, async (s) => {
      await new SurferKnowledgeService(s.store).execute(
        {
          action: 'OBSERVE_INPUT',
          operationId: 'counterevidence:' + randomUUID(),
          expectedRevision: null,
          input: {
            inputId: 'counterevidence:' + randomUUID(),
            revision: 1,
            kind: 'DATASET',
            scope: f.development.cases[0]!.scope,
            contentDigest: surferDigest('new-cohort-evidence'),
            retired: false,
            observedAt: new Date().toISOString(),
            witnesses: [],
          },
          affectedFootprints: [
            {
              domain: 'surfer.scoped-rule-memory.v1',
              predicate: surferDigest({ sourceIds: [f.stored.sourceId] }),
            },
          ],
        },
        s.snapshot.context,
      );
    });
    expect(await f.service.ask(f.actual.request, f.question)).toMatchObject({
      status: 'SOURCE_UNAVAILABLE',
      answers: [],
    });
  });
  it('keeps prior rule revisions and refuses to reactivate their stale snapshots', async () => {
    const f = await setup(),
      first = await f.service.remember(f.actual.request, f.command),
      second = await f.service.remember(f.actual.request, {
        ...f.command,
        operationId: 'remember:' + randomUUID(),
        expectedRevision: 1,
        expectedActiveSnapshotId: first.snapshotId,
      });
    expect(second.artifact.revision).toBe(2);
    expect((await f.service.ask(f.actual.request, f.question)).answers[0]?.memory.revision).toBe(2);
    expect(
      await f.service.ask(f.actual.request, { ...f.question, snapshotId: first.snapshotId }),
    ).toMatchObject({ status: 'SOURCE_UNAVAILABLE', answers: [] });
    await expect(f.service.remember(f.actual.request, f.command)).rejects.toThrow();
  });
  it('rejects open rule membership and capabilities escaped beyond their transaction', async () => {
    const f = await setup();
    let escaped: (() => Promise<unknown>) | undefined;
    await sessions().withSession(f.actual.request, async (s) => {
      await expect(
        s.captureRule({
          schemaVersion: '2.0.0',
          sourceIds: [f.stored.sourceId],
          artifacts: [],
          queries: [{ kind: 'OPEN_QUERY' }],
        }),
      ).rejects.toThrow('explicit training');
      escaped = () =>
        s.captureRule({
          schemaVersion: '2.0.0',
          sourceIds: [f.stored.sourceId],
          artifacts: [],
          queries: [{ kind: 'EXPLICIT_SOURCE_SET', sourceIds: [f.stored.sourceId] }],
        });
    });
    await expect(escaped!()).rejects.toThrow('escaped');
  });
});
