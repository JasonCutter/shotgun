import { describe, expect, it } from 'vitest';
import {
  applySurferGateArrivalReplacement,
  SURFER_GATE_ARRIVAL_DOMAIN,
  SURFER_GATE_ELAPSED_FEATURE,
} from '../../modules/surfer-learning/src/gate-arrival-records.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import type { SurferLearningCase, SurferObservation, SurferRuleCandidate, SurferScope } from '../../packages/contracts/src/surfer-learning.js';

const scope: SurferScope = { spaceId: 'airline-fixture', accessScope: ['owner'], sensitivity: 'public' };
const observe = (clock: number, elapsed: number): Record<string, SurferObservation> => ({
  gateClockOffset: { value: clock, unit: 'min' },
  [SURFER_GATE_ELAPSED_FEATURE]: { value: elapsed, unit: 'min' },
});
const cases: SurferLearningCase[] = [
  { value: -5, observedOutcome: false },
  { value: 5, observedOutcome: false },
  { value: 15, observedOutcome: true },
  { value: 20, observedOutcome: true },
].map(({ value, observedOutcome }) => ({
  schemaVersion: '1.0.0', caseId: 'fixture-' + value, eventGroup: 'route-' + value,
  domain: SURFER_GATE_ARRIVAL_DOMAIN, scope, features: observe(value, value), observedOutcome,
  witnesses: [
    { sourceId: 'observed-' + value, sourceVersionId: 'version-' + value, evidenceId: 'observation-' + value, materialDigest: surferDigest(value) },
    { sourceId: 'shared', sourceVersionId: 'shared-version', evidenceId: 'elapsed', materialDigest: surferDigest('elapsed') },
  ],
}));
const candidate: SurferRuleCandidate = {
  schemaVersion: '1.0.0', candidateId: 'fixture', domain: SURFER_GATE_ARRIVAL_DOMAIN, scope,
  origin: 'INDUCTION', description: 'Fixture gate threshold', conclusionKey: 'observedOutcome',
  expression: { op: 'gte', left: { op: 'field', name: SURFER_GATE_ELAPSED_FEATURE },
    right: { op: 'literal', value: 15, unit: 'min' } },
  developmentCaseIds: cases.map((row) => row.caseId), assumptions: [],
  proposer: { provider: 'local-symbolic', model: 'fixture', executionId: 'fixture' },
};

describe('Source-bound gate arrival replacement', () => {
  it('supports a same-outcome elapsed bracket while requiring the original clock', () => {
    expect(applySurferGateArrivalReplacement(candidate, cases, observe(0, 0)).outcome).toBe('FALSE');
    expect(applySurferGateArrivalReplacement(candidate, cases, observe(-20, 20)).outcome).toBe('TRUE');
    const incomplete = { [SURFER_GATE_ELAPSED_FEATURE]: { value: 20, unit: 'min' } };
    expect(applySurferGateArrivalReplacement(candidate, cases, incomplete).outcome).toBe('UNKNOWN');
  });

  it('holds intervals with conflicting labels and refuses extrapolation', () => {
    expect(applySurferGateArrivalReplacement(candidate, cases, observe(0, 10)).outcome).toBe('UNKNOWN');
    expect(applySurferGateArrivalReplacement(candidate, cases, observe(0, -20)).outcome).toBe('UNKNOWN');
    expect(applySurferGateArrivalReplacement(candidate, cases, observe(0, 4)).outcome).toBe('UNKNOWN');
  });
});
