import { describe, it, expect } from 'vitest';
import { surferMemoryQuestionCodecForRevision } from '../../adapters/surfer-memory-language/src/codec-registry.js';
import { memoryFixture } from '../helpers/surfer-memory-fixture.js';
import { surferMemoryLanguageContextDigest } from '../../packages/contracts/src/surfer-memory-language.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
function context() {
  const f = memoryFixture();
  const c = {
    schemaVersion: '1.0.0' as const,
    request: {
      schemaVersion: '1.0.0' as const,
      requestId: 'registry-contract',
      snapshotId: null,
      question: 'J72 온도는 39°C이다. 중단 의무가 적용되나?',
    },
    snapshot: { snapshotId: 'snapshot', digest: surferDigest('snapshot') },
    basis: f.basis,
    selections: [f.selection],
    candidates: [
      {
        candidateId: 'C0',
        memory: { artifactId: 'memory', revision: 1, digest: surferDigest('memory') },
        subject: f.item.entity,
        operation: f.item.operation,
        packet: f.packet,
      },
    ],
  };
  return { ...c, digest: surferMemoryLanguageContextDigest(c) };
}
describe('Exact natural-memory profile to codec registry', () => {
  for (const revision of ['surfer-memory-language-v1', 'surfer-memory-language-role-catalog-v2'])
    it('selects the matching server-owned revision ' + revision, () => {
      expect(surferMemoryQuestionCodecForRevision(context(), revision).revision).toBe(revision);
    });
  for (const revision of ['', 'surfer-memory-language-v3', 'latest'])
    it('refuses an unregistered revision ' + JSON.stringify(revision), () => {
      expect(() => surferMemoryQuestionCodecForRevision(context(), revision)).toThrow(
        'No natural-memory codec',
      );
    });
});
