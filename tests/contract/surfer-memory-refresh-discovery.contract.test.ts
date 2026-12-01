import { describe, it, expect } from 'vitest';
import { SurferMemoryRefreshDiscoveryService } from '../../modules/surfer-core/src/memory-refresh-discovery.js';
describe('Refresh discovery caller cannot supply authority or select hidden changes', () => {
  for (const [label, input] of [
    [
      'authority injection',
      { schemaVersion: '1.0.0', contract: 'surfer.memory-refresh-scan.v1', authority: 'owner' },
    ],
    [
      'caller Source allowlist',
      { schemaVersion: '1.0.0', contract: 'surfer.memory-refresh-scan.v1', sourceIds: ['chosen'] },
    ],
    [
      'caller replacement list',
      { schemaVersion: '1.0.0', contract: 'surfer.memory-refresh-scan.v1', targets: [] },
    ],
    ['unknown schema', { schemaVersion: '9.0.0', contract: 'surfer.memory-refresh-scan.v1' }],
    ['empty request', null],
  ] as const)
    it('rejects ' + label + ' before opening a session', () => {
      let opened = 0;
      const owner = new SurferMemoryRefreshDiscoveryService({
        withDiscoverySession: async () => {
          opened++;
          throw Error('must not open');
        },
      });
      expect(() => owner.scan('actor', input)).toThrow();
      expect(opened).toBe(0);
    });
  it('rejects a forged job ref before opening a session', async () => {
    let opened = 0;
    const owner = new SurferMemoryRefreshDiscoveryService({
      withDiscoverySession: async () => {
        opened++;
        throw Error('must not open');
      },
    });
    await expect(
      owner.load('actor', { artifactId: 'job', revision: 1, digest: 'forged' }),
    ).rejects.toBeDefined();
    expect(opened).toBe(0);
  });
});
