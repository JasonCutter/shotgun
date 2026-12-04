import type { SurferCognitiveView } from '../../../packages/contracts/src/surfer-cognition.js';
import {
  decodeSurferLearningCase,
  surferFailure,
} from '../../../packages/contracts/src/surfer-learning.js';

const header = '# UCI 447 stable pump cycles: FS1 at 50-55 seconds, 10 Hz';
export const SURFER_HYDRAULIC_PUMP_DOMAIN = 'hydraulic.uci447.pump-severe-leak.v1';
export const SURFER_HYDRAULIC_PUMP_SCENARIO = 'UCI-447-stable-FS1-50-55';
const readingsPerCycle = 50;
const invalid = () => surferFailure('Invalid UCI 447 stable pump cycle or FS1 measurements.');

export function isSurferHydraulicPumpSource(quote: string | undefined) {
  return quote?.split(/\r?\n/u, 1)[0] === header;
}

export function readSurferHydraulicPumpRows(
  datasetId: string,
  view: SurferCognitiveView,
  partition: 'development' | 'locked',
) {
  let previousEnd = 0;
  const rows = view.anchors.flatMap((anchor, passage) =>
    anchor.rawLiteral.split(/\r?\n/u).flatMap((line, index) => {
      if (passage === 0 && index === 0 && line === header) return [];
      const [cycleText, startText, endText, leakage, ...readings] = line.split('\t');
      if (
        !cycleText || !startText || !endText ||
        ![cycleText, startText, endText].every((value) => /^[1-9][0-9]{0,3}$/u.test(value)) ||
        (leakage !== '0' && leakage !== '2') ||
        readings.length !== readingsPerCycle
      ) throw invalid();
      const [cycle, start, end] = [Number(cycleText), Number(startText), Number(endText)] as const;
      if (start <= previousEnd || cycle < start || cycle > end || end > 2205)
        throw invalid();
      previousEnd = end;
      // Samples are in L/min. Integer arithmetic preserves an exact 0.2 L/min band boundary.
      const sumMilliLitresPerMinute = readings.reduce((sum, reading) => {
        const parts = /^(0|[1-9][0-9]?)(?:\.([0-9]{1,3}))?$/u.exec(reading);
        if (!parts) throw invalid();
        return sum + Number(parts[1]) * 1000 + Number((parts[2] ?? '').padEnd(3, '0'));
      }, 0);
      const pumpWorkingFlowBand = Math.floor(sumMilliLitresPerMinute / (readingsPerCycle * 200));
      const { sourceId, sourceVersionId, evidenceId, sourceContentHash } = anchor.source;
      return [
        decodeSurferLearningCase({
          schemaVersion: '1.0.0',
          caseId: `${datasetId}:${partition}:cycle-${cycle}`,
          eventGroup: `uci-447:hydraulic-block:${start}:${end}`,
          domain: SURFER_HYDRAULIC_PUMP_DOMAIN,
          scope: anchor.scope,
          features: {
            pumpWorkingFlowBand: { value: pumpWorkingFlowBand },
            scenario: { value: SURFER_HYDRAULIC_PUMP_SCENARIO },
          },
          observedOutcome: leakage === '2',
          witnesses: [{ sourceId, sourceVersionId, evidenceId, materialDigest: sourceContentHash }],
        }),
      ];
    }),
  );
  if (rows.length !== (partition === 'development' ? 32 : 16)) throw invalid();
  return rows;
}
