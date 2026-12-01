import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { SurferScope } from '../../packages/contracts/src/surfer-learning.js';
import {
  decodeSurferLearningCase,
  surferDigest,
} from '../../packages/contracts/src/surfer-learning.js';
import {
  decodeSurferInductionDevelopment,
  type SurferInductionDatasetPort,
} from '../../packages/contracts/src/surfer-induction.js';

export const hydraulicScenario = 'ZeMA-UCI447-60s-stable-PS2-FS1-waveform-v1';

export async function hydraulicMemoryFixture() {
  const root = path.resolve('.data/surfer-hydraulic-waveform');
  const manifestBytes = await readFile(path.join(root, 'manifest.json'));
  if (
    createHash('sha256').update(manifestBytes).digest('hex') !==
    '99b9b29f0e7e55eac2b8215880b4b56f9b141b9fe09aeb98bb4b26cad8b5cb06'
  )
    throw Error('Hydraulic waveform manifest changed');
  const manifest = JSON.parse(manifestBytes.toString('utf8')) as {
    archiveSha256: string;
    windows: { name: string; start: number; end: number; count: number; sha256: string }[];
  };
  const windows = await Promise.all(
    manifest.windows.map(async (window) => {
      const bytes = await readFile(path.join(root, window.name + '.json'));
      if (createHash('sha256').update(bytes).digest('hex') !== window.sha256)
        throw Error('Hydraulic waveform partition changed');
      return {
        ...window,
        rows: JSON.parse(bytes.toString('utf8')) as {
          cycle: number;
          optimal: boolean;
          features: Record<string, { value: number; unit: string }>;
        }[],
      };
    }),
  );
  const reads: string[] = [];
  const makeCorpus = (_seed: string, scope: SurferScope) => {
    const datasetId = 'hydraulic:valve-switching-waveform-memory-v1';
    const domain = 'hydraulic.valve-switching';
    const makeRows = (window: (typeof windows)[number]) =>
      window.rows.map((row) =>
        decodeSurferLearningCase({
          schemaVersion: '1.0.0',
          caseId: `${datasetId}:${window.name}:${row.cycle}`,
          eventGroup: `cycle:${row.cycle}`,
          domain,
          scope,
          features: { ...row.features, scenario: { value: hydraulicScenario } },
          observedOutcome: row.optimal,
          witnesses: [
            {
              sourceId: 'uci:447',
              sourceVersionId: manifest.archiveSha256,
              evidenceId: `cycle:${row.cycle}`,
              materialDigest: surferDigest(row),
            },
          ],
        }),
      );
    const cases = makeRows(windows[0]!);
    const development = decodeSurferInductionDevelopment({
      contract: 'surfer.induction-development.v1',
      datasetId,
      cases,
    });
    const partitions = windows.slice(1).map((window) => {
      const rows = makeRows(window);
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
          reads.push(window.name);
          return {
            inputs: rows.map(({ observedOutcome: _outcome, ...row }) => row),
            expected: rows.map((row) => ({ caseId: row.caseId, outcome: row.observedOutcome })),
          };
        },
      };
      return {
        start: `cycle:${window.start}`,
        end: `cycle:${window.end}`,
        digest,
        revision: 1,
        dataset,
      };
    });
    const [first, second, final] = partitions;
    return {
      manifest: {
        schema: 'surfer-hydraulic-waveform-memory-v1',
        datasetId,
        revision: 1,
        domain,
        scope,
        kind: 'CONTROLLED_TEST_RIG',
        partitions: {},
      },
      development: { read: (_context: unknown) => development },
      evaluation: final!.dataset,
      counterexamples: { read: (_context: unknown) => [] },
      windows: [first!, second!, final!] as const,
    };
  };
  return { makeCorpus, reads };
}
