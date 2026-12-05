import { sha256Text } from '../../../packages/contracts/src/document-evidence.js';
import { decodeSurferRuleObservation } from '../../../packages/contracts/src/surfer-rule-review.js';
import type { SurferCognitiveView } from '../../../packages/contracts/src/surfer-cognition.js';
import {
  decodeSurferLearningCase,
  surferDigest,
  surferFailure,
} from '../../../packages/contracts/src/surfer-learning.js';

export const SURFER_STEEL_DOMAIN = 'steel.surface.defect';
export const SURFER_STEEL_LUMINOSITY = 'uci198:minimum-luminosity:v1';
const header = '# UCI 198 Faults.NNA';
const dirtinessHeader = header + ' K_Scatch or Dirtiness';
const dirtinessScenario = 'UCI-198-Steel-Faults-Dirtiness-or-KScratch-v1';
const scenario = 'UCI-198-Steel-Faults-Stains-or-KScratch-v1';
const supplementHeader = header + ' Minimum luminosity';
const firstLine = (text?: string) => text?.split(/\r?\n/u)[0]?.trim();
export const isSurferSteelStainsSource = (text?: string) => firstLine(text) === header;
export const isSurferSteelSupplement = (text?: string) => firstLine(text) === supplementHeader;
const numeric = /^-?\d+(?:\.\d+)?$/u;
export const isSurferSteelFaultSource = (quote: string | undefined) => {
  const first = quote?.split(/\r?\n/u)[0]?.trim();
  return first === header || first === dirtinessHeader;
};

/** Read UCI-format rows with the existing area feature and explicit task scope. */
function readSteelFaultEntries(
  datasetId: string,
  view: SurferCognitiveView,
  partition: 'development' | 'locked' | 'future' | 'counterexample' | 'supplement',
) {
  const first = firstLine(view.anchors[0]?.rawLiteral);
  const dirtiness = first === dirtinessHeader;
  const supplemental = partition === 'supplement';
  const withLuminosity = partition === 'future' || supplemental;
  if (supplemental ? first !== supplementHeader : first !== header && !dirtiness)
    throw surferFailure('Steel defect Source profile does not match its role.');
  const negativeClass = dirtiness ? 4 : 3;
  return view.anchors.flatMap((anchor, passage) =>
    anchor.rawLiteral.split(/\r?\n/u).flatMap((line, index) => {
      if (!line.trim() || (passage === 0 && index === 0 && line.trim() === first)) return [];
      const tokens = line.trim().split('\t');
      const invalid = () => surferFailure('Invalid steel defect measurements or classification.');
      if (tokens.length !== 34 || tokens.some((value) => !numeric.test(value))) throw invalid();
      const fields = tokens.map(Number);
      const [xMin, xMax, yMin, yMax, area] = fields as [
        number,
        number,
        number,
        number,
        number,
        ...number[],
      ];
      const classifications = fields.slice(27);
      if (
        !fields.every(Number.isFinite) ||
        ![xMin, xMax, yMin, yMax, area].every(Number.isSafeInteger) ||
        xMin < 0 ||
        yMin < 0 ||
        xMax <= xMin ||
        yMax <= yMin ||
        area <= 0 ||
        classifications.some((value) => value !== 0 && value !== 1) ||
        classifications.reduce((count, value) => count + value, 0) !== 1 ||
        (classifications[2] !== 1 && classifications[negativeClass] !== 1) ||
        ((dirtiness || withLuminosity) &&
          (!Number.isSafeInteger(fields[8]) || fields[8]! < 0 || fields[8]! > 255))
      )
        throw invalid();
      const rectangle = BigInt(xMax - xMin) * BigInt(yMax - yMin);
      const pixels = BigInt(area);
      if (pixels > rectangle) throw invalid();
      const weight = (pixels * pixels) / rectangle;
      // Integer division matches the pinned feature calculation. Zero and one both yield band zero.
      const compactAreaBand = BigInt(weight).toString(2).length - 1;
      const identity = surferDigest(fields.slice(0, 27)).slice(7);
      const { sourceId, sourceVersionId, evidenceId, sourceContentHash } = anchor.source;
      return [
        {
          anchor,
          row: decodeSurferLearningCase({
            schemaVersion: '1.0.0',
            caseId: `${datasetId}:${partition}:${identity}`,
            eventGroup: `uci-198:measurements:${identity}`,
            domain: SURFER_STEEL_DOMAIN,
            scope: anchor.scope,
            features: {
              compactAreaBand: { value: compactAreaBand },
              ...(dirtiness || withLuminosity
                ? { minimumLuminosityBand: { value: Math.floor(fields[8]! / 16) } }
                : {}),
              scenario: { value: dirtiness ? dirtinessScenario : scenario },
            },
            observedOutcome: classifications[2] === 1,
            witnesses: [
              { sourceId, sourceVersionId, evidenceId, materialDigest: sourceContentHash },
            ],
          }),
        },
      ];
    }),
  );
}

export function readSurferSteelFaultRows(
  datasetId: string,
  view: SurferCognitiveView,
  partition: 'development' | 'locked' | 'future' | 'counterexample',
) {
  return readSteelFaultEntries(datasetId, view, partition).map(({ row }) => row);
}

function assertCompleteSteelMaterial(view: SurferCognitiveView) {
  const first = view.anchors[0];
  const material = view.anchors.map(({ rawLiteral }) => rawLiteral);
  if (
    !first ||
    first.scope.spaceId !== view.basis.authority.projectId ||
    view.anchors.some(
      ({ source, scope }) =>
        source.sourceId !== first.source.sourceId ||
        source.sourceVersionId !== first.source.sourceVersionId ||
        source.evidenceId !== first.source.evidenceId ||
        surferDigest(scope) !== surferDigest(first.scope),
    ) ||
    !['\n', '\r\n'].some(
      (separator) => sha256Text(material.join(separator)) === first.source.sourceContentHash,
    )
  )
    throw surferFailure('Steel measurements must cover one complete current Source.');
}

export function readSurferSteelFuture(datasetId: string, view: SurferCognitiveView) {
  if (!isSurferSteelStainsSource(view.anchors[0]?.rawLiteral))
    throw surferFailure('Steel replacement requires the same steel defect Source profile.');
  assertCompleteSteelMaterial(view);
  const rows = readSurferSteelFaultRows(datasetId, view, 'future');
  if (
    rows.length !== 16 ||
    new Set(rows.map(({ eventGroup }) => eventGroup)).size !== 16 ||
    !rows.some(({ observedOutcome }) => observedOutcome) ||
    !rows.some(({ observedOutcome }) => !observedOutcome)
  )
    throw surferFailure(
      'Steel replacement requires sixteen distinct measured outcomes of both classes.',
    );
  return rows;
}

export function readSurferSteelReview(view: SurferCognitiveView, datasetId: string) {
  assertCompleteSteelMaterial(view);
  const [row, extra] = readSurferSteelFaultRows(datasetId, view, 'counterexample');
  if (!row || extra) throw surferFailure('Steel review requires one measured defect.');
  return decodeSurferRuleObservation({
    schemaVersion: '1.0.0',
    contract: 'surfer.rule-observation.v1',
    datasetId,
    domain: row.domain,
    eventId: row.caseId,
    eventGroup: row.eventGroup,
    features: row.features,
    observedOutcome: row.observedOutcome,
  });
}

export function readSurferSteelMeasurements(view: SurferCognitiveView, datasetId: string) {
  assertCompleteSteelMaterial(view);
  return readSteelFaultEntries(datasetId, view, 'supplement').map(({ anchor, row }) => ({
    anchor,
    measurement: {
      eventGroup: row.eventGroup,
      features: { minimumLuminosityBand: row.features.minimumLuminosityBand! },
    },
  }));
}
