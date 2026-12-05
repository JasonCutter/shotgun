import type { SurferCognitiveView } from '../../../packages/contracts/src/surfer-cognition.js';
import { sha256Text } from '../../../packages/contracts/src/document-evidence.js';
import {
  decodeSurferLearningCase,
  surferDigest,
  surferFailure,
} from '../../../packages/contracts/src/surfer-learning.js';

export const SURFER_CHICAGO_REINSPECTION_DOMAIN = 'chicago.canvass.reinspection-disposition';
const header = 'Chicago follow-up inspection records';
const extendedHeader = header + ' with observation markers';
const repairHeader = header + ' with repeated findings and timing';
const outcomeWord =
  /\b(?:FAILED INSPECTION|PASSED INSPECTION|PASS(?:ED)? WITH CONDITIONS|FAILED TO PASS|FAILURE OF INSPECTION|RESULTS?:\s*(?:FAIL|PASS))\b/iu;
const reference =
  /\b(?:INSPECTION\s+(?:REPORT\s*)?(?:NO\.?\s*|NUMBER\s*)?|REPORT\s*(?:NO\.?\s*|NUMBER\s*)?)#?\s*([0-9]{7})\b/giu;
const firstLine = (quote?: string) => quote?.split(/\r?\n/u)[0];

export function isSurferChicagoReinspection(quote?: string) {
  const first = firstLine(quote);
  return first === header || first === extendedHeader || first === repairHeader;
}

type RecordRow = {
  license: string;
  initialId: string;
  initialDate: string;
  initialObservation: string;
  followupId: string;
  followupDate: string;
  followupObservation: string;
  codes: number[];
  disposition: 'Fail' | 'Pass w/ Conditions';
};

function validDate(date: unknown): date is string {
  return (
    typeof date === 'string' &&
    /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/u.test(date) &&
    Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().slice(0, 10) === date
  );
}

function readRow(line: string): RecordRow {
  const invalid = () => surferFailure('Invalid Chicago follow-up inspection record.');
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    throw invalid();
  }
  if (!Array.isArray(value) || value.length !== 9) throw invalid();
  const [
    license,
    initialId,
    initialDate,
    initialObservation,
    followupId,
    followupDate,
    followupObservation,
    codes,
    disposition,
  ] = value;
  const row: RecordRow = {
    license,
    initialId,
    initialDate,
    initialObservation,
    followupId,
    followupDate,
    followupObservation,
    codes,
    disposition,
  };
  if (
    typeof row.license !== 'string' ||
    !/^[1-9][0-9]{0,9}$/u.test(row.license) ||
    [row.initialId, row.followupId].some(
      (id) => typeof id !== 'string' || !/^[0-9]{7}$/u.test(id),
    ) ||
    row.initialId === row.followupId ||
    !validDate(row.initialDate) ||
    !validDate(row.followupDate) ||
    row.initialDate >= row.followupDate ||
    typeof row.initialObservation !== 'string' ||
    !row.initialObservation.trim() ||
    row.initialObservation.length > 280 ||
    typeof row.followupObservation !== 'string' ||
    !row.followupObservation.trim() ||
    row.followupObservation.length > 480 ||
    outcomeWord.test(row.initialObservation) ||
    outcomeWord.test(row.followupObservation) ||
    ![...row.followupObservation.matchAll(reference)].some((match) => match[1] === row.initialId) ||
    !Array.isArray(row.codes) ||
    !row.codes.length ||
    row.codes.length > 25 ||
    row.codes.some(
      (code, index) =>
        !Number.isInteger(code) ||
        code < 1 ||
        code > 64 ||
        (index > 0 && code <= row.codes[index - 1]!),
    ) ||
    (row.disposition !== 'Fail' && row.disposition !== 'Pass w/ Conditions')
  )
    throw invalid();
  return row;
}

function inspectionFeatures(row: RecordRow, profile: 'base' | 'extended' | 'repair') {
  const elapsedDays = (Date.parse(row.followupDate) - Date.parse(row.initialDate)) / 86_400_000;
  return {
    repeatPriority: { value: row.codes.includes(58) },
    repeatFoundation: { value: row.codes.includes(59) },
    repeatCore: { value: row.codes.includes(60) },
    ...(profile === 'base'
      ? {}
      : {
          pestFinding: { value: row.codes.includes(38) },
          correctionDuringVisit: {
            value: /\b(?:C\.?O\.?S\.?|CORRECTED (?:ON SITE|DURING INSPECTION|AT TIME))\b/iu.test(
              row.followupObservation,
            ),
          },
          otherViolationBand: {
            value: Math.min(3, row.codes.filter((code) => code < 58 || code > 60).length),
          },
        }),
    ...(profile === 'repair'
      ? {
          repeatedVentilation: {
            value:
              /\b(?:VIOLATION\s*#\s*56\b|(?:VENTILATION|UNVENTED|EXTRACTOR|MISSING HOOD)\b)/iu.test(
                row.followupObservation,
              ),
          },
          elapsedBand: {
            value: elapsedDays <= 7 ? 0 : elapsedDays <= 14 ? 1 : elapsedDays <= 30 ? 2 : 3,
          },
        }
      : {}),
  };
}

export function readSurferChicagoDiagnosticCase(
  line: string,
  profile: 'base' | 'extended' | 'repair',
) {
  const row = readRow(line);
  return {
    features: inspectionFeatures(row, profile),
    observedOutcome: row.disposition === 'Fail',
  };
}

export function readSurferChicagoCases(
  datasetId: string,
  view: SurferCognitiveView,
  partition: 'development' | 'locked',
) {
  const first = view.anchors[0];
  const preface = firstLine(first?.rawLiteral);
  if (
    !first ||
    !isSurferChicagoReinspection(preface) ||
    view.anchors.length !== 16 ||
    first.scope.spaceId !== view.basis.authority.projectId ||
    view.anchors.some(
      ({ source, scope }) =>
        source.sourceId !== first.source.sourceId ||
        source.sourceVersionId !== first.source.sourceVersionId ||
        source.evidenceId !== first.source.evidenceId ||
        surferDigest(scope) !== surferDigest(first.scope),
    ) ||
    !['\n', '\r\n'].some(
      (delimiter) =>
        sha256Text(view.anchors.map(({ rawLiteral }) => rawLiteral).join(delimiter)) ===
        first.source.sourceContentHash,
    )
  )
    throw surferFailure('Chicago reinspection requires all passages of the current Source.');
  const rows = view.anchors.flatMap((anchor, passage) =>
    anchor.rawLiteral.split(/\r?\n/u).flatMap((line, index) => {
      if (passage === 0 && index === 0) return [];
      const row = readRow(line);
      const { sourceId, sourceVersionId, evidenceId, sourceContentHash } = anchor.source;

      return [
        decodeSurferLearningCase({
          schemaVersion: '1.0.0',
          caseId: datasetId + ':' + partition + ':CHI-' + row.followupId,
          eventGroup: 'chicago:license:' + row.license,
          domain: SURFER_CHICAGO_REINSPECTION_DOMAIN,
          scope: anchor.scope,
          features: inspectionFeatures(
            row,
            preface === repairHeader ? 'repair' : preface === extendedHeader ? 'extended' : 'base',
          ),
          observedOutcome: row.disposition === 'Fail',
          witnesses: [{ sourceId, sourceVersionId, evidenceId, materialDigest: sourceContentHash }],
        }),
      ];
    }),
  );
  const count = partition === 'development' ? 32 : 16;
  if (
    rows.length !== count ||
    new Set(rows.map(({ eventGroup }) => eventGroup)).size !== count ||
    new Set(rows.map(({ caseId }) => caseId)).size !== count ||
    !rows.some(({ observedOutcome }) => observedOutcome) ||
    !rows.some(({ observedOutcome }) => !observedOutcome)
  )
    throw surferFailure(
      'Chicago reinspection needs disjoint license groups and both recorded outcomes.',
    );
  return rows;
}
