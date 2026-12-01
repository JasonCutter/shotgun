import { randomUUID } from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { InMemorySurferExecutionStore } from '../../adapters/surfer-execution-in-memory/src/index.js';
import { providerFixture } from '../helpers/surfer-provider-contracts.js';
import {
  decodeSurferAccountAuthorityConfig,
  decodeSurferAccountBinding,
  type SurferAccountAuthorityConfig,
} from '../../packages/contracts/src/surfer-account-authority.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';

function fixture() {
  const f = providerFixture(new InMemorySurferExecutionStore()),
    rootId = randomUUID();
  f.profile.authorityRef = rootId;
  const config: SurferAccountAuthorityConfig = {
    registrationId: randomUUID(),
    profile: f.profile,
    rootPolicy: {
      schemaVersion: '1.0.0',
      rootId,
      storeId: randomUUID(),
      provider: 'deepseek',
      accountScopeId: 'DECLARED_FIXTURE_ACCOUNT',
      mode: 'ISOLATED_CONTRACT',
      currency: 'USD',
      revision: 'fixture-root',
      expiresAtMs: Date.now() + 60000,
      dailyCallLimit: 2,
      surferDailyLimits: {
        calls: 2,
        inputTokens: 20000,
        outputTokens: 2000,
        moneyMicros: 40000,
        elapsedMs: 2000,
      },
    },
  };
  const binding = {
    workloadClass: 'SURFER_COGNITION',
    mode: 'ISOLATED_CONTRACT',
    operationId: 'fixture-op',
    reservationId: surferDigest('fixture-reservation'),
    projectId: 'fixture-project',
    sourceVersionId: 'fixture-source',
    sensitivity: 'private',
    accessScope: ['owner'],
    identityDigest: surferDigest(f.profile.identity),
    profileDigest: surferDigest(f.profile),
    inputDigest: surferDigest('fixture-input'),
    maximum: f.profile.maximum,
  };
  return { config, binding };
}
describe('Surfer account root and binding contract', () => {
  it('round-trips immutable operator config without conflating account scope and credential fingerprint', () => {
    const f = fixture(),
      c = decodeSurferAccountAuthorityConfig(f.config);
    expect(c).toEqual(f.config);
    expect(Reflect.set(c.rootPolicy, 'dailyCallLimit', 100)).toBe(false);
    expect(c.rootPolicy.accountScopeId).not.toBe(c.profile.accountFingerprint);
  });
  it('rejects caller authority fields, unknown versions, invalid ids and invalid root resource vectors', () => {
    const f = fixture();
    expect(() => decodeSurferAccountAuthorityConfig({ ...f.config, authorized: true })).toThrow();
    expect(() =>
      decodeSurferAccountAuthorityConfig({ ...f.config, registrationId: 'unissued' }),
    ).toThrow();
    expect(() =>
      decodeSurferAccountAuthorityConfig({
        ...f.config,
        rootPolicy: { ...f.config.rootPolicy, schemaVersion: '2.0.0' },
      }),
    ).toThrow();
    expect(() =>
      decodeSurferAccountAuthorityConfig({
        ...f.config,
        rootPolicy: {
          ...f.config.rootPolicy,
          surferDailyLimits: { ...f.config.rootPolicy.surferDailyLimits, moneyMicros: -1 },
        },
      }),
    ).toThrow();
  });
  it('rejects profile/root identity, mode and currency mismatches', () => {
    const f = fixture();
    for (const change of [{ mode: 'LIVE' }, { authorityRef: randomUUID() }, { currency: 'KRW' }])
      expect(() =>
        decodeSurferAccountAuthorityConfig({
          ...f.config,
          profile: { ...f.config.profile, ...change },
        }),
      ).toThrow();
  });
  it('rejects unit reservations above a root resource quota and class calls above shared calls', () => {
    const f = fixture();
    expect(() =>
      decodeSurferAccountAuthorityConfig({
        ...f.config,
        rootPolicy: { ...f.config.rootPolicy, dailyCallLimit: 1 },
      }),
    ).toThrow();
    expect(() =>
      decodeSurferAccountAuthorityConfig({
        ...f.config,
        rootPolicy: {
          ...f.config.rootPolicy,
          surferDailyLimits: { ...f.config.rootPolicy.surferDailyLimits, inputTokens: 1 },
        },
      }),
    ).toThrow();
  });
  it('strictly binds approved model/credential/profile and prevents restricted or empty-scope grants', () => {
    const f = fixture();
    expect(decodeSurferAccountBinding(f.binding, f.config.profile)).toEqual(f.binding);
    for (const changed of [
      { ...f.binding, authorized: true },
      { ...f.binding, accessScope: [] },
      { ...f.binding, sensitivity: 'restricted' },
      { ...f.binding, profileDigest: surferDigest('other') },
    ])
      expect(() => decodeSurferAccountBinding(changed, f.config.profile)).toThrow();
  });
  it('rejects executable getters and detaches validated inputs from later caller mutation', () => {
    const f = fixture();
    expect(() =>
      decodeSurferAccountAuthorityConfig({
        get rootPolicy() {
          throw new Error('must not execute');
        },
      }),
    ).toThrow('accessors');
    const b = decodeSurferAccountBinding(f.binding, f.config.profile);
    f.binding.accessScope.push('admin');
    expect(b.accessScope).toEqual(['owner']);
  });
});
