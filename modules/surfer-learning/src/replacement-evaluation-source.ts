import type { SurferCognitiveView } from '../../../packages/contracts/src/surfer-cognition.js';
import { surferFailure } from '../../../packages/contracts/src/surfer-learning.js';
import {
  isSurferDryBeanReport,
  readSurferDryBeanCases,
  SURFER_DRY_BEAN_DOMAIN,
} from './dry-bean-report.js';
import { isSurferGateArrivalSource, SURFER_GATE_ARRIVAL_DOMAIN } from './gate-arrival-records.js';
import { readSurferInspectionLocked } from './inspection-development.js';
import {
  isSurferSteelStainsSource,
  readSurferSteelFuture,
  SURFER_STEEL_DOMAIN,
} from './steel-fault-records.js';

import {
  isSurferElevatorCasebook,
  readSurferElevatorCases,
  SURFER_ELEVATOR_MAINTENANCE_DOMAIN,
} from './elevator-maintenance-records.js';

export function isSurferSourceReplacementProfile(text?: string) {
  return (
    isSurferDryBeanReport(text) || isSurferSteelStainsSource(text) || isSurferElevatorCasebook(text) ||
    isSurferGateArrivalSource(text)
  );
}

export function supportsSurferSourceReplacement(domain: string) {
  return (
    domain === SURFER_DRY_BEAN_DOMAIN ||
    domain === SURFER_STEEL_DOMAIN ||
    domain === SURFER_ELEVATOR_MAINTENANCE_DOMAIN || domain === SURFER_GATE_ARRIVAL_DOMAIN
  );
}

export function isSurferReplacementEvaluationCaseId(
  datasetId: string,
  domain: string,
  caseId: unknown,
) {
  const prefix = datasetId + ':future:';
  if (typeof caseId !== 'string' || !caseId.startsWith(prefix)) return false;
  const token = caseId.slice(prefix.length);
  if (domain === SURFER_GATE_ARRIVAL_DOMAIN) return /^bts-gate-[a-f0-9]{24}$/u.test(token);
  if (domain === SURFER_ELEVATOR_MAINTENANCE_DOMAIN) return /^PVT-[0-9]{4}-[0-9]{3}$/u.test(token);
  return domain === SURFER_DRY_BEAN_DOMAIN
    ? /^UCI602-[1-9][0-9]{0,4}$/u.test(token)
    : domain === SURFER_STEEL_DOMAIN && /^[a-f0-9]{64}$/u.test(token);
}

export function readSurferSourceReplacementEvaluation(
  datasetId: string,
  domain: string,
  view: SurferCognitiveView,
  partition: 'locked' | 'future',
) {
  const text = view.anchors[0]?.rawLiteral;
  if (domain === SURFER_GATE_ARRIVAL_DOMAIN && partition === 'locked' && isSurferGateArrivalSource(text))
    return readSurferInspectionLocked(datasetId, view);
  if (domain === SURFER_DRY_BEAN_DOMAIN && isSurferDryBeanReport(text))
    return readSurferDryBeanCases(datasetId, view, partition);
  if (domain === SURFER_ELEVATOR_MAINTENANCE_DOMAIN && isSurferElevatorCasebook(text))
    return readSurferElevatorCases(datasetId, view, partition);
  if (domain === SURFER_STEEL_DOMAIN && isSurferSteelStainsSource(text))
    return partition === 'future'
      ? readSurferSteelFuture(datasetId, view)
      : readSurferInspectionLocked(datasetId, view);
  throw surferFailure('Independent evaluation Source profile differs from the learned rule.');
}
