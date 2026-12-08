import {
  assertSurferJson,
  decodeSurferLearningCase,
  decodeSurferRuleCandidate,
  surferDigest,
  surferFailure,
  type SurferScope,
} from '../../../packages/contracts/src/surfer-learning.js';
import {
  applySurferGateArrivalReplacement,
  readSurferGateArrivalFuture,
  SURFER_GATE_ARRIVAL_DOMAIN,
} from './gate-arrival-records.js';
import { isSurferKingCountyInspection } from './king-county-inspection.js';
import {
  decodeSurferArtifactRef,
  type SurferArtifactRef,
} from '../../../packages/contracts/src/surfer-knowledge.js';
import type {
  SurferDatasetDescriptor,
  SurferAccessContext,
  SurferExperimentReceipt,
  SurferExperimentSpec,
} from '../../../packages/contracts/src/surfer-experiment.js';
import { decodeSurferAccessContext } from '../../../packages/contracts/src/surfer-experiment.js';
import type {
  SurferCognitiveView,
  SurferCognitiveSourcePort,
  SurferObservationSelection,
} from '../../../packages/contracts/src/surfer-cognition.js';
import { decodeSurferObservationSelections } from '../../../packages/contracts/src/surfer-cognition.js';
import {
  assertSurferSourceBasisV2,
  type SurferSourceBasisV2,
} from '../../../packages/contracts/src/surfer-source-binding-v2.js';
import type { SurferExecutionRecord } from '../../../packages/contracts/src/surfer-execution.js';
import type {
  SurferRuleEvaluationSource,
  SurferTemporalTimeline,
} from '../../../packages/contracts/src/surfer-rule-memory.js';
import {
  decodeSurferRepairDevelopment,
  decodeSurferRepairRequest,
  decodeSurferRepairProposal,
  type SurferRepairDevelopment,
  type SurferRepairRequest,
  type SurferRepairProposal,
} from '../../../packages/contracts/src/surfer-rule-replacement.js';
import {
  validateSurferRuleMemoryBinding,
  readSurferRuleReviewViews,
  type SurferReviewedRuleMemoryPayload,
} from './rule-memory-state.js';
import { validateSurferScopedRuleProof } from './scoped-rule-proof.js';
import { readSurferRulePolicyView } from './rule-policy-source.js';
import { enrichSurferRuleDevelopment } from './rule-measurement-source.js';
import { surferTemporalPosition } from './empirical-temporal-evaluation.js';
import { qualifiesSurferEmpiricalHoldout } from './empirical-policy.js';
import {
  isSurferReplacementEvaluationCaseId,
  isSurferSourceReplacementProfile,
  readSurferSourceReplacementEvaluation,
  supportsSurferSourceReplacement,
} from './replacement-evaluation-source.js';
export type SurferReplacementCommand = {
  schemaVersion: '1.0.0';
  contract: 'surfer.rule-replacement.v1';
  runId: string;
  operationId: string;
  expectedArtifact: SurferArtifactRef;
  expectedActiveSnapshotId: string;
  successorId: string;
  featureSource?: {
    featureVersion: string;
    basis: SurferSourceBasisV2;
    selections: SurferObservationSelection[];
    preparationDigest: string;
  };
};
export type SurferReplacementPreparation = {
  contract: 'surfer.rule-replacement-preparation.v1';
  input: SurferReplacementCommand;
  parent: SurferReviewedRuleMemoryPayload;
  scope: SurferScope;
  development: SurferRepairDevelopment;
  descriptor: SurferDatasetDescriptor;
  context: SurferAccessContext;
  sourceDigest: string;
  futureSource?: SurferRuleEvaluationSource;
  requalification?: {
    previous: SurferArtifactRef;
    previousSnapshotId: string;
    usedCaseIds: string[];
  };
  timeline?: SurferTemporalTimeline;
};
export type SurferSupportedFutureReceipt = SurferExperimentReceipt & {
  applicationSupport: {
    contract: 'surfer.observed-support-gate.v1';
    supportDigest: string;
    candidateDigest: string;
    futureDigest: string;
    inputs: { caseId: string; featuresDigest: string }[];
    supported: number;
  };
};
export type SurferReplacementMemoryPayload = {
  contract: 'surfer.rule-replacement-memory.v1';
  prepared: SurferReplacementPreparation;
  execution: SurferExecutionRecord;
  candidate: ReturnType<typeof surferReplacementCandidate>;
  receipt: SurferSupportedFutureReceipt;
  stability?: [SurferSupportedFutureReceipt, SurferSupportedFutureReceipt];
  knowledgeBasis?: SurferSourceBasisV2;
};
const exact = (v: object, keys: string) => Object.keys(v).sort().join(',') === keys;
export function decodeSurferReplacementCommand(input: unknown): SurferReplacementCommand {
  assertSurferJson(input);
  const r = structuredClone(input) as SurferReplacementCommand;
  if (
    !r ||
    !exact(
      r,
      'contract,expectedActiveSnapshotId,expectedArtifact,' +
        (Object.hasOwn(r, 'featureSource') ? 'featureSource,' : '') +
        'operationId,runId,schemaVersion,successorId',
    ) ||
    r.schemaVersion !== '1.0.0' ||
    r.contract !== 'surfer.rule-replacement.v1' ||
    typeof r.runId !== 'string' ||
    !/^[A-Za-z0-9-]{1,40}$/.test(r.runId) ||
    r.operationId !== 'semantic:' + r.runId + ':replacement' ||
    typeof r.successorId !== 'string' ||
    !r.successorId.length ||
    r.successorId.length > 96 ||
    !r.expectedArtifact ||
    !exact(r.expectedArtifact, 'artifactId,digest,revision') ||
    typeof r.expectedArtifact.artifactId !== 'string' ||
    !r.expectedArtifact.artifactId.length ||
    r.expectedArtifact.artifactId.length > 96 ||
    r.expectedArtifact.artifactId === r.successorId ||
    !Number.isSafeInteger(r.expectedArtifact.revision) ||
    r.expectedArtifact.revision < 1 ||
    !/^sha256:[a-f0-9]{64}$/.test(r.expectedArtifact.digest) ||
    typeof r.expectedActiveSnapshotId !== 'string' ||
    !r.expectedActiveSnapshotId.length ||
    r.expectedActiveSnapshotId.length > 256
  )
    throw surferFailure('Invalid replacement command.');
  if (Object.hasOwn(r, 'featureSource')) {
    const source = r.featureSource;
    if (
      !source ||
      !exact(source, 'basis,featureVersion,preparationDigest,selections') ||
      !/^[A-Za-z0-9][A-Za-z0-9.:_-]{0,127}$/.test(source.featureVersion) ||
      typeof source.featureVersion !== 'string' ||
      !/^sha256:[a-f0-9]{64}$/.test(source.preparationDigest)
    )
      throw surferFailure('Invalid replacement feature Source.');
    assertSurferSourceBasisV2(source.basis);
    source.selections = decodeSurferObservationSelections({
      schemaVersion: '1.0.0',
      selections: source.selections,
    }).selections;
  }
  return r;
}
export function buildSurferRepairDevelopment(
  parent: SurferReviewedRuleMemoryPayload,
  training: SurferCognitiveView,
  reviews: SurferCognitiveView[],
  datasetId: string,
  temporalFeatures = false,
) {
  validateSurferRuleMemoryBinding(parent);
  const empirical = parent.proof.empirical;
  if (empirical && (!empirical.timeline || !temporalFeatures || parent.temporalLineage))
    throw surferFailure(
      'Temporal empirical rules require a replacement qualified on new temporal windows.',
    );
  validateSurferScopedRuleProof(parent.proof, training);
  if (reviews.length !== parent.reviews.length || !reviews.length)
    throw surferFailure('Replacement requires all grounded reviews.');
  if (empirical?.timeline) {
    const { clock, windows } = empirical.timeline;
    const end = surferTemporalPosition(windows[2].end, clock);
    if (
      parent.state !== 'QUARANTINED' ||
      parent.reviews.some(
        ({ observation }) => surferTemporalPosition(observation.eventGroup, clock) <= end,
      )
    )
      throw surferFailure(
        'Temporal replacement needs grounded reviews after the parent final holdout.',
      );
  }
  const firstPassage = training.anchors[0]?.rawLiteral;
  const sourceProfile = isSurferSourceReplacementProfile(firstPassage) ||
    isSurferKingCountyInspection(firstPassage);
  const first = parent.proof.development.cases[0]!,
    witness = (a: SurferCognitiveView['anchors'][number]) => ({
      sourceId: a.source.sourceId,
      sourceVersionId: a.source.sourceVersionId,
      evidenceId: a.source.evidenceId,
      materialDigest: a.source.sourceContentHash,
    }),
    original = parent.proof.development.cases.map((c, i) =>
      sourceProfile ? c : decodeSurferLearningCase({
        ...c,
        witnesses: [witness(training.anchors[Math.floor(i / 2)]!)],
      }),
    ),
    added = parent.reviews.map((e, i) => {
      const o = e.observation,
        a = reviews[i]!.anchors[0]!;
      if (
        o.datasetId !== parent.proof.development.datasetId ||
        o.domain !== first.domain ||
        surferDigest(a.scope) !== surferDigest(first.scope)
      )
        throw surferFailure('Replacement review dataset/domain/Source scope differs.');
      return decodeSurferLearningCase({
        schemaVersion: '1.0.0',
        caseId: o.eventId,
        eventGroup: o.eventGroup,
        domain: o.domain,
        scope: first.scope,
        features: o.features,
        observedOutcome: o.observedOutcome,
        witnesses: [witness(a)],
      });
    });
  return decodeSurferRepairDevelopment({
    contract: 'surfer.repair-development.v1',
    datasetId,
    cases: [...original, ...added],
  });
}
export function surferReplacementRequest(p: SurferReplacementPreparation): SurferRepairRequest {
  return decodeSurferRepairRequest({
    contract: 'surfer.replacement-request.v1',
    runId: p.input.runId,
    operationId: p.input.operationId + ':propose',
    spaceId: p.scope.spaceId,
    sourceDigest: p.sourceDigest,
    development: p.development,
  });
}
export function surferReplacementCandidate(
  p: SurferReplacementPreparation,
  proposal: SurferRepairProposal,
  reservationId: string,
) {
  return decodeSurferRuleCandidate({
    schemaVersion: '1.0.0',
    candidateId: 'replacement:' + surferDigest([p, proposal.expression]).slice(7),
    domain: p.development.cases[0]!.domain,
    scope: p.scope,
    origin: 'INDUCTION',
    description: 'Source-grounded finite empirical replacement;not universal or causal fact.',
    conclusionKey: 'observedOutcome',
    expression: proposal.expression,
    developmentCaseIds: p.development.cases.map((c) => c.caseId),
    assumptions: [
      'Observed support digest:' + surferDigest(p.development.cases),
      p.descriptor.domain === SURFER_GATE_ARRIVAL_DOMAIN
        ? 'Verified gate clocks and bounded elapsed intervals;one unobserved interior interval requires same-outcome brackets.'
        : 'New combinations of observed marginal values only;unseen values and categories remain UNKNOWN.',
    ],
    proposer: { provider: 'local-symbolic', model: proposal.revision, executionId: reservationId },
  });
}
export function surferReplacementSpec(
  p: SurferReplacementPreparation,
  candidate: ReturnType<typeof surferReplacementCandidate>,
  windowIndex = 2,
): SurferExperimentSpec {
  const window = p.timeline?.windows[windowIndex];
  return {
    schemaVersion: '1.0.0',
    experimentId:
      'replacement:' +
      surferDigest([
        p.input.runId, p.descriptor.datasetId,
        ...(p.requalification ? [p.requalification.previous, p.futureSource!.viewDigest] : []),
      ]).slice(7) +
      (window ? ':' + windowIndex : ''),
    datasetId: p.descriptor.datasetId,
    datasetRevision: window?.revision ?? p.descriptor.revision,
    partition: 'future',
    selectedCandidateDigest: surferDigest(candidate),
    validatorRevision: 'surfer-typed-rule-validator-v1',
    policy: { minimumCorrect: 16, minimumCoverage: 1, maxOperationsPerCase: 512 },
  };
}
export function surferReplacementWindowDescriptor(
  descriptor: SurferDatasetDescriptor,
  window: SurferTemporalTimeline['windows'][number],
): SurferDatasetDescriptor {
  return {
    ...descriptor,
    revision: window.revision,
    partitions: {
      ...descriptor.partitions,
      future: { count: 16, digest: window.digest },
    },
  };
}
export function assessSurferReplacement(
  p: SurferReplacementPreparation,
  candidate: ReturnType<typeof surferReplacementCandidate>,
) {
  const rows = p.development.cases.map((c) => {
    const r = applySurferGateArrivalReplacement(candidate, p.development.cases, { ...c.features });
    return {
      caseId: c.caseId,
      outcome: r.outcome,
      correct: r.outcome !== 'UNKNOWN' && (r.outcome === 'TRUE') === c.observedOutcome,
    };
  });
  return {
    total: rows.length,
    correct: rows.filter((r) => r.correct).length,
    unknown: rows.filter((r) => r.outcome === 'UNKNOWN').length,
    originalCorrect: rows.slice(0, 32).filter((r) => r.correct).length,
    reviewCorrect: rows.slice(32).filter((r) => r.correct).length,
    eligible: rows.every((r) => r.correct),
  };
}
export function validateSurferReplacementPreparation(p: SurferReplacementPreparation) {
  assertSurferJson(p);
  if (
    !p ||
    !exact(
      p,
      'context,contract,descriptor,development,' +
        (Object.hasOwn(p, 'futureSource') ? 'futureSource,' : '') +
        'input,parent,' + (Object.hasOwn(p, 'requalification') ? 'requalification,' : '') +
        'scope,sourceDigest' +
        (Object.hasOwn(p, 'timeline') ? ',timeline' : ''),
    ) ||
    p.contract !== 'surfer.rule-replacement-preparation.v1' ||
    p.parent?.contract !== 'surfer.scoped-rule-memory.v2'
  )
    throw surferFailure('Invalid replacement preparation.');
  decodeSurferReplacementCommand(p.input);
  validateSurferRuleMemoryBinding(p.parent);
  decodeSurferRepairDevelopment(p.development);
  const d = p.descriptor;
  decodeSurferAccessContext(p.context);
  if (
    !d ||
    d.datasetId !== p.development.datasetId ||
    d.datasetId === p.parent.proof.development.datasetId ||
    d.revision !== (p.requalification
      ? p.requalification.previous?.revision + 1
      : p.timeline?.windows?.[2]?.revision ?? 1) ||
    d.partitions.future.count !== 16 ||
    d.partitions.locked.count !== 0 ||
    d.domain !== p.development.cases[0]!.domain ||
    surferDigest(d.scope) !== surferDigest(p.scope) ||
    surferDigest(p.scope) !== surferDigest(p.parent.proof.candidate.scope) ||
    surferDigest(d.developmentCaseIds) !== surferDigest(p.development.cases.map((c) => c.caseId)) ||
    surferDigest(d.developmentEventGroups) !==
      surferDigest(p.development.cases.map((c) => c.eventGroup)) ||
    p.context.spaceId !== p.scope.spaceId ||
    !/^sha256:[a-f0-9]{64}$/.test(p.sourceDigest)
  )
    throw surferFailure('Replacement cohort/preparation binding differs.');
  if (Object.hasOwn(p, 'futureSource')) {
    const pin = p.futureSource;
    if (!pin || p.timeline || !p.input.featureSource || !p.parent.proof.evaluationSource ||
      !supportsSurferSourceReplacement(d.domain) ||
      !exact(pin, 'basis,selections,viewDigest') ||
      !/^sha256:[a-f0-9]{64}$/u.test(pin.viewDigest))
      throw surferFailure('Invalid replacement evaluation Source.');
    assertSurferSourceBasisV2(pin.basis);
    const { selections } = decodeSurferObservationSelections({
      schemaVersion: '1.0.0',
      selections: pin.selections,
    });
    const [evaluation] = pin.basis.sources;
    const usedSources = [...p.parent.knowledgeBasis.sources, ...p.input.featureSource.basis.sources];
    if (!evaluation || pin.basis.sources.length !== 1 || pin.basis.queries.length ||
      pin.basis.dependencies.length || usedSources.some((used) => used.sourceId === evaluation.sourceId) ||
      surferDigest(pin.basis.authority) !== surferDigest(p.parent.knowledgeBasis.authority) ||
      selections.some(({ sourceId, evidenceId, targetUnit }) =>
        sourceId !== evaluation.sourceId || evidenceId !== selections[0]!.evidenceId || targetUnit !== null))
      throw surferFailure('Replacement evaluation requires a separate, complete Source.');
  }
  if (Object.hasOwn(p, 'requalification')) {
    const seal = p.requalification;
    if (!p.futureSource || !seal || !exact(seal, 'previous,previousSnapshotId,usedCaseIds') ||
      decodeSurferArtifactRef(seal.previous).artifactId !== p.input.successorId ||
      typeof seal.previousSnapshotId !== 'string' || !seal.previousSnapshotId.length ||
      seal.previousSnapshotId.length > 256 || !Array.isArray(seal.usedCaseIds) ||
      seal.usedCaseIds.length !== 16 * seal.previous.revision ||
      new Set(seal.usedCaseIds).size !== seal.usedCaseIds.length ||
      seal.usedCaseIds.some((id) => !isSurferReplacementEvaluationCaseId(d.datasetId, d.domain, id)))
      throw surferFailure('Invalid replacement evaluation lineage.');
  }
  const previous = p.parent.proof.empirical;
  const timeline = p.timeline;
  if (previous || Object.hasOwn(p, 'timeline')) {
    if (
      !previous?.timeline ||
      !timeline ||
      !exact(timeline, 'clock,windows') ||
      !p.input.featureSource ||
      p.parent.state !== 'QUARANTINED' ||
      p.parent.temporalLineage ||
      timeline.clock !== previous.timeline.clock ||
      !Array.isArray(timeline.windows) ||
      timeline.windows.length !== 3 ||
      timeline.windows[2]?.digest !== d.partitions.future.digest ||
      d.partitions.locked.digest !== surferDigest([]) ||
      p.development.cases.some(
        (row) =>
          surferDigest(row.features.scenario ?? null) !==
          surferDigest({ value: previous.scenario }),
      )
    )
      throw surferFailure(
        'Temporal replacement requires a feature preparation and three sealed evaluation windows.',
      );
    const position = (event: string) => surferTemporalPosition(event, timeline.clock);
    const predecessorEnd = position(previous.timeline.windows[2].end);
    let last = Math.max(
      predecessorEnd,
      ...p.development.cases.map((row) => position(row.eventGroup)),
    );
    const used = new Set(previous.timeline.windows.map((window) => window.digest));
    for (const window of timeline.windows) {
      if (
        !window ||
        !exact(window, 'digest,end,revision,start') ||
        !Number.isSafeInteger(window.revision) ||
        window.revision < 1 ||
        !/^sha256:[a-f0-9]{64}$/.test(window.digest) ||
        used.has(window.digest) ||
        position(window.start) <= last ||
        position(window.end) < position(window.start)
      )
        throw surferFailure('Temporal replacement windows must be fresh, ordered and disjoint.');
      last = position(window.end);
      used.add(window.digest);
    }
  }
  return p;
}

export function replacementSourceIds(p: SurferReplacementPreparation) {
  return [
    ...new Set(
      [...p.parent.knowledgeBasis.sources, ...(p.input.featureSource?.basis.sources ?? []),
        ...(p.futureSource?.basis.sources ?? [])].map(
        ({ sourceId }) => sourceId,
      ),
    ),
  ].sort();
}

export function replacementKnowledgeBasis(memory: SurferReplacementMemoryPayload) {
  return memory.knowledgeBasis ?? memory.prepared.parent.knowledgeBasis;
}

export function replacementArtifactRevision(prepared: SurferReplacementPreparation) {
  return prepared.requalification ? prepared.descriptor.revision : 1;
}

export function sealSurferRuleFeaturePreparation<T>(
  request: T,
  development: SurferRepairDevelopment,
  training: SurferCognitiveView,
  reviews: readonly SurferCognitiveView[],
  additional: SurferCognitiveView,
) {
  const prepared = {
    contract: 'surfer.rule-feature-prepared.v1' as const,
    request,
    development,
    sourceDigest: surferDigest({
      training: training.viewDigest,
      reviews: reviews.map((view) => view.viewDigest),
      additional: additional.viewDigest,
    }),
  };
  return { ...prepared, digest: surferDigest(prepared) };
}

export async function readSurferReplacementInputs(
  source: SurferCognitiveSourcePort,
  actor: unknown,
  parent: SurferReviewedRuleMemoryPayload,
  command: SurferReplacementCommand,
  datasetId: string,
) {
  const reviews = await readSurferRuleReviewViews(source, actor, parent);
  const policy = await readSurferRulePolicyView(source, actor, parent.proof);
  const training = await source.withCurrent(
    actor,
    parent.proof.basis,
    parent.proof.selections,
    (view) => view,
  );
  let development = buildSurferRepairDevelopment(
    parent,
    training,
    reviews,
    datasetId,
    !!command.featureSource,
  );
  const sourceIdentity = {
    parent: command.expectedArtifact,
    basis: parent.knowledgeBasis,
    training: training.viewDigest,
    reviews: reviews.map((view) => view.viewDigest),
    ...(policy ? { policy: policy.viewDigest } : {}),
  };
  const { featureSource, ...replacement } = command;
  if (!featureSource)
    return {
      development,
      training,
      views: [training, ...reviews, ...(policy ? [policy] : [])],
      sourceDigest: surferDigest(sourceIdentity),
    };
  if (parent.state !== 'QUARANTINED')
    throw surferFailure('Feature replacement needs a quarantined parent.');
  const { basis, selections, featureVersion, preparationDigest } = featureSource;
  const additional = await source.withCurrent(actor, basis, selections, (view) => view);
  development = enrichSurferRuleDevelopment(development, additional, {
    datasetId: parent.proof.development.datasetId,
    domain: parent.proof.candidate.domain,
    scope: parent.proof.candidate.scope,
    featureVersion,
  }, { training, reviews });
  const prepared = sealSurferRuleFeaturePreparation(
    {
      contract: 'surfer.rule-feature-preparation.v1',
      replacement,
      datasetId,
      featureVersion,
      basis,
      selections,
    },
    development,
    training,
    reviews,
    additional,
  );
  if (prepared.digest !== preparationDigest)
    throw surferFailure('Replacement differs from its Source-bound feature preparation.');
  return {
    development,
    training,
    views: [training, ...reviews, additional, ...(policy ? [policy] : [])],
    sourceDigest: surferDigest({ ...sourceIdentity, preparationDigest }),
  };
}

export async function readSurferReplacementSources(
  source: SurferCognitiveSourcePort,
  actor: unknown,
  p: SurferReplacementPreparation,
) {
  validateSurferReplacementPreparation(p);
  const { views, development, sourceDigest } = await readSurferReplacementInputs(
    source,
    actor,
    p.parent,
    p.input,
    p.development.datasetId,
  );
  if (surferDigest(development) !== surferDigest(p.development) || sourceDigest !== p.sourceDigest)
    throw surferFailure('Replacement Source/development changed.');
  if (p.futureSource) await readSurferReplacementEvaluation(source, actor, p);
  return views;
}

export async function readSurferReplacementEvaluation(
  source: SurferCognitiveSourcePort,
  actor: unknown,
  p: SurferReplacementPreparation,
) {
  const pin = p.futureSource!;
  const previous = p.parent.proof.evaluationSource!;
  const previousGroups = await source.withCurrent(actor, previous.basis, previous.selections, (view) => {
    const cases = readSurferSourceReplacementEvaluation(p.parent.proof.development.datasetId, p.descriptor.domain, view, 'locked');
    if (view.viewDigest !== previous.viewDigest || surferDigest(cases) !== p.parent.proof.receipt.datasetDigest)
      throw surferFailure('Original evaluation Source differs from the parent proof.');
    return cases.map(({ eventGroup }) => eventGroup);
  });
  const used = new Set([...p.descriptor.developmentEventGroups, ...previousGroups]);
  const usedCases = new Set(p.requalification?.usedCaseIds);
  return source.withCurrent(actor, pin.basis, pin.selections, (view) => {
    const separateTargets = p.descriptor.domain === SURFER_GATE_ARRIVAL_DOMAIN;
    const rows = separateTargets ? readSurferGateArrivalFuture(p.descriptor.datasetId, view)
      : readSurferSourceReplacementEvaluation(p.descriptor.datasetId, p.descriptor.domain, view, 'future');
    if (view.viewDigest !== pin.viewDigest || (!separateTargets && surferDigest(rows) !== p.descriptor.partitions.future.digest) ||
      rows.some(({ caseId, eventGroup, scope }) =>
        usedCases.has(caseId) || used.has(eventGroup) || surferDigest(scope) !== surferDigest(p.scope)))
      throw surferFailure('Replacement evaluation Source differs from the independent sealed cohort.');
    return rows;
  });
}
export function validateSurferReplacementExecution(
  p: SurferReplacementPreparation,
  e: SurferExecutionRecord,
) {
  assertSurferJson(e);
  if (!e || !e.request) throw surferFailure('Replacement execution is missing.');
  const request = surferReplacementRequest(p),
    proposal = decodeSurferRepairProposal(e.checkpoint, request);
  if (
    e.state !== 'SETTLED' ||
    e.outcome !== 'SUCCEEDED' ||
    e.request.executionKind !== 'LOCAL_DETERMINISTIC' ||
    e.request.kind !== 'PROPOSE' ||
    e.request.operationId !== request.operationId ||
    e.request.runId !== request.runId ||
    e.request.spaceId !== request.spaceId ||
    e.request.attempt !== 1 ||
    e.requestDigest !== surferDigest(e.request) ||
    e.reservationId !== surferDigest([request.operationId, 1]) ||
    e.request.inputDigest !== surferDigest({ request }) ||
    !e.usage ||
    ['calls', 'inputTokens', 'outputTokens', 'moneyMicros'].some(
      (k) => e.usage![k as 'calls'] !== 0,
    ) ||
    e.resultRef !== surferDigest(proposal)
  )
    throw surferFailure('Replacement execution is not a settled bound proposal.');
  return proposal;
}
export function validateSurferReplacementMemory(input: unknown): SurferReplacementMemoryPayload {
  assertSurferJson(input);
  const m = structuredClone(input) as SurferReplacementMemoryPayload;
  if (
    !m ||
    !exact(
      m,
      'candidate,contract,execution,' +
        (m.prepared?.input?.featureSource ? 'knowledgeBasis,' : '') +
        'prepared,receipt' +
        (m.prepared?.timeline ? ',stability' : ''),
    ) ||
    m.contract !== 'surfer.rule-replacement-memory.v1'
  )
    throw surferFailure('Invalid replacement memory.');
  const p = validateSurferReplacementPreparation(m.prepared),
    e = m.execution,
    proposal = validateSurferReplacementExecution(p, e);
  if (p.input.featureSource) {
    assertSurferSourceBasisV2(m.knowledgeBasis);
    if (
      m.knowledgeBasis.authority.projectId !== p.scope.spaceId ||
      surferDigest(m.knowledgeBasis.sources.map(({ sourceId }) => sourceId).sort()) !==
        surferDigest(replacementSourceIds(p)) ||
      (p.futureSource && (
        surferDigest(m.knowledgeBasis.authority) !== surferDigest(p.futureSource.basis.authority) ||
        !m.knowledgeBasis.sources.some((entry) =>
          surferDigest(entry) === surferDigest(p.futureSource!.basis.sources[0]!))
      ))
    )
      throw surferFailure('Replacement Source binding omits or adds feature evidence.');
  }
  if (proposal.status !== 'PROPOSED')
    throw surferFailure('Replacement memory has no proposed candidate.');
  const candidate = surferReplacementCandidate(p, proposal, e.reservationId);
  const invalidReceipt = (r: SurferSupportedFutureReceipt, index: number) => {
    const spec = surferReplacementSpec(p, candidate, index);
    const digest = p.timeline?.windows[index]?.digest ?? p.descriptor.partitions.future.digest;
    const a = r?.applicationSupport;
    return (
      !r ||
      r.status !== 'SCOPE_VALIDATED' ||
      r.candidateDigest !== surferDigest(candidate) ||
      r.specDigest !== surferDigest(spec) ||
      r.experimentId !== spec.experimentId ||
      r.datasetDigest !== digest ||
      surferDigest(r.scope) !== surferDigest(p.scope) ||
      r.validatorRevision !== spec.validatorRevision ||
      r.total !== 16 ||
      r.correct !== 16 ||
      r.unknown !== 0 ||
      r.accuracy !== 1 ||
      r.coverage !== 1 ||
      r.evidenceLevel !== 'CONTROLLED_DATASET_ONLY' ||
      r.semanticAssessment !== 'NOT_EVALUATED' ||
      !Array.isArray(r.caseResults) ||
      r.caseResults.length !== 16 ||
      r.caseResults.some((x) => !x.correct || !['TRUE', 'FALSE'].includes(x.prediction)) ||
      (!!p.timeline && !qualifiesSurferEmpiricalHoldout(r)) ||
      !a ||
      a.contract !== 'surfer.observed-support-gate.v1' ||
      a.supportDigest !== surferDigest(p.development.cases) ||
      a.candidateDigest !== r.candidateDigest ||
      a.futureDigest !== r.datasetDigest ||
      a.supported !== 16 ||
      !Array.isArray(a.inputs) ||
      a.inputs.length !== 16 ||
      new Set(a.inputs.map((x) => x.caseId)).size !== 16 ||
      a.inputs.some(
        (x) =>
          !r.caseResults.some((c) => c.caseId === x.caseId) ||
          !/^sha256:[a-f0-9]{64}$/.test(x.featuresDigest),
      )
    );
  };
  if (
    surferDigest(candidate) !== surferDigest(m.candidate) ||
    (p.timeline &&
      surferDigest(candidate.expression) === surferDigest(p.parent.proof.candidate.expression)) ||
    !assessSurferReplacement(p, candidate).eligible ||
    invalidReceipt(m.receipt, 2) ||
    (p.timeline &&
      (!Array.isArray(m.stability) || m.stability.length !== 2 || m.stability.some(invalidReceipt)))
  )
    throw surferFailure(
      'Replacement did not pass its complete regression and supported future gate.',
    );
  return m;
}
