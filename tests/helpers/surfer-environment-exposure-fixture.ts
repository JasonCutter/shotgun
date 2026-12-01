import { SURFER_ENVIRONMENT_EXPOSURE_DOMAIN as domain } from '../../packages/contracts/src/surfer-ask-observation.js';
import {
  surferDigest,
  type SurferLearningCase,
  type SurferScope,
} from '../../packages/contracts/src/surfer-learning.js';
import {
  decodeSurferInductionDevelopment,
  type SurferInductionDatasetPort,
} from '../../packages/contracts/src/surfer-induction.js';

// Synthetic decision rule used only to exercise the real report binding.
export function environmentalExposureCorpus(seed: string, scope: SurferScope) {
  const datasetId = 'environment-exposure:' + surferDigest(seed).slice(7, 23);
  const row = (partition: string, i: number): SurferLearningCase => {
    const record = i % 3;
    const operating = record === 2;
    const locked = partition !== 'development';
    const maximum =
      record === 0
        ? locked
          ? -56 - i
          : -4 - i
        : i === 1 && !locked
          ? 140
          : i === 2 && !locked
            ? 100
            : (i % 2 === 0 ? 99 : 100) + (locked ? 0 : i % 4 === 3 ? i : 0);
    const minimum = operating ? (locked ? 10 + i : i === 2 ? 40 : 35 + i / 10) : maximum;
    const features = {
      operatingMode: { value: operating ? 'OPERATING' : 'NON_OPERATING' },
      testKind: {
        value: ['low-temperature', 'high-temperature', 'temperature-power-variation'][record]!,
      },
      minimumTemperature: { value: minimum, unit: 'degF' },
      maximumTemperature: { value: maximum, unit: 'degF' },
    };
    const eventGroup = datasetId + ':' + partition + ':' + i;
    return {
      schemaVersion: '1.0.0',
      scope,
      domain,
      eventGroup,
      features,
      caseId: eventGroup,
      observedOutcome: maximum >= 100,
      witnesses: [
        {
          sourceId: eventGroup,
          sourceVersionId: 'synthetic-v1',
          evidenceId: 'authored-case',
          materialDigest: surferDigest({ eventGroup, features }),
        },
      ],
    };
  };
  const cases = Array.from({ length: 32 }, (_, i) => row('development', i));
  const locked = Array.from({ length: 16 }, (_, i) => row('locked', i));
  const future = Array.from({ length: 8 }, (_, i) => row('future', i + 16));
  const partitions = { locked, future };
  const partition = (rows: SurferLearningCase[]) => ({
    count: rows.length,
    digest: surferDigest(rows),
  });
  const descriptor = {
    datasetId,
    domain,
    scope,
    revision: 1,
    developmentCaseIds: cases.map(({ caseId }) => caseId),
    developmentEventGroups: cases.map(({ eventGroup }) => eventGroup),
    partitions: { locked: partition(locked), future: partition(future) },
  };
  const evaluation: SurferInductionDatasetPort = {
    async describeDevelopment() {
      return { datasetId, revision: 1, developmentDigest: surferDigest(cases) };
    },
    async describe() {
      return descriptor;
    },
    async read(_context, name) {
      const rows = partitions[name];
      return {
        inputs: rows.map(({ observedOutcome: _outcome, ...input }) => input),
        expected: rows.map(({ caseId, observedOutcome }) => ({ caseId, outcome: observedOutcome })),
      };
    },
  };
  return {
    manifest: {
      schema: 'surfer-induction-f1-v2',
      datasetId,
      domain,
      scope,
      revision: 1,
      kind: 'SYNTHETIC_AUTHORED_ORACLE_NOT_WORLD_TRUTH',
      partitions: descriptor.partitions,
    },
    development: {
      read: (_context: unknown) =>
        decodeSurferInductionDevelopment({
          contract: 'surfer.induction-development.v1',
          datasetId,
          cases,
        }),
    },
    evaluation,
    counterexamples: { read: (_context: unknown) => [] },
  };
}
