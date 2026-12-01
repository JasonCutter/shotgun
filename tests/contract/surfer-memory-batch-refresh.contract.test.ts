import { describe, it, expect } from 'vitest';
import { SurferDirectiveMemoryBatchRefreshService } from '../../modules/surfer-core/src/memory-batch-refresh.js';
import { SurferDirectiveScenarioEvaluator } from '../../adapters/surfer-memory-query/src/index.js';
import { memoryFixture } from '../helpers/surfer-memory-fixture.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { SurferDocumentMemoryBatchRefreshAdapter } from '../../adapters/surfer-document-memory/src/batch-refresh.js';
function intent() {
  const f = memoryFixture();
  return {
    schemaVersion: '1.0.0',
    contract: 'surfer.memory-batch-refresh.v1',
    operationId: 'batch-contract',
    expectedActiveSnapshotId: 'active',
    targets: ['a', 'b'].map((id) => ({
      replaces: { artifactId: id, revision: 1, digest: surferDigest(id) },
      basis: f.basis,
      selections: [f.selection],
    })),
  };
}
describe('Bounded closed batch intent before Source metadata or provider work', () => {
  it('rejects replacement extraction task IDs before metadata or another provider send', async () => {
    let opened = 0;
    const f = memoryFixture();
    const owner = new SurferDirectiveMemoryBatchRefreshService(
      {
        withBatchRefreshSession: async () => {
          opened++;
          throw Error('must not open');
        },
      },
      new SurferDirectiveScenarioEvaluator(),
    );
    const adapter = new SurferDocumentMemoryBatchRefreshAdapter(
      owner,
      f.p.source,
      f.p.ledger,
      f.p.gateway,
      f.p.profile,
    );
    await expect(
      adapter.refresh('actor', {
        operationId: 'batch-contract',
        expectedActiveSnapshotId: 'active',
        targets: intent().targets.map((t, index) => ({
          replaces: t.replaces,
          task: {
            ...f.p.task,
            operationId: 'new-extraction-' + index,
            basis: t.basis,
            selections: t.selections,
          },
        })),
      }),
    ).rejects.toThrow('task IDs');
    expect(opened).toBe(0);
    expect(f.p.control.sends).toBe(0);
  });
  const cases: [string, (r: ReturnType<typeof intent>) => unknown][] = [
    ['client authority injection', (r) => ({ ...r, authority: 'owner' })],
    ['unknown contract', (r) => ({ ...r, contract: 'surfer.memory-batch-refresh.v999' })],
    ['empty snapshot', (r) => ({ ...r, expectedActiveSnapshotId: '' })],
    ['oversized operation ID', (r) => ({ ...r, operationId: 'x'.repeat(81) })],
    ['one target', (r) => ({ ...r, targets: r.targets.slice(0, 1) })],
    [
      'nine targets',
      (r) => ({
        ...r,
        targets: Array.from({ length: 9 }, (_, i) => ({
          ...r.targets[0],
          replaces: { ...r.targets[0]!.replaces, artifactId: String(i) },
        })),
      }),
    ],
    ['duplicate memory ID', (r) => ({ ...r, targets: [r.targets[0], r.targets[0]] })],
    [
      'packet in metadata preview',
      (r) => ({ ...r, targets: r.targets.map((t) => ({ ...t, packet: {} })) }),
    ],
    [
      'forged target digest',
      (r) => ({
        ...r,
        targets: r.targets.map((t) => ({ ...t, replaces: { ...t.replaces, digest: 'forged' } })),
      }),
    ],
    [
      'another Source selector',
      (r) => ({
        ...r,
        targets: r.targets.map((t) => ({
          ...t,
          selections: [{ ...t.selections[0], sourceId: 'another' }],
        })),
      }),
    ],
  ];
  for (const [label, change] of cases)
    it('rejects ' + label + ' before opening a session', () => {
      let opened = 0;
      const owner = new SurferDirectiveMemoryBatchRefreshService(
        {
          withBatchRefreshSession: async () => {
            opened++;
            throw Error('must not open');
          },
        },
        new SurferDirectiveScenarioEvaluator(),
      );
      expect(() => owner.inspect('actor', change(intent()))).toThrow();
      expect(opened).toBe(0);
    });
});
