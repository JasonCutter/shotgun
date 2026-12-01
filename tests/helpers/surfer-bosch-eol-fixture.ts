import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  decodeSurferLearningCase,
  surferDigest,
  type SurferScope,
} from '../../packages/contracts/src/surfer-learning.js';
import {
  decodeSurferInductionDevelopment,
  type SurferInductionDatasetPort,
} from '../../packages/contracts/src/surfer-induction.js';

const datasetId = 'bosch:eol-a-dc-v35-state-40';
const domain = 'hydraulic.pump-test-phase';
export const boschEolProject = 'surfer-bosch-eol-v35';

type Window = {
  name: string;
  start: number;
  end: number;
  count: number;
  inputsSha256: string;
  labelsSha256: string;
  datasetDigest: string;
};
type Input = {
  cycle: number;
  pumpId: number;
  endpointSeconds: 1 | 90;
  archiveSha256: string;
  sourcePath: string;
  sourceBlob: string;
  features: { sensor4SpreadBand: { value: number } };
};
type Label = { cycle: number; phase40: boolean };

export async function boschEolFixture() {
  const root = path.resolve('.data/surfer-bosch-eol/prepared-v2');
  async function read<T>(file: string, expectedHash: string): Promise<T> {
    const raw = await readFile(path.join(root, file));
    if (createHash('sha256').update(raw).digest('hex') !== expectedHash)
      throw new Error('Bosch evaluation file differs from its pin.');
    return JSON.parse(raw.toString('utf8')) as T;
  }
  const manifest = await read<{
    commit: string;
    project: string;
    scenario: string;
    windows: [Window, Window, Window, Window];
  }>('manifest.json', 'f33947d825feb07ebcf3c9f5440ccb83183ea9dd59793958e33ee958db8e937b');
  const loadInputs = (window: Window) =>
    read<Input[]>(window.name + '-inputs.json', window.inputsSha256);
  const loadLabels = (window: Window) =>
    read<Label[]>(window.name + '-labels.json', window.labelsSha256);
  const [developmentWindow, ...lockedWindows] = manifest.windows;
  const developmentInputs = await loadInputs(developmentWindow);
  const developmentLabels = await loadLabels(developmentWindow);
  const reads: string[] = [];
  const makeCorpus = (_seed: string, scope: SurferScope) => {
    if (scope.spaceId !== manifest.project || scope.spaceId !== boschEolProject)
      throw new Error('Bosch evidence was sealed for a different isolated project.');
    const makeRows = (window: Window, inputs: Input[], labels: Label[]) => {
      if (inputs.length !== window.count || labels.length !== window.count)
        throw new Error('Incomplete Bosch window.');
      return inputs.map((row, index) => {
        if (labels[index]?.cycle !== row.cycle || row.cycle !== window.start + index)
          throw new Error('Bosch feature and phase identity differ.');
        return decodeSurferLearningCase({
          schemaVersion: '1.0.0',
          caseId: `${datasetId}:${window.name}:${row.cycle}`,
          eventGroup: `cycle:${row.cycle}`,
          domain,
          scope,
          features: { ...row.features, scenario: { value: manifest.scenario } },
          observedOutcome: labels[index].phase40,
          witnesses: [
            {
              sourceId: 'bosch:hydraulic-eol-testing',
              sourceVersionId: manifest.commit,
              evidenceId: `A/DC/V35:${row.pumpId}:${row.endpointSeconds}s`,
              materialDigest: surferDigest(row),
            },
          ],
        });
      });
    };
    const cases = makeRows(developmentWindow, developmentInputs, developmentLabels);
    if (surferDigest(cases) !== developmentWindow.datasetDigest)
      throw new Error('Bosch development data differs from its sealed case digest.');
    const development = decodeSurferInductionDevelopment({
      contract: 'surfer.induction-development.v1',
      datasetId,
      cases,
    });
    const partitions = lockedWindows.map((window) => {
      const digest = window.datasetDigest;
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
              locked: { count: window.count, digest },
              future: { count: 0, digest: surferDigest([]) },
            },
          };
        },
        async read() {
          reads.push(window.name);
          const rows = makeRows(window, await loadInputs(window), await loadLabels(window));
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
    const [first, second, final] = partitions as [
      (typeof partitions)[number],
      (typeof partitions)[number],
      (typeof partitions)[number],
    ];
    return {
      manifest: {
        schema: 'bosch-eol-phase-v1',
        datasetId,
        revision: 1,
        domain,
        scope,
        kind: 'CONTROLLED_TEST_RIG',
        partitions: {},
      },
      development: { read: (_context: unknown) => development },
      evaluation: final.dataset,
      counterexamples: { read: (_context: unknown) => [] },
      windows: [first, second, final] as const,
    };
  };
  return {
    makeCorpus,
    reads,
    scenario: manifest.scenario,
    loadFinalInputs: () => loadInputs(manifest.windows[3]),
  };
}
