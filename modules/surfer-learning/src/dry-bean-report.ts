import type { SurferCognitiveView, SurferObservationAnchor } from '../../../packages/contracts/src/surfer-cognition.js';
import { sha256Text, unicodeLength } from '../../../packages/contracts/src/document-evidence.js';
import {
  decodeSurferLearningCase,
  surferDigest,
  surferFailure,
  type SurferObservation,
} from '../../../packages/contracts/src/surfer-learning.js';
import { decodeSurferRuleObservation } from '../../../packages/contracts/src/surfer-rule-review.js';

export const SURFER_DRY_BEAN_DOMAIN = 'food.sorting.uci602.cali';
export const SURFER_DRY_BEAN_MINOR_AXIS = 'uci602.measurement.minor-axis.v1';
const scenario = 'UCI-602-Cali-Dermason-Bombay';
const report = 'UCI 602 dry-bean sorting report';
const supplementary = 'UCI 602 supplementary optical measurements';
const context = 'Optical collection scope: Cali, Dermason and Bombay.';
const sections = new Set([context, 'Recorded identifications', 'Observed dimensions', 'Supplementary dimensions']);
const area = /^(?:Sample (UCI602-[1-9][0-9]{0,4}) had a measured image area of |The measured image area of sample (UCI602-[1-9][0-9]{0,4}) was )([1-9][0-9]{0,6}) px²\.$/u;
const minor = /^The measured minor axis of sample (UCI602-[1-9][0-9]{0,4}) was ([1-9][0-9]{0,3}(?:\.[0-9]{1,16})?) px\.$/u;
const outcome = /^The inspection identified sample (UCI602-[1-9][0-9]{0,4}) as (CALI|DERMASON|BOMBAY)\.$/u;
const invalid = () => surferFailure('Invalid, incomplete or conflicting dry bean report.');
const columns = ['sample_id', 'area_px2', 'minor_axis_px', 'variety'];
const tablePreamble = columns.join('\n\n') + '\n\n';

export const isSurferDryBeanTable = (text: string | undefined) => text?.startsWith(tablePreamble) === true;
export const isSurferDryBeanReport = (text: string | undefined) =>
  text?.split(/\r?\n/u, 1)[0] === report || isSurferDryBeanTable(text);
export const isSurferDryBeanSupplement = (text: string | undefined) => text?.split(/\r?\n/u, 1)[0] === supplementary;

type ReportLine = { anchor: SurferObservationAnchor; start: number; end: number; quote: string };
type Measurement = ReportLine & { value: number };
type OpticalRecord = { area?: Measurement; minor?: Measurement; identification?: ReportLine & { value: boolean } };

function readTable(view: SurferCognitiveView) {
  const first = view.anchors[0];
  if (!first || first.scope.spaceId !== view.basis.authority.projectId || first.source.pointer !== '' ||
    view.anchors.some((anchor, index) =>
      anchor.position.start !== (view.anchors[index - 1]?.position.end ?? 0) ||
      surferDigest(anchor.source) !== surferDigest(first.source) ||
      surferDigest(anchor.scope) !== surferDigest(first.scope)))
    throw invalid();
  const text = view.anchors.map(({ rawLiteral }) => rawLiteral).join('');
  if (!text.startsWith(tablePreamble) || sha256Text(text) !== first.source.evidenceTextHash)
    throw invalid();
  const blocks = text.slice(tablePreamble.length).split('\n\n');
  const half = blocks.length / 2;
  const cells = blocks.slice(0, half);
  if (half % columns.length !== 0 ||
    blocks.slice(half).some((fact, index) => fact !== columns[index % columns.length] + ': ' + cells[index]))
    throw invalid();

  const records = new Map<string, OpticalRecord>();
  let offset = tablePreamble.length;
  for (let i = 0; i < cells.length; i += columns.length) {
    const [event, area, minor, variety] = cells.slice(i, i + columns.length);
    if (!event || !/^UCI602-[1-9][0-9]{0,4}$/u.test(event) || records.has(event) ||
      !area || !/^[1-9][0-9]{0,6}$/u.test(area) ||
      !minor || !/^[1-9][0-9]{0,3}(?:\.[0-9]{1,16})?$/u.test(minor) ||
      !variety || !['CALI', 'DERMASON', 'BOMBAY'].includes(variety))
      throw invalid();
    const field = (quote: string) => {
      const start = offset;
      const end = start + unicodeLength(quote);
      offset = end + 2;
      // A cell may cross two selections of the same canonical evidence span.
      return { anchor: first, start, end, quote };
    };
    offset += unicodeLength(event) + 2;
    records.set(event, {
      area: { ...field(area), value: Number(area) },
      minor: { ...field(minor), value: Number(minor) },
      identification: { ...field(variety), value: variety === 'CALI' },
    });
  }
  return records;
}

function readReport(view: SurferCognitiveView, kind: 'report' | 'supplement') {
  const first = view.anchors[0];
  const header = kind === 'report' ? report : supplementary;
  if (!first || first.rawLiteral.split(/\r?\n/u, 1)[0] !== header ||
    first.scope.spaceId !== view.basis.authority.projectId || first.position.start !== 0 ||
    view.anchors.some(({ source, scope }) => source.sourceId !== first.source.sourceId ||
      source.sourceVersionId !== first.source.sourceVersionId || source.evidenceId !== first.source.evidenceId ||
      surferDigest(scope) !== surferDigest(first.scope)) ||
    !['\n', '\r\n', ''].some((separator) =>
      view.anchors.every(({ position }, index) =>
        index === 0 || position.start === view.anchors[index - 1]!.position.end + separator.length) &&
      sha256Text(view.anchors.map(({ rawLiteral }) => rawLiteral).join(separator)) === first.source.sourceContentHash,
    )
  ) throw invalid();
  const records = new Map<string, OpticalRecord>();
  let scopes = 0;
  for (const [index, anchor] of view.anchors.entries()) {
    let end = anchor.position.start;
    for (const [lineIndex, raw] of anchor.rawLiteral.split(/(\r?\n)/u).entries()) {
      const start = end;
      end += unicodeLength(raw);
      if (lineIndex % 2) continue;
      const line = raw.trim();
      if (!line || (index === 0 && lineIndex === 0 && line === header)) continue;
      if (sections.has(line)) {
        if (line === context) scopes++;
        continue;
      }
      const measuredArea = area.exec(line);
      const measuredMinor = minor.exec(line);
      const identification = outcome.exec(line);
      const event = measuredArea?.[1] ?? measuredArea?.[2] ?? measuredMinor?.[1] ?? identification?.[1];
      if (!event || (kind === 'supplement' && !measuredMinor)) throw invalid();
      const record = records.get(event) ?? {};
      const sourceLine = { anchor, start, end, quote: raw };
      if (measuredArea && !record.area) record.area = { ...sourceLine, value: Number(measuredArea[3]) };
      else if (measuredMinor && !record.minor) record.minor = { ...sourceLine, value: Number(measuredMinor[2]) };
      else if (identification && !record.identification)
        record.identification = { ...sourceLine, value: identification[2] === 'CALI' };
      else throw invalid();
      records.set(event, record);
    }
  }
  if (scopes !== 1 || !records.size) throw invalid();
  return records;
}

const eventGroup = (event: string) => 'uci602:optical:' + event;
const minorBand = (measurement: Measurement) => ({ value: Math.min(12, Math.floor(measurement.value / 25)) });
const featuresFrom = (measurement: Measurement): Record<string, SurferObservation> => ({
  areaBand: { value: Math.min(7, Math.floor(measurement.value / 15_000)) },
  scenario: { value: scenario },
});

export const readSurferDryBeanReportFields = (view: SurferCognitiveView) =>
  isSurferDryBeanTable(view.anchors[0]?.rawLiteral) ? readTable(view) : readReport(view, 'report');

export function readSurferDryBeanCases(
  datasetId: string,
  view: SurferCognitiveView,
  partition: 'development' | 'locked' | 'future',
) {
  const records = readSurferDryBeanReportFields(view);
  if (records.size !== (partition === 'development' ? 32 : 16)) throw invalid();
  return [...records].map(([event, { area, minor, identification }]) => {
    if (!area || !identification || (partition === 'future' && !minor)) throw invalid();
    const witnesses = new Map([area, identification, ...(partition === 'future' ? [minor!] : [])]
      .map(({ anchor: { source } }) => [source.evidenceId, {
        sourceId: source.sourceId, sourceVersionId: source.sourceVersionId,
        evidenceId: source.evidenceId, materialDigest: source.sourceContentHash,
      }]));
    return decodeSurferLearningCase({
      schemaVersion: '1.0.0', caseId: `${datasetId}:${partition}:${event}`, eventGroup: eventGroup(event),
      domain: SURFER_DRY_BEAN_DOMAIN, scope: area.anchor.scope,
      features: { ...featuresFrom(area), ...(partition === 'future' ? { minorAxisBand: minorBand(minor!) } : {}) },
      observedOutcome: identification.value, witnesses: [...witnesses.values()],
    });
  });
}

export function readSurferDryBeanReview(view: SurferCognitiveView, datasetId: string) {
  const records = readSurferDryBeanReportFields(view);
  const [first] = records;
  if (records.size !== 1 || !first?.[1].area || !first[1].identification) throw invalid();
  const [event, measured] = first;
  return decodeSurferRuleObservation({
    schemaVersion: '1.0.0', contract: 'surfer.rule-observation.v1', datasetId,
    domain: SURFER_DRY_BEAN_DOMAIN, eventId: `${datasetId}:counterexample:${event}`,
    eventGroup: eventGroup(event), features: featuresFrom(measured.area!),
    observedOutcome: measured.identification!.value,
  });
}

export function readSurferDryBeanMeasurements(view: SurferCognitiveView) {
  return [...readReport(view, 'supplement')].map(([event, { minor }]) => {
    if (!minor) throw invalid();
    return {
      anchor: minor.anchor,
      measurement: { eventGroup: eventGroup(event), features: { minorAxisBand: minorBand(minor) } },
    };
  });
}
