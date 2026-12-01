import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { describe, it, expect, vi } from 'vitest';
import {
  decodeSurferAccountBootstrap,
  type SurferAccountBootstrapCommand,
} from '../../packages/contracts/src/surfer-account-bootstrap.js';
import { decodeSurferAccountAuthorityConfigV2 } from '../../packages/contracts/src/surfer-account-authority-v2.js';
import { PostgresSurferAccountBootstrap } from '../../adapters/surfer-account-authority-postgres/src/index.js';
import { bootstrapSurferAccountAfterDrain } from '../../modules/surfer-execution/src/runtime-controls.js';
import { closeoutFixture } from '../helpers/surfer-runtime-controls.js';
function command(): SurferAccountBootstrapCommand {
  const c = closeoutFixture().config;
  return {
    schemaVersion: '1.0.0',
    commandId: randomUUID(),
    action: 'INITIALIZE',
    config: decodeSurferAccountAuthorityConfigV2({
      ...c,
      rootPolicy: {
        ...c.rootPolicy,
        schemaVersion: '1.1.0',
        dailyCallLimit: null,
        surferDailyLimits: null,
      },
    }),
    createStore: true,
    expected: 'ABSENT',
    legacyAuthorityIds: [],
  };
}
describe('Explicit first-account preparation and activation contract', () => {
  it('requires null daily limits and snapshots the approved input', () => {
    const c = command(),
      r = decodeSurferAccountBootstrap(c);
    c.legacyAuthorityIds.push(randomUUID());
    expect(r.legacyAuthorityIds).toEqual([]);
    expect(r.config.rootPolicy.dailyCallLimit).toBe(null);
    expect(() =>
      decodeSurferAccountBootstrap({ ...c, config: closeoutFixture().config }),
    ).toThrow();
  });
  it('requires distinct initialization and pinned activation commands', () => {
    const c = command();
    expect(() => decodeSurferAccountBootstrap({ ...c, action: 'ACTIVATE' })).toThrow();
    expect(
      decodeSurferAccountBootstrap({
        ...c,
        action: 'ACTIVATE',
        createStore: false,
        expected: 'sha256:' + 'a'.repeat(64),
      }).action,
    ).toBe('ACTIVATE');
    expect(() =>
      decodeSurferAccountBootstrap({ ...c, expected: 'sha256:' + 'a'.repeat(64) }),
    ).toThrow();
  });
  it('rejects secret/actor/enable flags and duplicated or oversized legacy scopes', () => {
    for (const x of [
      { secret: 'fake' },
      { actor: 'owner' },
      { enabled: true },
      { legacyAuthorityIds: Array(65).fill(randomUUID()) },
      { legacyAuthorityIds: ['invalid'] },
    ])
      expect(() => decodeSurferAccountBootstrap({ ...command(), ...x })).toThrow();
  });
  it('rejects workload aliases and target overrides before opening a connection', () => {
    const connect = vi.fn(),
      pool = { connect } as unknown as Pool;
    expect(
      () =>
        new PostgresSurferAccountBootstrap(pool, {
          workloadDatabaseUrl: 'postgresql://u@localhost/same',
          authorityDatabaseUrl: 'postgresql://v@127.0.0.1:5432/same',
        }),
    ).toThrow('Workload');
    expect(
      () =>
        new PostgresSurferAccountBootstrap(pool, {
          workloadDatabaseUrl: 'postgresql://u@localhost/work',
          authorityDatabaseUrl: 'postgresql://v@localhost/account?dbname=work',
        }),
    ).toThrow('Ambiguous');
    expect(connect).not.toHaveBeenCalled();
  });
  it('constructs the explicit operator capability without DB or credential I/O', () => {
    const connect = vi.fn();
    new PostgresSurferAccountBootstrap({ connect } as unknown as Pool, {
      workloadDatabaseUrl: 'postgresql://u@localhost/work',
      authorityDatabaseUrl: 'postgresql://u@localhost/account',
    });
    expect(connect).not.toHaveBeenCalled();
  });
  it('drains owned resources before applying a decoded admin command', async () => {
    const events: string[] = [];
    await bootstrapSurferAccountAfterDrain(
      [
        {
          name: 'app',
          close: async () => {
            events.push('drain');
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
      command(),
    );
    expect(events).toEqual(['drain', 'apply']);
  });
  it('does not apply any command when validation or drain fails', async () => {
    const apply = vi.fn(),
      port = { inspect: vi.fn(), apply };
    await expect(
      bootstrapSurferAccountAfterDrain(
        [
          {
            name: 'app',
            close: async () => {
              throw Error('expected');
            },
          },
        ],
        port,
        command(),
      ),
    ).rejects.toThrow('did not drain');
    await expect(
      bootstrapSurferAccountAfterDrain([], port, { ...command(), expected: 'bad' }),
    ).rejects.toThrow();
    expect(apply).not.toHaveBeenCalled();
  });
});
