import { describe, expect, it } from 'vitest';
import { createSurferReferenceCorpus } from '../../adapters/surfer-reference-corpus/src/index.js';
const scope = { spaceId: 'reference', accessScope: ['owner'], sensitivity: 'private' as const };
const context = { spaceId: 'reference', accessScope: ['owner'], clearance: 'private' as const };

describe('Surfer rule-withheld reference corpus', () => {
  it('constructs 192 deterministic independent event records with the planned splits', () => {
    const a = createSurferReferenceCorpus('surfer-sf00-reference-1', scope);
    const b = createSurferReferenceCorpus('surfer-sf00-reference-1', scope);
    expect(a.manifest).toEqual(b.manifest);
    expect(a.manifest.count).toBe(192);
    expect(a.manifest.partitions.reduce((sum, p) => sum + p.count, 0)).toBe(192);
    expect(
      a.manifest.partitions.filter((p) => p.partition === 'locked').map((p) => p.count),
    ).toEqual([16, 16, 16]);
    const groups: string[] = [];
    for (const family of ['F1', 'F2', 'F3'] as const) {
      groups.push(...a.development.read(context, family).cases.map((c) => c.eventGroup));
      groups.push(...a.counterexamples.read(context, family).cases.map((c) => c.eventGroup));
      for (const p of ['locked', 'future'] as const)
        groups.push(...a.evaluation.read(context, family, p).inputs.map((c) => c.eventGroup));
    }
    expect(new Set(groups).size).toBe(192);
  });
  it('does not expose oracle/partitions through the development capability or query documents', () => {
    const corpus = createSurferReferenceCorpus('another-secret-seed', scope);
    expect(Object.keys(corpus.development)).toEqual(['read']);
    const development = corpus.development.read(context, 'F1');
    expect(Object.keys(development)).toEqual(['cases', 'documents']);
    expect(development.cases).toHaveLength(32);
    const evaluation = corpus.evaluation.read(context, 'F1', 'locked');
    expect(evaluation.inputs).toHaveLength(16);
    expect(evaluation.inputs.every((c) => !Object.hasOwn(c, 'observedOutcome'))).toBe(true);
    expect(
      evaluation.documents.every((d) => d.content.endsWith('관측 결과: 아직 공개되지 않음')),
    ).toBe(true);
    expect(evaluation.expected).toHaveLength(16);
    expect(new Set(evaluation.expected.map((e) => e.outcome)).size).toBe(2);
  });
  it('enforces project/ACL/sensitivity and cannot be mutated by a consumer', () => {
    const corpus = createSurferReferenceCorpus('access-test', scope);
    for (const denied of [
      { ...context, spaceId: 'other' },
      { ...context, accessScope: [] },
      { ...context, clearance: 'public' as const },
    ]) {
      expect(() => corpus.development.read(denied, 'F1')).toThrow();
      expect(() => corpus.evaluation.read(denied, 'F1', 'future')).toThrow();
    }
    const read = corpus.development.read(context, 'F1');
    read.cases.splice(0);
    expect(corpus.development.read(context, 'F1').cases).toHaveLength(32);
    expect(createSurferReferenceCorpus('new-seed', scope).manifest.datasetId).not.toBe(
      corpus.manifest.datasetId,
    );
  });
});
