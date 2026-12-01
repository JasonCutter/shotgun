import type { SurferScopedRuleProof } from '../../../packages/contracts/src/surfer-rule-memory.js';
import { surferDigest, surferFailure } from '../../../packages/contracts/src/surfer-learning.js';
import { surferTemporalPosition } from './empirical-temporal-evaluation.js';
import { applySurferScopedRule } from './scoped-rule-application.js';
import { surferRuleReviewDiagnoses, type SurferAnyRuleMemoryPayload } from './rule-memory-state.js';

/** An already-qualified successor must explain fresh, grounded misses before it can take over. */
export function validateSurferTemporalReplacement(
  parent: SurferAnyRuleMemoryPayload,
  successor: SurferScopedRuleProof,
) {
  const previous = parent.proof.empirical;
  const next = successor.empirical;
  if (
    parent.contract !== 'surfer.scoped-rule-memory.v2' ||
    parent.state !== 'QUARANTINED' ||
    !previous?.timeline ||
    !next?.timeline ||
    previous.timeline.clock !== next.timeline.clock ||
    previous.scenario !== next.scenario ||
    parent.proof.candidate.domain !== successor.candidate.domain ||
    surferDigest(parent.proof.candidate.scope) !== surferDigest(successor.candidate.scope) ||
    surferDigest(parent.proof.candidate.expression) === surferDigest(successor.candidate.expression)
  )
    throw surferFailure(
      'Temporal replacement requires a quarantined rule and a distinct qualified candidate in the same scope.',
    );

  const clock = previous.timeline.clock;
  const position = (event: string) => surferTemporalPosition(event, clock);
  const lastEvaluation = position(previous.timeline.windows[2].end);
  const used = new Set(previous.timeline.windows.map((window) => window.digest));
  if (
    next.timeline.windows.some(
      (window) => position(window.start) <= lastEvaluation || used.has(window.digest),
    )
  )
    throw surferFailure(
      'Temporal replacement must use fresh evaluation windows after the parent final holdout.',
    );

  const diagnoses = surferRuleReviewDiagnoses(parent);
  const challenged = parent.reviews.filter((_, index) =>
    ['EMPIRICAL_PREDICTION_MISS', 'CONFLICTING_TRAINING_EVENT'].includes(
      diagnoses[index]!.diagnosis.classification,
    ),
  );
  if (
    !challenged.length ||
    challenged.some(({ observation }) => {
      if (position(observation.eventGroup) <= lastEvaluation) return true;
      const r = applySurferScopedRule(successor, observation.features);
      return r.outcome !== (observation.observedOutcome ? 'TRUE' : 'FALSE');
    })
  )
    throw surferFailure('Temporal replacement must explain every fresh grounded counterexample.');
  return challenged;
}
