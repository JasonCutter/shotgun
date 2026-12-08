import type {
  SurferPolicyRuleLineage,
  SurferScopedRuleProof,
} from '../../../packages/contracts/src/surfer-rule-memory.js';
import {
  assertSurferSourceBasisV2,
  type SurferSourceBasisV2,
} from '../../../packages/contracts/src/surfer-source-binding-v2.js';
import { decodeSurferObservationSelections } from '../../../packages/contracts/src/surfer-cognition.js';
import {
  assertSurferJson,
  surferDigest,
  surferFailure,
} from '../../../packages/contracts/src/surfer-learning.js';
import type { SurferArtifactRef } from '../../../packages/contracts/src/surfer-knowledge.js';
import {
  decodeSurferRuleObservation,
  type SurferRuleReviewEntry,
  type SurferRuleUseState,
} from '../../../packages/contracts/src/surfer-rule-review.js';
import { diagnoseSurferRuleObservation } from './rule-review-diagnosis.js';
import type { SurferCognitiveSourcePort, SurferCognitiveView } from '../../../packages/contracts/src/surfer-cognition.js';
import { isSurferElevatorCasebook, readSurferElevatorReview } from './elevator-maintenance-records.js';
import { isSurferSteelStainsSource, readSurferSteelReview } from './steel-fault-records.js';
import { isSurferDryBeanReport, readSurferDryBeanReview } from './dry-bean-report.js';
import { isSurferGateArrivalSource, readSurferGateArrivalReview } from './gate-arrival-records.js';
import { isSurferKingCountyInspection, readSurferKingCountyReview } from './king-county-inspection.js';
import { assertSurferRulePolicySource } from './rule-policy-source.js';
export const SURFER_RULE_MEMORY_DOMAIN = 'surfer.scoped-rule-memory.v1';
export type SurferTemporalRuleLineage = {
  parent: SurferArtifactRef;
  counterexamples: SurferRuleReviewEntry[];
};
type Base = {
  proof: SurferScopedRuleProof;
  knowledgeBasis: SurferSourceBasisV2;
  temporalLineage?: SurferTemporalRuleLineage;
  policyLineage?: SurferPolicyRuleLineage;
};
export type SurferRuleMemoryPayload = Base & { contract: typeof SURFER_RULE_MEMORY_DOMAIN };
export type SurferReviewedRuleMemoryPayload = Base & {
  contract: 'surfer.scoped-rule-memory.v2';
  previous: SurferArtifactRef;
  state: SurferRuleUseState;
  reviews: SurferRuleReviewEntry[];
};
export type SurferAnyRuleMemoryPayload = SurferRuleMemoryPayload | SurferReviewedRuleMemoryPayload;
const exact = (v: object, keys: string) => Object.keys(v).sort().join(',') === keys;
export function validateSurferRuleMemoryBinding(payload: SurferAnyRuleMemoryPayload) {
  assertSurferJson(payload);
  if (!payload || !payload.proof?.basis) throw surferFailure('Stored rule payload is corrupt.');
  const reviewed = payload.contract === 'surfer.scoped-rule-memory.v2';
  const lineage = payload.temporalLineage;
  const policy = payload.policyLineage;
  const suffix = lineage ? ',temporalLineage' : '';
  if (
    reviewed
      ? !exact(
          payload,
          'contract,knowledgeBasis,' +
            (policy ? 'policyLineage,' : '') +
            'previous,proof,reviews,state' +
            suffix,
        )
      : payload.contract !== SURFER_RULE_MEMORY_DOMAIN ||
        !exact(
          payload,
          'contract,knowledgeBasis,' + (policy ? 'policyLineage,' : '') + 'proof' + suffix,
        )
  )
    throw surferFailure('Stored rule payload is corrupt.');
  const b = payload.knowledgeBasis,
    p = payload.proof;
  assertSurferSourceBasisV2(b);
  if (p.policySource) assertSurferRulePolicySource(p.policySource);
  if (
    policy &&
    (!p.policySource ||
      !exact(policy, 'changedSources,previous,previousProofId,previousSnapshotId') ||
      !policy.previous ||
      !exact(policy.previous, 'artifactId,digest,revision') ||
      typeof policy.previous.artifactId !== 'string' ||
      !policy.previous.artifactId ||
      !Number.isSafeInteger(policy.previous.revision) ||
      policy.previous.revision < 1 ||
      !/^sha256:[a-f0-9]{64}$/u.test(policy.previous.digest) ||
      !/^sha256:[a-f0-9]{64}$/u.test(policy.previousProofId) ||
      policy.previousProofId === p.proofId ||
      typeof policy.previousSnapshotId !== 'string' ||
      !policy.previousSnapshotId ||
      !Array.isArray(policy.changedSources) ||
      !policy.changedSources.length ||
      new Set(policy.changedSources.map((source) => source?.sourceId)).size !==
        policy.changedSources.length ||
      policy.changedSources.some(
        (source) =>
          !source ||
          !exact(source, 'currentSourceVersionId,previousSourceVersionId,sourceId') ||
          typeof source.previousSourceVersionId !== 'string' ||
          !source.previousSourceVersionId ||
          typeof source.currentSourceVersionId !== 'string' ||
          !source.currentSourceVersionId ||
          source.previousSourceVersionId === source.currentSourceVersionId ||
          !p.policySource!.basis.sources.some(({ sourceId }) => sourceId === source.sourceId) ||
          !p.development.cases[0]?.witnesses.some(
            (w) =>
              w.sourceId === source.sourceId && w.sourceVersionId === source.currentSourceVersionId,
          ),
      ))
  )
    throw surferFailure('Invalid policy rule revision lineage.');
  const bases = [p.basis, ...(p.policySource ? [p.policySource.basis] : []),
    ...(p.evaluationSource ? [p.evaluationSource.basis] : [])];
  if (lineage) {
    if (
      !exact(lineage, 'counterexamples,parent') ||
      !lineage.parent ||
      !exact(lineage.parent, 'artifactId,digest,revision') ||
      typeof lineage.parent.artifactId !== 'string' ||
      !lineage.parent.artifactId ||
      !Number.isSafeInteger(lineage.parent.revision) ||
      lineage.parent.revision < 1 ||
      !/^sha256:[a-f0-9]{64}$/.test(lineage.parent.digest) ||
      !p.empirical?.timeline ||
      !Array.isArray(lineage.counterexamples) ||
      !lineage.counterexamples.length ||
      lineage.counterexamples.length > 8
    )
      throw surferFailure('Invalid temporal rule revision lineage.');
    const events = new Set<string>();
    for (const review of lineage.counterexamples) {
      validateReviewEvidence(review);
      const o = review.observation;
      if (
        events.has(o.eventGroup) ||
        !p.development.cases.some(
          (row) =>
            row.eventGroup === o.eventGroup &&
            surferDigest(row.features) === surferDigest(o.features) &&
            row.observedOutcome === o.observedOutcome,
        )
      )
        throw surferFailure('Replacement development lacks its grounded counterexample.');
      events.add(o.eventGroup);
      bases.push(review.basis);
    }
  }
  if (reviewed) {
    const q = payload;
    if (
      !q.previous ||
      !exact(q.previous, 'artifactId,digest,revision') ||
      typeof q.previous.artifactId !== 'string' ||
      !q.previous.artifactId.length ||
      !Number.isSafeInteger(q.previous.revision) ||
      q.previous.revision < 1 ||
      !/^sha256:[a-f0-9]{64}$/.test(q.previous.digest) ||
      !Array.isArray(q.reviews) ||
      q.reviews.length < 1 ||
      q.reviews.length > 8
    )
      throw surferFailure('Invalid rule revision lineage.');
    let state: SurferRuleUseState = 'ACTIVE';
    const events = new Set<string>(),
      groups = new Set<string>();
    for (const review of q.reviews) {
      const o = validateReviewEvidence(review);
      if (events.has(o.eventId) || groups.has(o.eventGroup))
        throw surferFailure('Duplicate or corrupt review event.');
      events.add(o.eventId);
      groups.add(o.eventGroup);
      state = diagnoseSurferRuleObservation(p, o, review.action, state).nextState;
      bases.push(review.basis);
    }
    if (q.state !== state) throw surferFailure('Stored review state differs from its history.');
  }
  const sources = [
      ...new Map(bases.flatMap((x) => x.sources).map((x) => [x.sourceId, x])).values(),
    ].sort((a, b) => a.sourceId.localeCompare(b.sourceId)),
    ids = sources.map((x) => x.sourceId);
  if (
    bases.some((x) => surferDigest(x.authority) !== surferDigest(p.basis.authority)) ||
    surferDigest(b.authority) !== surferDigest(p.basis.authority) ||
    surferDigest(b.sources) !== surferDigest(sources) ||
    b.dependencies.length ||
    b.queries.length !== 1 ||
    b.queries[0]?.kind !== 'EXPLICIT_SOURCE_SET' ||
    surferDigest(b.queries[0].sourceIds) !== surferDigest(ids) ||
    surferDigest(b.coreBasis.footprints.map(({ domain, predicate }) => ({ domain, predicate }))) !==
      surferDigest([
        { domain: SURFER_RULE_MEMORY_DOMAIN, predicate: surferDigest({ sourceIds: ids }) },
      ])
  )
    throw surferFailure('Rule query scope differs from its complete Source lineage.');
  return payload;
}
function validateReviewEvidence(review: SurferRuleReviewEntry) {
  if (!exact(review, 'action,basis,observation,observationDigest,selections'))
    throw surferFailure('Invalid stored review.');
  assertSurferSourceBasisV2(review.basis);
  const observation = decodeSurferRuleObservation(review.observation);
  decodeSurferObservationSelections({ schemaVersion: '1.0.0', selections: review.selections });
  if (review.selections.length !== 1 || surferDigest(observation) !== review.observationDigest)
    throw surferFailure('Invalid stored review evidence.');
  return observation;
}
export const surferRuleUseState = (p: SurferAnyRuleMemoryPayload): SurferRuleUseState =>
  p.contract === 'surfer.scoped-rule-memory.v2' ? p.state : 'ACTIVE';
export function surferRuleReviewDiagnoses(p: SurferAnyRuleMemoryPayload) {
  let state: SurferRuleUseState = 'ACTIVE';
  return p.contract === 'surfer.scoped-rule-memory.v2'
    ? p.reviews.map((e) => {
        const diagnosis = diagnoseSurferRuleObservation(p.proof, e.observation, e.action, state);
        state = diagnosis.nextState;
        return {
          eventId: e.observation.eventId,
          eventGroup: e.observation.eventGroup,
          observationDigest: e.observationDigest,
          diagnosis,
        };
      })
    : [];
}
export function readSurferRuleReviewObservation(view: SurferCognitiveView, datasetId: string) {
  if (view.anchors.length !== 1) throw surferFailure('Review observation anchor differs.');
  const raw = view.anchors[0]!.rawLiteral;
  if (isSurferGateArrivalSource(raw)) return readSurferGateArrivalReview(view, datasetId);
  if (isSurferKingCountyInspection(raw)) return readSurferKingCountyReview(view, datasetId);
  if (isSurferElevatorCasebook(raw)) return readSurferElevatorReview(view, datasetId);
  if (isSurferSteelStainsSource(raw)) return readSurferSteelReview(view, datasetId);
  return isSurferDryBeanReport(raw)
    ? readSurferDryBeanReview(view, datasetId)
    : decodeSurferRuleObservation(JSON.parse(raw));
}

export async function readSurferRuleReviewViews(
  source: SurferCognitiveSourcePort,
  actor: unknown,
  p: SurferAnyRuleMemoryPayload,
) {
  const views = [];
  const reviews = [
    ...(p.temporalLineage?.counterexamples ?? []),
    ...(p.contract === 'surfer.scoped-rule-memory.v2' ? p.reviews : []),
  ];
  for (const review of reviews) {
    const view = await source.withCurrent(actor, review.basis, review.selections, (v) => v);
    if (
      surferDigest(readSurferRuleReviewObservation(view, p.proof.development.datasetId)) !==
        review.observationDigest
    )
      throw surferFailure('Stored review differs from its current Source.');
    views.push(view);
  }
  return views;
}
