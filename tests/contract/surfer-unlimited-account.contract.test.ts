import { describe, it, expect } from 'vitest';
import { closeoutFixture } from '../helpers/surfer-runtime-controls.js';
import { decodeSurferAccountAuthorityConfig } from '../../packages/contracts/src/surfer-account-authority.js';
import { decodeSurferAccountAuthorityConfigV2 } from '../../packages/contracts/src/surfer-account-authority-v2.js';
import { decodeSurferAccountCloseout } from '../../packages/contracts/src/surfer-runtime-controls.js';
const unlimited = () => {
  const f = closeoutFixture();
  return {
    ...f.config,
    rootPolicy: {
      ...f.config.rootPolicy,
      schemaVersion: '1.1.0',
      dailyCallLimit: null,
      surferDailyLimits: null,
    },
  };
};
describe('Explicit uncapped daily policy and unchanged bounded requests', () => {
  it('preserves explicit null daily limits and deeply freezes the pinned config', () => {
    const c = decodeSurferAccountAuthorityConfigV2(unlimited());
    expect(c.rootPolicy.dailyCallLimit).toBeNull();
    expect(c.rootPolicy.surferDailyLimits).toBeNull();
    expect(Object.isFrozen(c.rootPolicy)).toBe(true);
    expect(c.profile.maximum.calls).toBe(1);
  });
  it('keeps version1.0 finite and its old decoder strict', () => {
    const old = closeoutFixture().config;
    expect(decodeSurferAccountAuthorityConfigV2(old)).toEqual(old);
    expect(() => decodeSurferAccountAuthorityConfig(unlimited())).toThrow();
    expect(() =>
      decodeSurferAccountAuthorityConfigV2({
        ...old,
        rootPolicy: { ...old.rootPolicy, dailyCallLimit: null },
      }),
    ).toThrow();
  });
  it('rejects missing or half-unlimited limits rather than guessing defaults', () => {
    for (const key of ['dailyCallLimit', 'surferDailyLimits']) {
      const c = unlimited();
      Reflect.deleteProperty(c.rootPolicy, key);
      expect(() => decodeSurferAccountAuthorityConfigV2(c)).toThrow();
    }
    const c = unlimited();
    expect(() =>
      decodeSurferAccountAuthorityConfigV2({
        ...c,
        rootPolicy: { ...c.rootPolicy, dailyCallLimit: 1000000 },
      }),
    ).toThrow();
  });
  it('does not accept Infinity, negative or invented policy versions', () => {
    const c = unlimited();
    for (const value of [Infinity, -1, 0])
      expect(() =>
        decodeSurferAccountAuthorityConfigV2({
          ...c,
          rootPolicy: { ...c.rootPolicy, dailyCallLimit: value },
        }),
      ).toThrow();
    expect(() =>
      decodeSurferAccountAuthorityConfigV2({
        ...c,
        rootPolicy: { ...c.rootPolicy, schemaVersion: '99.0.0' },
      }),
    ).toThrow();
  });
  it('still requires a finite one-call provider profile', () => {
    const c = unlimited();
    for (const calls of [0, 2, Infinity])
      expect(() =>
        decodeSurferAccountAuthorityConfigV2({
          ...c,
          profile: { ...c.profile, maximum: { ...c.profile.maximum, calls } },
        }),
      ).toThrow();
  });
  it('keeps identity/root/currency binding checks', () => {
    const c = unlimited();
    expect(() =>
      decodeSurferAccountAuthorityConfigV2({
        ...c,
        profile: { ...c.profile, authorityRef: 'another-root' },
      }),
    ).toThrow();
    expect(() =>
      decodeSurferAccountAuthorityConfigV2({
        ...c,
        rootPolicy: { ...c.rootPolicy, currency: 'KRW' },
      }),
    ).toThrow();
  });
  it('allows exact closeout of nullable policies without weakening its scope', () => {
    const f = closeoutFixture();
    expect(
      decodeSurferAccountCloseout({ ...f, config: unlimited() }).config.rootPolicy.dailyCallLimit,
    ).toBeNull();
    expect(() =>
      decodeSurferAccountCloseout({ ...f, config: unlimited(), stoppedRunId: 'wrong' }),
    ).toThrow();
  });
});
