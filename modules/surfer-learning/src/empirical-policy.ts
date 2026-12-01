import type { SurferExperimentReceipt } from '../../../packages/contracts/src/surfer-experiment.js';
import type { assessSurferInductionDevelopment } from './development-assessment.js';
import type { SurferInductionDevelopment } from '../../../packages/contracts/src/surfer-induction.js';

export const SURFER_EMPIRICAL_DEVELOPMENT_MINIMUM = 24;

export function qualifiesSurferEmpiricalDevelopment(
  development: SurferInductionDevelopment,
  assessment: ReturnType<typeof assessSurferInductionDevelopment>,
) {
  if (assessment.unknown !== 0 || assessment.correct < SURFER_EMPIRICAL_DEVELOPMENT_MINIMUM)
    return false;
  const positive = development.cases.filter((row) => row.observedOutcome).length;
  const negative = development.cases.length - positive;
  const positiveErrors = assessment.mismatches.filter((row) => row.expected).length;
  const negativeErrors = assessment.mismatches.length - positiveErrors;
  return (
    positive > 0 && negative > 0 && positiveErrors * 2 <= positive && negativeErrors * 2 <= negative
  );
}

export function qualifiesSurferEmpiricalHoldout(
  receipt: Pick<
    SurferExperimentReceipt,
    'status' | 'total' | 'correct' | 'unknown' | 'caseResults'
  >,
) {
  if (
    receipt.status !== 'SCOPE_VALIDATED' ||
    receipt.total !== 16 ||
    receipt.correct < 14 ||
    receipt.unknown !== 0 ||
    receipt.caseResults.length !== receipt.total ||
    receipt.caseResults.filter((row) => row.correct).length !== receipt.correct ||
    receipt.caseResults.some((row) => row.prediction === 'UNKNOWN')
  )
    return false;
  const counts = { positive: 0, negative: 0, positiveCorrect: 0, negativeCorrect: 0 };
  for (const row of receipt.caseResults) {
    const predictedPositive = row.prediction === 'TRUE';
    const positive = row.correct ? predictedPositive : !predictedPositive;
    if (positive) {
      counts.positive++;
      if (row.correct) counts.positiveCorrect++;
    } else {
      counts.negative++;
      if (row.correct) counts.negativeCorrect++;
    }
  }
  return (
    counts.positive > 0 &&
    counts.negative > 0 &&
    counts.positiveCorrect * 4 >= counts.positive * 3 &&
    counts.negativeCorrect * 4 >= counts.negative * 3
  );
}
