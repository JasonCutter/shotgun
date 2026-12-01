import { randomUUID } from 'node:crypto';
import { describe, it, expect, vi } from 'vitest';
import { closeoutFixture } from '../helpers/surfer-runtime-controls.js';
import {
  decodeSurferRootRenewal,
  type SurferRootRenewalCommand,
} from '../../packages/contracts/src/surfer-root-renewal.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { renewSurferRootAfterDrain } from '../../modules/surfer-execution/src/runtime-controls.js';
import { decodeSurferAdminRequest } from '../../scripts/surfer-account-admin.js';
import { projectSurferConsoleReview } from '../../scripts/surfer-account-console.js';
function command(): SurferRootRenewalCommand {
  const c = closeoutFixture().config;
  return {
    schemaVersion: '1.0.0',
    commandId: randomUUID(),
    action: 'RENEW',
    config: {
      ...c,
      rootPolicy: {
        ...c.rootPolicy,
        schemaVersion: '1.1.0',
        dailyCallLimit: null,
        surferDailyLimits: null,
      },
    },
    expectedDigest: surferDigest('state'),
    expiresAtMs: c.rootPolicy.expiresAtMs + 60000,
    retained: [
      {
        receiptId: randomUUID(),
        grantDigest: surferDigest('grant'),
        evidenceDigest: surferDigest('reviewed retained uncertainty'),
        disposition: 'KEEP_UNKNOWN_RESERVED',
      },
    ],
  };
}
describe('Explicit used-root renewal command', () => {
  it('pins exact null daily policy and explicit retained unknowns without changing input', () => {
    const c = command();
    expect(decodeSurferRootRenewal(c)).toEqual(c);
    expect(
      decodeSurferAdminRequest({ schemaVersion: '1.0.0', kind: 'ROOT_RENEWAL', command: c }).kind,
    ).toBe('ROOT_RENEWAL');
  });
  it.each([
    'extra',
    'finite',
    'shorter',
    'duplicate',
    'refund',
    'evidence',
    'state',
    'action',
  ] as const)('rejects invalid %s', (kind) => {
    const c = command();
    let input: unknown = c;
    if (kind === 'extra') input = { ...c, enabled: true };
    if (kind === 'finite') c.config = closeoutFixture().config;
    if (kind === 'shorter') c.expiresAtMs = c.config.rootPolicy.expiresAtMs;
    if (kind === 'duplicate') c.retained.push(c.retained[0]!);
    if (kind === 'refund') Object.assign(c.retained[0]!, { disposition: 'RELEASE' });
    if (kind === 'evidence') c.retained[0]!.evidenceDigest = '';
    if (kind === 'state') c.expectedDigest = 'forged';
    if (kind === 'action') Object.assign(c, { action: 'RESET' });
    expect(() => decodeSurferRootRenewal(input)).toThrow();
  });
  it('canonicalizes the reviewed retained set while preserving source order', () => {
    const c = command();
    c.retained.push({ ...c.retained[0]!, receiptId: randomUUID() });
    const before = structuredClone(c);
    expect(surferDigest(decodeSurferRootRenewal(c))).toBe(
      surferDigest(decodeSurferRootRenewal({ ...c, retained: [...c.retained].reverse() })),
    );
    expect(c).toEqual(before);
  });
  it('does not administer when any owned resource fails to drain', async () => {
    const apply = vi.fn();
    await expect(
      renewSurferRootAfterDrain(
        [
          {
            name: 'worker',
            close: async () => {
              throw Error('drain');
            },
          },
        ],
        { apply, inspect: vi.fn() },
        command(),
      ),
    ).rejects.toThrow();
    expect(apply).not.toHaveBeenCalled();
  });
  it('keeps root renewal out of the existing administrator web console', () => {
    expect(() =>
      projectSurferConsoleReview({
        schemaVersion: '1.0.0',
        mode: 'REVIEW',
        kind: 'ROOT_RENEWAL',
        action: 'RENEW',
        commandId: randomUUID(),
        requestDigest: surferDigest('r'),
        rootId: randomUUID(),
        rootExpiresAtMs: 1,
        dailyCallLimit: null,
        proposal: { expiresAtMs: 2, retained: [] },
        currentState: {
          digest: surferDigest('s'),
          enabled: false,
          expiresAtMs: 1,
          pending: [],
          blocked: false,
          migrationReady: true,
        },
        applied: false,
      }),
    ).toThrow('Review required');
  });
});
