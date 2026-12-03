import type { SurferCognitiveView } from '../../../packages/contracts/src/surfer-cognition.js';
import {
  decodeSurferLearningCase,
  surferDigest,
  surferFailure,
} from '../../../packages/contracts/src/surfer-learning.js';

const header = '# UCI 198 Faults.NNA';
const dirtinessHeader = header + ' K_Scatch or Dirtiness';
const dirtinessScenario = 'UCI-198-Steel-Faults-Dirtiness-or-KScratch-v1';
const scenario = 'UCI-198-Steel-Faults-Stains-or-KScratch-v1';
const numeric = /^-?\d+(?:\.\d+)?$/u;
export const isSurferSteelFaultSource = (quote: string | undefined) => {
  const first = quote?.split(/\r?\n/u)[0]?.trim();
  return first === header || first === dirtinessHeader;
};

/** Read UCI-format rows with the existing area feature and explicit task scope. */
export function readSurferSteelFaultRows(
  datasetId: string,
  view: SurferCognitiveView,
  partition: 'development' | 'locked',
) {
  const dirtiness = view.anchors[0]?.rawLiteral.split(/\r?\n/u)[0]?.trim() === dirtinessHeader;
  const negativeClass = dirtiness ? 4 : 3;
  return view.anchors.flatMap((anchor, passage) =>
    anchor.rawLiteral.split(/\r?\n/u).flatMap((line, index) => {
      if (!line.trim() || (passage === 0 && index === 0 && line.trim() === (dirtiness ? dirtinessHeader : header))) return [];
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
        (dirtiness && (!Number.isSafeInteger(fields[8]) || fields[8]! < 0 || fields[8]! > 255))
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
        decodeSurferLearningCase({
          schemaVersion: '1.0.0',
          caseId: `${datasetId}:${partition}:${identity}`,
          eventGroup: `uci-198:measurements:${identity}`,
          domain: 'steel.surface.defect',
          scope: anchor.scope,
          features: {
            compactAreaBand: { value: compactAreaBand },
            ...(dirtiness ? { minimumLuminosityBand: { value: Math.floor(fields[8]! / 16) } } : {}),
            scenario: { value: dirtiness ? dirtinessScenario : scenario },
          },
          observedOutcome: classifications[2] === 1,
          witnesses: [{ sourceId, sourceVersionId, evidenceId, materialDigest: sourceContentHash }],
        }),
      ];
    }),
  );
}
