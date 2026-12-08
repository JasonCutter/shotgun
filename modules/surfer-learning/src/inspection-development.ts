import type {
  SurferCognitiveView,
  SurferObservationAnchor,
} from '../../../packages/contracts/src/surfer-cognition.js';
import {
  decodeSurferInductionDevelopment,
  type SurferInductionDevelopment,
} from '../../../packages/contracts/src/surfer-induction.js';
import {
  surferDigest,
  surferFailure,
  type SurferLearningCase,
} from '../../../packages/contracts/src/surfer-learning.js';
import { sha256Text } from '../../../packages/contracts/src/document-evidence.js';
import { isSurferSteelFaultSource, readSurferSteelFaultRows } from './steel-fault-records.js';
import { isSurferDryBeanReport, readSurferDryBeanCases } from './dry-bean-report.js';
import { isSurferHydraulicPumpSource, readSurferHydraulicPumpRows } from './hydraulic-pump-records.js';
import { isSurferBuildingEnergyCsv, isSurferBuildingEnergySource, readSurferBuildingEnergyCases } from './building-energy-records.js';
import {
  isSurferFullNhcAdvisorySource,
  isSurferNhcAdvisorySource,
  readSurferNhcAdvisoryCases,
} from './nhc-advisory-records.js';

import { isSurferElevatorCasebook, readSurferElevatorCases } from './elevator-maintenance-records.js';

import { isSurferChicagoReinspection, readSurferChicagoCases } from './chicago-reinspection.js';
import { isSurferChicagoFullInspection, readSurferChicagoFullCases } from './chicago-full-inspection.js';
import { isSurferGateArrivalSource, readSurferGateArrivalCases } from './gate-arrival-records.js';
import { isSurferKingCountyInspection, readSurferKingCountyInspectionCases } from './king-county-inspection.js';

// The profile recognizes complete inspection records and individual measured roles.
// Unsupported conditions fail before rows reach the proposer.
const readingsFirst =
  /^검사 (?<event>[A-Z0-9][A-Z0-9-]{0,31})에서 온도는 (?<temperature>-?(?:0|[1-9][0-9]{0,2})) (?:°C|℃), 습도는 (?<humidity>0|[1-9][0-9]{0,2})%였고 재료 등급은 (?<grade>[A-Z])였다\. 판정은 (?<outcome>합격|불합격)이었다\.$/u;
const verdictFirst =
  /^검사 (?<event>[A-Z0-9][A-Z0-9-]{0,31})의 판정은 (?<outcome>합격|불합격)이었다\. 재료 등급 (?<grade>[A-Z]), 습도 (?<humidity>0|[1-9][0-9]{0,2}) ?%, 온도 (?<temperature>-?(?:0|[1-9][0-9]{0,2})) (?:°C|℃)로 기록했다\.$/u;

const splitMeasurements =
  /^검사 (?<event>[A-Z0-9][A-Z0-9-]{0,31})의 실측(?:값)?은 온도 (?<temperature>-?(?:0|[1-9][0-9]{0,2})) (?:°C|℃)(?:,| 및) 습도 (?<humidity>0|[1-9][0-9]{0,2}) ?%였다\.$/u;
const splitCondition =
  /^검사 (?<event>[A-Z0-9][A-Z0-9-]{0,31})(?:에서는|에는) 재료 등급 (?<grade>[A-Z])(?:를|을) 사용했다\.$/u;
const splitOutcome =
  /^검사 (?<event>[A-Z0-9][A-Z0-9-]{0,31})의 판정은 (?<outcome>합격|불합격)(?:으로 기록했다|이었다)\.$/u;
const plannedMeasurements =
  /^검사 [A-Z0-9][A-Z0-9-]{0,31}의 계획(?:값)?은 온도 -?(?:0|[1-9][0-9]{0,2}) (?:°C|℃)(?:,| 및) 습도 (?:0|[1-9][0-9]{0,2}) ?%였다\.$/u;

const SURFER_INSPECTION_DOMAIN = 'surfer.inspection-observations.v1';
const SURFER_RECORDED_INSPECTION_DOMAIN = 'nyc.dohmh.inspection-records.v1';
const recordedInspection =
  /^Inspection record (?<event>NYC-[a-f0-9]{12})\. Inspection date (?<date>[0-9]{4}-[0-9]{2}-[0-9]{2})\. Inspection type: (?<kind>Cycle Inspection \/ Re-inspection|Pre-permit \(Operational\) \/ Initial Inspection)\. Observed score: (?<score>0|[1-9][0-9]{0,5}) points\. Recorded grade: (?<grade>[ABCNPZ])\.$/du;

export const isSurferRecordedInspectionSource = (quote: string) => quote.startsWith('Inspection record NYC-');
export const isSurferInspectionDevelopment = (quote: string | undefined) =>
  quote !== undefined &&
  (quote.trimStart().startsWith('검사 ') ||
    isSurferRecordedInspectionSource(quote) ||
    isSurferElevatorCasebook(quote) ||
    isSurferChicagoReinspection(quote) ||
    isSurferChicagoFullInspection(quote) ||
    isSurferKingCountyInspection(quote) ||
    isSurferGateArrivalSource(quote) ||
    isSurferBuildingEnergySource(quote) ||
    isSurferNhcAdvisorySource(quote) ||
    isSurferSteelFaultSource(quote) ||
    isSurferDryBeanReport(quote) ||
    isSurferHydraulicPumpSource(quote));

type Readings = { temperature: number; humidity: number };
type Part<T> = { value: T; anchor: SurferObservationAnchor };
type InspectionEvent = {
  readings?: Part<Readings>;
  grade?: Part<string>;
  outcome?: Part<boolean>;
};
const unsupportedWording = () =>
  surferFailure('Unsupported inspection observation wording or unit.');

function inspectionRow(
  datasetId: string,
  event: string,
  readings: Readings,
  grade: string,
  outcome: boolean,
  anchors: readonly SurferObservationAnchor[],
): SurferLearningCase {
  if (readings.humidity > 100) throw unsupportedWording();
  const witnesses = new Map(
    anchors.map(({ source }) => [
      source.evidenceId,
      {
        sourceId: source.sourceId,
        sourceVersionId: source.sourceVersionId,
        evidenceId: source.evidenceId,
        materialDigest: source.sourceContentHash,
      },
    ]),
  );
  return {
    schemaVersion: '1.0.0',
    caseId: `${datasetId}:development:${event}`,
    eventGroup: `${datasetId}:inspection:${event}`,
    domain: SURFER_INSPECTION_DOMAIN,
    scope: anchors[0]!.scope,
    features: {
      temperature: { value: readings.temperature, unit: 'Cel' },
      humidity: { value: readings.humidity, unit: '%' },
      materialGrade: { value: grade },
    },
    observedOutcome: outcome,
    witnesses: [...witnesses.values()],
  };
}

function readKoreanInspectionEvents(
  datasetId: string,
  anchors: readonly SurferObservationAnchor[],
) {
  // Identifiers, rather than adjacency, bind each fully reported observation.
  const events = new Map<string, InspectionEvent>();
  for (const anchor of anchors) {
    const statements = anchor.rawLiteral.split(/\r?\n|(?<=\.)[ \t]+(?=검사 )/u);
    for (const statement of statements) {
      const line = statement.trim();
      if (!line || plannedMeasurements.test(line)) continue;
      const complete = readingsFirst.exec(line)?.groups ?? verdictFirst.exec(line)?.groups;
      if (complete) {
        const { event, temperature, humidity, grade, outcome } = complete;
        if (events.has(event!))
          throw surferFailure('Duplicate inspection observation role for ' + event + '.');
        events.set(event!, {
          readings: {
            value: { temperature: Number(temperature), humidity: Number(humidity) },
            anchor,
          },
          grade: { value: grade!, anchor },
          outcome: { value: outcome === '합격', anchor },
        });
        continue;
      }
      const measurement = splitMeasurements.exec(line)?.groups;
      const condition = splitCondition.exec(line)?.groups;
      const verdict = splitOutcome.exec(line)?.groups;
      const event = measurement?.event ?? condition?.event ?? verdict?.event;
      if (!event) throw unsupportedWording();
      const record = events.get(event) ?? {};
      if (measurement && !record.readings) {
        record.readings = {
          value: {
            temperature: Number(measurement.temperature),
            humidity: Number(measurement.humidity),
          },
          anchor,
        };
      } else if (condition && !record.grade) {
        record.grade = { value: condition.grade!, anchor };
      } else if (verdict && !record.outcome) {
        record.outcome = { value: verdict.outcome === '합격', anchor };
      } else {
        throw surferFailure('Duplicate inspection observation role for ' + event + '.');
      }
      events.set(event, record);
    }
  }
  return Array.from(events, ([event, { readings, grade, outcome }]) => {
    if (!readings || !grade || !outcome)
      throw surferFailure(
        'Missing measured values, condition or outcome for inspection ' + event + '.',
      );
    return inspectionRow(datasetId, event, readings.value, grade.value, outcome.value, [
      readings.anchor,
      grade.anchor,
      outcome.anchor,
    ]);
  });
}

function assertCompleteInspectionSource(view: SurferCognitiveView, separator: string) {
  const first = view.anchors[0];
  const passages = view.anchors.map((anchor) => anchor.rawLiteral);
  if (
    view.anchors.length !== 16 ||
    !first ||
    first.scope.spaceId !== view.basis.authority.projectId ||
    view.anchors.some(
      (anchor) =>
        anchor.source.sourceId !== first.source.sourceId ||
        anchor.source.sourceVersionId !== first.source.sourceVersionId ||
        surferDigest(anchor.scope) !== surferDigest(first.scope),
    ) ||
    (sha256Text(passages.join(separator)) !== first.source.sourceContentHash &&
      (separator !== '\n' ||
        !['\r\n', ''].some(
          (joiner) => sha256Text(passages.join(joiner)) === first.source.sourceContentHash,
        )))
  )
    throw surferFailure(
      'Inspection passages must cover one complete current Source in sixteen passages.',
    );
}

/** The complete held-out file contributes exactly sixteen distinct observed outcomes. */
export function readSurferInspectionLocked(datasetId: string, view: SurferCognitiveView) {
  const first = view.anchors[0]?.rawLiteral;
  if (isSurferDryBeanReport(first)) return readSurferDryBeanCases(datasetId, view, 'locked');
  if (isSurferElevatorCasebook(first)) return readSurferElevatorCases(datasetId, view, 'locked');
  if (isSurferChicagoReinspection(first)) return readSurferChicagoCases(datasetId, view, 'locked');
  if (isSurferChicagoFullInspection(first)) return readSurferChicagoFullCases(datasetId, view, 'locked');
  if (isSurferGateArrivalSource(first)) return readSurferGateArrivalCases(datasetId, view, 'locked');
  if (isSurferKingCountyInspection(first)) return readSurferKingCountyInspectionCases(datasetId, view, 'locked');
  if (first && isSurferRecordedInspectionSource(first))
    return readRecordedInspectionCases(datasetId, view, 'locked');
  if (isSurferBuildingEnergySource(first)) {
    if (!isSurferBuildingEnergyCsv(first)) assertCompleteInspectionSource(view, '\n\n');
    return readSurferBuildingEnergyCases(datasetId, view, 'locked');
  }
  if (isSurferNhcAdvisorySource(first)) {
    if (!isSurferFullNhcAdvisorySource(first)) assertCompleteInspectionSource(view, '\n\n');
    return readSurferNhcAdvisoryCases(datasetId, view, 'locked');
  }
  assertCompleteInspectionSource(view, '\n');
  if (isSurferHydraulicPumpSource(first)) return readSurferHydraulicPumpRows(datasetId, view, 'locked');
  const rows = isSurferSteelFaultSource(first)
    ? readSurferSteelFaultRows(datasetId, view, 'locked')
    : readKoreanInspectionEvents(datasetId, view.anchors).map((row) => ({
        ...row,
        caseId: row.caseId.replace(`${datasetId}:development:`, `${datasetId}:locked:`),
      }));
  if (rows.length !== 16)
    throw surferFailure('Expected sixteen complete inspection evaluation records.');
  return rows;
}

/** Exact spans for the two observed inputs and the separately reported grade. */
export function readSurferRecordedInspectionObservations(view: SurferCognitiveView, recordsPerPassage = 2) {
  assertCompleteInspectionSource(view, '\n\n');
  const events = new Set<string>();
  return view.anchors.flatMap((anchor, index) => {
    const paragraphs = anchor.rawLiteral.split('\n\n');
    if (paragraphs.length !== recordsPerPassage) throw unsupportedWording();
    return paragraphs.map((paragraph, i) => {
      const quote =
        index === view.anchors.length - 1 && i === recordsPerPassage - 1
          ? paragraph.replace(/\n$/u, '')
          : paragraph;
      const match = recordedInspection.exec(quote);
      if (!match?.groups || !match.indices?.groups || match[0] !== quote)
        throw unsupportedWording();
      const { event, date, kind, score, grade } = match.groups;
      const day = new Date(date! + 'T00:00:00.000Z');
      if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== date || events.has(event!))
        throw unsupportedWording();
      events.add(event!);
      const start = anchor.position.start + (i === 0 ? 0 : paragraphs[0]!.length + 2);
      const span = (field: 'kind' | 'score' | 'grade') => {
        const [from, until] = match.indices!.groups![field]!;
        return { start: start + from, end: start + until, quote: quote.slice(from, until) };
      };
      return {
        event: event!,
        score: Number(score),
        type: kind!,
        grade: grade!,
        scope: anchor.scope,
        witness: {
          sourceId: anchor.source.sourceId,
          sourceVersionId: anchor.source.sourceVersionId,
          evidenceId: anchor.source.evidenceId,
          materialDigest: anchor.source.sourceContentHash,
        },
        spans: { inspectionType: span('kind'), score: span('score'), grade: span('grade') },
      };
    });
  });
}

function readRecordedInspectionCases(datasetId: string, view: SurferCognitiveView, partition: 'development' | 'locked'): SurferLearningCase[] {
  return readSurferRecordedInspectionObservations(view, partition === 'development' ? 2 : 1).map((record) => ({
    schemaVersion: '1.0.0',
    caseId: `${datasetId}:${partition}:${record.event}`,
    eventGroup: `${datasetId}:inspection:${record.event}`,
    domain: SURFER_RECORDED_INSPECTION_DOMAIN,
    scope: record.scope,
    features: {
      score: { value: record.score, unit: 'points' },
      inspectionType: { value: record.type },
    },
    observedOutcome: record.grade === 'A',
    witnesses: [record.witness],
  }));
}

/** Ground one bounded induction cohort in sixteen exact passages of a complete Source. */
export function readSurferInspectionDevelopment(
  datasetId: string,
  view: SurferCognitiveView,
): SurferInductionDevelopment {
  const first = view.anchors[0]?.rawLiteral;
  if (isSurferGateArrivalSource(first)) return decodeSurferInductionDevelopment({
    contract: 'surfer.induction-development.v1', datasetId,
    cases: readSurferGateArrivalCases(datasetId, view, 'development'),
  });
  if (isSurferKingCountyInspection(first)) return decodeSurferInductionDevelopment({
    contract: 'surfer.induction-development.v1', datasetId,
    cases: readSurferKingCountyInspectionCases(datasetId, view, 'development'),
  });
  if (isSurferChicagoFullInspection(first)) return decodeSurferInductionDevelopment({
    contract: 'surfer.induction-development.v1', datasetId,
    cases: readSurferChicagoFullCases(datasetId, view, 'development'),
  });
  if (isSurferChicagoReinspection(first)) return decodeSurferInductionDevelopment({
    contract: 'surfer.induction-development.v1', datasetId,
    cases: readSurferChicagoCases(datasetId, view, 'development'),
  });
  if (isSurferElevatorCasebook(first)) return decodeSurferInductionDevelopment({
    contract: 'surfer.induction-development.v1', datasetId,
    cases: readSurferElevatorCases(datasetId, view, 'development'),
  });
  if (isSurferDryBeanReport(first)) return decodeSurferInductionDevelopment({
    contract: 'surfer.induction-development.v1',
    datasetId,
    cases: readSurferDryBeanCases(datasetId, view, 'development'),
  });
  if (isSurferHydraulicPumpSource(first)) {
    assertCompleteInspectionSource(view, '\n');
    return decodeSurferInductionDevelopment({
      contract: 'surfer.induction-development.v1',
      datasetId,
      cases: readSurferHydraulicPumpRows(datasetId, view, 'development'),
    });
  }
  if (isSurferRecordedInspectionSource(view.anchors[0]?.rawLiteral ?? '')) {
    return decodeSurferInductionDevelopment({
      contract: 'surfer.induction-development.v1',
      datasetId,
      cases: readRecordedInspectionCases(datasetId, view, 'development'),
    });
  }
  if (isSurferBuildingEnergySource(view.anchors[0]?.rawLiteral)) {
    if (!isSurferBuildingEnergyCsv(view.anchors[0]?.rawLiteral))
      assertCompleteInspectionSource(view, '\n\n');
    return decodeSurferInductionDevelopment({
      contract: 'surfer.induction-development.v1',
      datasetId,
      cases: readSurferBuildingEnergyCases(datasetId, view, 'development'),
    });
  }
  if (isSurferNhcAdvisorySource(view.anchors[0]?.rawLiteral)) {
    if (!isSurferFullNhcAdvisorySource(view.anchors[0]?.rawLiteral))
      assertCompleteInspectionSource(view, '\n\n');
    return decodeSurferInductionDevelopment({
      contract: 'surfer.induction-development.v1',
      datasetId,
      cases: readSurferNhcAdvisoryCases(datasetId, view, 'development'),
    });
  }
  assertCompleteInspectionSource(view, '\n');

  return decodeSurferInductionDevelopment({
    contract: 'surfer.induction-development.v1',
    datasetId,
    cases: isSurferSteelFaultSource(view.anchors[0]?.rawLiteral)
      ? readSurferSteelFaultRows(datasetId, view, 'development')
      : readKoreanInspectionEvents(datasetId, view.anchors),
  });
}
