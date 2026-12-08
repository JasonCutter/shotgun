import { sha256Text, unicodeLength } from '../../../packages/contracts/src/document-evidence.js';
import type { SurferCognitiveView } from '../../../packages/contracts/src/surfer-cognition.js';
import type { SurferCaseInput } from '../../../packages/contracts/src/surfer-experiment.js';
import type { SurferLearningCase, SurferObservation, SurferRuleCandidate } from '../../../packages/contracts/src/surfer-learning.js';
import { decodeSurferLearningCase, surferDigest, surferFailure } from '../../../packages/contracts/src/surfer-learning.js';
import { applySurferIntegerBracket } from './bracketed-rule-application.js';
import { applySurferObservedRule } from './scoped-rule-application.js';
import { decodeSurferRuleObservation } from '../../../packages/contracts/src/surfer-rule-review.js';

export const SURFER_GATE_ARRIVAL_DOMAIN = 'bts.domestic.gate-arrival';
export const SURFER_GATE_ELAPSED_FEATURE = 'elapsedGateOffset';
const clockFeature = 'gateClockOffset';
const featureUnit = 'min';
const header = 'BTS destination gate records v1/';
type Role = 'development' | 'locked' | 'future' | 'review' | 'measurement' | 'inquiry';
const fields = 'ActualElapsedTime,ArrTime,CRSArrTime,CRSDepTime,CRSElapsedTime,Cancelled,DepDelay,DepTime,Diverted';
const flightKeys = 'CRSDepTime,Dest,FlightDate,Flight_Number_Reporting_Airline,Origin,Reporting_Airline';
const invalid = () => surferFailure('BTS gate evidence must contain complete, consistent destination observations.');
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const keys = (value: Record<string, unknown>) => Object.keys(value).sort().join(',');
const caseIdPattern = /^bts-gate-[a-f0-9]{24}$/u;
export const isSurferGateArrivalSource = (value?: string) => value?.startsWith(header) ?? false;

export function isSurferGateArrivalQuestion(question: string) {
  const text = question.trim();
  return /^(?:classify|determine|check) whether record bts-gate-[a-f0-9]{24} was a delayed gate arrival[.?]?$/iu.test(text) ||
    /^classify record bts-gate-[a-f0-9]{24} for destination gate delay[.?]?$/iu.test(text) ||
    /^기록 bts-gate-[a-f0-9]{24}의 도착 게이트 지연 여부를 판정해(?:줘|주세요)?[.?]?$/u.test(text);
}

function integer(value: unknown) {
  if (typeof value !== 'string' || !/^-?[0-9]{1,6}(?:\.00)?$/u.test(value)) throw invalid();
  return Number(value);
}

function minute(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}$/u.test(value)) throw invalid();
  const time = Number(value);
  if (time === 2400) return 0;
  const hours = Math.floor(time / 100), mins = time % 100;
  if (hours >= 24 || mins >= 60) throw invalid();
  return hours * 60 + mins;
}

// Keep five-minute intervals around schedule and retain two open-ended tail categories.
function offsetInterval(minutes: number): SurferObservation {
  return { value: Math.max(-20, Math.min(20, Math.floor(minutes / 5) * 5)), unit: featureUnit };
}

function readRow(line: string, withOutcome: boolean) {
  let v: unknown;
  try { v = JSON.parse(line); } catch { throw invalid(); }
  if (!record(v) ||
      keys(v) !== (withOutcome ? 'caseId,flight,observation,publisher,sourceLine' : 'caseId,flight,observation,sourceLine') ||
      typeof v.caseId !== 'string' || !caseIdPattern.test(v.caseId) ||
      !Number.isSafeInteger(v.sourceLine) || Number(v.sourceLine) < 2 ||
      !record(v.flight) || keys(v.flight) !== flightKeys ||
      !record(v.observation) || keys(v.observation) !== fields) throw invalid();
  const { Origin: origin, Dest: destination, FlightDate: date } = v.flight;
  if (typeof origin !== 'string' || typeof destination !== 'string' ||
      !/^[A-Z]{3}$/u.test(origin) || !/^[A-Z]{3}$/u.test(destination) || origin === destination ||
      typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(date) ||
      typeof v.flight.Reporting_Airline !== 'string' || !/^[A-Z0-9]{2,3}$/u.test(v.flight.Reporting_Airline) ||
      typeof v.flight.Flight_Number_Reporting_Airline !== 'string' ||
      !/^\d{1,5}$/u.test(v.flight.Flight_Number_Reporting_Airline)) throw invalid();
  const calendar = new Date(date + 'T00:00:00Z');
  if (!Number.isFinite(calendar.getTime()) || calendar.toISOString().slice(0, 10) !== date) throw invalid();
  const p = v.observation;
  const actualStart = minute(p.DepTime), scheduledStart = minute(p.CRSDepTime);
  const timeDifference = minute(p.ArrTime) - minute(p.CRSArrTime);
  const scheduledElapsed = integer(p.CRSElapsedTime), actualElapsed = integer(p.ActualElapsedTime);
  const departureDelta = integer(p.DepDelay);
  if (integer(p.Cancelled) !== 0 || integer(p.Diverted) !== 0 || p.CRSDepTime !== v.flight.CRSDepTime ||
      scheduledElapsed < 1 || actualElapsed < 1 || scheduledElapsed > 2880 || actualElapsed > 2880 ||
      Math.abs(departureDelta) > 2880 ||
      (departureDelta - (actualStart - scheduledStart)) % 1440 !== 0) throw invalid();
  const elapsedDifference = departureDelta + actualElapsed - scheduledElapsed;
  if ((elapsedDifference - timeDifference) % 1440 !== 0) throw invalid();
  let outcome: boolean | undefined;
  if (withOutcome) {
    const label = v.publisher;
    if (!record(label) || keys(label) !== 'ArrDel15,delayed' ||
        !['0.00', '1.00'].includes(String(label.ArrDel15)) ||
        label.delayed !== (label.ArrDel15 === '1.00')) throw invalid();
    outcome = label.delayed;
  }
  return {
    token: v.caseId,
    eventGroup: 'bts-gate:route:' + [origin, destination].sort().join('-'),
    sourceDigest: surferDigest({ caseId: v.caseId, sourceLine: v.sourceLine, flight: v.flight, observation: p }),
    outcome,
    initial: { [clockFeature]: offsetInterval(timeDifference) },
    additional: { [SURFER_GATE_ELAPSED_FEATURE]: offsetInterval(elapsedDifference) },
  };
}

function readDocument(text: string, role: Role) {
  const prefix = header + role + '\n';
  if (!text.startsWith(prefix) || text.length > 24_000) throw invalid();
  const labeled = role === 'development' || role === 'locked' || role === 'review';
  const rows = text.slice(prefix.length).trimEnd().split('\n').map((line) => readRow(line, labeled));
  const expected = role === 'development' ? 32 : role === 'locked' || role === 'future' ? 16 : role === 'measurement' ? 40 : 1;
  if (rows.length !== expected || new Set(rows.map(({ token }) => token)).size !== expected ||
      new Set(rows.map(({ eventGroup }) => eventGroup)).size !== expected) throw invalid();
  return rows;
}

function readView(view: SurferCognitiveView, role: Role) {
  const [first] = view.anchors;
  if (!first || first.scope.spaceId !== view.basis.authority.projectId) throw invalid();
  const { sourceId, sourceVersionId, evidenceId, sourceContentHash } = first.source;
  let end = 0;
  const scope = surferDigest(first.scope);
  for (const anchor of view.anchors) {
    if (anchor.position.start !== end || anchor.position.end - end !== unicodeLength(anchor.rawLiteral) ||
        anchor.source.sourceId !== sourceId || anchor.source.sourceVersionId !== sourceVersionId ||
        anchor.source.evidenceId !== evidenceId || anchor.source.sourceContentHash !== sourceContentHash ||
        surferDigest(anchor.scope) !== scope) throw invalid();
    end = anchor.position.end;
  }
  const text = view.anchors.map((anchor) => anchor.rawLiteral).join('');
  if (sha256Text(text) !== sourceContentHash) throw invalid();
  return { first, rows: readDocument(text, role),
    witness: { sourceId, sourceVersionId, evidenceId, materialDigest: sourceContentHash } };
}

export function readSurferGateArrivalCases(datasetId: string, view: SurferCognitiveView, role: 'development' | 'locked') {
  const { first, rows, witness } = readView(view, role);
  return rows.map((row) => decodeSurferLearningCase({
    schemaVersion: '1.0.0', caseId: datasetId + ':' + role + ':' + row.token,
    eventGroup: row.eventGroup, domain: SURFER_GATE_ARRIVAL_DOMAIN,
    scope: first.scope, features: row.initial, observedOutcome: row.outcome, witnesses: [witness],
  }));
}

export function readSurferGateArrivalFuture(datasetId: string, view: SurferCognitiveView): SurferCaseInput[] {
  const { first, rows, witness } = readView(view, 'future');
  return rows.map((row) => ({
    schemaVersion: '1.0.0', caseId: datasetId + ':future:' + row.token,
    eventGroup: row.eventGroup, domain: SURFER_GATE_ARRIVAL_DOMAIN, scope: first.scope,
    features: { ...row.initial, ...row.additional }, witnesses: [witness],
  }));
}

export function applySurferGateArrivalReplacement(
  candidate: SurferRuleCandidate,
  development: readonly SurferLearningCase[],
  features: Record<string, SurferObservation>,
) {
  const { expression } = candidate;
  if (candidate.domain !== SURFER_GATE_ARRIVAL_DOMAIN || expression.op !== 'gte' ||
      expression.left.op !== 'field' || expression.left.name !== SURFER_GATE_ELAPSED_FEATURE ||
      expression.right.op !== 'literal' || expression.right.unit !== featureUnit ||
      typeof expression.right.value !== 'number' || !Number.isSafeInteger(expression.right.value))
    return applySurferObservedRule(candidate, development, features);

  const valid = (v?: SurferObservation) => v?.unit === featureUnit && typeof v.value === 'number' &&
    Number.isInteger(v.value) && v.value >= -20 && v.value <= 20 && v.value % 5 === 0;
  const offset = features[SURFER_GATE_ELAPSED_FEATURE];
  if (Object.keys(features).length !== 2 || !valid(features[clockFeature]) || !valid(offset))
    return { outcome: 'UNKNOWN' as const, reasons: ['INVALID_GATE_ARRIVAL_OBSERVATION'], usedFeatures: [], operations: 0 };

  // The original clock stays required as a verified observation. Only the replacement's
  // elapsed coordinate determines its applicable numeric range.
  const rows = development.map((row) => ({
    ...row,
    features: { [SURFER_GATE_ELAPSED_FEATURE]: row.features[SURFER_GATE_ELAPSED_FEATURE]! },
    // Preparation appends the common elapsed Source witness after the original observation.
    witnesses: [...row.witnesses].reverse(),
  }));
  const { bracket: _bracket, ...result } = applySurferIntegerBracket(candidate, rows,
    { [SURFER_GATE_ELAPSED_FEATURE]: offset! });
  return result;
}

export function readSurferGateArrivalReview(view: SurferCognitiveView, datasetId: string) {
  const [row] = readView(view, 'review').rows;
  return decodeSurferRuleObservation({
    schemaVersion: '1.0.0', contract: 'surfer.rule-observation.v1', datasetId, domain: SURFER_GATE_ARRIVAL_DOMAIN,
    eventId: datasetId + ':review:' + row!.token, eventGroup: row!.eventGroup,
    features: row!.initial, observedOutcome: row!.outcome,
  });
}

export function readSurferGateArrivalMeasurements(
  view: SurferCognitiveView,
  origins: { training: SurferCognitiveView; reviews: readonly SurferCognitiveView[] },
) {
  const { first: anchor, rows } = readView(view, 'measurement');
  const original = [
    ...readView(origins.training, 'development').rows,
    ...origins.reviews.flatMap((review) => readView(review, 'review').rows),
  ];
  const rawByEvent = new Map(original.map(({ eventGroup, sourceDigest }) => [eventGroup, sourceDigest]));
  if (rows.length !== rawByEvent.size ||
      rows.some(({ eventGroup, sourceDigest }) => rawByEvent.get(eventGroup) !== sourceDigest))
    throw surferFailure('Gate elapsed observations must match the exact original flight rows.');
  return rows.map((row) => ({ anchor, measurement: { eventGroup: row.eventGroup, features: row.additional } }));
}

export function readSurferGateArrivalInquiry(quote: string) {
  if (!quote.startsWith(header + 'inquiry\n')) return undefined;
  try {
    const [row] = readDocument(quote, 'inquiry');
    const entries = new Map(Object.entries({ ...row!.initial, ...row!.additional }).map(
      ([name, { value, unit }]) => [name, [String(value) + ' ' + unit]],
    ));
    return { recordId: row!.token, domain: SURFER_GATE_ARRIVAL_DOMAIN, entries, reasons: [] as string[] };
  } catch {
    // Preserve the identified Source and abstain even if a clock or eligibility observation is missing.
    let row: unknown;
    try { row = JSON.parse(quote.slice((header + 'inquiry\n').length)); } catch { return undefined; }
    return record(row) && keys(row) === 'caseId,flight,observation,sourceLine' &&
      typeof row.caseId === 'string' && caseIdPattern.test(row.caseId)
      ? { recordId: row.caseId, domain: SURFER_GATE_ARRIVAL_DOMAIN, entries: new Map<string, string[]>(),
          reasons: ['INSUFFICIENT_GATE_ARRIVAL_OBSERVATIONS'] }
      : undefined;
  }
}
