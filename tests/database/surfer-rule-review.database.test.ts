import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PostgresAuthRepository } from '../../adapters/postgres-auth/src/index.js';
import {
  migrateSurferSourceDatabase,
  createSurferSourceFixture,
} from '../helpers/surfer-source-database.js';
import { buildBoundedWorker } from '../helpers/surfer-bounded-induction-fixture.js';
import { ruleReviewFixture } from '../helpers/surfer-rule-review-fixture.js';
import { SurferScopedRuleMemoryService } from '../../modules/surfer-learning/src/rule-memory.js';
import { SurferScopedRuleReviewService } from '../../modules/surfer-learning/src/rule-review.js';
import { ShotgunSurferScopedRuleMemorySession } from '../../adapters/surfer-shotgun-bridge/src/rule-memory.js';
import { PostgresSurferSourceSession } from '../../adapters/surfer-shotgun-source-postgres/src/index.js';
import type { SurferScopedRuleMemorySessionPort } from '../../packages/contracts/src/surfer-rule-memory.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL;
describe.skipIf(!target)('Grounded empirical review actual PostgreSQL', () => {
  let pool: Pool, principalId: string, root: string;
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
        accountId: 'rule-review-contract',
      })
    ).principalId;
    root = await mkdtemp(path.join(os.tmpdir(), 'surfer-rule-review-'));
  }, 60000);
  afterAll(async () => {
    await pool?.end();
    if (root) {
      if (
        path.dirname(path.resolve(root)) !== path.resolve(os.tmpdir()) ||
        !path.basename(root).startsWith('surfer-rule-review-')
      )
        throw Error('Unexpected cleanup.');
      await rm(root, { recursive: true, force: true });
    }
  });
  const setup = () => ruleReviewFixture(pool, principalId, root);
  it('quarantines one declared in-support miss and preserves original candidate/score', async () => {
    const f = await setup(),
      read = vi.spyOn(f.corpus.evaluation, 'read'),
      g = await f.ground(f.observation()),
      result = await f.review.review(f.actual.request, f.command(g));
    expect(result).toMatchObject({
      status: 'REVIEWED',
      state: 'QUARANTINED',
      artifact: { revision: 2 },
      diagnosis: { classification: 'EMPIRICAL_PREDICTION_MISS' },
    });
    const answer = await f.memory.ask(f.actual.request, f.question);
    expect(answer.answers[0]).toMatchObject({
      state: 'QUARANTINED',
      outcome: 'UNKNOWN',
      reasons: ['RULE_QUARANTINED'],
      candidate: f.trial.candidate,
      validation: f.trial.evaluation!.receipt,
    });
    expect(answer.answers[0]?.citations.some((c) => c.sourceId === g.stored.sourceId)).toBe(true);
    expect(answer.answers[0]?.reviews[0]?.diagnosis.classification).toBe(
      'EMPIRICAL_PREDICTION_MISS',
    );
    expect(read).not.toHaveBeenCalled();
    expect((await f.ledger.snapshot()).state.records).toHaveLength(1);
  });
  it('persists explicit withdrawal and history across independent DB/service restart', async () => {
    const f = await setup(),
      g = await f.ground(f.observation()),
      result = await f.review.review(f.actual.request, { ...f.command(g), action: 'RETRACT' }),
      p = new Pool({ connectionString: target, max: 2, statement_timeout: 10000 });
    try {
      const memory = new SurferScopedRuleMemoryService(
          new ShotgunSurferScopedRuleMemorySession(new PostgresSurferSourceSession(p)),
        ),
        answer = await memory.ask(f.actual.request, {
          ...f.question,
          kind: 'RECALL',
          features: {},
        });
      expect(answer.answers[0]).toMatchObject({
        state: 'RETRACTED',
        outcome: 'UNKNOWN',
        memory: result.artifact,
        validation: f.trial.evaluation!.receipt,
      });
      expect(answer.answers[0]?.reviews).toHaveLength(1);
    } finally {
      await p.end();
    }
  });
  it('records all eight explicit fixture counterexamples as unsupported,not universal refutation', async () => {
    const f = await setup(),
      read = vi.spyOn(f.corpus.counterexamples, 'read'),
      counterexamples = f.corpus.counterexamples.read(f.context);
    let current: { artifact: typeof f.saved.artifact; snapshotId: string } = f.saved;
    for (const c of counterexamples) {
      const g = await f.ground(
          f.observation({
            eventId: c.caseId,
            eventGroup: c.eventGroup,
            features: { ...c.features },
            observedOutcome: c.observedOutcome,
          }),
        ),
        r = await f.review.review(f.actual.request, f.command(g, current));
      expect(r).toMatchObject({
        status: 'REVIEWED',
        state: 'ACTIVE',
        diagnosis: {
          classification: 'UNRESOLVED_OR_NOT_COMPARABLE',
          rawExpressionPrediction: 'TRUE',
          guardedPrediction: 'UNKNOWN',
        },
      });
      current = r;
    }
    expect(read).toHaveBeenCalledTimes(1);
    expect(current.artifact.revision).toBe(9);
    const answer = await f.memory.ask(f.actual.request, f.question);
    expect(answer.answers[0]).toMatchObject({ state: 'ACTIVE', outcome: 'TRUE' });
    expect(answer.answers[0]?.reviews).toHaveLength(8);
    const ninth = await f.ground(f.observation());
    await expect(f.review.review(f.actual.request, f.command(ninth, current))).rejects.toThrow(
      'bounded profile',
    );
  });
  it('deduplicates exact delivery and changed operation IDs without growing evidence', async () => {
    const f = await setup(),
      g = await f.ground(f.observation()),
      command = f.command(g),
      first = await f.review.review(f.actual.request, command),
      replay = await f.review.review(f.actual.request, command);
    expect(replay).toMatchObject({
      status: 'REPLAYED',
      artifact: first.artifact,
      state: 'QUARANTINED',
    });
    const duplicateCommand = f.command(g, first),
      next = await f.review.review(f.actual.request, duplicateCommand);
    expect(next).toMatchObject({ status: 'DUPLICATE_EVENT', artifact: first.artifact });
    expect(await f.review.review(f.actual.request, duplicateCommand)).toMatchObject({
      status: 'DUPLICATE_EVENT',
      replayed: true,
      artifact: first.artifact,
    });
    await expect(
      f.review.review(f.actual.request, { ...duplicateCommand, action: 'RETRACT' }),
    ).rejects.toThrow('changed meaning');
    const copy = await f.ground({ ...g.observation, eventId: 'copied:' + randomUUID() });
    expect(await f.review.review(f.actual.request, f.command(copy, first))).toMatchObject({
      status: 'DUPLICATE_EVENT',
      artifact: first.artifact,
    });
    expect((await f.memory.ask(f.actual.request, f.question)).answers[0]?.reviews).toHaveLength(1);
  });
  it('rejects changed content under the same declared event identity', async () => {
    const f = await setup(),
      g = await f.ground(f.observation()),
      first = await f.review.review(f.actual.request, f.command(g)),
      changed = await f.ground({ ...g.observation, observedOutcome: true });
    await expect(f.review.review(f.actual.request, f.command(changed, first))).rejects.toThrow(
      'different evidence',
    );
  });
  it('checks expected snapshot meaning on replay', async () => {
    const f = await setup(),
      g = await f.ground(f.observation()),
      command = f.command(g);
    await f.review.review(f.actual.request, command);
    await expect(
      f.review.review(f.actual.request, { ...command, expectedActiveSnapshotId: 'different' }),
    ).rejects.toThrow();
  });
  it('cannot restore a reviewed rule with ordinary remember or reactivate an old snapshot', async () => {
    const f = await setup(),
      g = await f.ground(f.observation()),
      r = await f.review.review(f.actual.request, f.command(g));
    await expect(
      f.memory.remember(f.actual.request, {
        ...f.remember,
        operationId: 'remember:' + randomUUID(),
        expectedRevision: 2,
        expectedActiveSnapshotId: r.snapshotId,
      }),
    ).rejects.toThrow('erase their history');
    expect(
      await f.memory.ask(f.actual.request, { ...f.question, snapshotId: f.saved.snapshotId }),
    ).toMatchObject({ status: 'SOURCE_UNAVAILABLE', answers: [] });
    await expect(f.memory.remember(f.actual.request, f.remember)).rejects.toThrow();
  });
  it('keeps quarantine after agreement and records subsequent explicit withdrawal', async () => {
    const f = await setup(),
      g = await f.ground(f.observation()),
      one = await f.review.review(f.actual.request, f.command(g)),
      agrees = await f.ground(f.observation({ observedOutcome: true })),
      two = await f.review.review(f.actual.request, f.command(agrees, one));
    expect(two.state).toBe('QUARANTINED');
    const miss = await f.ground(f.observation()),
      three = await f.review.review(f.actual.request, {
        ...f.command(miss, two),
        action: 'RETRACT',
      });
    expect(three.state).toBe('RETRACTED');
    expect(three.artifact.revision).toBe(4);
    expect((await f.memory.ask(f.actual.request, f.question)).answers[0]?.reviews).toHaveLength(3);
  });
  it('preserves other current rule refs while restricting the affected rule', async () => {
    const f = await setup(),
      secondRemember = {
        ...f.remember,
        operationId: 'remember:' + randomUUID(),
        memoryId: 'rule:' + randomUUID(),
        expectedActiveSnapshotId: f.saved.snapshotId,
      },
      second = await f.memory.remember(f.actual.request, secondRemember),
      g = await f.ground(f.observation());
    await f.review.review(f.actual.request, {
      ...f.command(g),
      expectedActiveSnapshotId: second.snapshotId,
    });
    expect(
      (await f.memory.ask(f.actual.request, { ...f.question, memoryId: secondRemember.memoryId }))
        .answers[0],
    ).toMatchObject({ state: 'ACTIVE', outcome: 'TRUE' });
  });
  it('rolls review append/history/snapshot back together on publication failure', async () => {
    const f = await setup(),
      g = await f.ground(f.observation()),
      command = f.command(g),
      failing: SurferScopedRuleMemorySessionPort = {
        withSession: (a, apply) =>
          f.sessions.withSession(a, (s) =>
            apply({
              ...s,
              commit: async (e) => {
                if (e.command.action === 'PUBLISH_SNAPSHOT') throw Error('review publish failure');
                return s.commit(e);
              },
            }),
          ),
      };
    await expect(
      new SurferScopedRuleReviewService(failing).review(f.actual.request, command),
    ).rejects.toThrow('review publish failure');
    await f.sessions.withSession(f.actual.request, async (s) => {
      expect(await s.findCommit(command.operationId + ':append')).toBeNull();
    });
    expect((await f.memory.ask(f.actual.request, f.question)).answers[0]).toMatchObject({
      state: 'ACTIVE',
      memory: { revision: 1 },
    });
    expect((await f.review.review(f.actual.request, command)).artifact.revision).toBe(2);
  });
  it('serializes concurrent reviews and rejects stale expected refs', async () => {
    const f = await setup(),
      a = await f.ground(f.observation()),
      b = await f.ground(f.observation()),
      results = await Promise.allSettled([
        f.review.review(f.actual.request, f.command(a)),
        f.review.review(f.actual.request, f.command(b)),
      ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
    expect((await f.memory.ask(f.actual.request, f.question)).answers[0]?.reviews).toHaveLength(1);
  });
  it('blocks changed observation Source before transition and blocks changed retained review Source', async () => {
    const f = await setup(),
      g = await f.ground(f.observation()),
      command = f.command(g);
    await f.actual.source(JSON.stringify({ ...g.observation, observedOutcome: true }), {
      sourceId: g.stored.sourceId,
    });
    await expect(f.review.review(f.actual.request, command)).rejects.toThrow();
    const fresh = await f.ground(f.observation());
    await f.review.review(f.actual.request, f.command(fresh));
    await f.actual.source('changed', { sourceId: fresh.stored.sourceId });
    expect(await f.memory.ask(f.actual.request, f.question)).toMatchObject({
      status: 'SOURCE_UNAVAILABLE',
      answers: [],
    });
  });
  it('prioritizes revoked authority over any classification and returns no stored quote', async () => {
    const f = await setup(),
      g = await f.ground(f.observation());
    await pool.query(
      'DELETE FROM auth.project_memberships WHERE project_id=$1 AND principal_id=$2',
      [f.actual.projectId, principalId],
    );
    await expect(f.review.review(f.actual.request, f.command(g))).rejects.toThrow();
    expect(await f.memory.ask(f.actual.request, f.question)).toMatchObject({
      status: 'BLOCKED',
      answers: [],
    });
  });
  it('cannot import another project observation or caller-provided verdict', async () => {
    const f = await setup(),
      g = await f.ground(f.observation()),
      other = await createSurferSourceFixture(pool, principalId);
    await expect(f.review.review(other.request, f.command(g))).rejects.toThrow();
    await expect(
      f.review.review(f.actual.request, { ...f.command(g), verdict: 'REFUTED' }),
    ).rejects.toThrow('Invalid rule review');
  });
  it('does not create a new revision for a duplicate training event', async () => {
    const f = await setup(),
      c = f.development.cases[0]!,
      g = await f.ground(
        f.observation({
          eventId: c.caseId,
          eventGroup: c.eventGroup,
          features: { ...c.features },
          observedOutcome: c.observedOutcome,
        }),
      );
    expect(await f.review.review(f.actual.request, f.command(g))).toMatchObject({
      status: 'DUPLICATE_EVENT',
      artifact: { revision: 1 },
    });
  });
  it('restricts a conflicting training event without treating it as independent evidence', async () => {
    const f = await setup(),
      g = await f.ground(f.observation({ eventGroup: f.development.cases[0]!.eventGroup }));
    expect(await f.review.review(f.actual.request, f.command(g))).toMatchObject({
      state: 'QUARANTINED',
      diagnosis: {
        classification: 'CONFLICTING_TRAINING_EVENT',
        independentEvidence: 'NOT_AN_INDEPENDENT_SAMPLE',
      },
    });
  });
  it('cannot reset reviewed history after its ref is omitted from the active selection', async () => {
    const f = await setup(),
      other = await f.memory.remember(f.actual.request, {
        ...f.remember,
        operationId: 'remember:' + randomUUID(),
        memoryId: 'rule:' + randomUUID(),
        expectedActiveSnapshotId: f.saved.snapshotId,
      }),
      g = await f.ground(f.observation()),
      reviewed = await f.review.review(f.actual.request, {
        ...f.command(g),
        expectedActiveSnapshotId: other.snapshotId,
      }),
      snapshotId = 'selection:' + randomUUID();
    await f.sessions.withSession(f.actual.request, async (s) => {
      await s.commit({
        schemaVersion: '2.0.0',
        basis: null,
        command: {
          action: 'PUBLISH_SNAPSHOT',
          operationId: 'selection:' + randomUUID(),
          snapshotId,
          expectedActiveSnapshotId: reviewed.snapshotId,
          entries: [other.artifact],
          engineRevision: 'test-current-selection',
          createdAt: new Date().toISOString(),
        },
      });
    });
    await expect(
      f.memory.remember(f.actual.request, {
        ...f.remember,
        operationId: 'remember:' + randomUUID(),
        expectedRevision: 2,
        expectedActiveSnapshotId: snapshotId,
      }),
    ).rejects.toThrow('expected active revision');
  });
});
