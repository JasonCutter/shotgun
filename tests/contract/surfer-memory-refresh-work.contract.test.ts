import { describe, it, expect } from 'vitest';
import { ShotgunSurferMemoryRefreshWork } from '../../adapters/surfer-shotgun-bridge/src/memory-refresh-work.js';
import { SurferDirectiveScenarioEvaluator } from '../../adapters/surfer-memory-query/src/index.js';
import { uniqueRefreshIdentity } from '../../modules/surfer-core/src/refresh-identity.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
const memory = { artifactId: 'memory', revision: 1, digest: surferDigest('memory') };
describe('Immutable refresh recipe/work boundary', () => {
  const cases: [string, (owner: ShotgunSurferMemoryRefreshWork) => unknown][] = [
    ['injected registration authority', (o) => o.register('actor', { memory, authority: 'owner' })],
    [
      'forged registration ref',
      (o) => o.register('actor', { memory: { ...memory, digest: 'forged' } }),
    ],
    [
      'caller task injection',
      (o) =>
        o.prepare('actor', {
          job: memory,
          runId: 'run',
          profileDigest: surferDigest('profile'),
          targets: [],
        }),
    ],
    [
      'unbound profile digest',
      (o) => o.prepare('actor', { job: memory, runId: 'run', profileDigest: 'forged' }),
    ],
    [
      'empty execution run',
      (o) => o.prepare('actor', { job: memory, runId: '', profileDigest: surferDigest('profile') }),
    ],
    [
      'unsafe run prefix',
      (o) =>
        o.prepare('actor', { job: memory, runId: 'run_%', profileDigest: surferDigest('profile') }),
    ],
    [
      'completion authority injection',
      (o) => o.complete('actor', { prepared: memory, frames: [{}], authority: 'owner' }),
    ],
    ['empty completion', (o) => o.complete('actor', { prepared: memory, frames: [] })],
    ['forged read ref', (o) => o.read('actor', { ...memory, digest: 'forged' })],
  ];
  for (const [label, call] of cases)
    it('rejects ' + label + ' before opening a Source transaction', () => {
      let opened = 0;
      const owner = new ShotgunSurferMemoryRefreshWork(
        {
          withSnapshotV2: async () => {
            opened++;
            throw Error('must not open');
          },
        },
        new SurferDirectiveScenarioEvaluator(),
      );
      expect(() => call(owner)).toThrow();
      expect(opened).toBe(0);
    });
  const identity = { subject: 'V28', operation: '공급을 차단' };
  it('recognizes a unique identifier/action with Unicode prefixes and Korean suffixes', () =>
    expect(uniqueRefreshIdentity('😀 V28은 공급을 차단해야 한다.', identity)).toBe(true));
  it('rejects an identifier prefix in another identifier', () =>
    expect(uniqueRefreshIdentity('V280은 공급을 차단해야 한다.', identity)).toBe(false));
  it('rejects duplicate subjects', () =>
    expect(uniqueRefreshIdentity('V28과 V28은 공급을 차단해야 한다.', identity)).toBe(false));
  it('rejects duplicate actions', () =>
    expect(uniqueRefreshIdentity('V28은 공급을 차단하고 공급을 차단한다.', identity)).toBe(false));
  it('rejects a missing action', () =>
    expect(uniqueRefreshIdentity('V28은 경고를 표시한다.', identity)).toBe(false));
  it('rejects an empty identity', () =>
    expect(uniqueRefreshIdentity('text', { subject: '', operation: '' })).toBe(false));
});
