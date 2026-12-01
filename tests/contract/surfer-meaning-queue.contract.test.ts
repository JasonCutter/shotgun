import { describe, it, expect, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { meaningVerifierFixture } from '../helpers/surfer-meaning-verifier-fixture.js';
import { SurferMeaningQueueWorker } from '../../modules/surfer-execution/src/meaning-queue.js';
import {
  assertSurferMeaningQueueIdentity,
  decodeSurferMeaningQueueInput,
  surferMeaningQueueKey,
  type SurferMeaningQueuePort,
  type SurferMeaningQueueClaim,
  type SurferMeaningQueueMetadata,
} from '../../packages/contracts/src/surfer-meaning-queue.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { ShotgunError } from '../../packages/contracts/src/errors.js';
import { startApplicationSurferMeaning } from '../../assemblies/shotgun-app/src/surfer-meaning-runtime.js';
function setup() {
  const f = meaningVerifierFixture(),
    identity = {
      projectId: f.work.basis.authority.projectId,
      principalId: f.work.basis.authority.principalId,
      runId: f.task.runId,
      profileDigest: surferDigest(f.profile),
      leaseMs: 30000,
    },
    input = {
      reference: {
        attemptId: f.work.proposal.attemptId,
        candidateIndex: f.work.proposal.candidateIndex,
      },
      selections: f.work.selections,
    },
    key = surferMeaningQueueKey(identity, input);
  let state: SurferMeaningQueueMetadata['state'] = 'READY',
    claim: SurferMeaningQueueClaim | null = null,
    revision = 1;
  const control = {
    expire: false,
    failComplete: false,
    deny: false,
    onClaim: () => {},
    code: null as string | null,
  };
  const queue: SurferMeaningQueuePort = {
    inspect: async () => ({ jobId: key.jobId, revision: String(revision), state, code: null }),
    enqueue: async () => ({
      jobId: key.jobId,
      revision: String(revision),
      state,
      code: null,
      replayed: true,
    }),
    claim: async () => {
      if (state === 'COMPLETED' || state === 'BLOCKED' || (state === 'RUNNING' && !control.expire))
        return null;
      state = 'RUNNING';
      control.expire = false;
      revision++;
      claim = {
        jobId: key.jobId,
        revision: String(revision),
        token: randomUUID(),
        work: structuredClone(f.work),
      };
      control.onClaim();
      return claim;
    },
    complete: async (c, r) => {
      expect(c).toEqual(claim);
      expect(r.effect).toBe('NO_RULE_OR_KNOWLEDGE_CHANGE');
      if (control.failComplete) {
        control.failComplete = false;
        throw Error('ack failed');
      }
      state = 'COMPLETED';
    },
    block: async (c, code) => {
      expect(c).toEqual(claim);
      control.code = code;
      state = 'BLOCKED';
    },
  };
  const authorize = async () => {
    if (control.deny)
      throw new ShotgunError({
        code: 'POLICY_DENIED',
        safeMessage: 'denied',
        module: 'test',
        operation: 'authorize',
      });
    return { projectId: identity.projectId, principalId: identity.principalId };
  };
  const verifier = {
      verify: async (_a: unknown, _w: unknown, task: Omit<typeof f.task, 'basis' | 'selections'>) =>
        f
          .executor()
          .interpret('allow', { ...task, basis: f.work.basis, selections: f.work.selections }),
    },
    context = {
      runId: identity.runId,
      profileDigest: identity.profileDigest,
      leaseMs: identity.leaseMs,
    },
    worker = () => new SurferMeaningQueueWorker(queue, verifier, authorize, context);
  return { f, identity, input, key, queue, control, verifier, context, worker, state: () => state };
}
describe('Surfer fixed meaning queue worker and app scheduling contract', () => {
  it('keys work by actor/run/profile and ordered selections, never the lease duration', () => {
    const x = setup();
    expect(surferMeaningQueueKey({ ...x.identity, leaseMs: 1000 }, x.input)).toEqual(x.key);
    for (const i of [
      { ...x.identity, principalId: 'other' },
      { ...x.identity, runId: 'other' },
      { ...x.identity, profileDigest: surferDigest('other') },
    ])
      expect(surferMeaningQueueKey(i, x.input).jobId).not.toBe(x.key.jobId);
    expect(
      surferMeaningQueueKey(x.identity, {
        ...x.input,
        selections: [...x.input.selections].reverse(),
      }).jobId,
    ).not.toBe(x.key.jobId);
  });
  it.each(['authority', 'candidate', 'one-source', 'extra-field'] as const)(
    'rejects invalid enqueue metadata: %s',
    (kind) => {
      const x = setup(),
        r = structuredClone(x.input);
      if (kind === 'authority') Object.assign(r.reference, { principalId: 'forged' });
      if (kind === 'candidate') r.reference.candidateIndex = 8;
      if (kind === 'one-source') r.selections[1]!.sourceId = r.selections[0]!.sourceId;
      if (kind === 'extra-field') Object.assign(r, { profile: 'forged' });
      expect(() => decodeSurferMeaningQueueInput(r)).toThrow();
    },
  );
  it.each([0, 999, 172800001, 1.5])('rejects an invalid lease %s', (leaseMs) => {
    const x = setup();
    expect(() => assertSurferMeaningQueueIdentity({ ...x.identity, leaseMs })).toThrow();
  });
  it('does not allow fixed worker context to override freshly authorized project/principal', () => {
    const x = setup();
    expect(
      () =>
        new SurferMeaningQueueWorker(
          x.queue,
          x.verifier,
          async () => ({ projectId: 'p', principalId: 'a' }),
          Object.assign({}, x.context, { projectId: 'forged' }),
        ),
    ).toThrow();
  });
  it('completes one immutable unverified review and returns EMPTY afterwards', async () => {
    const x = setup();
    expect((await x.worker().cycle('allow')).status).toBe('COMPLETED');
    expect((await x.worker().cycle('allow')).status).toBe('EMPTY');
    expect(x.f.control.sends).toBe(1);
  });
  it('joins the durable claim instead of dispatching a second concurrent cycle', async () => {
    const x = setup(),
      out = await Promise.all([x.worker().cycle('allow'), x.worker().cycle('allow')]);
    expect(out.map((x) => x.status).sort()).toEqual(['COMPLETED', 'EMPTY']);
    expect(x.f.control.sends).toBe(1);
  });
  it('recovers an expired ack failure with exactly the same execution operation and checkpoint', async () => {
    const x = setup();
    x.control.failComplete = true;
    await expect(x.worker().cycle('allow')).rejects.toThrow('ack');
    x.control.expire = true;
    expect((await x.worker().cycle('allow')).status).toBe('COMPLETED');
    expect(x.f.control.sends).toBe(1);
  });
  it.each(['unknown', 'usage', 'invalid', 'source'] as const)(
    'blocks %s without resetting or resending',
    async (kind) => {
      const x = setup();
      if (kind === 'unknown') x.f.control.generateError = true;
      if (kind === 'usage') x.f.response.inputTokens = null;
      if (kind === 'invalid') x.f.response.rawText = 'bad';
      if (kind === 'source') x.f.control.allowSource = false;
      expect((await x.worker().cycle('allow')).status).toBe('BLOCKED');
      expect(x.control.code).toBe(
        kind === 'unknown' || kind === 'usage'
          ? 'OUTCOME_UNKNOWN'
          : kind === 'source'
            ? 'WORK_UNAVAILABLE'
            : 'INCOMPLETE',
      );
      expect((await x.worker().cycle('allow')).status).toBe('EMPTY');
      expect(x.f.control.sends).toBe(kind === 'source' ? 0 : 1);
    },
  );
  it('rechecks current authority after claim and blocks before provider work', async () => {
    const x = setup();
    x.control.onClaim = () => {
      x.control.deny = true;
    };
    expect((await x.worker().cycle('allow')).status).toBe('BLOCKED');
    expect(x.f.control.sends).toBe(0);
  });
  it.each(['default', 'recovery'] as const)('does not construct a review worker in %s', (mode) => {
    const createWorker = vi.fn(() => {
        throw Error('must not construct');
      }),
      runtime = { meaningReviews: { createWorker } },
      x = setup(),
      options = {
        execution: {
          profile: x.f.profile,
          runId: x.identity.runId,
          ledger: x.f.ledger,
          gateway: x.f.gateway,
        },
        resolveActor: async () => 'allow',
      };
    expect(
      startApplicationSurferMeaning(
        runtime,
        mode === 'default' ? undefined : options,
        mode === 'recovery',
      ),
    ).toBeUndefined();
    expect(createWorker).not.toHaveBeenCalled();
  });
  it('drains an admitted model call when the app scheduler stops', async () => {
    const x = setup();
    let release!: () => void, entered!: () => void;
    const gate = new Promise<void>((r) => (release = r)),
      started = new Promise<void>((r) => (entered = r)),
      base = x.f.gateway.prepare;
    x.f.gateway.prepare = async (...args) => {
      const p = await base(...args),
        generate = p.generate;
      p.generate = async (signal) => {
        entered();
        await gate;
        return generate(signal);
      };
      return p;
    };
    const schedule = startApplicationSurferMeaning(
      { meaningReviews: { createWorker: () => x.worker() } },
      {
        execution: {
          profile: x.f.profile,
          runId: x.identity.runId,
          ledger: x.f.ledger,
          gateway: x.f.gateway,
        },
        resolveActor: async () => 'allow',
        intervalMs: 1000,
      },
      false,
    )!;
    await started;
    let stopped = false;
    const closing = schedule.stop().then(() => {
      stopped = true;
    });
    await Promise.resolve();
    expect(stopped).toBe(false);
    release();
    await closing;
    expect(x.f.control.sends).toBe(1);
    expect(x.state()).toBe('COMPLETED');
    expect((await schedule.drainOnce()).status).toBe('STOPPED');
  });
});
