import { describe, it, expect, vi } from 'vitest';
import { SurferMemoryReconcileService } from '../../modules/surfer-core/src/memory-reconcile.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import type { SurferMemoryRefreshDiscoveryPlan } from '../../packages/contracts/src/surfer-memory-refresh-discovery.js';
import type { SurferRefreshWorkReceipt } from '../../packages/contracts/src/surfer-memory-refresh-work.js';

const actor = { projectId: 'reconcile-contract', sessionToken: 'private-token' };
const trigger = { schemaVersion: '1.0.0', contract: 'surfer.memory-reconcile.v1' };
const ref = (id: string) => ({ artifactId: id, revision: 1, digest: surferDigest(id) });
const context = () => ({ runId: 'server-run', profileDigest: surferDigest('profile') });
function fixture(status: SurferMemoryRefreshDiscoveryPlan['status'] = 'REFRESH_REQUIRED') {
  const plan: SurferMemoryRefreshDiscoveryPlan = {
    schemaVersion: '1.0.0',
    contract: 'surfer.memory-refresh-plan.v1',
    status,
    snapshot: null,
    authorityDigest: surferDigest('authority'),
    targets: [],
    retained: [],
    blocked: status === 'BLOCKED' ? [{ memory: ref('blocked'), reason: 'SOURCE_UNAVAILABLE' }] : [],
  };
  const receipt: SurferRefreshWorkReceipt = {
    prepared: ref('prepared'),
    profileDigest: context().profileDigest,
    artifacts: [ref('memory')],
    snapshotId: 'new-snapshot',
    snapshotDigest: surferDigest('new-snapshot'),
    memoryCount: 1,
    nextRecipes: [ref('recipe')],
    framesDigest: surferDigest('frames'),
  };
  const order: string[] = [];
  const scan = vi.fn(async (_actor: unknown, _input: unknown) => {
    order.push('scan');
    return {
      status,
      plan,
      planDigest: surferDigest(plan),
      job: status === 'REFRESH_REQUIRED' ? ref('job') : null,
    };
  });
  const prepare = vi.fn(async (_actor: unknown, _input: unknown) => {
    order.push('prepare');
    return { prepared: ref('prepared'), replayed: false };
  });
  const run = vi.fn(async (_actor: unknown, _prepared: unknown) => {
    order.push('run');
    return {
      status: 'COMPLETED' as 'COMPLETED' | 'INCOMPLETE',
      receipt: receipt as SurferRefreshWorkReceipt | null,
      replayed: false,
      executions: [{ rawText: 'secret quote' }],
    };
  });
  const cfg = context();
  const service = new SurferMemoryReconcileService({ scan }, { prepare }, { run }, cfg);
  return { service, scan, prepare, run, order, receipt, cfg };
}
describe('Bounded memory reconciliation contracts', () => {
  for (const input of [
    null,
    { ...trigger, runId: 'caller' },
    { ...trigger, tasks: [] },
    { ...trigger, schemaVersion: '2.0.0' },
    { ...trigger, contract: 'other' },
  ])
    it('rejects trigger injection ' + JSON.stringify(input), async () => {
      const f = fixture();
      await expect(f.service.cycle(actor, input)).rejects.toBeDefined();
      expect(f.order).toEqual([]);
    });
  it('rejects an invalid actor before scan', async () => {
    const f = fixture();
    await expect(f.service.cycle({ ...actor, authority: 'owner' }, trigger)).rejects.toBeDefined();
    expect(f.order).toEqual([]);
  });
  it('rejects invalid server execution context', () => {
    const f = fixture();
    for (const cfg of [
      { ...context(), runId: 'unsafe_%' },
      { ...context(), profileDigest: 'bad' },
      { ...context(), authority: 'owner' },
    ])
      expect(
        () =>
          new SurferMemoryReconcileService(
            { scan: f.scan },
            { prepare: f.prepare },
            { run: f.run },
            cfg,
          ),
      ).toThrow();
  });
  for (const status of ['EMPTY', 'UNCHANGED', 'BLOCKED'] as const)
    it('short circuits ' + status + ' without preparing or sending', async () => {
      const f = fixture(status);
      const r = await f.service.cycle(actor, trigger);
      expect(r.status).toBe(status);
      expect(f.order).toEqual(['scan']);
      expect(JSON.stringify(r)).not.toContain('private-token');
    });
  it('scans, prepares, and runs exactly once with the server context', async () => {
    const f = fixture();
    const r = await f.service.cycle(actor, trigger);
    expect(f.order).toEqual(['scan', 'prepare', 'run']);
    expect(f.prepare.mock.calls[0]![1]).toEqual({ job: ref('job'), ...context() });
    expect(r).toEqual({
      status: 'COMPLETED',
      job: ref('job'),
      prepared: ref('prepared'),
      receipt: f.receipt,
      replayed: false,
    });
    expect(JSON.stringify(r)).not.toContain('secret quote');
    if ('receipt' in r) {
      r.receipt!.artifacts[0] = ref('changed');
      expect(f.receipt.artifacts[0]!.artifactId).toBe('memory');
    }
  });
  it('isolates caller actor, server context, and per-stage actor copies across awaits', async () => {
    const f = fixture(),
      request = { ...actor };
    const original = f.scan.getMockImplementation()!;
    f.scan.mockImplementation(async (a, i) => {
      request.projectId = 'other';
      f.cfg.runId = 'other-run';
      (a as { sessionToken: string }).sessionToken = 'tampered';
      return original(a, i);
    });
    await f.service.cycle(request, trigger);
    expect(f.prepare.mock.calls[0]![0]).toEqual(actor);
    expect(f.run.mock.calls[0]![0]).toEqual(actor);
    expect(f.prepare.mock.calls[0]![1]).toEqual({ job: ref('job'), ...context() });
  });
  for (const stage of ['scan', 'prepare', 'run'] as const)
    it('propagates ' + stage + ' failure without implicit retry', async () => {
      const f = fixture();
      f[stage].mockRejectedValueOnce(new Error(stage + ' failed'));
      await expect(f.service.cycle(actor, trigger)).rejects.toThrow(stage + ' failed');
      expect(f[stage]).toHaveBeenCalledTimes(1);
      if (stage !== 'run') expect(f.run).not.toHaveBeenCalled();
    });
  it('returns an incomplete preparation for explicit resume with no automatic rescan', async () => {
    const f = fixture();
    f.run.mockImplementationOnce(async () => {
      f.order.push('run');
      return { status: 'INCOMPLETE', receipt: null, replayed: false, executions: [] };
    });
    const first = await f.service.cycle(actor, trigger);
    expect(first.status).toBe('INCOMPLETE');
    const resumed = await f.service.resume(actor, {
      schemaVersion: '1.0.0',
      contract: 'surfer.memory-reconcile-resume.v1',
      prepared: ref('prepared'),
    });
    expect(resumed.status).toBe('COMPLETED');
    expect(f.order).toEqual(['scan', 'prepare', 'run', 'run']);
  });
  it('rejects injected and invalid resume refs before running', async () => {
    const f = fixture();
    for (const input of [
      { ...trigger, prepared: ref('prepared') },
      {
        schemaVersion: '1.0.0',
        contract: 'surfer.memory-reconcile-resume.v1',
        prepared: { ...ref('prepared'), digest: 'bad' },
      },
    ])
      await expect(f.service.resume(actor, input)).rejects.toBeDefined();
    expect(f.order).toEqual([]);
  });
  it('rejects inconsistent discovery and completion context', async () => {
    const f = fixture();
    f.scan.mockImplementationOnce(async () => ({
      status: 'EMPTY',
      plan: { ...(await fixture().scan(actor, trigger)).plan, status: 'UNCHANGED' },
      planDigest: surferDigest('plan'),
      job: null,
    }));
    await expect(f.service.cycle(actor, trigger)).rejects.toThrow('status differs');
    expect(f.run).not.toHaveBeenCalled();
    f.receipt.profileDigest = surferDigest('other-profile');
    await expect(f.service.cycle(actor, trigger)).rejects.toThrow('server context');
  });
});
