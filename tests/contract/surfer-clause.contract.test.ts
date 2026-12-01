import { describe, it, expect } from 'vitest';
import { clauseData, clauseFixture } from '../helpers/surfer-clause-fixture.js';
import { cognitiveFixture } from '../helpers/surfer-cognitive-fixture.js';
import { providerFixture } from '../helpers/surfer-provider-contracts.js';
import { SurferProviderExecutor } from '../../modules/surfer-execution/src/provider-executor.js';
import { InMemorySurferExecutionStore } from '../../adapters/surfer-execution-in-memory/src/index.js';
import { groundSurferClauseExtraction } from '../../modules/surfer-core/src/clause.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';

describe('Bounded clause codec common contract, authored fixtures only', () => {
  for (const item of clauseData.cases)
    it(item.id + ' binds clauses and matches the independent authored reference', () => {
      const f = clauseFixture(item),
        out = f.decode();
      expect(out).not.toBeNull();
      expect(
        f.suite.evaluate([{ caseId: item.id, frame: out }]).cases.find((c) => c.caseId === item.id)
          ?.matched,
      ).toBe(true);
      expect(Object.keys(f.suite.input(item.id)).sort()).toEqual(['text', 'textDigest']);
      const g = f.codec.generation(f.view, f.profile);
      expect(g.prompt).not.toMatch(/expectedState|oracle|referenceStructure/);
      expect(g.systemInstruction).not.toMatch(/H0[1-9]/);
    });
  it('derives numeric roles/values/units at the owner instead of asking for attribute names', () => {
    const f = clauseFixture(),
      r = f.decode()!;
    if (r.proposal.interpretation.state !== 'RESOLVED') throw new Error('Contract fixture');
    expect(r.proposal.interpretation.structure.predicates[1]).toMatchObject({
      attribute: 'measure1',
      comparison: 'gte',
      operand: { type: 'NUMBER', decimal: '73', unit: 'C' },
    });
    expect(JSON.stringify(f.wire)).not.toContain('measure1');
    const wire = structuredClone(f.wire);
    Object.assign(wire.interpretation, { attribute: 'measure1' });
    expect(f.decode(wire)).toBeNull();
  });
  it('separates a quantified object domain from subject applicability', () => {
    const f = clauseFixture(clauseData.cases[5]!),
      r = f.decode()!;
    if (
      r.proposal.interpretation.state !== 'RESOLVED' ||
      f.wire.interpretation.state !== 'RESOLVED'
    )
      throw new Error('Contract fixture');
    expect(r.proposal.interpretation.structure.assertion.quantifier?.domain).toBe('M1');
    const wire = structuredClone(f.wire);
    if (wire.interpretation.state === 'RESOLVED') wire.interpretation.subjectScope.push('M1');
    expect(f.decode(wire)).toBeNull();
  });
  it('rejects fake, repeated, overlapping and source-mismatched clauses', () => {
    const f = clauseFixture();
    for (const text of [
      '없는 원문 구절',
      '가열을 중단한다.',
      '온도가 73 C 이상이면 가열을 중단한다',
    ]) {
      const w = structuredClone(f.wire);
      if (w.interpretation.state === 'RESOLVED') w.interpretation.action.quote = text;
      // Exact punctuation is allowed; only missing/overlapping variants are negative.
      if (text.endsWith('한다.') && text.startsWith('가열')) continue;
      expect(f.decode(w)).toBeNull();
    }
    const raw = '기기 Q41은 점검한다. 다른 기록에도 점검한다.';
    const v = cognitiveFixture(raw, raw, null).view;
    const w = structuredClone(f.wire);
    if (w.interpretation.state === 'RESOLVED') {
      w.interpretation.action.quote = '점검한다';
      w.interpretation.conditions = null;
      w.interpretation.direction = 'UNCONDITIONAL';
    }
    expect(f.codec.decode(f.response(w), v, 'contract', f.profile)).toBeNull();
  });
  it('does not downgrade an explicit numeric antecedent to an unconstrained Boolean', () => {
    const f = clauseFixture(),
      w = structuredClone(f.wire);
    if (w.interpretation.state === 'RESOLVED')
      w.interpretation.conditions = {
        join: 'ALL',
        terms: [{ type: 'BOOLEAN', subject: 'M0', quote: '온도가 73 C 이상이면', value: true }],
      };
    expect(f.decode(w)).toBeNull();
  });
  it('rejects action restated as its own condition and forged extra predicates', () => {
    const f = clauseFixture(clauseData.cases[4]!),
      w = structuredClone(f.wire);
    if (w.interpretation.state === 'RESOLVED') {
      w.interpretation.direction = 'IF';
      w.interpretation.conditions = {
        join: 'ALL',
        terms: [
          { type: 'BOOLEAN', subject: 'M0', quote: w.interpretation.action.quote, value: true },
        ],
      };
    }
    expect(f.decode(w)).toBeNull();
  });
  it('rejects alias kind confusion, invented numeric literals and invalid direction/date binding', () => {
    const f = clauseFixture();
    for (const change of [
      (w: typeof f.wire) => {
        if (w.interpretation.state === 'RESOLVED') w.interpretation.action.subject = 'M1';
      },
      (w: typeof f.wire) => {
        if (w.interpretation.state === 'RESOLVED') w.interpretation.direction = 'UNCONDITIONAL';
      },
      (w: typeof f.wire) => {
        if (w.interpretation.state === 'RESOLVED')
          w.interpretation.time = { from: 'M0', to: null, fromInclusive: true, toInclusive: true };
      },
    ]) {
      const w = structuredClone(f.wire);
      change(w);
      expect(f.decode(w)).toBeNull();
    }
  });
  it('detects a different valid Source action rather than treating every verb as generic true', () => {
    const item = {
      ...clauseData.cases[3]!,
      text: '밸브 U94는 열지 않는다. 작업 기록은 닫지 않는다.',
      action: '열지 않는다',
    };
    const f = clauseFixture(item),
      w = structuredClone(f.wire);
    if (w.interpretation.state === 'RESOLVED') w.interpretation.action.quote = '닫지 않는다';
    const r = f.decode(w);
    expect(r).not.toBeNull();
    const original = f.suite.evaluate([{ caseId: item.id, frame: r }]);
    expect(original.cases.find((c) => c.caseId === item.id)?.matched).toBe(false);
  });
  it('rejects forged parent, predicate coverage, Source position and Source currentness', () => {
    const f = clauseFixture(),
      out = f.decode()!;
    for (const change of [
      (b: typeof out) => b.bindings[0]!.mention.start++,
      (b: typeof out) => b.bindings.pop(),
      (b: typeof out) => (b.proposal.parentFrame.digest = surferDigest('forged')),
      (b: typeof out) => (b.bindings[0]!.role = 'CONDITION'),
    ]) {
      const b = structuredClone(out);
      change(b);
      expect(() => groundSurferClauseExtraction(b, f.view)).toThrow();
    }
    const other = cognitiveFixture(
      f.view.anchors[0]!.rawLiteral,
      f.view.anchors[0]!.rawLiteral,
      null,
    );
    expect(() => groundSurferClauseExtraction(out, other.view)).toThrow();
  });
  it('checkpoints valid/invalid clause output and replays without another gateway call', async () => {
    for (const invalid of [false, true]) {
      const f = clauseFixture(),
        p = providerFixture(new InMemorySurferExecutionStore());
      p.profile.promptRevision = f.codec.revision;
      p.response.rawText = invalid ? '{}' : JSON.stringify(f.wire);
      const executor = () =>
          new SurferProviderExecutor(f.source, p.ledger, p.gateway, p.profile, f.codec),
        task = { ...p.task, basis: f.basis, selections: [f.selection] };
      const a = await executor().interpret('allow', task),
        b = await executor().interpret('allow', task);
      expect(a.status).toBe(invalid ? 'INVALID_OUTPUT' : 'CANDIDATE_NOT_SEMANTICALLY_VALIDATED');
      expect(b.replayed).toBe(true);
      expect(p.control.sends).toBe(1);
    }
  });
  it('refuses to send when Source is revoked and does not retry an uncertain gateway result', async () => {
    const f = clauseFixture(),
      p = providerFixture(new InMemorySurferExecutionStore());
    p.profile.promptRevision = f.codec.revision;
    p.control.generateError = true;
    const task = { ...p.task, basis: f.basis, selections: [f.selection] },
      make = () => new SurferProviderExecutor(f.source, p.ledger, p.gateway, p.profile, f.codec);
    expect((await make().interpret('deny', task)).status).toBe('SOURCE_UNAVAILABLE');
    expect(p.control.sends).toBe(0);
    expect((await make().interpret('allow', task)).status).toBe('OUTCOME_UNKNOWN');
    await make().interpret('allow', task);
    expect(p.control.sends).toBe(1);
  });
  it('keeps malformed JSON invalid without repairing brackets or admitting model authority', () => {
    const f = clauseFixture();
    for (const rawText of [
      JSON.stringify(f.wire) + '}',
      JSON.stringify(f.wire).slice(0, -1),
      'null',
    ])
      expect(
        f.codec.decode({ ...f.response(), rawText }, f.view, 'contract', f.profile),
      ).toBeNull();
    expect(f.decode({ ...f.wire, confidence: 1 })).toBeNull();
  });
});
