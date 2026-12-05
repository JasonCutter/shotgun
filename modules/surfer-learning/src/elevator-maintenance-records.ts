import type {
  SurferCognitiveView,
  SurferObservationAnchor,
} from '../../../packages/contracts/src/surfer-cognition.js';
import { sha256Text } from '../../../packages/contracts/src/document-evidence.js';
import {
  decodeSurferLearningCase,
  surferDigest,
  surferFailure,
} from '../../../packages/contracts/src/surfer-learning.js';
import { decodeSurferRuleObservation } from '../../../packages/contracts/src/surfer-rule-review.js';

export const SURFER_ELEVATOR_MAINTENANCE_DOMAIN = 'nyc.elevator.pvt-reinspection';
export const SURFER_ELEVATOR_NOTICE_FEATURE = 'nyc:pvt:department-order-and-access:v1';
const casebook = 'Elevator PVT reinspection casebook';
const supplement = 'Elevator PVT reinspection supplemental notices';
const heading =
  /^PVT work note (PVT-([0-9]{4})-[0-9]{3})\. Inspection date ([0-9]{4}-[0-9]{2}-[0-9]{2})\.$/u;
const firstLine = (text?: string) => text?.split(/\r?\n/u)[0];
export const isSurferElevatorCasebook = (text?: string) => firstLine(text) === casebook;
export const isSurferElevatorNoticeSupplement = (text?: string) => firstLine(text) === supplement;

const service = new Map([
  ['The technician recorded the elevator as taken out of service.', true],
  ['The technician recorded that the elevator remained in service.', false],
]);
const notices = new Map([
  ['The case file includes a Department cease-use order.', 1],
  ['The case file records no Department cease-use order.', 0],
]);
const access = new Map([
  ['The inspector was denied access to the elevator or its machine room.', 1],
  ['The inspector had access to the elevator and its machine room.', 0],
]);
const routes = new Map([
  ['The recorded route was a Department reinspection request.', true],
  ['The recorded route was reinspection by the certified elevator company.', false],
]);

function readNote(quote: string, hasNotice: boolean, hasOutcome: boolean) {
  const lines = quote.trimEnd().split(/\r?\n/u);
  const title = heading.exec(lines[0] ?? '');
  const serviceStopped = service.get(lines[1] ?? '');
  const departmentOrder = notices.get(lines[2] ?? '');
  const accessDenied = access.get(lines[3] ?? '');
  const observedOutcome = routes.get(lines[hasNotice ? 4 : 2] ?? '');
  if (
    !title ||
    !title[3]!.startsWith(title[2]! + '-') ||
    !Number.isFinite(Date.parse(title[3]!)) ||
    new Date(title[3]!).toISOString().slice(0, 10) !== title[3] ||
    lines.length !== (hasNotice ? 4 : 2) + Number(hasOutcome) ||
    serviceStopped === undefined ||
    (hasNotice && (departmentOrder === undefined || accessDenied === undefined)) ||
    (hasOutcome && observedOutcome === undefined)
  )
    throw surferFailure('Unsupported or incomplete PVT inspection narrative.');
  return {
    id: title[1]!,
    serviceStopped,
    ...(hasNotice ? { departmentOrder: departmentOrder!, accessDenied: accessDenied! } : {}),
    ...(hasOutcome ? { observedOutcome: observedOutcome! } : {}),
  };
}

/** Read a selected work note without borrowing facts from a training or outcome document. */
export function readSurferElevatorAskNote(quote: string) {
  if (quote.length > 2048 || !heading.test(firstLine(quote) ?? '')) return undefined;
  try {
    const note = readNote(quote, quote.trimEnd().split(/\r?\n/u).length === 4, false);
    return {
      recordId: note.id,
      domain: SURFER_ELEVATOR_MAINTENANCE_DOMAIN,
      entries: new Map([
        ['serviceStopped', [String(note.serviceStopped)]],
        ...(note.departmentOrder === undefined
          ? []
          : ([
              ['departmentOrder', [String(note.departmentOrder)]],
              ['accessDenied', [String(note.accessDenied)]],
            ] as const)),
      ]),
      reasons: [] as string[],
    };
  } catch {
    // A heading alone cannot supply the service or authorization facts.
    return undefined;
  }
}

function readComplete(view: SurferCognitiveView, header: string) {
  const first = view.anchors[0];
  const raw = view.anchors.map(({ rawLiteral }) => rawLiteral);
  if (
    !first ||
    firstLine(first.rawLiteral) !== header ||
    first.scope.spaceId !== view.basis.authority.projectId ||
    view.anchors.some(
      ({ source, scope }) =>
        source.sourceId !== first.source.sourceId ||
        source.sourceVersionId !== first.source.sourceVersionId ||
        source.evidenceId !== first.source.evidenceId ||
        surferDigest(scope) !== surferDigest(first.scope),
    ) ||
    !['\n\n', '\r\n\r\n'].some(
      (separator) => sha256Text(raw.join(separator)) === first.source.sourceContentHash,
    )
  )
    throw surferFailure('PVT narratives must cover one complete current Source.');
  return view.anchors.flatMap((anchor, index) => {
    const literal =
      index === 0
        ? anchor.rawLiteral.slice(anchor.rawLiteral.indexOf('\n') + 1)
        : anchor.rawLiteral;
    return literal.split(/\r?\n\r?\n/u).map((quote) => ({ anchor, quote }));
  });
}
const witness = ({ source }: SurferObservationAnchor) => ({
  sourceId: source.sourceId,
  sourceVersionId: source.sourceVersionId,
  evidenceId: source.evidenceId,
  materialDigest: source.sourceContentHash,
});
const group = (id: string) => 'nyc-pvt:casebook:' + id;

export function readSurferElevatorCases(
  datasetId: string,
  view: SurferCognitiveView,
  partition: 'development' | 'locked' | 'future' | 'counterexample',
) {
  const rows = readComplete(view, casebook).map(({ anchor, quote }) => {
    const note = readNote(quote, partition === 'future', true);
    return decodeSurferLearningCase({
      schemaVersion: '1.0.0',
      caseId: datasetId + ':' + partition + ':' + note.id,
      eventGroup: group(note.id),
      domain: SURFER_ELEVATOR_MAINTENANCE_DOMAIN,
      scope: anchor.scope,
      features: {
        serviceStopped: { value: note.serviceStopped },
        ...(note.departmentOrder === undefined
          ? {}
          : {
              departmentOrder: { value: note.departmentOrder },
              accessDenied: { value: note.accessDenied! },
            }),
      },
      observedOutcome: note.observedOutcome!,
      witnesses: [witness(anchor)],
    });
  });
  const expected = partition === 'development' ? 32 : partition === 'counterexample' ? 1 : 16;
  if (
    rows.length !== expected ||
    new Set(rows.map(({ eventGroup }) => eventGroup)).size !== expected ||
    (expected > 1 &&
      (!rows.some(({ observedOutcome }) => observedOutcome) ||
        !rows.some(({ observedOutcome }) => !observedOutcome)))
  )
    throw surferFailure('Invalid independent PVT cohort.');
  return rows;
}

export function readSurferElevatorReview(view: SurferCognitiveView, datasetId: string) {
  const [row] = readSurferElevatorCases(datasetId, view, 'counterexample');
  return decodeSurferRuleObservation({
    schemaVersion: '1.0.0',
    contract: 'surfer.rule-observation.v1',
    datasetId,
    domain: row!.domain,
    eventId: row!.caseId,
    eventGroup: row!.eventGroup,
    features: row!.features,
    observedOutcome: row!.observedOutcome,
  });
}

export function readSurferElevatorMeasurements(view: SurferCognitiveView) {
  return readComplete(view, supplement).map(({ anchor, quote }) => {
    const note = readNote(quote, true, false);
    return {
      anchor,
      measurement: {
        eventGroup: group(note.id),
        features: {
          departmentOrder: { value: note.departmentOrder! },
          accessDenied: { value: note.accessDenied! },
        },
      },
    };
  });
}
