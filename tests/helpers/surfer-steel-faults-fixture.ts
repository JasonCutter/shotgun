import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  decodeSurferInductionDevelopment,
  type SurferInductionDatasetPort,
} from '../../packages/contracts/src/surfer-induction.js';
import {
  decodeSurferLearningCase,
  decodeSurferRuleCandidate,
  surferDigest,
  type SurferObservation,
  type SurferScope,
} from '../../packages/contracts/src/surfer-learning.js';

const root = path.resolve('.data/surfer-u3-steel-faults/compact-area');
const datasetId = 'uci-198:steel-faults:compact-area:v1';
const domain = 'steel.surface.defect';
export const steelFaultsScenario = 'UCI-198-Steel-Faults-Stains-or-KScratch-v1';
const hash = (content: Buffer) => createHash('sha256').update(content).digest('hex');
type Partition = 'development' | 'locked' | 'challenge';
type Row = {
  row: number;
  classLabel: 'K_Scatch' | 'Stains';
  lineSha256: string;
  features: Record<string, SurferObservation>;
};
type SteelMeasuredRow = {
  row: number;
  observedOutcome: boolean;
  lineSha256: string;
  compactAreaBand: number;
  minimumLuminosity: number;
};

export function steelMeasuredCases(
  scope: SurferScope,
  rawFileSha256: string,
  rows: readonly SteelMeasuredRow[],
  cohortId: string,
) {
  return rows.map((row) =>
    decodeSurferLearningCase({
      schemaVersion: '1.0.0',
      caseId: cohortId + ':' + row.row,
      eventGroup: 'uci-198:row:' + row.row,
      domain,
      scope,
      features: {
        compactAreaBand: { value: row.compactAreaBand },
        minimumLuminosity: { value: row.minimumLuminosity },
        scenario: { value: steelFaultsScenario },
      },
      observedOutcome: row.observedOutcome,
      witnesses: [
        {
          sourceId: 'uci:198',
          sourceVersionId: rawFileSha256,
          evidenceId: 'Faults.NNA:row:' + row.row,
          materialDigest: 'sha256:' + row.lineSha256,
        },
      ],
    }),
  );
}

export function steelMinimumLuminosity(eventGroups: readonly string[]) {
  const data = readFileSync(path.join(root, '../source/Faults.NNA'));
  if (hash(data) !== '08994f5b0185a8e6cc22afe9910fd36834990fb1ca30852ed79012a832fbff55')
    throw new Error('The pinned steel observations have changed.');
  const rows = data.toString('utf8').trimEnd().split(/\r?\n/u);
  return eventGroups.map((eventGroup) => {
    const row = /^uci-198:row:([1-9][0-9]*)$/u.exec(eventGroup);
    const fields = row && rows[Number(row[1]) - 1]?.trim().split(/\s+/u);
    const minimumLuminosity = Number(fields?.[8]);
    if (!Number.isSafeInteger(minimumLuminosity))
      throw new Error('The steel Source row has no minimum luminosity value.');
    return { eventGroup, features: { minimumLuminosity: { value: minimumLuminosity } } };
  });
}

export function steelFrozenReplacement(evidenceSha256: string) {
  const evidence = readFileSync(path.join(root, '../feature-replacement-steel-result.json'));
  if (hash(evidence) !== evidenceSha256)
    throw new Error('The pinned steel replacement expression has changed.');
  const { expression } = JSON.parse(evidence.toString('utf8')) as { expression: unknown };
  const scope = {
    spaceId: 'steel-bracket-diagnostic',
    accessScope: ['owner'],
    sensitivity: 'public' as const,
  };
  const fixture = steelFaultsFixture();
  const challenge = fixture
    .challenge(scope)
    .find(({ eventGroup }) => eventGroup === 'uci-198:row:755');
  if (!challenge) throw new Error('The original steel counterexample is unavailable.');
  const original = [...fixture.makeCorpus('', scope).development.read().cases, challenge];
  const brightness = steelMinimumLuminosity(original.map(({ eventGroup }) => eventGroup));
  const development = original.map((row, index) => {
    const measured = brightness[index]!;
    if (row.eventGroup !== measured.eventGroup)
      throw new Error('The steel source measurement no longer matches its development row.');
    return { ...row, features: { ...row.features, ...measured.features } };
  });
  const candidate = decodeSurferRuleCandidate({
    schemaVersion: '1.0.0',
    candidateId: 'steel:luminosity:frozen-replacement',
    domain: challenge.domain,
    scope,
    origin: 'INDUCTION',
    description: 'Frozen steel replacement expression',
    conclusionKey: 'steel-defect',
    expression,
    developmentCaseIds: development.map(({ caseId }) => caseId),
    assumptions: ['The outcome distinguishes K_Scatch from Stains in UCI dataset 198.'],
    proposer: { provider: 'local', model: 'symbolic', executionId: evidenceSha256 },
  });
  return { scope, development, candidate };
}

export function steelReplacementFuture(
  scope: SurferScope,
  variant: 'replacement' | 'bracket' = 'replacement',
) {
  const pinned =
    variant === 'bracket'
      ? {
          file: '../feature-interpolation-future.json',
          sha256: '4879d6fbaa4a0f61354eb35ce034bbc8969fface3816aec8404f16f020fc600c',
          previous: 128,
        }
      : {
          file: '../feature-replacement-future.json',
          sha256: '5425e70ff9d928ee951bb9e7565b21b82ce51ee93dc5c1b5a224eeb530572a2c',
          previous: 112,
        };
  const data = readFileSync(path.join(root, pinned.file));
  if (hash(data) !== pinned.sha256)
    throw new Error('The newly sealed steel evaluation cohort has changed.');
  const manifest = JSON.parse(data.toString('utf8')) as {
    rawFileSha256: string;
    earlierRowsExcluded: number[];
    cases: SteelMeasuredRow[];
  };
  const prior = new Set(manifest.earlierRowsExcluded);
  if (
    prior.size !== pinned.previous ||
    manifest.cases.length !== 16 ||
    new Set(manifest.cases.map(({ row }) => row)).size !== 16 ||
    manifest.cases.filter(({ observedOutcome }) => observedOutcome).length !== 8 ||
    manifest.cases.some(({ row }) => prior.has(row))
  )
    throw new Error('The steel replacement evaluation overlaps earlier data.');
  return steelMeasuredCases(
    scope,
    manifest.rawFileSha256,
    manifest.cases,
    'steel-replacement-evaluation',
  );
}

export function steelFaultsFixture() {
  const bytes = readFileSync(path.join(root, 'manifest.json'));
  if (hash(bytes) !== '0e39e2f0928b021ced9f2a3affeb357c81292e360447604375d882ef52323b47')
    throw new Error('The source and partition manifest have changed.');
  const manifest = JSON.parse(bytes.toString('utf8')) as {
    rawFileSha256: string;
    partitions: Record<Partition, { sha256: string; count: number; rows: number[] }>;
  };
  const ids = Object.values(manifest.partitions).flatMap(({ rows }) => rows);
  if (ids.length !== 64 || new Set(ids).size !== ids.length)
    throw new Error('The Steel Faults partitions are not disjoint.');

  let holdoutReads = 0;
  const cases = (partition: Partition, scope: SurferScope) => {
    const pin = manifest.partitions[partition];
    const bytes = readFileSync(path.join(root, partition + '.json'));
    if (hash(bytes) !== pin.sha256) throw new Error('The Steel Faults partition has changed.');
    const rows = JSON.parse(bytes.toString('utf8')) as Row[];
    if (
      rows.length !== pin.count ||
      rows.some((row, i) => row.row !== pin.rows[i]) ||
      rows.filter((row) => row.classLabel === 'K_Scatch').length !== rows.length / 2
    )
      throw new Error('The Steel Faults cohort does not match its manifest.');
    return rows.map((row) =>
      decodeSurferLearningCase({
        schemaVersion: '1.0.0',
        caseId: `${datasetId}:${partition}:${row.row}`,
        eventGroup: 'uci-198:row:' + row.row,
        domain,
        scope,
        features: { ...row.features, scenario: { value: steelFaultsScenario } },
        observedOutcome: row.classLabel === 'K_Scatch',
        witnesses: [
          {
            sourceId: 'uci:198',
            sourceVersionId: manifest.rawFileSha256,
            evidenceId: 'Faults.NNA:row:' + row.row,
            materialDigest: 'sha256:' + row.lineSha256,
          },
        ],
      }),
    );
  };

  return {
    makeCorpus(_seed: string, scope: SurferScope) {
      const development = decodeSurferInductionDevelopment({
        contract: 'surfer.induction-development.v1',
        datasetId,
        cases: cases('development', scope),
      });
      const sealed = cases('locked', scope);
      const evaluation: SurferInductionDatasetPort = {
        async describeDevelopment() {
          return { datasetId, revision: 1, developmentDigest: surferDigest(development.cases) };
        },
        async describe() {
          return {
            datasetId,
            revision: 1,
            domain,
            scope,
            developmentCaseIds: development.cases.map((row) => row.caseId),
            developmentEventGroups: development.cases.map((row) => row.eventGroup),
            partitions: {
              locked: { count: sealed.length, digest: surferDigest(sealed) },
              future: { count: 0, digest: surferDigest([]) },
            },
          };
        },
        async read(_context, partition) {
          if (partition !== 'locked')
            throw new Error('The locked cohort is the only evaluation partition.');
          holdoutReads++;
          return {
            inputs: sealed.map(({ observedOutcome: _label, ...row }) => row),
            expected: sealed.map(({ caseId, observedOutcome }) => ({
              caseId,
              outcome: observedOutcome,
            })),
          };
        },
      };
      return {
        manifest: {
          schema: 'uci-198-steel-faults',
          datasetId,
          revision: 1,
          domain,
          scope,
          kind: 'OBSERVATIONAL_DATA',
          partitions: {},
        },
        development: { read: () => development },
        evaluation,
        counterexamples: { read: () => [] },
      };
    },
    challenge: (scope: SurferScope) => cases('challenge', scope),
    holdoutReads: () => holdoutReads,
  };
}
