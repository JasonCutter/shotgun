import { describe, expect, it } from 'vitest';
import {
  assertSurferJson,
  decodeSurferExpression,
  decodeSurferLearningCase,
  decodeSurferRuleCandidate,
  surferDigest,
} from '../../packages/contracts/src/surfer-learning.js';

const scope = { spaceId: 's', accessScope: ['owner'], sensitivity: 'private' };
const candidate = () => ({
  schemaVersion: '1.0.0',
  candidateId: 'c',
  domain: 'd',
  scope: { ...scope, accessScope: [...scope.accessScope] },
  origin: 'INDUCTION',
  description: 'A candidate, not an approved fact.',
  conclusionKey: 'outcome',
  expression: { op: 'literal', value: true },
  developmentCaseIds: ['dev-1'],
  assumptions: [],
  proposer: { provider: 'test-double', model: 'no-real-model', executionId: 'run-1' },
});

describe('Surfer versioned learning contracts', () => {
  it('rejects model-injected validation, activation and oracle fields', () => {
    for (const field of [
      'approved',
      'confidence',
      'active',
      'expectedOutcomes',
      'evaluationResult',
    ]) {
      expect(() => decodeSurferRuleCandidate({ ...candidate(), [field]: true })).toThrow();
    }
    expect(decodeSurferRuleCandidate(candidate()).origin).toBe('INDUCTION');
    expect(() => decodeSurferRuleCandidate({ ...candidate(), origin: 'FACT' })).toThrow();
    expect(() => decodeSurferRuleCandidate({ ...candidate(), developmentCaseIds: [] })).toThrow();
  });
  it('accepts declarative arithmetic/boolean IR but rejects code, wrong versions and empty clauses', () => {
    expect(
      decodeSurferExpression({
        op: 'all',
        args: [{ op: 'eq', left: { op: 'field', name: 'x' }, right: { op: 'literal', value: 3 } }],
      }),
    ).toBeDefined();
    for (const x of [
      { op: 'eval', code: 'process.exit()' },
      { op: 'all', args: [] },
      { op: 'field', name: '__proto__' },
    ]) {
      expect(() => decodeSurferExpression(x)).toThrow();
    }
    expect(() => decodeSurferRuleCandidate({ ...candidate(), schemaVersion: '2.0.0' })).toThrow();
  });
  it('rejects getters without executing them, cycles, nonfinite numbers and sparse arrays', () => {
    let invoked = false;
    expect(() =>
      assertSurferJson(
        Object.defineProperty({}, 'x', {
          enumerable: true,
          get: () => {
            invoked = true;
            return 1;
          },
        }),
      ),
    ).toThrow();
    expect(invoked).toBe(false);
    const cycle: Record<string, unknown> = {};
    cycle.x = cycle;
    const sparse = new Array<unknown>(2);
    sparse[1] = 1;
    for (const value of [cycle, NaN, Infinity, undefined, sparse, new Date()])
      expect(() => assertSurferJson(value)).toThrow();
  });
  it('binds candidate scope/proposer and detaches caller data', () => {
    const original = candidate(),
      result = decodeSurferRuleCandidate(original);
    original.scope.accessScope.push('other');
    expect(result.scope.accessScope).toEqual(['owner']);
    expect(surferDigest(result)).not.toBe(surferDigest(original));
    expect(surferDigest({ a: 1, b: 2 })).toBe(surferDigest({ b: 2, a: 1 }));
  });
  it('requires literal evidence lineage and explicit null for missing observations', () => {
    const value = {
      schemaVersion: '1.0.0',
      caseId: 'case',
      eventGroup: 'event',
      domain: 'd',
      scope: { ...scope, accessScope: ['owner'] },
      features: { x: { value: null } },
      observedOutcome: false,
      witnesses: [
        {
          sourceId: 'source',
          sourceVersionId: 'version',
          evidenceId: 'evidence',
          materialDigest: surferDigest('raw'),
        },
      ],
    };
    expect(decodeSurferLearningCase(value).features.x?.value).toBeNull();
    expect(() => decodeSurferLearningCase({ ...value, witnesses: [] })).toThrow();
    expect(() =>
      decodeSurferLearningCase({ ...value, features: { x: { value: 1, confidence: 1 } } }),
    ).toThrow();
    expect(() =>
      decodeSurferLearningCase({ ...value, scope: { ...scope, accessScope: [] } }),
    ).toThrow();
  });
});
