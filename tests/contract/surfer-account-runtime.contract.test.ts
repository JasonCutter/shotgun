import { afterEach, describe, it, expect, vi } from 'vitest';
import type { Pool } from 'pg';
import {
  createSurferAccountRuntime,
  type SurferAccountApplicationOptions,
} from '../../assemblies/shotgun-app/src/surfer-account-runtime.js';
import { closeoutFixture } from '../helpers/surfer-runtime-controls.js';
import { executionPolicy } from '../helpers/surfer-execution-contracts.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
function fixture() {
  const c = closeoutFixture().config,
    p = c.profile;
  c.rootPolicy.expiresAtMs = Date.now() + 7200000;
  const options: {
    -readonly [K in keyof SurferAccountApplicationOptions]: SurferAccountApplicationOptions[K];
  } = {
    projectId: 'fixture-project',
    runId: 'native-run',
    accountConfig: {
      ...c,
      rootPolicy: {
        ...c.rootPolicy,
        schemaVersion: '1.1.0',
        dailyCallLimit: null,
        surferDailyLimits: null,
      },
    },
    authorityDatabaseUrl: 'postgresql://local@127.0.0.1/surfer_authority_fixture',
    policy: executionPolicy({
      allowedSpaceIds: ['fixture-project'],
      executionIdentity: surferDigest(p.identity),
      modelRevision: `${p.identity.providerId}/${p.identity.modelId}`,
      egressPolicyRevision: p.egressPolicyRevision,
      pricingRevision: p.pricingRevision,
      currency: p.currency,
      limits: {
        calls: 10,
        inputTokens: 100000,
        outputTokens: 10000,
        moneyMicros: 200000,
        elapsedMs: 100000,
      },
      backgroundLimits: {
        calls: 5,
        inputTokens: 50000,
        outputTokens: 5000,
        moneyMicros: 100000,
        elapsedMs: 50000,
      },
    }),
    inputBound: { revision: p.inputBoundRevision, upperBound: () => 100 },
    resolveActor: async () => null,
  };
  const connect = vi.fn(),
    services = {
      workloadDatabaseUrl: 'postgresql://local@127.0.0.1/surfer_workload_fixture',
      resolver: { resolve: vi.fn() },
      configuration: { getCurrent: vi.fn() },
      vault: { getMetadata: vi.fn() },
    };
  return { options, services, pool: { connect } as unknown as Pool, connect };
}
afterEach(() => vi.restoreAllMocks());
describe('Native Surfer server configuration boundary', () => {
  it('constructs without workload, account, vault or provider I/O and closes idempotently', async () => {
    const f = fixture(),
      native = createSurferAccountRuntime(f.pool, f.options, f.services);
    expect(f.connect).not.toHaveBeenCalled();
    expect(f.services.configuration.getCurrent).not.toHaveBeenCalled();
    expect(f.services.vault.getMetadata).not.toHaveBeenCalled();
    expect(f.services.resolver.resolve).not.toHaveBeenCalled();
    const a = native.close(),
      b = native.close();
    expect(a).toBe(b);
    await a;
  });
  it('rejects another project or an unbounded/mismatched execution identity before connection', () => {
    for (const change of [
      { allowedSpaceIds: ['foreign'] },
      { allowedSpaceIds: ['fixture-project', 'foreign'] },
      { executionIdentity: 'other' },
      { pricingRevision: 'other' },
      { unitMaxMs: 1 },
    ]) {
      const f = fixture();
      f.options.policy = { ...f.options.policy, ...change };
      expect(() => createSurferAccountRuntime(f.pool, f.options, f.services)).toThrow();
      expect(f.connect).not.toHaveBeenCalled();
    }
  });
  it('requires the explicit null daily policy rather than manufacturing a large cap', () => {
    const f = fixture(),
      bounded = closeoutFixture().config;
    f.options.accountConfig = bounded;
    expect(() => createSurferAccountRuntime(f.pool, f.options, f.services)).toThrow();
    expect(f.connect).not.toHaveBeenCalled();
  });
  it('rejects a workload DB alias as account authority without opening it', () => {
    const f = fixture();
    f.options.authorityDatabaseUrl = 'postgresql://another@localhost:5432/surfer_workload_fixture';
    expect(() => createSurferAccountRuntime(f.pool, f.options, f.services)).toThrow(
      'Workload database',
    );
    expect(f.connect).not.toHaveBeenCalled();
  });
  it('rejects an unsupported bound revision or a deadline outside account lifetime', () => {
    const f = fixture();
    f.options.inputBound = { ...f.options.inputBound, revision: 'changed' };
    expect(() => createSurferAccountRuntime(f.pool, f.options, f.services)).toThrow();
    const g = fixture();
    g.options.policy = { ...g.options.policy, deadlineAtMs: Date.now() + 86400000 };
    expect(() => createSurferAccountRuntime(g.pool, g.options, g.services)).toThrow();
  });
  it('freezes input profile/run/policy references and stops metadata access after close', async () => {
    const f = fixture(),
      native = createSurferAccountRuntime(f.pool, f.options, f.services),
      original = native.execution.runId;
    f.options.runId = 'mutated';
    f.options.policy.allowedSpaceIds[0] = 'foreign';
    expect(native.execution.runId).toBe(original);
    expect(native.execution.ledger.policy.allowedSpaceIds).toEqual(['fixture-project']);
    await native.close();
    await expect(
      native.execution.ensureCurrent!({
        projectId: 'fixture-project',
        sessionToken: 'not-a-session',
      }),
    ).rejects.toMatchObject({ code: 'POLICY_DENIED' });
    expect(f.connect).not.toHaveBeenCalled();
  });
});
