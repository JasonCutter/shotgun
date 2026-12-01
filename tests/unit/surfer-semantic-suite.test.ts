import { describe, it, expect } from 'vitest';
import { createSurferSemanticSuite } from '../../adapters/surfer-reference-corpus/src/semantic.js';
import { cognitiveFixture } from '../helpers/surfer-cognitive-fixture.js';

describe('Surfer authored semantic fixture protocol', () => {
  it('seals 24 distinct families across six categories with reproducible source/oracle digests', () => {
    const a = createSurferSemanticSuite(),
      b = createSurferSemanticSuite();
    expect(a.manifest).toEqual(b.manifest);
    expect(a.manifest.count).toBe(24);
    expect(new Set(a.manifest.records.map((r) => r.family)).size).toBe(24);
    for (const category of a.manifest.categories)
      expect(a.manifest.records.filter((r) => r.category === category)).toHaveLength(4);
  });
  it('never gives the learner expected fields, forbidden inferences or oracle answers', () => {
    const suite = createSurferSemanticSuite(),
      input = suite.input('S01');
    expect(Object.keys(input).sort()).toEqual(['caseId', 'category', 'text', 'textDigest']);
    expect(JSON.stringify(input)).not.toContain('NORMATIVE');
    input.text = 'changed';
    expect(suite.input('S01').text).not.toBe('changed');
  });
  it('keeps no executions N/A with all cases NOT_RUN, never perfect accuracy', () => {
    const r = createSurferSemanticSuite().evaluate([]);
    expect(r.matchRate).toBeNull();
    expect(r.executedCases).toBe(0);
    expect(r.notRunCases).toBe(24);
    expect(r.complete).toBe(false);
    expect(r.fieldsChecked).toBe(0);
  });
  it('rejects duplicate/foreign rows and malformed frames without changing the denominator', () => {
    const s = createSurferSemanticSuite();
    expect(() =>
      s.evaluate([
        { caseId: 'S01', frame: {} },
        { caseId: 'S01', frame: {} },
      ]),
    ).toThrow('Duplicate');
    expect(() => s.evaluate([{ caseId: 'foreign', frame: {} }])).toThrow('foreign');
    const r = s.evaluate([{ caseId: 'S01', frame: {} }]);
    expect(r.executedCases).toBe(1);
    expect(r.scores[0]!.status).toBe('INVALID_OUTPUT');
    expect(r.fieldsChecked).toBe(4);
    expect(r.matchedCases).toBe(0);
  });
  it('counts explicit wrong unit inference and an unsupported abstention as failures', () => {
    const s = createSurferSemanticSuite(),
      f = cognitiveFixture();
    f.frame.fields = f.frame.fields.map((field) =>
      field.name === 'VALUE'
        ? { name: 'VALUE', state: 'RESOLVED', value: 12, anchorRefs: f.frame.anchorRefs }
        : field.name === 'UNIT'
          ? { name: 'UNIT', state: 'RESOLVED', value: 'kg', anchorRefs: f.frame.anchorRefs }
          : field,
    );
    const r = s.evaluate([{ caseId: 'S15', frame: f.frame }]);
    expect(r.forbiddenInferences).toBe(1);
    expect(r.scores.find((x) => x.caseId === 'S15')!.status).toBe('MISMATCHED');
    expect(r.matchedCases).toBe(0);
  });
  it('matches only authored scoped fields and preserves unresolved alternatives without model-as-judge', () => {
    const s = createSurferSemanticSuite(),
      f = cognitiveFixture(),
      refs = f.frame.anchorRefs;
    f.frame.fields = [
      { name: 'VALUE', state: 'RESOLVED', value: 12, anchorRefs: refs },
      { name: 'UNIT', state: 'MISSING', reason: 'not stated', anchorRefs: [] },
    ];
    const r = s.evaluate([{ caseId: 'S15', frame: f.frame }]);
    expect(r.matchedCases).toBe(1);
    expect(r.fieldsChecked).toBe(2);
    expect(r.complete).toBe(false);
    expect(r.scope).toContain('NOT_SEMANTIC_CERTIFICATION');
  });
});
