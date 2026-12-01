import { describe, expect, it } from 'vitest';
import { emptySurferKnowledgeState } from '../../packages/contracts/src/surfer-knowledge.js';
import { emptySurferBindingStateV2 } from '../../packages/contracts/src/surfer-source-binding-v2.js';
import {
  assertHistoryLimit,
  assertHistoryRecord,
  projectSurferHistory,
} from '../../packages/contracts/src/surfer-history.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';

describe('Surfer historical archive projection contract', () => {
  it('preserves empty root metadata and original checksums without a CURRENT claim', () => {
    const k = emptySurferKnowledgeState('s'),
      b = emptySurferBindingStateV2('s');
    const { manifest, records } = projectSurferHistory(k, b);
    expect(records).toEqual([]);
    expect(manifest.counts).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    expect(manifest.pins.knowledge.digest).toBe(surferDigest(k));
    expect(manifest.purpose).toBe('HISTORICAL_ONLY');
    expect({
      ...manifest.knowledge,
      inputs: [],
      artifacts: [],
      epochs: [],
      snapshots: [],
      commands: [],
    }).toEqual(k);
  });
  it('rejects a mixed space and unsupported legacy schema', () => {
    const k = emptySurferKnowledgeState('s'),
      b = emptySurferBindingStateV2('x');
    expect(() => projectSurferHistory(k, b)).toThrow(/identity/);
    expect(() =>
      projectSurferHistory({ ...k, schemaVersion: '2.0.0' } as never, { ...b, spaceId: 's' }),
    ).toThrow(/schema/);
  });
  it('retains record order/identity and rejects duplicate archive identities', () => {
    const k = emptySurferKnowledgeState('s'),
      b = emptySurferBindingStateV2('s');
    k.epochs.push(
      { domain: 'b', predicate: 'p', epoch: 2 },
      { domain: 'a', predicate: 'p', epoch: 1 },
    );
    const result = projectSurferHistory(k, b);
    expect(result.records.map((r) => r.value)).toEqual(k.epochs);
    expect(result.records[0]!.key).toBe(surferDigest(['b', 'p']));
    k.epochs.push(k.epochs[0]!);
    expect(() => projectSurferHistory(k, b)).toThrow(/duplicate/);
  });
  it('detects changed record bytes and applies per-record JSON guards', () => {
    const k = emptySurferKnowledgeState('s');
    k.epochs.push({ domain: 'd', predicate: 'p', epoch: 1 });
    const r = projectSurferHistory(k, emptySurferBindingStateV2('s')).records[0]!;
    expect(() => assertHistoryRecord(r)).not.toThrow();
    expect(() => assertHistoryRecord({ ...r, value: { epoch: 2 } })).toThrow(/digest/);
    expect(() => assertHistoryRecord({ ...r, value: { blob: 'x'.repeat(2_000_001) } })).toThrow();
  });
  it('retains strict page/batch limits instead of increasing the aggregate guard', () => {
    for (const n of [0, -1, 17, NaN, 1.5, Number.MAX_SAFE_INTEGER])
      expect(() => assertHistoryLimit(n)).toThrow();
    for (const n of [1, 8, 16]) expect(() => assertHistoryLimit(n)).not.toThrow();
  });
});
