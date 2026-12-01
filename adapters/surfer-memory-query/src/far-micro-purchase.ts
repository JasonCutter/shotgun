import type {
  SurferAskRule,
  SurferDatedPolicyCalculation,
  SurferDatedPolicyPin,
} from '../../../packages/contracts/src/surfer-ask-memory.js';
import { matchDatedPolicyEdition, policyQuestionSpan } from './dated-policy-evidence.js';

export const farMicroPurchaseDomain = 'far.micro-purchase.domestic-standard-supplies';
export const farAmountField = 'aggregateAmount';

const comparator = 'the aggregate amount of which does not exceed the micro-purchase threshold.';
const thresholdClause = 'Micro-purchase threshold means';
const sourceQuote = (amount: string) =>
  `${comparator} ${thresholdClause} $${amount}, except it means`;
const comparatorEditions = [
  { start: '2024-10-01', end: '2025-09-30', quotes: [sourceQuote('10,000')] },
  { start: '2025-10-01', end: '2025-10-31', quotes: [sourceQuote('15,000')] },
] as const;
const editions = [
  ...comparatorEditions,
  {
    start: '2024-10-01',
    end: '2025-09-30',
    quotes: ['Micro-purchase threshold means $10,000, except it means'],
  },
  {
    start: '2025-10-01',
    end: '2025-10-31',
    quotes: [
      'Effective: October 1, 2025.',
      'Micro-purchase threshold means $15,000, except it means',
    ],
  },
] as const;

export function farMicroPurchaseEdition(
  date: SurferDatedPolicyPin['date'],
  citations: SurferAskRule['citations'],
) {
  const edition = matchDatedPolicyEdition(editions, date?.isoDate ?? null, citations);
  if (edition === 'UNVERIFIED')
    return { outsideDate: false, reasons: ['FAR_POLICY_EDITION_UNVERIFIED'] };
  const outsideDate = edition === 'OUTSIDE_DATE';
  return { outsideDate, reasons: outsideDate ? ['FAR_POLICY_EDITION_OUTSIDE_REFERENCE_DATE'] : [] };
}

const topic =
  /\bFAR\s+2\.101\b[^\r\n]*?(?:\bmicro-purchase threshold\b|소액구매\s*(?:기준|한도))/iu;
const scenario = [
  /^\s*As of (?<date>\d{4}-\d{2}-\d{2}), under FAR 2\.101, (?:an|the) ordinary domestic supply purchase with no special threshold has an aggregate amount of USD (?<amount>[\d,.]+)\. Is it within the micro-purchase threshold\?\s*$/diu,
  /^\s*(?<date>\d{4}-\d{2}-\d{2}) 기준, FAR 2\.101에서 별도 기준이 적용되지 않는 미국 내 일반 물품 구매의 총액은 USD (?<amount>[\d,.]+)입니다\. 소액구매 기준 이내인가요\?\s*$/diu,
];
const money = /^(?:\d{1,9}|[1-9]\d{0,2}(?:,\d{3}){1,2})(?:\.\d{1,2})?$/u;

function dollarsToCents(literal: string) {
  if (!money.test(literal)) return null;
  const [whole, fraction = ''] = literal.replaceAll(',', '').split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

/** Only a source span with the comparator and the edition's default limit enables calculation. */
export function farMicroPurchaseCalculation(
  date: SurferDatedPolicyPin['date'],
  amount: string,
  citations: SurferAskRule['citations'],
): SurferDatedPolicyCalculation | null {
  if (!date || matchDatedPolicyEdition(comparatorEditions, date.isoDate, citations) !== 'MATCH')
    return null;
  const amountCents = dollarsToCents(amount);
  const limit = /\$([\d,]+), except it means$/u.exec(citations[0]!.quote)?.[1];
  const limitCents = limit === undefined ? null : dollarsToCents(limit);
  if (amountCents === null || limitCents === null) return null;
  return { operator: 'LTE', unit: 'USD', amountCents, limitCents };
}

/** Bind only facts stated as a single standard purchase under the dated definition. */
export function readFarMicroPurchaseQuestion(question: string) {
  if (question.length > 2048 || !topic.test(question)) return { matchesRule: false } as const;
  for (const pattern of scenario) {
    const match = pattern.exec(question);
    if (!match) continue;
    const { date, amount } = match.groups!;
    const parsedDate = new Date(date + 'T00:00:00.000Z');
    if (
      !Number.isFinite(parsedDate.valueOf()) ||
      parsedDate.toISOString().slice(0, 10) !== date ||
      !money.test(amount!)
    )
      break;
    const dateSpan = policyQuestionSpan(question, match.indices!.groups!.date![0], date!);
    const start = match.indices!.groups!.amount![0];
    const literal = policyQuestionSpan(question, start, amount!);
    return {
      matchesRule: true,
      observation: {
        date: { ...dateSpan, isoDate: date! },
        binding: {
          name: farAmountField,
          syntax: 'POLICY' as const,
          ...policyQuestionSpan(
            question,
            start - 4,
            question.slice(start - 4, start + amount!.length),
          ),
          literal,
        },
        value: Number(amount!.replaceAll(',', '')),
      },
    } as const;
  }
  return { matchesRule: true, observation: null } as const;
}
