import {
  surferDigest,
  type SurferExpression,
  type SurferLearningCase,
  type SurferObservation,
  type SurferRuleCandidate,
  type SurferWitness,
} from '../../../packages/contracts/src/surfer-learning.js';
import { evaluateSurferRule } from './rule-interpreter.js';
import { SURFER_BRACKETED_RULE_VALIDATOR, type SurferExperimentReceipt } from '../../../packages/contracts/src/surfer-experiment.js';
import { applySurferObservedRule, applySurferRuleForQuestion } from './scoped-rule-application.js';

function usesFeature(expression: SurferExpression, feature: string): boolean {
  switch (expression.op) {
    case 'field':
      return expression.name === feature;
    case 'literal':
      return false;
    case 'not':
      return usesFeature(expression.arg, feature);
    case 'all':
    case 'any':
      return expression.args.some((arg) => usesFeature(arg, feature));
    default:
      return usesFeature(expression.left, feature) || usesFeature(expression.right, feature);
  }
}

function noInteriorCutPoint(
  expression: SurferExpression,
  feature: string,
  lower: number,
  upper: number,
  unit?: string,
): boolean {
  if (!usesFeature(expression, feature)) return true;
  switch (expression.op) {
    case 'all':
    case 'any':
      return expression.args.every((arg) => noInteriorCutPoint(arg, feature, lower, upper, unit));
    case 'not':
      return noInteriorCutPoint(expression.arg, feature, lower, upper, unit);
    case 'eq':
    case 'ne':
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte': {
      const { left, right } = expression;
      const bound =
        left.op === 'field' && left.name === feature && right.op === 'literal'
          ? right
          : right.op === 'field' && right.name === feature && left.op === 'literal'
            ? left
            : null;
      return (
        !!bound &&
        typeof bound.value === 'number' &&
        bound.unit === unit &&
        (bound.value <= lower || bound.value >= upper)
      );
    }
    default:
      return false;
  }
}

type SourcedObservation = Pick<SurferLearningCase, 'domain' | 'scope' | 'features' | 'witnesses'>;
type BracketingPolicy = {
  readonly numericFeature: string;
  readonly source: Pick<SurferWitness, 'sourceId' | 'sourceVersionId'>;
};

/** Offline applicability experiment within a pinned source revision and fixed input conditions. */
export function applySurferBracketedRule(
  candidate: SurferRuleCandidate,
  observed: readonly SurferLearningCase[],
  observation: SourcedObservation,
  { numericFeature, source }: BracketingPolicy,
) {
  const scope = surferDigest(candidate.scope);
  const fromSource = (witness: SurferWitness) =>
    witness.sourceId === source.sourceId && witness.sourceVersionId === source.sourceVersionId;
  const inScope = (row: SourcedObservation) =>
    row.domain === candidate.domain && surferDigest(row.scope) === scope;
  const unknown = (reason: string) => ({
    outcome: 'UNKNOWN' as const,
    reasons: [reason],
    usedFeatures: [],
    operations: 0,
    bracket: null,
  });
  if (!inScope(observation)) return unknown('OBSERVATION_SCOPE_MISMATCH');
  if (!observation.witnesses.some(fromSource)) return unknown('OBSERVATION_SOURCE_MISMATCH');
  const sameSource = observed.filter((row) => inScope(row) && row.witnesses.some(fromSource));
  if (!sameSource.length) return unknown('NO_SUPPORT_IN_OBSERVATION_SOURCE');

  return applyBetweenObservedPoints(candidate, sameSource, observation.features, {
    numericFeature,
    source,
  });
}

function applyBetweenObservedPoints(
  candidate: SurferRuleCandidate,
  sameSource: readonly SurferLearningCase[],
  features: Readonly<Record<string, SurferObservation>>,
  { numericFeature, source }: BracketingPolicy,
) {
  const { sourceId, sourceVersionId } = source;
  const baseline = applySurferObservedRule(candidate, sameSource, features);
  const withheld = { ...baseline, bracket: null };
  if (
    baseline.outcome !== 'UNKNOWN' ||
    baseline.reasons.length !== 1 ||
    baseline.reasons[0] !== 'UNOBSERVED_VALUE:' + numericFeature
  )
    return withheld;
  const premise = features[numericFeature]!;
  const value = premise.value;
  if (typeof value !== 'number') return withheld;
  const conditions = Object.entries(features).filter(([name]) => name !== numericFeature);
  const matching = sameSource.flatMap((row) => {
    const measurement = row.features[numericFeature];
    if (
      typeof measurement?.value !== 'number' ||
      measurement.unit !== premise.unit ||
      !conditions.every(
        ([name, condition]) =>
          row.features[name]?.value === condition.value &&
          row.features[name]?.unit === condition.unit,
      )
    )
      return [];
    return [{ row, value: measurement.value }];
  });
  const lower = Math.max(
    ...matching.filter((point) => point.value < value).map((point) => point.value),
  );
  const upper = Math.min(
    ...matching.filter((point) => point.value > value).map((point) => point.value),
  );
  if (!Number.isFinite(lower) || !Number.isFinite(upper)) return withheld;
  const low = matching.find((point) => point.value === lower)!;
  const high = matching.find((point) => point.value === upper)!;
  if (
    low.row.eventGroup === high.row.eventGroup ||
    matching.some(
      ({ row, value: observedValue }) =>
        observedValue >= lower &&
        observedValue <= upper &&
        row.observedOutcome !== low.row.observedOutcome,
    ) ||
    !noInteriorCutPoint(candidate.expression, numericFeature, lower, upper, premise.unit)
  )
    return withheld;
  const outcome = low.row.observedOutcome ? 'TRUE' : 'FALSE';
  const interpret = (value: number) =>
    evaluateSurferRule(
      candidate.expression,
      { ...features, [numericFeature]: { ...premise, value } },
      { maxOperations: 512 },
    );
  const result = interpret(value);
  if (
    result.outcome !== outcome ||
    interpret(lower).outcome !== outcome ||
    interpret(upper).outcome !== outcome
  )
    return withheld;
  const reference = ({ row, value }: typeof low) => ({
    caseId: row.caseId,
    eventGroup: row.eventGroup,
    value,
    witnesses: row.witnesses
      .filter((w) => w.sourceId === sourceId && w.sourceVersionId === sourceVersionId)
      .map((witness) => ({ ...witness })),
  });
  return {
    ...result,
    bracket: {
      feature: numericFeature,
      lower: reference(low),
      upper: reference(high),
    },
  };
}

/** Product interpolation is restricted to one integer premise and development pinned to one Source. */
export function applySurferIntegerBracket(
  candidate: SurferRuleCandidate,
  development: readonly SurferLearningCase[],
  features: Record<string, SurferObservation>,
) {
  const [first] = development;
  const [numericFeature, extraFeature] = Object.keys(first?.features ?? {});
  const source = first?.witnesses[0];
  const scope = surferDigest(candidate.scope);
  if (
    !numericFeature ||
    extraFeature ||
    !source ||
    !Number.isSafeInteger(features[numericFeature]?.value) ||
    development.some(
      (row) =>
        row.domain !== candidate.domain ||
        surferDigest(row.scope) !== scope ||
        Object.keys(row.features).length !== 1 ||
        !Number.isSafeInteger(row.features[numericFeature]?.value) ||
        !row.witnesses.some(
          (w) => w.sourceId === source.sourceId && w.sourceVersionId === source.sourceVersionId,
        ),
    )
  ) {
    return {
      outcome: 'UNKNOWN' as const,
      reasons: ['UNSUPPORTED_INTEGER_BRACKET'],
      usedFeatures: [],
      operations: 0,
      bracket: null,
    };
  }
  return applyBetweenObservedPoints(candidate, development, features, { numericFeature, source });
}

export function applySurferProofRuleForQuestion(
  proof: {
    candidate: SurferRuleCandidate;
    development: { cases: readonly SurferLearningCase[] };
    receipt: Pick<SurferExperimentReceipt, 'validatorRevision' | 'caseResults'>;
  },
  features: Record<string, SurferObservation>,
  reviewed?: Parameters<typeof applySurferRuleForQuestion>[3],
) {
  const { candidate, development, receipt } = proof;
  const baseline = applySurferRuleForQuestion(candidate, development.cases, features, reviewed);
  if (
    receipt.validatorRevision !== SURFER_BRACKETED_RULE_VALIDATOR ||
    baseline.outcome !== 'UNKNOWN' ||
    baseline.reasons.length !== 1 ||
    !baseline.reasons[0]?.startsWith('UNOBSERVED_VALUE:')
  )
    return baseline;
  const { bracket, ...result } = applySurferIntegerBracket(candidate, development.cases, features);
  return bracket &&
    receipt.caseResults.some(
      ({ correct, prediction, verifiedBracket }) =>
        correct &&
        prediction === result.outcome &&
        verifiedBracket?.lowerCaseId === bracket.lower.caseId &&
        verifiedBracket.upperCaseId === bracket.upper.caseId,
    )
    ? result
    : baseline;
}
