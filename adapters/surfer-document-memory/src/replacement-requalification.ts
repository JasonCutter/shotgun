import { ShotgunError } from '../../../packages/contracts/src/errors.js';
import { decodeSurferArtifactRef } from '../../../packages/contracts/src/surfer-knowledge.js';
import { assertSurferJson, surferDigest, surferFailure } from '../../../packages/contracts/src/surfer-learning.js';
import type { SurferExperimentStorePort } from '../../../packages/contracts/src/surfer-experiment.js';
import {
  readSurferRuleMemorySession,
  type SurferCompletedExperimentPort,
  type SurferRuleEvaluationSource,
  type SurferScopedRuleMemorySession,
  type SurferScopedRuleMemorySessionPort,
} from '../../../packages/contracts/src/surfer-rule-memory.js';
import { readSurferSourceReplacementEvaluation } from '../../../modules/surfer-learning/src/replacement-evaluation-source.js';
import { SURFER_RULE_MEMORY_DOMAIN } from '../../../modules/surfer-learning/src/rule-memory-state.js';
import {
  readSurferReplacementSources,
  replacementArtifactRevision,
  replacementKnowledgeBasis,
  replacementSourceIds,
  surferReplacementCandidate,
  validateSurferReplacementExecution,
  validateSurferReplacementMemory,
  type SurferReplacementPreparation,
} from '../../../modules/surfer-learning/src/replacement-proof.js';
import { evaluateSurferSourceReplacement } from './replacement-evaluator.js';

const revision = 'surfer.replacement-reevaluation.v1';
const stale = () => new ShotgunError({
  code: 'STALE_VERSION',
  safeMessage: 'The replacement rule or its evaluation Source changed.',
  module: 'surfer.learning',
  operation: 'requalify-replacement',
});

function decode(input: unknown) {
  assertSurferJson(input);
  const r = structuredClone(input) as {
    schemaVersion: '1.0.0';
    contract: typeof revision;
    expectedArtifact: ReturnType<typeof decodeSurferArtifactRef>;
    expectedActiveSnapshotId: string;
    evaluationSource: SurferRuleEvaluationSource;
  };
  if (!r || Object.keys(r).sort().join(',') !==
    'contract,evaluationSource,expectedActiveSnapshotId,expectedArtifact,schemaVersion' ||
    r.schemaVersion !== '1.0.0' || r.contract !== revision ||
    typeof r.expectedActiveSnapshotId !== 'string' || !r.expectedActiveSnapshotId.length ||
    r.expectedActiveSnapshotId.length > 256 || !r.evaluationSource)
    throw surferFailure('Invalid replacement re-evaluation command.');
  r.expectedArtifact = decodeSurferArtifactRef(r.expectedArtifact);
  return r;
}

async function prepare(s: SurferScopedRuleMemorySession, actor: unknown, r: ReturnType<typeof decode>) {
  const history = await s.readPolicyRequalification?.();
  if (!history || history.snapshot.snapshotId !== r.expectedActiveSnapshotId) throw stale();
  const entry = history.snapshot.entries.find(({ artifactId }) => artifactId === r.expectedArtifact.artifactId);
  const stored = history.artifacts.find(({ artifactId, digest, revision }) =>
    artifactId === r.expectedArtifact.artifactId && digest === r.expectedArtifact.digest &&
    revision === r.expectedArtifact.revision);
  if (!entry || surferDigest(entry) !== surferDigest(r.expectedArtifact) ||
    !stored || stored.kind !== 'RULE' || stored.domain !== SURFER_RULE_MEMORY_DOMAIN)
    throw stale();
  const memory = validateSurferReplacementMemory(stored.payload);
  const { prepared: previous } = memory;
  const basis = replacementKnowledgeBasis(memory);
  if (!previous.futureSource || stored.artifactId !== previous.input.successorId ||
    stored.revision !== replacementArtifactRevision(previous) ||
    surferDigest(stored.scope) !== surferDigest(previous.scope) ||
    surferDigest(stored.basis) !== surferDigest(basis.coreBasis) ||
    surferDigest(basis.authority) !== surferDigest(history.authority))
    throw stale();
  const pin = r.evaluationSource;
  const oldSource = previous.futureSource.basis.sources[0]!;
  const newSource = pin.basis?.sources?.[0];
  if (!newSource || oldSource.sourceId !== newSource.sourceId ||
    oldSource.materialProof === newSource.materialProof)
    throw surferFailure('Re-evaluation requires a new edition of the same evaluation Source.');
  const cases = await s.source.withCurrent(actor, pin.basis, pin.selections, (view) =>
    readSurferSourceReplacementEvaluation(previous.descriptor.datasetId, previous.descriptor.domain, view, 'future'));
  const prepared: SurferReplacementPreparation = {
    ...previous,
    futureSource: pin,
    requalification: {
      previous: r.expectedArtifact,
      previousSnapshotId: r.expectedActiveSnapshotId,
      usedCaseIds: [
        ...(previous.requalification?.usedCaseIds ?? []),
        ...memory.receipt.caseResults.map(({ caseId }) => caseId),
      ].sort(),
    },
    descriptor: {
      ...previous.descriptor,
      revision: stored.revision + 1,
      partitions: {
        ...previous.descriptor.partitions,
        future: { count: cases.length, digest: surferDigest(cases) },
      },
    },
  };
  await readSurferReplacementSources(s.source, actor, prepared);
  const proposal = validateSurferReplacementExecution(prepared, memory.execution);
  if (proposal.status !== 'PROPOSED') throw surferFailure('The previous replacement proposal is unavailable.');
  return {
    history, stored, prepared, execution: memory.execution,
    candidate: surferReplacementCandidate(prepared, proposal, memory.execution.reservationId),
  };
}

export async function requalifySurferReplacement(
  sessions: SurferScopedRuleMemorySessionPort,
  experiments: SurferExperimentStorePort & SurferCompletedExperimentPort,
  actor: unknown,
  input: unknown,
  canPublish?: () => Promise<boolean>,
) {
  const r = decode(input);
  const snapshotId = 'replacement-evaluation:' + surferDigest(r).slice(7);
  const publicationId = snapshotId + ':publish';
  const replay = async (s: SurferScopedRuleMemorySession) => {
    const prior = await s.findCommit(publicationId);
    if (!prior) return null;
    const saved = await s.read(snapshotId);
    if (prior.subjectId !== snapshotId || saved.status !== 'CURRENT' ||
      saved.result.snapshot.digest !== prior.digest) throw stale();
    const stored = saved.result.artifacts.find(({ artifactId }) => artifactId === r.expectedArtifact.artifactId);
    if (!stored || stored.revision !== r.expectedArtifact.revision + 1) throw stale();
    const memory = validateSurferReplacementMemory(stored.payload);
    if (!memory.prepared.requalification ||
      surferDigest(memory.prepared.requalification.previous) !== surferDigest(r.expectedArtifact) ||
      memory.prepared.requalification.previousSnapshotId !== r.expectedActiveSnapshotId ||
      surferDigest(memory.prepared.futureSource) !== surferDigest(r.evaluationSource))
      throw stale();
    await readSurferReplacementSources(s.source, actor, memory.prepared);
    const { artifactId, revision, digest } = stored;
    return {
      status: 'PUBLISHED' as const, snapshotId, artifact: { artifactId, revision, digest },
      receipt: memory.receipt, replayed: true, modelCalls: 0,
    };
  };
  const initial = await readSurferRuleMemorySession(sessions, actor, async (s) => {
    const prior = await replay(s);
    return prior ? { prior } : { result: await prepare(s, actor, r) };
  });
  if (initial.prior) return initial.prior;
  const { prepared, candidate, execution } = initial.result!;
  const receipt = await evaluateSurferSourceReplacement(sessions, actor, prepared, candidate, experiments);
  if (receipt.status !== 'SCOPE_VALIDATED')
    return { status: 'FUTURE_REJECTED' as const, receipt, modelCalls: 0 };

  return sessions.withSession(actor, async (s) => {
    const prior = await replay(s);
    if (prior) return prior;
    const current = await prepare(s, actor, r);
    if (surferDigest(current.prepared) !== surferDigest(prepared)) throw stale();
    if (canPublish && !await canPublish()) throw stale();
    const sourceIds = replacementSourceIds(prepared);
    const captured = await s.captureRule({
      schemaVersion: '2.0.0', sourceIds, artifacts: [],
      queries: [{ kind: 'EXPLICIT_SOURCE_SET', sourceIds }],
    });
    if (surferDigest(captured.knowledgeScope) !== surferDigest(prepared.scope)) throw stale();
    const basis = captured.basis;
    const payload = validateSurferReplacementMemory({
      contract: 'surfer.rule-replacement-memory.v1', prepared, execution, candidate, receipt,
      knowledgeBasis: basis,
    });
    const createdAt = basis.readWatermark.observedAt;
    const { artifactId } = current.stored;
    const { commit } = await s.commit({
      schemaVersion: '2.0.0', basis,
      command: {
        action: 'APPEND_ARTIFACT', operationId: snapshotId + ':append',
        expectedRevision: current.stored.revision,
        draft: {
          schemaVersion: '1.0.0', artifactId, revision: replacementArtifactRevision(prepared),
          kind: 'RULE', origin: 'INDUCTION', scope: prepared.scope, domain: SURFER_RULE_MEMORY_DOMAIN,
          createdAt, observedAt: basis.readWatermark.observedAt,
          producer: { ...current.stored.producer, engineRevision: revision },
          payloadSchema: 'surfer.opaque.v1', payload, basis: basis.coreBasis,
        },
      },
    });
    const artifact = { artifactId: commit.subjectId, revision: commit.revision, digest: commit.digest };
    await s.commit({
      schemaVersion: '2.0.0', basis: null,
      command: {
        action: 'PUBLISH_SNAPSHOT', operationId: publicationId, snapshotId,
        expectedActiveSnapshotId: r.expectedActiveSnapshotId,
        entries: current.history.snapshot.entries.map((ref) => ref.artifactId === artifactId ? artifact : ref),
        engineRevision: revision, createdAt,
      },
    });
    return { status: 'PUBLISHED' as const, snapshotId, artifact, receipt, replayed: false, modelCalls: 0 };
  });
}
