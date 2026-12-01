import { describe, it, expect } from 'vitest';
import { memoryFixture, memoryData } from '../helpers/surfer-memory-fixture.js';
import { evaluateDirectiveQuestion } from '../../adapters/surfer-memory-query/src/index.js';
import { decodeSurferMemoryQuestion } from '../../packages/contracts/src/surfer-directive-memory.js';
describe('Remembered interpretation scenario semantics, not learned-rule validation', () => {
  const bool = (predicateId: string, value: boolean) => ({
    predicateId,
    value: { type: 'BOOLEAN' as const, value },
  });
  const num = (predicateId: string, decimal: string, unit: string | null) => ({
    predicateId,
    value: { type: 'NUMBER' as const, decimal, unit },
  });
  for (const item of memoryData.cases)
    it(item.id + ' recalls a grounded proposed interpretation without applying it', () => {
      const f = memoryFixture(item);
      expect(f.packet).not.toBeNull();
      expect(evaluateDirectiveQuestion(f.packet, { ...f.question, kind: 'RECALL' }).outcome).toBe(
        'RECALLED_INTERPRETATION',
      );
    });
  it('distinguishes a requirement to stop from a prohibition against stopping', () => {
    const a = memoryFixture(),
      b = memoryFixture(memoryData.cases[1]!);
    expect(
      evaluateDirectiveQuestion(a.packet, {
        ...a.question,
        observations: [num('measure1', '39', '°C')],
      }).outcome,
    ).toBe('REQUIRED');
    expect(
      evaluateDirectiveQuestion(b.packet, {
        ...b.question,
        observations: [bool('condition1', false)],
      }).outcome,
    ).toBe('PROHIBITED');
  });
  it('does not turn a false antecedent into permission to perform the action', () => {
    const f = memoryFixture();
    expect(
      evaluateDirectiveQuestion(f.packet, {
        ...f.question,
        observations: [num('measure1', '37', '°C')],
      }).outcome,
    ).toBe('NOT_TRIGGERED');
  });
  it('returns the missing source-bound premise for inquiry', () => {
    const f = memoryFixture(),
      r = evaluateDirectiveQuestion(f.packet, f.question);
    expect(r.outcome).toBe('UNKNOWN');
    expect(r.needed).toEqual([
      { predicateId: 'measure1', quote: '온도가 38 °C 이상이면', reason: 'MISSING_OBSERVATION' },
    ]);
  });
  it('separates exception activation from exemption effect and missing exception knowledge', () => {
    const f = memoryFixture(memoryData.cases[2]!);
    expect(
      evaluateDirectiveQuestion(f.packet, {
        ...f.question,
        observations: [bool('condition1', true), bool('exception1', true)],
      }).outcome,
    ).toBe('EXEMPT');
    expect(
      evaluateDirectiveQuestion(f.packet, {
        ...f.question,
        observations: [bool('condition1', true), bool('exception1', false)],
      }).outcome,
    ).toBe('REQUIRED');
    expect(
      evaluateDirectiveQuestion(f.packet, {
        ...f.question,
        observations: [bool('condition1', true)],
      }).outcome,
    ).toBe('UNKNOWN');
    expect(
      evaluateDirectiveQuestion(f.packet, {
        ...f.question,
        observations: [bool('condition1', false)],
      }).outcome,
    ).toBe('NOT_TRIGGERED');
  });
  it('uses three-valued OR without demanding an irrelevant second observation', () => {
    const f = memoryFixture(memoryData.cases[4]!);
    const r = evaluateDirectiveQuestion(f.packet, {
      ...f.question,
      observations: [bool('condition1', true)],
    });
    expect(r.outcome).toBe('PROHIBITED');
    expect(r.needed).toEqual([]);
  });
  it('uses AND with an explicitly false underlying state', () => {
    const f = memoryFixture(memoryData.cases[7]!);
    expect(
      evaluateDirectiveQuestion(f.packet, {
        ...f.question,
        observations: [bool('condition1', true), bool('condition2', false)],
      }).outcome,
    ).toBe('REQUIRED');
    expect(
      evaluateDirectiveQuestion(f.packet, {
        ...f.question,
        observations: [bool('condition1', true), bool('condition2', true)],
      }).outcome,
    ).toBe('NOT_TRIGGERED');
  });
  it('checks inclusive dates and does not invent a date', () => {
    const f = memoryFixture(memoryData.cases[6]!);
    expect(evaluateDirectiveQuestion(f.packet, f.question).reasons).toContain('DATE_REQUIRED');
    for (const date of ['2034-06-11', '2034-06-15'])
      expect(evaluateDirectiveQuestion(f.packet, { ...f.question, atDate: date }).outcome).toBe(
        'REQUIRED',
      );
    expect(
      evaluateDirectiveQuestion(f.packet, { ...f.question, atDate: '2034-06-16' }).outcome,
    ).toBe('OUTSIDE_TIME_SCOPE');
  });
  it('compares values beyond binary floating point without rounding', () => {
    const old = memoryData.cases[0]!,
      item = {
        ...old,
        text: old.text.replace('38 °C', '9007199254740993.0001 °C'),
        condition: [
          {
            quote: '온도가 9007199254740993.0001 °C 이상이면',
            number: '9007199254740993.0001 °C',
            comparison: 'gte' as const,
          },
        ],
      },
      f = memoryFixture(item);
    expect(
      evaluateDirectiveQuestion(f.packet, {
        ...f.question,
        observations: [num('measure1', '9007199254740993.0000', '°C')],
      }).outcome,
    ).toBe('NOT_TRIGGERED');
    expect(
      evaluateDirectiveQuestion(f.packet, {
        ...f.question,
        observations: [num('measure1', '9007199254740993.0002', '°C')],
      }).outcome,
    ).toBe('REQUIRED');
  });
  it('reuses exact unit conversion and rejects incompatible dimensions', () => {
    const old = memoryData.cases[0]!,
      f = memoryFixture({
        ...old,
        text: old.text.replace('온도가 38 °C', '질량이 3000 g'),
        condition: [{ quote: '질량이 3000 g 이상이면', number: '3000 g', comparison: 'gte' }],
      });
    expect(
      evaluateDirectiveQuestion(f.packet, {
        ...f.question,
        observations: [num('measure1', '3', 'kg')],
      }).outcome,
    ).toBe('REQUIRED');
    const bad = evaluateDirectiveQuestion(f.packet, {
      ...f.question,
      observations: [num('measure1', '3', 'm')],
    });
    expect(bad.outcome).toBe('UNKNOWN');
    expect(bad.needed[0]?.reason).toBe('DIMENSION_MISMATCH');
  });
  it('does not use the conclusion or an invented role as an observation', () => {
    const f = memoryFixture();
    for (const name of ['action', 'invented'])
      expect(() =>
        evaluateDirectiveQuestion(f.packet, { ...f.question, observations: [bool(name, true)] }),
      ).toThrow();
  });
  it('does not use ONLY_IF as a sufficient premise', () => {
    const f = memoryFixture();
    if (f.packet.clauses.proposal.interpretation.state === 'RESOLVED')
      f.packet.clauses.proposal.interpretation.structure.assertion.direction = 'ONLY_IF';
    expect(
      evaluateDirectiveQuestion(f.packet, {
        ...f.question,
        observations: [num('measure1', '39', '°C')],
      }).outcome,
    ).toBe('UNKNOWN');
  });
  it('keeps authority flags, extra fields and invalid decimal wire formats out', () => {
    const f = memoryFixture();
    expect(decodeSurferMemoryQuestion(f.question)).toEqual(f.question);
    expect(() => decodeSurferMemoryQuestion({ ...f.question, verified: true })).toThrow();
    expect(() =>
      decodeSurferMemoryQuestion({ ...f.question, observations: [num('measure1', '1e10', '°C')] }),
    ).toThrow();
    expect(() => decodeSurferMemoryQuestion({ ...f.question, atDate: 123 })).toThrow();
  });
});
