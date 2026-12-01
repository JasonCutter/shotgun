import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { boundedFixture, buildBoundedWorker } from '../helpers/surfer-bounded-induction-fixture.js';
import { SurferBoundedRuleProofReader } from '../../adapters/surfer-document-memory/src/bounded-rule-proof.js';
import { diagnoseSurferRuleObservation } from '../../modules/surfer-learning/src/rule-review-diagnosis.js';
import {
  decodeSurferRuleObservation,
  type SurferRuleObservation,
} from '../../packages/contracts/src/surfer-rule-review.js';
import type { SurferScopedRuleProof } from '../../packages/contracts/src/surfer-rule-memory.js';
describe('Source empirical review classification', () => {
  let f: ReturnType<typeof boundedFixture>, proof: SurferScopedRuleProof;
  beforeAll(async () => {
    buildBoundedWorker();
    f = boundedFixture();
    await f.trial().run(f.actor, f.task);
    const r = new SurferBoundedRuleProofReader(
      {
        task: f.task,
        development: f.development,
        descriptor: await f.corpus.evaluation.describe(f.context),
      },
      f.ledger,
      f.experiments,
    );
    proof = await r.read(r.proofId, f.view);
  }, 60000);
  afterAll(() => f?.proposer.close());
  const observation = (patch: Partial<SurferRuleObservation> = {}): SurferRuleObservation => ({
    schemaVersion: '1.0.0',
    contract: 'surfer.rule-observation.v1',
    datasetId: proof.development.datasetId,
    domain: proof.candidate.domain,
    eventId: 'new-event',
    eventGroup: 'new-group',
    features: structuredClone(proof.development.cases[0]!.features),
    observedOutcome: false,
    ...patch,
  });
  it('quarantines one supported empirical miss without universal refutation', () => {
    expect(diagnoseSurferRuleObservation(proof, observation(), 'ASSESS', 'ACTIVE')).toMatchObject({
      classification: 'EMPIRICAL_PREDICTION_MISS',
      guardedPrediction: 'TRUE',
      nextState: 'QUARANTINED',
      ruleKind: 'SCOPED_EMPIRICAL_PREDICTOR',
      semanticAssessment: 'NOT_EVALUATED',
    });
  });
  it('records explicit retraction on a comparable miss', () =>
    expect(diagnoseSurferRuleObservation(proof, observation(), 'RETRACT', 'ACTIVE').nextState).toBe(
      'RETRACTED',
    ));
  it('retains supported scope on agreement without calling the sample independently verified', () =>
    expect(
      diagnoseSurferRuleObservation(
        proof,
        observation({ observedOutcome: true }),
        'ASSESS',
        'ACTIVE',
      ),
    ).toMatchObject({
      classification: 'COMPATIBLE_OBSERVATION',
      nextState: 'ACTIVE',
      independentEvidence: 'DECLARED_EVENT_GROUP_ONLY_NOT_VERIFIED',
    }));
  for (const label of [
    'category',
    'missing',
    'unit',
    'interior number',
    'range',
    'new field',
    'dataset',
    'domain',
  ])
    it('does not refute on ' + label, () => {
      const o = observation();
      if (label === 'category') o.features.materialGrade = { value: 'B' };
      if (label === 'missing') delete o.features.humidity;
      if (label === 'unit')
        o.features.temperature = { value: o.features.temperature!.value, unit: 'K' };
      if (label === 'interior number')
        o.features.temperature = {
          value: Number(o.features.temperature!.value) + 0.5,
          unit: 'Cel',
        };
      if (label === 'range') o.features.temperature = { value: 99999, unit: 'Cel' };
      if (label === 'new field') o.features.extra = { value: true };
      if (label === 'dataset') o.datasetId = 'other';
      if (label === 'domain') o.domain = 'other';
      expect(diagnoseSurferRuleObservation(proof, o, 'ASSESS', 'ACTIVE')).toMatchObject({
        classification: 'UNRESOLVED_OR_NOT_COMPARABLE',
        guardedPrediction: 'UNKNOWN',
        nextState: 'ACTIVE',
      });
      expect(() => diagnoseSurferRuleObservation(proof, o, 'RETRACT', 'ACTIVE')).toThrow();
    });
  it('keeps the raw-expression miss distinct from an unsupported scenario', () => {
    const o = observation();
    o.features.materialGrade = { value: 'B' };
    expect(diagnoseSurferRuleObservation(proof, o, 'ASSESS', 'ACTIVE')).toMatchObject({
      rawExpressionPrediction: 'TRUE',
      guardedPrediction: 'UNKNOWN',
      nextState: 'ACTIVE',
    });
  });
  it('does not count a training event twice', () => {
    const c = proof.development.cases[0]!;
    expect(
      diagnoseSurferRuleObservation(
        proof,
        observation({
          eventId: c.caseId,
          eventGroup: c.eventGroup,
          observedOutcome: c.observedOutcome,
        }),
        'ASSESS',
        'ACTIVE',
      ),
    ).toMatchObject({
      classification: 'DUPLICATE_TRAINING_EVENT',
      independentEvidence: 'NOT_AN_INDEPENDENT_SAMPLE',
      nextState: 'ACTIVE',
    });
  });
  it('quarantines a conflicting training event as data conflict,not independent evidence', () => {
    expect(
      diagnoseSurferRuleObservation(
        proof,
        observation({ eventGroup: proof.development.cases[0]!.eventGroup }),
        'ASSESS',
        'ACTIVE',
      ),
    ).toMatchObject({
      classification: 'CONFLICTING_TRAINING_EVENT',
      independentEvidence: 'NOT_AN_INDEPENDENT_SAMPLE',
      nextState: 'QUARANTINED',
    });
  });
  it('does not restore a quarantined rule after one compatible event', () =>
    expect(
      diagnoseSurferRuleObservation(
        proof,
        observation({ observedOutcome: true }),
        'ASSESS',
        'QUARANTINED',
      ).nextState,
    ).toBe('QUARANTINED'));
  it('cannot review a terminal retracted rule into ACTIVE', () =>
    expect(() =>
      diagnoseSurferRuleObservation(proof, observation(), 'ASSESS', 'RETRACTED'),
    ).toThrow('replacement'));
  it('does not withdraw from a compatible event', () =>
    expect(() =>
      diagnoseSurferRuleObservation(
        proof,
        observation({ observedOutcome: true }),
        'RETRACT',
        'ACTIVE',
      ),
    ).toThrow());
  for (const field of ['verdict', 'ruleKind', 'candidate', 'state'])
    it('rejects caller-supplied ' + field, () =>
      expect(() =>
        decodeSurferRuleObservation({ ...observation(), [field]: 'injected' }),
      ).toThrow(),
    );
  it('rejects non-Boolean outcomes', () =>
    expect(() =>
      decodeSurferRuleObservation({ ...observation(), observedOutcome: 'FALSE' }),
    ).toThrow());
  it('rejects units on a category', () => {
    const o = observation();
    o.features.materialGrade = { value: 'A', unit: 'kg' };
    expect(() => decodeSurferRuleObservation(o)).toThrow();
  });
});
