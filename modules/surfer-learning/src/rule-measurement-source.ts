import type { SurferCognitiveView } from '../../../packages/contracts/src/surfer-cognition.js';
import {
  assertSurferJson,
  decodeSurferLearningCase,
  surferDigest,
  surferFailure,
  type SurferLearningCase,
  type SurferObservation,
  type SurferScope,
} from '../../../packages/contracts/src/surfer-learning.js';
import { SURFER_BOUNDED_LIMITS } from '../../../packages/contracts/src/surfer-bounded-induction.js';
import {
  decodeSurferRepairDevelopment,
  type SurferRepairDevelopment,
} from '../../../packages/contracts/src/surfer-rule-replacement.js';
import {
  isSurferDryBeanSupplement,
  readSurferDryBeanMeasurements,
  SURFER_DRY_BEAN_DOMAIN,
  SURFER_DRY_BEAN_MINOR_AXIS,
} from './dry-bean-report.js';

import {
  isSurferSteelSupplement,
  readSurferSteelMeasurements,
  SURFER_STEEL_DOMAIN,
  SURFER_STEEL_LUMINOSITY,
} from './steel-fault-records.js';

import {
  isSurferElevatorNoticeSupplement, readSurferElevatorMeasurements,
  SURFER_ELEVATOR_MAINTENANCE_DOMAIN, SURFER_ELEVATOR_NOTICE_FEATURE,
} from './elevator-maintenance-records.js';

import {
  isSurferGateArrivalSource,
  readSurferGateArrivalMeasurements,
  SURFER_GATE_ARRIVAL_DOMAIN,
  SURFER_GATE_ELAPSED_FEATURE,
} from './gate-arrival-records.js';

type MeasurementPage = {
  contract: 'surfer.rule-measurement-page.v1';
  datasetId: string;
  domain: string;
  featureVersion: string;
  measurements: { eventGroup: string; features: Record<string, SurferObservation> }[];
};

const hasKeys = (value: unknown, keys: string): boolean =>
  !!value &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  Object.keys(value).sort().join(',') === keys;

type MeasurementProfile = { datasetId: string; domain: string; featureVersion: string; scope: SurferScope };

type MeasurementOrigins = { training: SurferCognitiveView; reviews: readonly SurferCognitiveView[] };

function readMeasurements(
  additional: SurferCognitiveView,
  profile: MeasurementProfile,
  origins: MeasurementOrigins,
) {
  if (additional.anchors.some(({ scope }) => surferDigest(scope) !== surferDigest(profile.scope)))
    throw surferFailure('Additional measurement Source differs from the parent scope or feature version.');
  if (isSurferGateArrivalSource(additional.anchors[0]?.rawLiteral)) {
    if (profile.domain !== SURFER_GATE_ARRIVAL_DOMAIN || profile.featureVersion !== SURFER_GATE_ELAPSED_FEATURE)
      throw surferFailure('Additional measurement Source differs from the parent scope or feature version.');
    return readSurferGateArrivalMeasurements(additional, origins);
  }
  if (isSurferDryBeanSupplement(additional.anchors[0]?.rawLiteral)) {
    if (profile.domain !== SURFER_DRY_BEAN_DOMAIN || profile.featureVersion !== SURFER_DRY_BEAN_MINOR_AXIS)
      throw surferFailure('Additional measurement Source differs from the parent scope or feature version.');
    return readSurferDryBeanMeasurements(additional);
  }
  if (isSurferElevatorNoticeSupplement(additional.anchors[0]?.rawLiteral)) {
    if (profile.domain !== SURFER_ELEVATOR_MAINTENANCE_DOMAIN ||
        profile.featureVersion !== SURFER_ELEVATOR_NOTICE_FEATURE)
      throw surferFailure('Additional measurement Source differs from the parent scope or feature version.');
    return readSurferElevatorMeasurements(additional);
  }
  if (isSurferSteelSupplement(additional.anchors[0]?.rawLiteral)) {
    if (profile.domain !== SURFER_STEEL_DOMAIN || profile.featureVersion !== SURFER_STEEL_LUMINOSITY)
      throw surferFailure('Additional measurement Source differs from the parent scope or feature version.');
    return readSurferSteelMeasurements(additional, profile.datasetId);
  }
  return additional.anchors.flatMap((anchor) => {
    let page: MeasurementPage;
    try {
      page = JSON.parse(anchor.rawLiteral) as MeasurementPage;
    } catch {
      throw surferFailure('Additional measurements must be a structured Source page.');
    }
    assertSurferJson(page);
    if (
      !hasKeys(page, 'contract,datasetId,domain,featureVersion,measurements') ||
      page.contract !== 'surfer.rule-measurement-page.v1' ||
      page.datasetId !== profile.datasetId ||
      page.domain !== profile.domain ||
      page.featureVersion !== profile.featureVersion ||
      !Array.isArray(page.measurements) ||
      !page.measurements.length
    )
      throw surferFailure(
        'Additional measurement Source differs from the parent scope or feature version.',
      );
    return page.measurements.map((measurement) => ({ anchor, measurement }));
  });
}

export function enrichSurferRuleDevelopment(
  original: SurferRepairDevelopment,
  additional: SurferCognitiveView,
  profile: MeasurementProfile,
  origins: MeasurementOrigins,
) {
  const originals = new Map(original.cases.map((row) => [row.eventGroup, row]));
  const enriched = new Map<string, SurferLearningCase>();
  let featureSchema: string | undefined;
  for (const { anchor, measurement } of readMeasurements(additional, profile, origins)) {
    if (!hasKeys(measurement, 'eventGroup,features'))
      throw surferFailure('Invalid additional measurement.');
    const base = originals.get(measurement.eventGroup);
    if (!base || enriched.has(base.eventGroup))
      throw surferFailure('An additional measurement has an unknown or duplicate event.');
    const features = measurement.features;
    if (!features || typeof features !== 'object' || Array.isArray(features))
      throw surferFailure('Additional features must be measured numeric values.');
    const entries = Object.entries(features);
    if (
      !entries.length ||
      entries.length + Object.keys(base.features).length > SURFER_BOUNDED_LIMITS.maxFeatures ||
      entries.some(
        ([name, observation]) =>
          Object.hasOwn(base.features, name) ||
          !observation ||
          !Number.isFinite(observation.value),
      )
    )
      throw surferFailure('Additional features must be numeric and preserve all prior values.');
    const schema = surferDigest(
      Object.fromEntries(entries.map(([name, value]) => [name, value.unit ?? null])),
    );
    if (featureSchema && schema !== featureSchema)
      throw surferFailure('Additional feature names and units must match across cases.');
    featureSchema = schema;
    const { sourceId, sourceVersionId, evidenceId, sourceContentHash } = anchor.source;
    enriched.set(
      base.eventGroup,
      decodeSurferLearningCase({
        ...base,
        features: { ...base.features, ...features },
        witnesses: [
          ...base.witnesses,
          {
            sourceId,
            sourceVersionId,
            evidenceId,
            materialDigest: sourceContentHash,
          },
        ],
      }),
    );
  }
  if (enriched.size !== originals.size)
    throw surferFailure('Additional measurements must cover every original and reviewed event.');
  return decodeSurferRepairDevelopment({
    ...original,
    cases: original.cases.map(({ eventGroup }) => enriched.get(eventGroup)!),
  });
}
