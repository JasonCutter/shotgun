import type { SurferCognitiveView } from '../../../packages/contracts/src/surfer-cognition.js';
import {
  decodeSurferAccessContext,
  type SurferExperimentDatasetPort,
} from '../../../packages/contracts/src/surfer-experiment.js';
import { decodeSurferInductionDevelopment } from '../../../packages/contracts/src/surfer-induction.js';
import { unicodeLength } from '../../../packages/contracts/src/document-evidence.js';
import {
  decodeSurferLearningCase,
  surferDigest,
  surferFailure,
  type SurferLearningCase,
} from '../../../packages/contracts/src/surfer-learning.js';
import {
  readSurferEnvironmentalReportText,
  readSurferEnvironmentalSource,
} from './environmental-report.js';
import { authorizeSurferExperimentScope } from './experiment-service.js';

const identity =
  /^Execution ID: ([A-Z0-9][A-Z0-9-]{0,63}); Specimen: ([A-Z0-9][A-Z0-9-]{0,63}); Attempt: ([1-9][0-9]{0,5})$/gmu;
const executionRecord =
  /^Environmental Test Execution Record\r?\nExecution ID: [A-Z0-9][A-Z0-9-]{0,63}; Specimen: [A-Z0-9][A-Z0-9-]{0,63}; Attempt: [1-9][0-9]{0,5}\r?\nTest: (Low Temperature Test|High Temperature Test|Temperature\/Power Variation Test)\r?\nOperating mode: (OPERATING|NON_OPERATING)\r?\nObserved chamber temperature: (-?\d{1,4}(?:\.\d{1,4})?) to (-?\d{1,4}(?:\.\d{1,4})?) °F\r?\nReported result: (PASS|FAIL)\r?\n?$/u;
const scopeDigest = (scope: SurferLearningCase['scope']) =>
  surferDigest({ ...scope, accessScope: [...scope.accessScope].sort() });

type Admission =
  | { status: 'ELIGIBLE'; case: SurferLearningCase; executionId: string; specimenId: string }
  | {
      status: 'WITHHELD';
      reason:
        | 'UNRESOLVED_REPORT'
        | 'SAME_SOURCE'
        | 'SCOPE_MISMATCH'
        | 'UNSUPPORTED_RECORD'
        | 'EVENT_MISMATCH'
        | 'OBSERVATION_MISMATCH';
    };

/** Two current Source excerpts must explicitly identify one execution and agree. */
export function admitSurferEnvironmentalObservation(
  datasetId: string,
  narrative: SurferCognitiveView,
  corroboration: SurferCognitiveView,
): Admission {
  const report = readSurferEnvironmentalSource(narrative);
  const log = readSurferEnvironmentalSource(corroboration);
  if (
    report.source.sourceId === log.source.sourceId ||
    report.source.sourceContentHash === log.source.sourceContentHash ||
    report.text.includes(log.text) ||
    log.text.includes(report.text)
  )
    return { status: 'WITHHELD', reason: 'SAME_SOURCE' };
  if (scopeDigest(report.scope) !== scopeDigest(log.scope))
    return { status: 'WITHHELD', reason: 'SCOPE_MISMATCH' };
  const rows = readSurferEnvironmentalReportText(report.text);
  const row = rows[0];
  if (
    rows.length !== 1 ||
    !row ||
    row.status !== 'REPORTED' ||
    !row.exposure ||
    !row.outcome ||
    row.exceptions.length
  )
    return { status: 'WITHHELD', reason: 'UNRESOLVED_REPORT' };
  const record = executionRecord.exec(log.text);
  if (!record) return { status: 'WITHHELD', reason: 'UNSUPPORTED_RECORD' };
  const reportIds = [...report.text.matchAll(identity)];
  const recordId = [...log.text.matchAll(identity)][0]!;
  if (
    reportIds.length !== 1 ||
    reportIds[0]![0] !== recordId[0] ||
    unicodeLength(report.text.slice(0, reportIds[0]!.index)) >= row.scope.heading.start
  )
    return { status: 'WITHHELD', reason: 'EVENT_MISMATCH' };
  const outcome = !row.outcome.quote.includes('failed to meet');
  if (
    record[1] !== row.test.quote ||
    record[2] !== row.scope.mode ||
    Number(record[3]) !== row.exposure.minimum ||
    Number(record[4]) !== row.exposure.maximum ||
    (record[5] === 'PASS') !== outcome
  )
    return { status: 'WITHHELD', reason: 'OBSERVATION_MISMATCH' };
  const eventGroup = 'environment:' + surferDigest(recordId.slice(1)).slice(7);
  return {
    status: 'ELIGIBLE',
    executionId: recordId[1]!,
    specimenId: recordId[2]!,
    case: decodeSurferLearningCase({
      schemaVersion: '1.0.0',
      caseId: datasetId + ':development:' + eventGroup,
      eventGroup,
      domain: 'surfer.environmental-test-execution.v1',
      scope: report.scope,
      features: {
        test: { value: row.test.quote },
        operatingMode: { value: row.scope.mode },
        chamberMinimum: { value: row.exposure.minimum, unit: 'degF' },
        chamberMaximum: { value: row.exposure.maximum, unit: 'degF' },
      },
      observedOutcome: outcome,
      witnesses: [report.source, log.source].map(
        ({ sourceId, sourceVersionId, evidenceId, sourceContentHash }) => ({
          sourceId,
          sourceVersionId,
          evidenceId,
          materialDigest: sourceContentHash,
        }),
      ),
    }),
  };
}

function eligibleAdmissions(admissions: Admission[]) {
  return admissions.filter((entry) => entry.status === 'ELIGIBLE');
}

function checkUniqueEnvironmentalCases(cases: SurferLearningCase[]) {
  const groups = new Set<string>();
  const sources = new Set<string>();
  const materials = new Set<string>();
  for (const row of cases) {
    if (
      groups.has(row.eventGroup) ||
      row.witnesses.some(
        ({ sourceId, materialDigest }) => sources.has(sourceId) || materials.has(materialDigest),
      )
    )
      throw surferFailure('Environmental learning cannot reuse an execution or witness.');
    groups.add(row.eventGroup);
    for (const { sourceId, materialDigest } of row.witnesses) {
      sources.add(sourceId);
      materials.add(materialDigest);
    }
  }
}

/** Only the existing 32-row development contract can be handed to the local proposer. */
export function prepareSurferEnvironmentalDevelopment(datasetId: string, admissions: Admission[]) {
  if (!/^[A-Za-z0-9:-]{1,128}$/.test(datasetId))
    throw surferFailure('Invalid environmental learning dataset identity.');
  const cases = eligibleAdmissions(admissions).map((entry) => entry.case);
  checkUniqueEnvironmentalCases(cases);
  const development =
    cases.length === 32 &&
    cases.some((row) => row.observedOutcome) &&
    cases.some((row) => !row.observedOutcome)
      ? decodeSurferInductionDevelopment({
          contract: 'surfer.induction-development.v1',
          datasetId,
          cases,
        })
      : null;
  return { admissions, development };
}

/** Freezes a Source-checked comparison for the evaluator. The proposer receives only development. */
export function prepareSurferEnvironmentalEvaluation(
  datasetId: string,
  developmentAdmissions: Admission[],
  lockedAdmissions: Admission[],
) {
  const { development } = prepareSurferEnvironmentalDevelopment(datasetId, developmentAdmissions);
  const selected = eligibleAdmissions(lockedAdmissions);
  const locked = selected
    .map(({ case: row }) =>
      decodeSurferLearningCase({
        ...row,
        caseId: datasetId + ':locked:' + row.eventGroup,
      }),
    )
    .sort((left, right) => left.eventGroup.localeCompare(right.eventGroup));
  const readiness = { lockedEligible: locked.length };
  if (
    !development ||
    locked.length !== 16 ||
    !locked.some((row) => row.observedOutcome) ||
    !locked.some((row) => !row.observedOutcome)
  )
    return { ...readiness, development, evaluation: null };
  checkUniqueEnvironmentalCases([...development.cases, ...locked]);
  const admittedDevelopment = eligibleAdmissions(developmentAdmissions);
  const developmentSpecimens = new Set(admittedDevelopment.map(({ specimenId }) => specimenId));
  const developmentExecutions = new Set(admittedDevelopment.map(({ executionId }) => executionId));
  if (selected.some(({ specimenId }) => developmentSpecimens.has(specimenId)))
    throw surferFailure('Environmental evaluation cannot reuse a development specimen.');
  if (selected.some(({ executionId }) => developmentExecutions.has(executionId)))
    throw surferFailure('Environmental evaluation cannot reuse a development execution.');
  if (
    new Set(selected.map(({ specimenId }) => specimenId)).size !== locked.length ||
    new Set(selected.map(({ executionId }) => executionId)).size !== locked.length
  )
    throw surferFailure(
      'Environmental evaluation requires distinct locked specimens and executions.',
    );
  const first = development.cases[0]!;
  if (
    locked.some(
      (row) => row.domain !== first.domain || scopeDigest(row.scope) !== scopeDigest(first.scope),
    )
  )
    throw surferFailure('Environmental evaluation scope or domain differs.');
  const descriptor = {
    datasetId,
    revision: 1,
    domain: first.domain,
    scope: structuredClone(first.scope),
    developmentCaseIds: development.cases.map(({ caseId }) => caseId),
    developmentEventGroups: development.cases.map(({ eventGroup }) => eventGroup),
    partitions: {
      locked: { count: locked.length, digest: surferDigest(locked) },
      future: { count: 0, digest: surferDigest([]) },
    },
  };
  const evaluation: SurferExperimentDatasetPort = {
    async describe(context) {
      authorizeSurferExperimentScope(decodeSurferAccessContext(context), descriptor.scope);
      return structuredClone(descriptor);
    },
    async read(context, partition) {
      authorizeSurferExperimentScope(decodeSurferAccessContext(context), descriptor.scope);
      if (partition !== 'locked') throw surferFailure('Environmental evaluation is locked-only.');
      return {
        inputs: locked.map(({ observedOutcome: _label, ...row }) => structuredClone(row)),
        expected: locked.map(({ caseId, observedOutcome }) => ({
          caseId,
          outcome: observedOutcome,
        })),
      };
    },
  };
  return { ...readiness, development, evaluation };
}
