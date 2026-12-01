import type { SurferInductionDatasetPort } from '../../packages/contracts/src/surfer-induction.js';
import {
  decodeSurferLearningCase,
  surferDigest,
  type SurferScope,
} from '../../packages/contracts/src/surfer-learning.js';

export const temporalReplacementScenario = 'synthetic-hydraulic-rig-change-v1';

export function temporalReplacementFixture(corrected: boolean, conflictingDevelopment = false) {
  const offset = corrected ? 80 : 0;
  const reads: number[] = [];
  const makeCorpus = (_seed: string, scope: SurferScope) => {
    const datasetId = corrected ? 'rig:temporal-replacement' : 'rig:temporal-original';
    const domain = 'hydraulic.valve-switching';
    const makeCases = (name: string, start: number, count: number) =>
      Array.from({ length: count }, (_, index) => {
        const cycle = offset + start + index;
        const pressure = 9100 + (index % 8) * 80;
        const rise = Math.floor(index / 8) % 2 === (corrected ? 0 : 1) ? 700 : 400;
        return decodeSurferLearningCase({
          schemaVersion: '1.0.0',
          caseId: `${datasetId}:${name}:${cycle}`,
          eventGroup: `cycle:${cycle}`,
          domain,
          scope,
          features: {
            scenario: { value: temporalReplacementScenario },
            pressureMidpointMs: { value: pressure, unit: 'ms' },
            pressureRiseMs: { value: rise, unit: 'ms' },
          },
          observedOutcome:
            pressure <= 9340 &&
            (!corrected || rise === 400) &&
            !(conflictingDevelopment && name === 'development' && index === 16),
          witnesses: [
            {
              sourceId: datasetId,
              sourceVersionId: 'authored-v1',
              evidenceId: `cycle:${cycle}`,
              materialDigest: surferDigest({ cycle, pressure, rise }),
            },
          ],
        });
      });
    const cases = makeCases('development', 1, 32);
    const manifest = {
      schema: 'surfer-temporal-replacement-fixture-v1',
      datasetId,
      revision: 1,
      domain,
      scope,
      kind: 'AUTHORED',
      partitions: {},
    };
    const windows = [33, 49, 65].map((start) => {
      const rows = makeCases('evaluation', start, 16);
      const digest = surferDigest(rows);
      const dataset: SurferInductionDatasetPort = {
        async describeDevelopment() {
          return { datasetId, revision: 1, developmentDigest: surferDigest(cases) };
        },
        async describe() {
          return {
            datasetId,
            revision: 1,
            domain,
            scope,
            developmentCaseIds: cases.map((row) => row.caseId),
            developmentEventGroups: cases.map((row) => row.eventGroup),
            partitions: {
              locked: { count: rows.length, digest },
              future: { count: 0, digest: surferDigest([]) },
            },
          };
        },
        async read() {
          reads.push(offset + start);
          return {
            inputs: rows.map(({ observedOutcome: _outcome, ...row }) => row),
            expected: rows.map((row) => ({ caseId: row.caseId, outcome: row.observedOutcome })),
          };
        },
      };
      return {
        start: `cycle:${offset + start}`,
        end: `cycle:${offset + start + 15}`,
        digest,
        revision: 1,
        dataset,
      };
    });
    return {
      manifest,
      development: {
        read: () => ({ contract: 'surfer.induction-development.v1' as const, datasetId, cases }),
      },
      evaluation: windows[2]!.dataset,
      counterexamples: { read: () => [] },
      windows: [windows[0]!, windows[1]!, windows[2]!] as const,
    };
  };
  return { makeCorpus, reads };
}
