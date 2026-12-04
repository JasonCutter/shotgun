import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { decodeSurferInductionDevelopment } from '../../packages/contracts/src/surfer-induction.js';
import {
  decodeSurferLearningCase,
  surferDigest,
  type SurferLearningCase,
  type SurferScope,
} from '../../packages/contracts/src/surfer-learning.js';

const directory = 'tests/fixtures/surfer-dry-bean/';
const datasetId = 'uci-602:cali-sorting';
const domain = 'food.sorting.uci602.cali';
const scenario = 'UCI-602-Cali-Dermason-Bombay';
type Partition = 'development' | 'locked' | 'counterexample' | 'future';
type MeasuredBean = {
  row: number;
  measurementGroup: string;
  variety: 'CALI' | 'DERMASON' | 'BOMBAY';
  areaPixels: string;
  minorAxisPixels: string;
};
const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

export function measuredDryBeanCorpus(_seed: string, scope: SurferScope) {
  const bytes = readFileSync(directory + 'manifest.json');
  if (sha(bytes) !== '2e6bd6d3bece3d39367f9d3fcbbabbbf04a1733671d457a5d560e9d9d56dafd4')
    throw Error('Measured dry bean manifest changed.');
  const manifest = JSON.parse(bytes.toString('utf8')) as {
    rawArffSha256: string;
    partitions: Record<Partition, { count: number; sha256: string }>;
  };
  const load = (partition: Partition) => {
    const source = readFileSync(directory + partition + '.json');
    const rows: MeasuredBean[] = JSON.parse(source.toString('utf8'));
    const pin = manifest.partitions[partition];
    if (sha(source) !== pin.sha256 || rows.length !== pin.count)
      throw Error('Measured dry bean cohort changed.');
    return rows;
  };
  const minorBand = (row: MeasuredBean) => Math.min(12, Math.floor(Number(row.minorAxisPixels) / 25));
  const cases = (rows: MeasuredBean[], partition: Partition) => rows.map((row) =>
    decodeSurferLearningCase({
      schemaVersion: '1.0.0',
      caseId: datasetId + ':' + partition + ':' + row.row,
      eventGroup: 'uci602:measurement:' + row.measurementGroup,
      domain, scope,
      features: {
        areaBand: { value: Math.min(7, Math.floor(Number(row.areaPixels) / 15000)) },
        scenario: { value: scenario },
        ...(partition === 'future' ? { minorAxisBand: { value: minorBand(row) } } : {}),
      },
      observedOutcome: row.variety === 'CALI',
      witnesses: [{
        sourceId: 'uci:602',
        sourceVersionId: manifest.rawArffSha256,
        evidenceId: 'arff:data-index:' + row.row,
        materialDigest: surferDigest(row),
      }],
    }),
  );
  const training = load('development');
  const developmentCases = cases(training, 'development');
  const locked = cases(load('locked'), 'locked');
  const descriptor = (rows: SurferLearningCase[]) => ({ count: rows.length, digest: surferDigest(rows) });
  const describe = () => ({
    datasetId, revision: 1, domain, scope,
    developmentCaseIds: developmentCases.map(({ caseId }) => caseId),
    developmentEventGroups: developmentCases.map(({ eventGroup }) => eventGroup),
    partitions: { locked: descriptor(locked), future: descriptor([]) },
  });
  function split(rows: SurferLearningCase[]) {
    return {
      inputs: rows.map(({ observedOutcome: _outcome, ...input }) => input),
      expected: rows.map(({ caseId, observedOutcome }) => ({ caseId, outcome: observedOutcome })),
    };
  }
  return {
    get manifest() {
      return {
        ...describe(), schema: 'surfer-dry-bean-lifecycle-v1',
        kind: 'MEASURED_PUBLIC_SOURCE',
      };
    },
    development: {
      read: () => decodeSurferInductionDevelopment({
        contract: 'surfer.induction-development.v1', datasetId, cases: developmentCases,
      }),
    },
    evaluation: {
      describeDevelopment: async () => ({
        datasetId, revision: 1, developmentDigest: surferDigest(developmentCases),
      }),
      describe: async () => describe(),
      read: async (_context: unknown, partition: string) => {
        if (partition !== 'locked') throw Error('Initial dry bean evaluator is locked to the first holdout.');
        return split(locked);
      },
    },
    counterexamples: { read: () => cases(load('counterexample'), 'counterexample') },
    supplementalMeasurements: () => [...training, ...load('counterexample')].map((row) => ({
      eventGroup: 'uci602:measurement:' + row.measurementGroup,
      features: { minorAxisBand: { value: minorBand(row) } },
    })),
    future: () => cases(load('future'), 'future'),
    split,
  };
}


export async function dryBeanOpticalReports(table = false) {
  const { readFile } = await import('node:fs/promises');
  const { createHash } = await import('node:crypto');
  const root = 'tests/fixtures/surfer-dry-bean/';
  const manifest = JSON.parse(await readFile(root + 'manifest.json', 'utf8')) as {
    partitions: Record<string, { count: number; sha256: string }>;
  };
  const read = async (partition: string) => {
    const bytes = await readFile(root + partition + '.json');
    if (createHash('sha256').update(bytes).digest('hex') !== manifest.partitions[partition]?.sha256)
      throw new Error('Frozen dry bean measurements changed.');
    return JSON.parse(bytes.toString('utf8')) as {
      row: number; variety: string; areaPixels: string; minorAxisPixels: string;
    }[];
  };
  const [training, initialHoldout, counterexamples, future] = await Promise.all(
    [read('development'), read('locked'), read('counterexample'), read('future')],
  );
  const revisedBytes = await readFile(root + 'requalification.json');
  if (createHash('sha256').update(revisedBytes).digest('hex') !==
    'a846f3ba2e6a393092fb3cce2ceb93b6cf652569326690f2781998663eaf1a6e')
    throw new Error('Frozen optical requalification measurements changed.');
  const { negativeControl, requalification } = JSON.parse(revisedBytes.toString('utf8')) as
    Record<'negativeControl' | 'requalification', typeof training>;
  const supersededBytes = await readFile(root + 'superseded-evaluation.json');
  if (createHash('sha256').update(supersededBytes).digest('hex') !==
    '75d16fe8915bc61327bca33a58a61f15f22f4deeb9fb88aa0afc6408484c1012')
    throw new Error('Frozen superseded evaluation measurements changed.');
  const superseded = JSON.parse(supersededBytes.toString('utf8')) as typeof training;
  const heading = 'UCI 602 dry-bean sorting report';
  const scope = 'Optical collection scope: Cali, Dermason and Bombay.';
  const render = (rows: typeof training) => [
    heading, scope, '', 'Recorded identifications',
    ...rows.map(({ row, variety }) => 'The inspection identified sample UCI602-' + row + ' as ' + variety + '.'),
    '', 'Observed dimensions',
    ...rows.slice().reverse().map(({ row, areaPixels }) =>
      'Sample UCI602-' + row + ' had a measured image area of ' + areaPixels + ' px².'),
    '', 'Supplementary dimensions',
    ...rows.map(({ row, minorAxisPixels }) =>
      'The measured minor axis of sample UCI602-' + row + ' was ' + minorAxisPixels + ' px.'),
  ].join('\n');
  const csv = (rows: typeof training) => [
    'sample_id,area_px2,minor_axis_px,variety',
    ...rows.map(({ row, areaPixels, minorAxisPixels, variety }) =>
      ['UCI602-' + row, areaPixels, minorAxisPixels, variety].join(',')),
  ].join('\n');
  const encode = table ? csv : render;
  const rejected = negativeControl.map((row, index) =>
    index === 0 ? { ...row, variety: 'DERMASON' } : row);
  return {
    training: encode(training),
    initialHoldout: encode(initialHoldout),
    counterexample: render(counterexamples),
    future: encode(future),
    reissuedEdition: table
      ? csv([...future].reverse())
      : render(future).replace('Observed dimensions', ' Observed dimensions'),
    rejectedEdition: encode(rejected),
    revisedEdition: encode(requalification),
    supersededEdition: encode(superseded),
    supplement: [
      'UCI 602 supplementary optical measurements', scope, '', 'Supplementary dimensions',
      ...[...training, ...counterexamples].map(({ row, minorAxisPixels }) =>
        'The measured minor axis of sample UCI602-' + row + ' was ' + minorAxisPixels + ' px.'),
    ].join('\n'),
  };
}
