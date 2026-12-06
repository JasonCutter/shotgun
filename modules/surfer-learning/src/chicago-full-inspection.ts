import type { SurferCognitiveView } from '../../../packages/contracts/src/surfer-cognition.js';
import { sha256Text } from '../../../packages/contracts/src/document-evidence.js';
import { decodeSurferLearningCase, surferDigest, surferFailure } from '../../../packages/contracts/src/surfer-learning.js';
import { readChicagoFollowupEvidence } from './chicago-followup-evidence.js';

export const SURFER_CHICAGO_FULL_DOMAIN = 'chicago.canvass.reinspection.full-observations';
const header = 'Chicago follow-up full inspection records';
const itemHeader = header + ' with item-level follow-up';
const observationHeader = header + ' with witnessed follow-up';
const previousReport = /\b(?:INSPECTION\s+(?:REPORT\s*)?(?:NO\.?\s*|NUMBER\s*)?|REPORT\s*(?:NO\.?\s*|NUMBER\s*)?)#?\s*([0-9]{7})\b/giu;
const findingParagraph = /^(?<code>[1-9][0-9]?)\.\s+(?<text>.+)$/su;
const openFinding = /\b(?:NOT(?: YET)? CORRECTED|REMAINS UNCORRECTED|STILL (?:OBSERVED|PRESENT|UNRESOLVED))\b/giu;
const fixedFinding = /\b(?:WAS CORRECTED|CORRECTED (?:ON[ -]SITE|AT (?:THE )?TIME|DURING (?:THE )?(?:RE)?INSPECTION))\b/iu;
const findingReference = /(?:\bVIOLATIONS?\s*#?\s*|#\s*)([1-9][0-9]?)\b/giu;
const markedItem = /#\s*([1-9][0-9]?)\b(?!-\d)/gu;
const itemListEntry = /#\s*([1-9][0-9]?)\s*[-–]\s*(?=[1-9]-[0-9])/gu;
const observedItemListEntry = /(?:#\s*([1-9][0-9]?)\s*(?:[-–]{1,3}\s*(?=(?:[1-9]-[0-9]|OBSERVED|NOTED|MUST|FOUND))|(?=(?:OBSERVED|NOTED|MUST|FOUND)\b))|(?:^|[:;])\s*([1-9][0-9]?)\s*[-–]{1,3}\s*(?=(?:OBSERVED|NOTED|MUST|FOUND)\b))/giu;
const priorityFinding = /\bPRIORITY\s+(?!FOUNDATION\b)(?:VIOLATION\s+)?7-38-[0-9]{3}\b/iu;
const presentFinding = /\b(?:OBSERVED|FOUND|NOTED)\b/iu;
const dispositionText = /\b(?:FAILED INSPECTION|PASSED INSPECTION|PASS(?:ED)? WITH CONDITIONS|FAILED TO PASS|FAILURE OF INSPECTION|RESULTS?:\s*(?:FAIL|PASS))\b/iu;

const firstLine = (quote?: string) => quote?.split(/\r?\n/u, 1)[0];
export const isSurferChicagoFullInspection = (quote?: string) =>
  [header, itemHeader, observationHeader].includes(firstLine(quote) ?? '');

function inspectionParagraphs(notes: string) {
  return notes.split(' | ').map((raw) => {
    const match = findingParagraph.exec(raw)?.groups;
    if (!match || Number(match.code) > 64)
      throw surferFailure('Invalid Chicago inspection finding paragraph.');
    const comments = /\bComments:\s*([\s\S]*)$/iu.exec(match.text!)?.[1] ?? '';
    return { code: Number(match.code), comments };
  });
}

/** Correlate inspection items by code and require written, unambiguous correction evidence. */
export function readSurferChicagoCorrections(initialNotes: string, followupNotes: string, itemLevelReportId?: string, witnessed = false) {
  const baseline = new Set(inspectionParagraphs(initialNotes)
    .filter(({ code }) => code < 58 || code > 60).map(({ code }) => code));
  const statuses = new Map<number, Set<'OPEN' | 'CORRECTED'>>();
  const repeats = new Set<number>();
  let unresolvedPriority = false;
  const record = (code: number, open: boolean, fixed: boolean) => {
    if (!baseline.has(code)) return;
    const evidence = statuses.get(code) ?? new Set<'OPEN' | 'CORRECTED'>();
    if (open) evidence.add('OPEN');
    if (fixed) evidence.add('CORRECTED');
    statuses.set(code, evidence);
  };
  for (const { code, comments } of inspectionParagraphs(followupNotes)) {
    if (dispositionText.test(comments)) continue;
    const repeat = code >= 58 && code <= 60;
    if (repeat && itemLevelReportId) {
      const reports = [...new Set([...comments.matchAll(previousReport)].map((entry) => entry[1]))];
      if (reports.length && (reports.length !== 1 || reports[0] !== itemLevelReportId)) continue;
      const items = [...comments.matchAll(witnessed ? observedItemListEntry : itemListEntry)];
      if (items.length >= (witnessed ? 1 : 2) && reports[0] === itemLevelReportId) {
        repeats.add(code);
        const parent = comments.slice(0, items[0]!.index);
        const parentOpen = [...parent.matchAll(openFinding)].length > 0;
        for (const [index, item] of items.entries()) {
          const text = comments.slice(item.index, items[index + 1]?.index);
          record(Number(item[1] ?? item[2]), parentOpen || [...text.matchAll(openFinding)].length > 0,
            fixedFinding.test(text.replace(openFinding, '')));
        }
        continue;
      }
    }
    if (repeat) repeats.add(code);
    const codes = repeat
      ? [...new Set([...comments.matchAll(itemLevelReportId ? markedItem : findingReference)].map((match) => Number(match[1])))]
      : [code];
    const open = [...comments.matchAll(openFinding)].length > 0;
    const fixed = fixedFinding.test(comments.replace(openFinding, ''));
    if (itemLevelReportId && !repeat && !fixed && presentFinding.test(comments) && priorityFinding.test(comments))
      unresolvedPriority = true;
    if (codes.length === 1) record(codes[0]!, open, fixed);
  }
  const findings = [...baseline].sort((a, b) => a - b).map((code) => {
    const evidence = statuses.get(code);
    const state = evidence?.size === 1 ? [...evidence][0]! : 'UNSPECIFIED';
    return { code, state } as const;
  });
  return { findings, repeats, unresolvedPriority };
}

function isoDate(date: string) {
  return /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/u.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
}

function readRecord(line: string, profile: 'legacy' | 'items' | 'witnessed') {
  const invalid = () => surferFailure('Invalid full Chicago inspection pair.');
  let data: unknown;
  try {
    data = JSON.parse(line);
  } catch {
    throw invalid();
  }
  if (!Array.isArray(data) || data.length !== 8 || data.some((value) => typeof value !== 'string'))
    throw invalid();
  const [license, initialId, initialDate, initialNotes, followupId, followupDate, followupNotes, result] =
    data as [string, string, string, string, string, string, string, string];
  if (
    !/^[1-9][0-9]{0,9}$/u.test(license) ||
    [initialId, followupId].some((id) => !/^[0-9]{7}$/u.test(id)) || initialId === followupId ||
    !isoDate(initialDate) || !isoDate(followupDate) || initialDate >= followupDate ||
    !initialNotes || !followupNotes || initialNotes.length > 12_000 || followupNotes.length > 12_000 ||
    ![...followupNotes.matchAll(previousReport)].some((match) => match[1] === initialId) ||
    (result !== 'Fail' && result !== 'Pass w/ Conditions')
  ) throw invalid();
  const { findings, repeats, unresolvedPriority } = readSurferChicagoCorrections(
    initialNotes, followupNotes, profile === 'legacy' ? undefined : initialId, profile === 'witnessed',
  );
  const count = (state: typeof findings[number]['state']) =>
    Math.min(4, findings.filter((finding) => finding.state === state).length);
  const elapsed = (Date.parse(followupDate) - Date.parse(initialDate)) / 86_400_000;
  const evidence = profile === 'witnessed' ? readChicagoFollowupEvidence(followupNotes, initialId) : [];
  const has = (kind: typeof evidence[number]['kind']) => evidence.some((entry) => entry.kind === kind);
  return {
    license, initialId, followupId, observedOutcome: result === 'Fail',
    features: profile === 'witnessed' ? {
      repeatPriority: { value: repeats.has(58) },
      repeatFoundation: { value: repeats.has(59) },
      repeatCore: { value: repeats.has(60) },
      unresolvedPriority: { value: unresolvedPriority },
      priorHasMultipleOpenItems: { value: count('OPEN') >= 2 },
      onsiteCorrection: { value: has('ON_SITE_CORRECTION') },
      followupDeadline: { value: has('FOLLOWUP_DEADLINE') },
      rodentInPreparation: { value: has('RODENT_IN_PREPARATION') },
    } : profile === 'items' ? {
      repeatPriority: { value: repeats.has(58) },
      repeatFoundation: { value: repeats.has(59) },
      repeatCore: { value: repeats.has(60) },
      unresolvedPriority: { value: unresolvedPriority },
      priorHasOpenItem: { value: count('OPEN') > 0 },
      priorHasCorrectedItem: { value: count('CORRECTED') > 0 },
      priorHasUnspecifiedItem: { value: count('UNSPECIFIED') > 0 },
      priorHasMultipleOpenItems: { value: count('OPEN') >= 2 },
    } : {
      repeatPriority: { value: repeats.has(58) },
      repeatFoundation: { value: repeats.has(59) },
      repeatCore: { value: repeats.has(60) },
      priorOpenCount: { value: count('OPEN') },
      priorCorrectedCount: { value: count('CORRECTED') },
      priorUnspecifiedCount: { value: count('UNSPECIFIED') },
      openVentilation: { value: findings.some(({ code, state }) => code === 56 && state === 'OPEN') },
      elapsedBand: { value: elapsed <= 7 ? 0 : elapsed <= 14 ? 1 : elapsed <= 30 ? 2 : 3 },
    },
  };
}

export function readSurferChicagoFullCases(
  datasetId: string,
  view: SurferCognitiveView,
  partition: 'development' | 'locked',
) {
  const first = view.anchors[0];
  const invalid = () => surferFailure('Full Chicago inspection requires a complete current Source with independent cases.');
  if (!first || !isSurferChicagoFullInspection(first.rawLiteral) || first.scope.spaceId !== view.basis.authority.projectId)
    throw invalid();
  const { sourceId, sourceVersionId, evidenceId, sourceContentHash } = first.source;
  const scope = surferDigest(first.scope);
  let end = 0;
  for (const part of view.anchors) {
    if (part.position.start !== end ||
        part.source.sourceId !== sourceId || part.source.sourceVersionId !== sourceVersionId ||
        part.source.evidenceId !== evidenceId || part.source.sourceContentHash !== sourceContentHash ||
        surferDigest(part.scope) !== scope) throw invalid();
    end = part.position.end;
  }
  const text = view.anchors.map(({ rawLiteral }) => rawLiteral).join('');
  if (sha256Text(text) !== sourceContentHash) throw invalid();
  const heading = firstLine(first.rawLiteral);
  const profile = heading === observationHeader ? 'witnessed' : heading === itemHeader ? 'items' : 'legacy';
  const records = text.split(/\r?\n/u).slice(1).map((line) => readRecord(line, profile));
  const count = partition === 'development' ? 32 : 16;
  if (records.length !== count || new Set(records.map(({ license }) => license)).size !== count ||
      new Set(records.flatMap(({ initialId, followupId }) => [initialId, followupId])).size !== count * 2 ||
      !records.some(({ observedOutcome }) => observedOutcome) || !records.some(({ observedOutcome }) => !observedOutcome))
    throw invalid();
  return records.map((row) => decodeSurferLearningCase({
    schemaVersion: '1.0.0',
    caseId: datasetId + ':' + partition + ':CHI-' + row.followupId,
    eventGroup: 'chicago:license:' + row.license,
    domain: SURFER_CHICAGO_FULL_DOMAIN,
    scope: first.scope,
    features: row.features,
    observedOutcome: row.observedOutcome,
    witnesses: [{ sourceId, sourceVersionId, evidenceId, materialDigest: sourceContentHash }],
  }));
}
