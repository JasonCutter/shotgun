import { unicodeLength } from '../../packages/contracts/src/document-evidence.js';

const keys = [
  'effectiveDate',
  'municipalWindowMinutes',
  'goTapWindowMinutes',
  'samePaymentRequired',
  'cashExcluded',
  'prestoTicketExcluded',
] as const;
type Field = (typeof keys)[number];
type Sources = Record<'launch' | 'current', string>;
type FieldEvidence = {
  checked: boolean;
  reason: string;
  document?: keyof Sources;
  start?: number;
  end?: number;
  binding?: 'VERBATIM' | 'SOURCE_WHITESPACE_OR_SCOPE' | 'SOURCE_LIST_BLOCK';
};

const support = {
  effectiveDate: /start(?:ing|s) (?:Mon\.,?\s*)?(?:Feb\.|February)\s*26\b/iu,
  municipalWindowMinutes: /(?:two[- ]hour|within two hours|within 2 hours)/iu,
  goTapWindowMinutes:
    /three hours from your first tap onto GO Transit|three-hour transfer period/iu,
  samePaymentRequired: /tap (?:using|with) the same payment method/iu,
  cashExcluded: /(?:does not apply|not eligible)[\s\S]*\bcash\b/iu,
  prestoTicketExcluded: /(?:does not apply|not eligible)[\s\S]*\bPRESTO ticket\b/iu,
} satisfies Record<Field, RegExp>;

function supports(
  field: Field,
  document: keyof Sources,
  source: string,
  quote: string,
  start: number,
) {
  if (!support[field].test(quote)) return false;
  if (field === 'effectiveDate')
    return document === 'launch' && /^February 23, 2024$/mu.test(source);
  if (field === 'municipalWindowMinutes') {
    const line = source.slice(
      source.lastIndexOf('\n', start) + 1,
      source.indexOf('\n', start + quote.length) < 0
        ? source.length
        : source.indexOf('\n', start + quote.length),
    );
    if (document === 'launch')
      return /York Region Transit.*within the two-hour/iu.test(line) && !/three-hour/iu.test(quote);
    const regional = source.indexOf(
      'How One Fare works with Brampton Transit, Durham Region Transit, MiWay and York Region Transit\nPay',
    );
    const go = source.indexOf('How One Fare works with GO Transit\nPay');
    return regional >= 0 && go > regional && start >= regional && start < go;
  }
  if (field === 'goTapWindowMinutes') {
    return document === 'current'
      ? /first tap onto GO Transit/iu.test(quote)
      : /GO Transit.*within a three-hour/iu.test(quote);
  }
  return true;
}

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');

function findSupportedSpan(field: Field, document: keyof Sources, source: string, quote: string) {
  const sequence = new RegExp(quote.trim().split(/\s+/u).map(escape).join('\\s+'), 'gu');
  const contextual = [...source.matchAll(sequence)].filter((item) =>
    supports(field, document, source, item[0], item.index),
  );
  if (contextual.length === 1)
    return { item: contextual[0]!, binding: 'SOURCE_WHITESPACE_OR_SCOPE' as const };
  if (document !== 'current' || (field !== 'cashExcluded' && field !== 'prestoTicketExcluded'))
    return null;
  const leaf = field === 'cashExcluded' ? 'Cash' : 'PRESTO Ticket';
  const header = 'One Fare does not apply when you pay with:';
  if (quote.trim().replace(/\s+/gu, ' ').toLowerCase() !== `${header} ${leaf}`.toLowerCase())
    return null;
  const matched = [
    ...source.matchAll(
      /^One Fare does not apply when you pay with:(?:\n(?:Cash|PRESTO Ticket))+$/gmu,
    ),
  ].filter((block) => block[0].split('\n').slice(1).includes(leaf));
  return matched.length === 1 ? { item: matched[0]!, binding: 'SOURCE_LIST_BLOCK' as const } : null;
}

export function evaluateTtcFullExtraction(
  answer: string,
  evidence: Sources,
  expected: Record<Field, string | number | boolean>,
  recover = false,
): Record<Field, FieldEvidence> {
  let decoded: unknown;
  try {
    const body = answer.trim().replace(/^```(?:json)?\s*([\s\S]+?)\s*```$/iu, '$1');
    decoded = JSON.parse(body);
  } catch {
    return Object.fromEntries(
      keys.map((key) => [key, { checked: false, reason: 'INVALID_JSON' }]),
    ) as Record<Field, FieldEvidence>;
  }
  const object = decoded as Record<
    string,
    { document?: unknown; quote?: unknown; value?: unknown }
  > | null;
  return Object.fromEntries(
    keys.map((field) => {
      const claim = object?.[field];
      if (!claim || claim.value !== expected[field])
        return [field, { checked: false, reason: 'VALUE_MISMATCH' }];
      const doc = claim.document;
      const quote = claim.quote;
      if (
        (doc !== 'launch' && doc !== 'current') ||
        typeof quote !== 'string' ||
        quote.length < 6 ||
        quote.length > 500
      )
        return [field, { checked: false, reason: 'INVALID_REFERENCE' }];
      const source = evidence[doc];
      const offset = source.indexOf(quote);
      if (offset < 0 || source.indexOf(quote, offset + 1) >= 0) {
        if (recover) {
          const repaired = findSupportedSpan(field, doc, source, quote);
          if (repaired) {
            const { item, binding } = repaired;
            return [
              field,
              {
                checked: true,
                reason: 'SUPPORTED',
                document: doc,
                start: unicodeLength(source.slice(0, item.index)),
                end: unicodeLength(source.slice(0, item.index + item[0].length)),
                binding,
              },
            ];
          }
        }
        return [field, { checked: false, reason: 'QUOTE_MISSING_OR_AMBIGUOUS', document: doc }];
      }
      const checked = supports(field, doc, source, quote, offset);
      return [
        field,
        {
          checked,
          reason: checked ? 'SUPPORTED' : 'SCOPE_MISMATCH',
          document: doc,
          start: unicodeLength(source.slice(0, offset)),
          end: unicodeLength(source.slice(0, offset + quote.length)),
          ...(checked ? { binding: 'VERBATIM' } : {}),
        },
      ];
    }),
  ) as Record<Field, FieldEvidence>;
}
