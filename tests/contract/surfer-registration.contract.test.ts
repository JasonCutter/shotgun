import { randomUUID } from 'node:crypto';
import { describe, it, expect, vi } from 'vitest';
import {
  decodeSurferRegistrationCommand,
  type SurferRegistrationCommand,
} from '../../packages/contracts/src/surfer-account-registration.js';
import { decodeSurferAccountAuthorityConfigV2 } from '../../packages/contracts/src/surfer-account-authority-v2.js';
import { registerSurferAccountAfterDrain } from '../../modules/surfer-execution/src/runtime-controls.js';
import { closeoutFixture } from '../helpers/surfer-runtime-controls.js';
export function registrationCommand(): SurferRegistrationCommand {
  const c = closeoutFixture().config;
  return {
    schemaVersion: '1.0.0',
    commandId: randomUUID(),
    action: 'PUBLISH',
    config: decodeSurferAccountAuthorityConfigV2({
      ...c,
      rootPolicy: {
        ...c.rootPolicy,
        schemaVersion: '1.1.0',
        dailyCallLimit: null,
        surferDailyLimits: null,
      },
    }),
    projectId: 'fixture-project',
    expiresAtMs: Date.now() + 300000,
    expected: null,
  };
}
describe('Explicit operator registration command and drain boundary', () => {
  it('accepts only an explicit uncapped daily root and snapshots caller input', () => {
    const r = registrationCommand(),
      d = decodeSurferRegistrationCommand(r);
    r.projectId = 'mutated';
    expect(d.projectId).toBe('fixture-project');
    expect(d.config.rootPolicy.dailyCallLimit).toBe(null);
  });
  it('rejects extra actor/role/secret fields and forged CAS metadata', () => {
    for (const extra of [
      { actor: 'owner' },
      { runtimeRole: 'postgres' },
      { secret: 'fake' },
      { expected: { registrationId: randomUUID(), digest: 'forged' } },
    ])
      expect(() =>
        decodeSurferRegistrationCommand({ ...registrationCommand(), ...extra }),
      ).toThrow();
  });
  it('rejects missing/null/past-format lifetime and a lifetime beyond the approved root', () => {
    const r = registrationCommand();
    for (const expiresAtMs of [null, 0, -1, 1.5, r.config.rootPolicy.expiresAtMs + 1])
      expect(() => decodeSurferRegistrationCommand({ ...r, expiresAtMs })).toThrow();
  });
  it('requires a new immutable registration ID for replacement and the exact target for revoke', () => {
    const r = registrationCommand(),
      expected = { registrationId: r.config.registrationId, digest: 'sha256:' + 'a'.repeat(64) };
    expect(() => decodeSurferRegistrationCommand({ ...r, expected })).toThrow();
    expect(() =>
      decodeSurferRegistrationCommand({ ...r, action: 'REVOKE', expiresAtMs: null }),
    ).toThrow();
    expect(
      decodeSurferRegistrationCommand({ ...r, action: 'REVOKE', expected, expiresAtMs: null })
        .action,
    ).toBe('REVOKE');
  });
  it('does not call resources or admin for an invalid command', async () => {
    const close = vi.fn(),
      apply = vi.fn();
    await expect(
      registerSurferAccountAfterDrain(
        [{ name: 'app', close }],
        { inspect: vi.fn(), apply },
        { ...registrationCommand(), projectId: '' },
      ),
    ).rejects.toThrow();
    expect(close).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });
  it('waits for every owned resource before invoking the administrative port', async () => {
    const events: string[] = [];
    await registerSurferAccountAfterDrain(
      [
        {
          name: 'app',
          close: async () => {
            await Promise.resolve();
            events.push('drained');
          },
        },
      ],
      {
        inspect: vi.fn(),
        apply: async () => {
          events.push('apply');
          return { receipt: {} as never, replayed: false, current: true };
        },
      },
      registrationCommand(),
    );
    expect(events).toEqual(['drained', 'apply']);
  });
  it('does not change account registration when any drain rejects', async () => {
    const apply = vi.fn();
    await expect(
      registerSurferAccountAfterDrain(
        [
          {
            name: 'app',
            close: async () => {
              throw Error('expected');
            },
          },
        ],
        { inspect: vi.fn(), apply },
        registrationCommand(),
      ),
    ).rejects.toThrow('did not drain');
    expect(apply).not.toHaveBeenCalled();
  });
  it('rejects duplicate resource ownership before starting any drain', async () => {
    const close = vi.fn(),
      apply = vi.fn();
    await expect(
      registerSurferAccountAfterDrain(
        [
          { name: 'app', close },
          { name: 'app', close },
        ],
        { inspect: vi.fn(), apply },
        registrationCommand(),
      ),
    ).rejects.toThrow();
    expect(close).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });
});
