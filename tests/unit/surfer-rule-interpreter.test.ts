import { describe, expect, it } from 'vitest';
import { evaluateSurferRule } from '../../modules/surfer-learning/src/rule-interpreter.js';
import type { SurferExpression } from '../../packages/contracts/src/surfer-learning.js';
const field = (name: string): SurferExpression => ({ op: 'field', name });
const literal = (value: number | string | boolean, unit?: string): SurferExpression => ({
  op: 'literal',
  value,
  ...(unit ? { unit } : {}),
});

describe('Surfer bounded typed rule kernel', () => {
  it('compares conditions and temporal arithmetic without coercion', () => {
    const expression = {
      op: 'all',
      args: [
        { op: 'gte', left: field('temperature'), right: literal(60, 'Cel') },
        {
          op: 'lte',
          left: { op: 'sub', left: field('end'), right: field('start') },
          right: literal(5, 'h'),
        },
      ],
    };
    expect(
      evaluateSurferRule(expression, {
        temperature: { value: 70, unit: 'Cel' },
        end: { value: 10, unit: 'h' },
        start: { value: 6, unit: 'h' },
      }).outcome,
    ).toBe('TRUE');
    expect(
      evaluateSurferRule({ op: 'eq', left: literal('1'), right: literal(1) }, {}).outcome,
    ).toBe('UNKNOWN');
  });
  it('preserves UNKNOWN for missing evidence, incompatible units and division by zero', () => {
    const input = { op: 'gt', left: field('temperature'), right: literal(20, 'Cel') };
    expect(evaluateSurferRule(input, {}).reasons).toContain('MISSING_FEATURE');
    expect(evaluateSurferRule(input, { temperature: { value: null } }).outcome).toBe('UNKNOWN');
    expect(evaluateSurferRule(input, { temperature: { value: 300, unit: 'K' } }).reasons).toContain(
      'UNIT_MISMATCH',
    );
    expect(
      evaluateSurferRule(
        { op: 'eq', left: { op: 'div', left: literal(1), right: literal(0) }, right: literal(1) },
        {},
      ).reasons,
    ).toContain('DIVISION_BY_ZERO');
  });
  it('uses three-valued boolean logic and does not turn missing data into a negative fact', () => {
    const missing = field('missing');
    expect(evaluateSurferRule({ op: 'not', arg: missing }, {}).outcome).toBe('UNKNOWN');
    expect(evaluateSurferRule({ op: 'all', args: [literal(false), missing] }, {}).outcome).toBe(
      'FALSE',
    );
    expect(evaluateSurferRule({ op: 'any', args: [literal(true), missing] }, {}).outcome).toBe(
      'TRUE',
    );
    expect(evaluateSurferRule({ op: 'all', args: [literal(true), missing] }, {}).outcome).toBe(
      'UNKNOWN',
    );
  });
  it('fails closed at an operation budget even if a partial branch would pass', () => {
    const result = evaluateSurferRule(
      { op: 'any', args: [literal(true), literal(false)] },
      {},
      { maxOperations: 2 },
    );
    expect(result.outcome).toBe('UNKNOWN');
    expect(result.operations).toBe(2);
    expect(result.reasons).toContain('OPERATION_BUDGET_EXHAUSTED');
    expect(() => evaluateSurferRule(literal(true), {}, { maxOperations: NaN })).toThrow();
  });
  it('rejects nonboolean roots, unsafe code and unsupported dimensional composition', () => {
    expect(evaluateSurferRule(literal(42), {}).outcome).toBe('UNKNOWN');
    expect(() => evaluateSurferRule({ op: 'exec', code: 'return true' }, {})).toThrow();
    expect(
      evaluateSurferRule(
        {
          op: 'eq',
          left: { op: 'mul', left: literal(2, 'm'), right: literal(3, 'm') },
          right: literal(6),
        },
        {},
      ).reasons,
    ).toContain('UNSUPPORTED_UNIT_COMPOSITION');
  });
});
