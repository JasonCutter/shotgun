import { parseSurferLiteral } from '../../../modules/surfer-core/src/cognition.js';
import {
  surferDigest,
  surferFailure,
  type SurferObservation,
} from '../../../packages/contracts/src/surfer-learning.js';
import type { SurferAskRule } from '../../../packages/contracts/src/surfer-ask-memory.js';
import {
  isSurferElevatorReinspectionQuestion,
  isSurferEnvironmentalObservationQuestion,
  isSurferObservationQuestion,
  SURFER_ENVIRONMENT_EXPOSURE_DOMAIN,
} from '../../../packages/contracts/src/surfer-ask-observation.js';
import { canonicalDecimal } from './ask-rule-grounding.js';
import { readSurferElevatorAskNote, SURFER_ELEVATOR_MAINTENANCE_DOMAIN } from '../../../modules/surfer-learning/src/elevator-maintenance-records.js';
import { readSurferEnvironmentalObservation } from './ask-environment-observation.js';
import {
  isSurferGateArrivalQuestion,
  isSurferGateArrivalSource,
  readSurferGateArrivalInquiry,
  SURFER_GATE_ARRIVAL_DOMAIN,
} from '../../../modules/surfer-learning/src/gate-arrival-records.js';

type Citation = SurferAskRule['citations'][number];
type Observation = NonNullable<SurferAskRule['sourceObservation']>;
export type SurferObservationCitation = Citation & {
  pdf?: Observation['records'][number]['pdf'];
  continuation?: readonly Citation[];
};

function readEnvironmentalCitation(question: string, citation: SurferObservationCitation) {
  return citation.continuation?.length
    ? readSurferEnvironmentalObservation(
        question,
        [citation.quote, ...citation.continuation.map(({ quote }) => quote)].join('\n\n'),
        citation.pdf?.paginationEvidenceIds
          ? 'INDEXED_PDF_NUMBERED_PAGE_BREAK'
          : 'INDEXED_PDF_CONTINUATION',
      )
    : readSurferEnvironmentalObservation(question, citation.quote);
}
const recordIdPattern = '[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}';
const header = new RegExp(
  String.raw`^(?:Observation|관측 기록): (${recordIdPattern})\r?\n(?:Rule domain|규칙 영역): ([a-z0-9][a-z0-9.-]{0,95})\r?\n`,
);

export function readSurferSourceObservation(quote: string) {
  if (quote.length > 2048) return undefined;
  if (isSurferGateArrivalSource(quote)) return readSurferGateArrivalInquiry(quote);
  const match = header.exec(quote);
  if (!match) return readSurferElevatorAskNote(quote);
  const entries = new Map<string, string[]>();
  for (const line of quote.slice(match[0].length).trim().split(/\r?\n/)) {
    if (!line.trim()) continue;
    const field = /^([a-zA-Z][a-zA-Z0-9_]{0,63}):[ \t]+([^\r\n]+)$/u.exec(line);
    if (!field) return undefined;
    const key = field[1]!;
    entries.set(key, [...(entries.get(key) ?? []), field[2]!.trim()]);
  }
  return { recordId: match[1]!, domain: match[2]!, entries, reasons: [] as string[] };
}

export function groundSurferSourceObservation(
  question: string,
  domain: string,
  fields: SurferAskRule['fields'],
  citations: readonly SurferObservationCitation[],
) {
  if (!isSurferObservationQuestion(question) ||
      (domain === SURFER_GATE_ARRIVAL_DOMAIN && !isSurferGateArrivalQuestion(question)) ||
      ((domain === SURFER_ELEVATOR_MAINTENANCE_DOMAIN) !== isSurferElevatorReinspectionQuestion(question)))
    return undefined;
  const environmental =
    domain === SURFER_ENVIRONMENT_EXPOSURE_DOMAIN &&
    isSurferEnvironmentalObservationQuestion(question);
  const candidates = citations.flatMap((citation) => {
    const parsed =
      readSurferSourceObservation(citation.quote) ??
      (environmental ? readEnvironmentalCitation(question, citation) : undefined);
    const record =
      environmental && citation.pdf && !citation.pdf.completeScope
        ? {
            recordId: parsed?.recordId ?? 'environmental-report',
            domain,
            reasons: ['PDF_ENVIRONMENTAL_SCOPE_UNRESOLVED'],
            entries: new Map<string, string[]>(),
          }
        : parsed;
    return record?.domain === domain ? [{ citation, record }] : [];
  });
  const scoped = candidates.filter(
    ({ record }) => !record.reasons.includes('ENVIRONMENTAL_SCOPE_NOT_FOUND'),
  );
  const matching = environmental && scoped.length ? scoped : candidates;
  if (!matching.length) return undefined;
  const requested = new Set(
    environmental
      ? []
      : [
          ...question.matchAll(
            new RegExp(
              String.raw`(?:기록|\brecord)\s+(${recordIdPattern})(?![a-zA-Z0-9_-])`,
              'giu',
            ),
          ),
        ].map((match) => match[1]!),
  );
  const selected =
    requested.size === 1
      ? matching.filter(({ record }) => requested.has(record.recordId))
      : matching;
  const features: Record<string, SurferObservation> = {};
  const reasons: string[] = [];
  const observation = {
    revision: 'surfer.ask-source-observation.v1' as const,
    questionDigest: surferDigest(question),
    records: (selected.length ? selected : matching).map(({ citation, record }) => ({
      recordId: record.recordId,
      evidenceId: citation.evidenceId,
      ...(citation.pdf ? { pdf: citation.pdf } : {}),
    })),
  };
  if (!selected.length) reasons.push('REQUESTED_SOURCE_OBSERVATION_MISSING');
  else if (selected.length !== 1 || requested.size > 1)
    reasons.push('AMBIGUOUS_SOURCE_OBSERVATION');
  else {
    const { entries, reasons: reportReasons } = selected[0]!.record;
    reasons.push(...reportReasons);
    for (const field of fields) {
      const literals = entries.get(field.name) ?? [];
      if (!literals.length) {
        reasons.push('MISSING_SOURCE_PREMISE:' + field.name);
        continue;
      }
      if (literals.length !== 1) {
        reasons.push('CONFLICTING_SOURCE_PREMISE:' + field.name);
        continue;
      }
      const parsed = parseSurferLiteral(literals[0]!);
      if (
        (parsed.kind !== 'NUMBER' && parsed.kind !== 'BOOLEAN' && parsed.kind !== 'TEXT') ||
        parsed.kind !== field.type ||
        (parsed.kind === 'NUMBER' ? parsed.unit : null) !== field.unit
      ) {
        reasons.push('SOURCE_PREMISE_TYPE_OR_UNIT_MISMATCH:' + field.name);
        continue;
      }
      if (parsed.kind === 'NUMBER') {
        const value = Number(parsed.decimal);
        if (
          !Number.isFinite(value) ||
          canonicalDecimal(String(value)) !== canonicalDecimal(parsed.decimal)
        ) {
          reasons.push('SOURCE_PREMISE_TYPE_OR_UNIT_MISMATCH:' + field.name);
          continue;
        }
        features[field.name] = { value, ...(parsed.unit === null ? {} : { unit: parsed.unit }) };
      } else {
        features[field.name] = { value: parsed.value };
      }
    }
  }
  return { observation, features, reasons };
}

export function assertSurferSourceObservationRule(question: string, rule: SurferAskRule) {
  const records = new Map(
    rule.sourceObservation?.records.map((record) => [record.evidenceId, record]),
  );
  const citations = new Map(rule.citations.map((citation) => [citation.evidenceId, citation]));
  const observations = [...records.values()].map(({ evidenceId, pdf }) => {
    const primary = citations.get(evidenceId);
    if (!primary) throw surferFailure('Ask Source observation has no pinned evidence.');
    const onSameSource = (id: string) => {
      const citation = citations.get(id);
      if (
        !citation ||
        citation.sourceId !== primary.sourceId ||
        citation.sourceVersionId !== primary.sourceVersionId ||
        citation.revisionId !== primary.revisionId
      )
        throw surferFailure('Ask PDF evidence is outside the pinned SourceVersion.');
      return citation;
    };
    const continuation = pdf?.continuationEvidenceIds?.map(onSameSource) ?? [];
    const report = { ...primary, ...(pdf ? { pdf } : {}), continuation };
    if (pdf?.paginationEvidenceIds) {
      const [scope, first, second] = pdf.paginationEvidenceIds.map(onSameSource);
      const locations = readEnvironmentalCitation(question, report)?.locations;
      if (
        !locations?.pageBreak ||
        !scope?.quote.includes(locations.scope.quote) ||
        !first?.quote.includes(locations.pageBreak.fragments[0].quote) ||
        !second?.quote.includes(locations.pageBreak.fragments[1].quote)
      )
        throw surferFailure('Ask PDF split measurement differs from the pinned report evidence.');
    }
    if (pdf?.measurementEvidenceId) {
      const sentence = onSameSource(pdf.measurementEvidenceId);
      const measurement = readEnvironmentalCitation(question, report)?.measurementQuote;
      if (
        !measurement ||
        !sentence.quote.includes(measurement) ||
        ![primary, ...continuation].some(({ quote }) => quote.includes(sentence.quote))
      )
        throw surferFailure('Ask PDF measurement differs from the pinned report evidence.');
    }
    return report;
  });
  const grounded = groundSurferSourceObservation(question, rule.domain, rule.fields, observations);
  const premises = Object.fromEntries(
    rule.premises.map(({ name, value, unit }) => [
      name,
      { value, ...(unit === null ? {} : { unit }) },
    ]),
  );
  if (
    !grounded ||
    surferDigest(grounded.observation) !== surferDigest(rule.sourceObservation) ||
    surferDigest(grounded.features) !== surferDigest(premises) ||
    grounded.reasons.some((reason) => !rule.reasons.includes(reason))
  )
    throw surferFailure('Ask rule values differ from the pinned Source observation.');
}
