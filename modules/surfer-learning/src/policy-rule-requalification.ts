import type {
  SurferPolicyRuleLineage,
  SurferScopedRuleMemorySession,
  SurferScopedRuleProof,
} from '../../../packages/contracts/src/surfer-rule-memory.js';
import { surferDigest, surferFailure } from '../../../packages/contracts/src/surfer-learning.js';
import {
  SURFER_RULE_MEMORY_DOMAIN,
  readSurferRuleReviewViews,
  surferRuleUseState,
  validateSurferRuleMemoryBinding,
  type SurferAnyRuleMemoryPayload,
} from './rule-memory-state.js';
import { validateSurferScopedRuleProof } from './scoped-rule-proof.js';

type History = NonNullable<
  Awaited<ReturnType<NonNullable<SurferScopedRuleMemorySession['readPolicyRequalification']>>>
>;

export async function checkPolicyPredecessor(
  session: SurferScopedRuleMemorySession,
  actor: unknown,
  previous: SurferAnyRuleMemoryPayload,
) {
  await session.source.withCurrent(actor, previous.proof.basis, previous.proof.selections, (view) =>
    validateSurferScopedRuleProof(previous.proof, view),
  );
  await readSurferRuleReviewViews(session.source, actor, previous);
}

export function affectedPolicyRules(history: History) {
  if (history.snapshot.entries.length > 16)
    throw surferFailure('Policy requalification exceeds the 16-entry collection profile.');
  return history.snapshot.entries.flatMap((ref) => {
    const artifact = history.artifacts.find(
      ({ artifactId, revision, digest }) =>
        artifactId === ref.artifactId && revision === ref.revision && digest === ref.digest,
    );
    if (!artifact || artifact.kind !== 'RULE' || artifact.domain !== SURFER_RULE_MEMORY_DOMAIN)
      return [];
    const stored = artifact.payload as unknown as Partial<SurferAnyRuleMemoryPayload>;
    if (!stored.proof?.policySource) return [];
    const payload = validateSurferRuleMemoryBinding(stored as SurferAnyRuleMemoryPayload);
    if (
      surferRuleUseState(payload) !== 'ACTIVE' ||
      surferDigest(payload.knowledgeBasis.authority) !== surferDigest(history.authority) ||
      surferDigest(artifact.basis) !== surferDigest(payload.knowledgeBasis.coreBasis)
    )
      return [];
    const heads = payload.proof.policySource!.basis.sources.map((policy) =>
      history.heads.find(
        (head) => head.sourceId === policy.sourceId && head.readiness === 'INDEXED',
      ),
    );
    if (heads.some((head) => !head)) return [];
    const changedSources = heads.flatMap((head) => {
      const versions = new Set(
        payload.proof.development.cases.flatMap(({ witnesses }) =>
          witnesses.filter((w) => w.sourceId === head!.sourceId).map((w) => w.sourceVersionId),
        ),
      );
      if (versions.size !== 1)
        throw surferFailure('Published policy rule lacks a unique source-version witness.');
      const previousVersion = [...versions][0]!;
      return previousVersion === head!.sourceVersionId
        ? []
        : [
            {
              sourceId: head!.sourceId,
              previousSourceVersionId: previousVersion,
              currentSourceVersionId: head!.sourceVersionId,
            },
          ];
    });
    if (!changedSources.length) return [];
    const lineage: SurferPolicyRuleLineage = {
      previous: ref,
      previousSnapshotId: history.snapshot.snapshotId,
      previousProofId: payload.proof.proofId,
      changedSources,
    };
    return [{ payload, lineage, scope: artifact.scope }];
  });
}

export function verifyPolicyRequalification(
  parent: ReturnType<typeof affectedPolicyRules>[number],
  proof: SurferScopedRuleProof,
) {
  const old = parent.payload.proof;
  const newPolicy = proof.policySource;
  const receipts = (value: SurferScopedRuleProof) => [
    ...(value.empirical?.stability ?? []),
    value.receipt,
  ];
  const oldReceipts = receipts(old);
  const oldDigests = new Set(oldReceipts.map(({ datasetDigest }) => datasetDigest));
  const oldCaseIds = new Set(
    oldReceipts.flatMap(({ caseResults }) => caseResults.map(({ caseId }) => caseId)),
  );
  const sourceIds = (value: SurferScopedRuleProof) =>
    value.policySource!.basis.sources.map(({ sourceId }) => sourceId).sort();
  if (
    !newPolicy ||
    surferDigest(sourceIds(old)) !== surferDigest(sourceIds(proof)) ||
    proof.proofId === old.proofId ||
    proof.candidate.domain !== old.candidate.domain ||
    proof.empirical?.scenario !== old.empirical?.scenario ||
    proof.candidate.conclusionKey !== old.candidate.conclusionKey ||
    proof.development.datasetId === old.development.datasetId ||
    receipts(proof).some(
      ({ datasetDigest, caseResults }) =>
        oldDigests.has(datasetDigest) || caseResults.some(({ caseId }) => oldCaseIds.has(caseId)),
    ) ||
    !parent.lineage.changedSources.every(({ sourceId, currentSourceVersionId }) =>
      proof.development.cases.every(({ witnesses }) =>
        witnesses.some(
          (w) => w.sourceId === sourceId && w.sourceVersionId === currentSourceVersionId,
        ),
      ),
    )
  )
    throw surferFailure(
      'Policy requalification requires current policy witnesses and a fresh locked evaluation.',
    );
  return parent.lineage;
}
