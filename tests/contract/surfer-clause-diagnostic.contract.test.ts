import { describe, it, expect } from 'vitest';
import { clauseFixture, clauseData } from '../helpers/surfer-clause-fixture.js';
import { SurferClauseEvidenceComparator } from '../../adapters/surfer-structure-comparison/src/clause.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
describe('Source-clause evidence diagnostic Port, never a meaning scorer', () => {
  it('does not convert an empty unresolved denominator into a successful match', () => {
    const f = clauseFixture(clauseData.cases[11]!);
    const r = new SurferClauseEvidenceComparator().compare(
      f.suite.reference('H12'),
      f.decode()!,
      f.view,
    );
    expect(r.status).toBe('UNRESOLVED');
    expect(r.relations).toEqual([]);
    expect(r.semanticEquivalence).toBeNull();
  });

  const port = new SurferClauseEvidenceComparator();
  it('aligns authored/owner predicate IDs by role and Source subject without truth authority', () => {
    const f = clauseFixture(),
      a = f.suite.reference('H01'),
      b = f.decode()!,
      r = port.compare(a, b, f.view);
    expect(r.relations.every((x) => x.relation === 'EXACT_SPAN')).toBe(true);
    expect(r.leftDigest).toBe(surferDigest(a));
    expect(r.rightDigest).toBe(surferDigest(b));
    expect(r.semanticEquivalence).toBeNull();
  });
  it('reports a larger verbatim context separately from changing the strict score', () => {
    const f = clauseFixture(clauseData.cases[3]!),
      w = structuredClone(f.wire);
    if (w.interpretation.state === 'RESOLVED')
      w.interpretation.action.quote = '밸브 U94는 닫지 않는다.';
    const b = f.decode(w)!,
      r = port.compare(f.suite.reference('H04'), b, f.view);
    expect(r.relations[0]?.relation).toBe('CONTEXT_EXPANSION');
    expect(
      f.suite.evaluate([{ caseId: 'H04', frame: b }]).cases.find((x) => x.caseId === 'H04')
        ?.matched,
    ).toBe(false);
    expect(r.semanticEquivalence).toBeNull();
  });
  it('labels narrowing without erasing Source negation or declaring equivalence', () => {
    const f = clauseFixture(clauseData.cases[3]!),
      w = structuredClone(f.wire);
    if (w.interpretation.state === 'RESOLVED') w.interpretation.action.quote = '닫지';
    const b = f.decode(w)!,
      r = port.compare(f.suite.reference('H04'), b, f.view);
    expect(r.relations[0]?.relation).toBe('CONTEXT_NARROWING');
    expect(r.semanticEquivalence).toBeNull();
  });
  it('does not use span containment to certify a different Boolean interpretation', () => {
    const f = clauseFixture(),
      b = f.decode()!;
    if (b.proposal.interpretation.state === 'RESOLVED')
      b.proposal.interpretation.structure.predicates[0]!.operand = {
        type: 'BOOLEAN',
        value: false,
      };
    const r = port.compare(f.suite.reference('H01'), b, f.view);
    expect(r.relations[0]?.relation).toBe('EXACT_SPAN');
    expect(r.semanticEquivalence).toBeNull();
  });
  it('rejects fabricated Source spans/parent receipts before producing diagnostics', () => {
    const f = clauseFixture(),
      b = f.decode()!;
    b.bindings[0]!.mention.start++;
    expect(() => port.compare(f.suite.reference('H01'), b, f.view)).toThrow();
  });
});
