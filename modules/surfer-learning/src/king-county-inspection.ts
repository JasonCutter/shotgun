import { sha256Text, unicodeLength } from '../../../packages/contracts/src/document-evidence.js';
import type { SurferCognitiveView } from '../../../packages/contracts/src/surfer-cognition.js';
import { decodeSurferLearningCase, surferDigest, surferFailure } from '../../../packages/contracts/src/surfer-learning.js';
import { decodeSurferRuleObservation } from '../../../packages/contracts/src/surfer-rule-review.js';

export const SURFER_KING_COUNTY_INSPECTION_DOMAIN = 'king.county.routine.food-inspection';

const routine = 'Routine Inspection/Field Review';
const classification = 'General Food Services';
const categoryHeader = 'King County routine inspection findings by category\n';

export function isSurferKingCountyInspection(text?: string) {
  if (!text) return false;
  const payload = text.startsWith(categoryHeader) ? text.slice(categoryHeader.length) : text;
  return /^\s*\[\s*\{/u.test(payload) && payload.includes('"inspection_serial_num"') &&
    payload.includes('"business_id"') && payload.includes('"violation_points"') && payload.includes(routine);
}

type Inspection = {
  business: string;
  date: string;
  total: number;
  outcome: boolean;
  red: number;
  blue: number;
  redPresent: boolean;
  empty: boolean;
};

/** Consume the original published projection. Equal line items retain their recorded multiplicity. */
export function readSurferKingCountyInspectionCases(
  datasetId: string,
  view: SurferCognitiveView,
  partition: 'development' | 'locked' | 'review',
) {
  const invalid = () => surferFailure('King County inspection requires complete, consistent routine inspection rows.');
  const first = view.anchors[0];
  if (!first || !isSurferKingCountyInspection(first.rawLiteral) || first.scope.spaceId !== view.basis.authority.projectId)
    throw invalid();
  const { sourceId, sourceVersionId, evidenceId, sourceContentHash } = first.source;
  const scope = surferDigest(first.scope);
  let end = 0;
  for (const anchor of view.anchors) {
    if (anchor.position.start !== end || anchor.position.end - end !== unicodeLength(anchor.rawLiteral) ||
        anchor.source.sourceId !== sourceId || anchor.source.sourceVersionId !== sourceVersionId ||
        anchor.source.evidenceId !== evidenceId || anchor.source.sourceContentHash !== sourceContentHash ||
        surferDigest(anchor.scope) !== scope) throw invalid();
    end = anchor.position.end;
  }
  const raw = view.anchors.map(({ rawLiteral }) => rawLiteral).join('');
  if (raw.length > 24_000 || sha256Text(raw) !== sourceContentHash) throw invalid();
  const byCategory = raw.startsWith(categoryHeader);
  let rows: unknown;
  try { rows = JSON.parse(byCategory ? raw.slice(categoryHeader.length) : raw); } catch { throw invalid(); }
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > 128) throw invalid();

  const inspections = new Map<string, Inspection>();
  for (const row of rows) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw invalid();
    const { business_id: business, inspection_serial_num: id, inspection_date: date, inspection_type: kind,
      classification: category, inspection_score: score, inspection_result: result,
      violation_type: severity, violation_points: points } = row as Record<string, unknown>;
    if (typeof business !== 'string' || !/^PFE-PR-[0-9]{1,12}$/u.test(business) ||
        typeof id !== 'string' || !/^PFE-RT-[0-9]{1,12}-[0-9]{4}$/u.test(id) ||
        typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}T00:00:00\.000$/u.test(date) ||
        kind !== routine || category !== classification ||
        typeof score !== 'string' || !/^(?:0|[1-9][0-9]{0,3})(?:\.00)?$/u.test(score) ||
        typeof points !== 'string' || !/^(?:0|[1-9][0-9]{0,3})$/u.test(points) ||
        (severity !== 'RED' && severity !== 'BLUE' && !(severity === undefined && points === '0')) ||
        (result !== 'Satisfactory' && result !== 'Unsatisfactory')) throw invalid();
    const day = new Date(date + 'Z');
    if (!Number.isFinite(day.getTime()) || day.toISOString() !== date + 'Z') throw invalid();

    const total = Number(score);
    const outcome = result === 'Unsatisfactory';
    const prior = inspections.get(id);
    if (prior && (prior.business !== business || prior.date !== date || prior.total !== total ||
        prior.outcome !== outcome || prior.empty || severity === undefined)) throw invalid();
    const record = prior ?? { business, date, total, outcome, red: 0, blue: 0, redPresent: false, empty: severity === undefined };
    if (severity === 'RED') {
      record.red += Number(points);
      record.redPresent = true;
    }
    if (severity === 'BLUE') record.blue += Number(points);
    inspections.set(id, record);
  }
  const values = [...inspections.values()];
  const expected = partition === 'development' ? 32 : partition === 'locked' ? 16 : 1;
  if (values.length !== expected ||
      new Set(values.map(({ business }) => business)).size !== values.length ||
      values.some(({ red, blue, total }) => red + blue !== total) ||
      (partition === 'review' ? !byCategory : !values.some(({ outcome }) => outcome) ||
        !values.some(({ outcome }) => !outcome))) throw invalid();
  return [...inspections].map(([id, record]) => decodeSurferLearningCase({
    schemaVersion: '1.0.0',
    caseId: `${datasetId}:${partition}:${id}`,
    eventGroup: `king-county:business:${record.business}`,
    domain: SURFER_KING_COUNTY_INSPECTION_DOMAIN,
    scope: first.scope,
    features: byCategory ? { redPresent: { value: record.redPresent } }
      : { red: { value: record.red, unit: 'points' }, blue: { value: record.blue, unit: 'points' } },
    observedOutcome: record.outcome,
    witnesses: [{ sourceId, sourceVersionId, evidenceId, materialDigest: sourceContentHash }],
  }));
}

export function readSurferKingCountyReview(view: SurferCognitiveView, datasetId: string) {
  const [record] = readSurferKingCountyInspectionCases(datasetId, view, 'review');
  return decodeSurferRuleObservation({
    schemaVersion: '1.0.0', contract: 'surfer.rule-observation.v1', datasetId,
    eventId: record!.caseId, eventGroup: record!.eventGroup, domain: record!.domain,
    features: record!.features, observedOutcome: record!.observedOutcome,
  });
}
