import { describe, it, expect } from 'vitest';
import { SurferDirectiveMemoryRefreshService } from '../../modules/surfer-core/src/memory-refresh.js';
import { SurferDirectiveScenarioEvaluator } from '../../adapters/surfer-memory-query/src/index.js';
import { memoryFixture } from '../helpers/surfer-memory-fixture.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
function intent() {
  const f = memoryFixture();
  return {
    schemaVersion: '1.0.0',
    contract: 'surfer.memory-refresh.v1',
    operationId: 'refresh-contract',
    expectedActiveSnapshotId: 'active',
    replaces: { artifactId: 'memory', revision: 1, digest: surferDigest('memory') },
    basis: f.basis,
    selections: [f.selection],
  };
}
describe('Refresh command boundary before historical metadata or model dispatch', () => {
  const cases: [string, (r: ReturnType<typeof intent>) => unknown][] = [
    ['client authority injection', (r) => ({ ...r, authority: 'owner' })],
    ['packet submitted to metadata preview', (r) => ({ ...r, packet: {} })],
    ['unknown contract revision', (r) => ({ ...r, contract: 'surfer.memory-refresh.v999' })],
    ['empty expected snapshot', (r) => ({ ...r, expectedActiveSnapshotId: '' })],
    ['invalid target digest', (r) => ({ ...r, replaces: { ...r.replaces, digest: 'forged' } })],
    [
      'another Source selector',
      (r) => ({ ...r, selections: [{ ...r.selections[0]!, sourceId: 'another-source' }] }),
    ],
  ];
  for (const [label, change] of cases)
    it('rejects ' + label + ' before opening the Source session', async () => {
      let opened = 0;
      const service = new SurferDirectiveMemoryRefreshService(
        {
          withRefreshSession: async () => {
            opened++;
            throw Error('must not open');
          },
        },
        new SurferDirectiveScenarioEvaluator(),
      );
      expect(() => service.inspect('actor', change(intent()))).toThrow();
      expect(opened).toBe(0);
    });
});
