import type { SurferInductionDevelopment } from '../../../packages/contracts/src/surfer-induction.js';
import { SURFER_GUARDED_RULE_VALIDATOR, type SurferExperimentSpec, type SurferGuardedRuleValidator } from '../../../packages/contracts/src/surfer-experiment.js';
import type {
  SurferCognitiveView,
  SurferObservationSelection,
} from '../../../packages/contracts/src/surfer-cognition.js';
import {
  decodeSurferRuleCandidate,
  surferDigest,
  type SurferExpression,
  type SurferRuleCandidate,
} from '../../../packages/contracts/src/surfer-learning.js';

/** Automatic cohort selection binds the evaluator before the durable proposal reservation. */
export function surferBoundedSourceDigest(
  basis: SurferCognitiveView['basis'],
  selections: readonly SurferObservationSelection[],
  viewDigest: string,
  lockedSourceDigest?: string,
) {
  return lockedSourceDigest === undefined
    ? surferDigest({ basis, selections, viewDigest })
    : surferDigest({
        contentDigest: basis.contentDigest,
        selections,
        viewDigest,
        lockedSourceDigest,
      });
}

/** Shared with trial and read-only proof reconstruction; preserves original candidate/spec digests. */
export function surferBoundedCandidate(
  development: SurferInductionDevelopment,
  operationId: string,
  proposal: { expression: SurferExpression | null; revision: string },
  reservationId: string,
  selection?: 'EMPIRICAL_V1',
) {
  const first = development.cases[0]!;
  return decodeSurferRuleCandidate({
    schemaVersion: '1.0.0',
    candidateId:
      'bounded-induction:' +
      surferDigest([development.datasetId, operationId, proposal.expression]).slice(7),
    domain: first.domain,
    scope: first.scope,
    origin: 'INDUCTION',
    description: selection
      ? 'Bounded empirical classifier with measured development error.'
      : 'Finite grammar candidate consistent with observed development;not causal or universal truth.',
    conclusionKey: 'observedOutcome',
    expression: proposal.expression,
    developmentCaseIds: development.cases.map((c) => c.caseId),
    assumptions: [
      'Finite comparison/Boolean grammar;unseen values/categories and causal validity are unvalidated.',
    ],
    proposer: { provider: 'local-symbolic', model: proposal.revision, executionId: reservationId },
  });
}
export function surferBoundedExperimentSpec(
  development: SurferInductionDevelopment,
  operationId: string,
  revision: number,
  candidate: SurferRuleCandidate,
  guarded: boolean | SurferGuardedRuleValidator = false,
): SurferExperimentSpec {
  return {
    schemaVersion: '1.0.0',
    experimentId:
      'bounded-induction:' + surferDigest([development.datasetId, operationId]).slice(7),
    datasetId: development.datasetId,
    datasetRevision: revision,
    partition: 'locked',
    selectedCandidateDigest: surferDigest(candidate),
    validatorRevision: typeof guarded === 'string' ? guarded : guarded ? SURFER_GUARDED_RULE_VALIDATOR : 'surfer-typed-rule-validator-v1',
    policy: { minimumCorrect: guarded ? 16 : 14, minimumCoverage: 1, maxOperationsPerCase: 512 },
  };
}
