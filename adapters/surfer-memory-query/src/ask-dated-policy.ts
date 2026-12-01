import {
  assertSurferAskPremiseQuestion,
  readSurferDatedPolicy,
  type SurferAskPremiseGrounding,
  type SurferAskRule,
  type SurferDatedPolicyPin,
} from '../../../packages/contracts/src/surfer-ask-memory.js';
import {
  surferDigest,
  surferFailure,
  type SurferObservation,
} from '../../../packages/contracts/src/surfer-learning.js';
import { groundSurferRailJourney } from './ask-rail-journey.js';
import {
  farAmountField,
  farMicroPurchaseCalculation,
  farMicroPurchaseDomain,
  farMicroPurchaseEdition,
  readFarMicroPurchaseQuestion,
} from './far-micro-purchase.js';
import { railPolicyEdition } from './rail-delay-policy.js';

export type GroundedDatedPolicy = {
  features: Record<string, SurferObservation>;
  reasons: string[];
  grounding: SurferAskPremiseGrounding;
  policy: SurferDatedPolicyPin;
  matchesRule: boolean;
};

export function groundSurferDatedPolicy(
  question: string,
  domain: string,
  fields: SurferAskRule['fields'],
): GroundedDatedPolicy | null {
  if (domain === farMicroPurchaseDomain) {
    const parsed = readFarMicroPurchaseQuestion(question);
    const observation = parsed.matchesRule ? parsed.observation : null;
    const policy = { date: observation?.date ?? null, policyCitationIndexes: [] };
    const field = fields[0];
    return {
      policy,
      matchesRule:
        parsed.matchesRule &&
        fields.length === 1 &&
        field?.name === farAmountField &&
        field.type === 'NUMBER' &&
        field.unit === 'USD',
      features: observation ? { [farAmountField]: { value: observation.value, unit: 'USD' } } : {},
      reasons: observation ? [] : ['FAR_POLICY_QUESTION_UNRESOLVED'],
      grounding: {
        revision: 'surfer.ask-dated-policy.v1',
        questionDigest: surferDigest(question),
        bindings: observation ? [observation.binding] : [],
        datedPolicy: policy,
      },
    };
  }
  if (
    fields.length !== 2 ||
    !fields.some(
      ({ name, type, unit }) => name === 'delayMinutes' && type === 'NUMBER' && unit === null,
    ) ||
    !fields.some(
      ({ name, type, unit }) => name === 'ticketInScope' && type === 'BOOLEAN' && unit === null,
    )
  )
    return null;
  const journey = groundSurferRailJourney(question, domain);
  return journey && { ...journey, policy: journey.grounding.journey };
}

export function datedPolicyEdition(
  domain: string,
  date: SurferDatedPolicyPin['date'],
  citations: SurferAskRule['citations'],
) {
  return domain === farMicroPurchaseDomain
    ? farMicroPurchaseEdition(date, citations)
    : railPolicyEdition(domain, date, citations);
}

export function calculateDatedPolicy(
  domain: string,
  scenario: GroundedDatedPolicy,
  citations: SurferAskRule['citations'],
) {
  const amount = scenario.grounding.bindings.find(({ name }) => name === farAmountField);
  if (
    domain !== farMicroPurchaseDomain ||
    !scenario.matchesRule ||
    scenario.reasons.length ||
    !amount
  )
    return null;
  const calculation = farMicroPurchaseCalculation(
    scenario.policy.date,
    amount.literal.quote,
    citations,
  );
  return (
    calculation && {
      calculation,
      outcome:
        calculation.amountCents <= calculation.limitCents ? ('TRUE' as const) : ('FALSE' as const),
      reasons: [],
    }
  );
}

/** The source can answer an unseen amount. Other reasons for withholding stay in force. */
export function applyDatedPolicyCalculation(
  domain: string,
  scenario: GroundedDatedPolicy,
  citations: SurferAskRule['citations'],
  reasons: readonly string[],
) {
  if (
    reasons.length !== 1 ||
    !['UNOBSERVED_VALUE:' + farAmountField, 'OUT_OF_OBSERVED_RANGE:' + farAmountField].includes(
      reasons[0]!,
    )
  )
    return null;
  return calculateDatedPolicy(domain, scenario, citations);
}

/** Reproduce the question literals and edition match at the provider boundary. */
export function assertSurferDatedPolicy(question: string, rule: SurferAskRule) {
  const supplied = rule.grounding!;
  assertSurferAskPremiseQuestion(supplied, question);
  const checked = groundSurferDatedPolicy(question, rule.domain, rule.fields);
  const policy = readSurferDatedPolicy(supplied);
  if (!checked?.matchesRule || !policy)
    throw surferFailure('Ask rule has no matching dated policy.');
  const indexes = policy.policyCitationIndexes;
  const citations = indexes.map((index) => rule.citations[index]!);
  checked.policy.policyCitationIndexes = indexes;
  if (policy.archive) checked.policy.archive = policy.archive;
  if (policy.developmentSourceId) checked.policy.developmentSourceId = policy.developmentSourceId;
  if (policy.calculation) {
    const verified = calculateDatedPolicy(rule.domain, checked, citations);
    if (
      !verified ||
      verified.outcome !== rule.outcome ||
      rule.state !== 'ACTIVE' ||
      rule.reasons.length
    )
      throw surferFailure('Dated policy result differs from its verified calculation.');
    checked.policy.calculation = verified.calculation;
  }
  const reasons = [
    ...checked.reasons,
    ...datedPolicyEdition(rule.domain, checked.policy.date, citations).reasons,
  ];
  const premises = rule.premises.map(({ name, value, unit }) => [
    name,
    { value, ...(unit === null ? {} : { unit }) },
  ]);
  if (
    surferDigest(checked.grounding) !== surferDigest(supplied) ||
    surferDigest(checked.features) !== surferDigest(Object.fromEntries(premises)) ||
    reasons.some((reason) => !rule.reasons.includes(reason)) ||
    (reasons.length && rule.outcome !== 'UNKNOWN')
  )
    throw surferFailure('Dated policy values or policy edition differ from the evidence.');
}
