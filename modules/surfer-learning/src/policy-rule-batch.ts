import { ShotgunError } from '../../../packages/contracts/src/errors.js';
import { decodeSurferArtifactRef } from '../../../packages/contracts/src/surfer-knowledge.js';
import {
  assertSurferJson,
  surferDigest,
  surferFailure,
} from '../../../packages/contracts/src/surfer-learning.js';
import type {
  SurferPolicyRuleBatch,
  SurferScopedRuleMemorySession,
  SurferScopedRuleMemorySessionPort,
  SurferScopedRuleProofPort,
} from '../../../packages/contracts/src/surfer-rule-memory.js';
import {
  affectedPolicyRules,
  checkPolicyPredecessor,
  verifyPolicyRequalification,
} from './policy-rule-requalification.js';
import { SURFER_RULE_MEMORY_DOMAIN } from './rule-memory-state.js';
import {
  appendScopedRule,
  captureRulePremises,
  readQualifiedRuleProof,
} from './scoped-rule-write.js';

const batchDomain = 'surfer.policy-rule-requalification-batch.v1';
const stale = () =>
  new ShotgunError({
    code: 'STALE_VERSION',
    safeMessage: 'The active policy rule collection changed.',
    module: 'surfer.learning',
    operation: 'requalify-policy-rules',
  });
const text = (item: unknown, max: number) =>
  typeof item === 'string' && item.length > 0 && item.length <= max;

export async function verifyPolicyReplacement(
  session: SurferScopedRuleMemorySession,
  actor: unknown,
  proofs: SurferScopedRuleProofPort,
  parent: ReturnType<typeof affectedPolicyRules>[number],
  proofId: string,
) {
  await checkPolicyPredecessor(session, actor, parent.payload);
  const qualified = await readQualifiedRuleProof(session, actor, proofs, proofId);
  const policyLineage = verifyPolicyRequalification(parent, qualified.proof);
  return { ...qualified, policyLineage };
}

function decodeBatch(input: unknown): SurferPolicyRuleBatch {
  assertSurferJson(input);
  const r = structuredClone(input) as SurferPolicyRuleBatch;
  if (
    !r ||
    Object.keys(r).sort().join(',') !==
      'contract,expectedActiveSnapshotId,operationId,replacements,schemaVersion' ||
    r.contract !== batchDomain ||
    r.schemaVersion !== '1.0.0' ||
    !text(r.operationId, 96) ||
    !text(r.expectedActiveSnapshotId, 256) ||
    !Array.isArray(r.replacements) ||
    r.replacements.length < 1 ||
    r.replacements.length > 16
  )
    throw surferFailure('Invalid policy rule requalification batch.');
  for (const replacement of r.replacements) {
    if (
      !replacement ||
      Object.keys(replacement).sort().join(',') !== 'policyParent,proofId' ||
      typeof replacement.proofId !== 'string' ||
      !/^sha256:[a-f0-9]{64}$/u.test(replacement.proofId)
    )
      throw surferFailure('Invalid policy batch replacement proof.');
    replacement.policyParent = decodeSurferArtifactRef(replacement.policyParent);
  }
  if (
    new Set(r.replacements.map(({ policyParent }) => policyParent.artifactId)).size !==
      r.replacements.length ||
    new Set(r.replacements.map(({ proofId }) => proofId)).size !== r.replacements.length
  )
    throw surferFailure('Each policy batch member requires a distinct rule and proof.');
  r.replacements.sort((a, b) => {
    const left = a.policyParent.artifactId,
      right = b.policyParent.artifactId;
    return left < right ? -1 : left > right ? 1 : 0;
  });
  return r;
}

/** Uses one Source owner transaction for all writes and exactly one active snapshot CAS. */
export function requalifyPolicyRules(
  sessions: SurferScopedRuleMemorySessionPort,
  proofs: SurferScopedRuleProofPort,
  actor: unknown,
  input: unknown,
) {
  const command = decodeBatch(input);
  const { operationId, expectedActiveSnapshotId, replacements } = command;
  const snapshotId = 'policy-rule-batch:' + surferDigest(command).slice(7);
  const publicationId = operationId + ':policy-batch:publish';
  return sessions.withSession(actor, async (session) => {
    const history = await session.readPolicyRequalification?.();
    if (!history) throw stale();
    const prior = await session.findCommit(publicationId);
    let result;
    if (prior) {
      if (prior.subjectKind !== 'SNAPSHOT' || prior.subjectId !== snapshotId)
        throw surferFailure('Policy batch operation identity was reused with different input.');
      const saved = await session.read(snapshotId);
      if (saved.status !== 'CURRENT' || saved.result.snapshot.digest !== prior.digest)
        throw stale();
      const entries = saved.result.snapshot.entries;
      const artifacts = replacements.map(({ policyParent }) => {
        const artifact = entries.find(({ artifactId }) => artifactId === policyParent.artifactId);
        if (!artifact || artifact.revision !== policyParent.revision + 1)
          throw surferFailure('Stored policy batch snapshot is inconsistent.');
        return artifact;
      });
      result = {
        artifacts,
        snapshotDigest: prior.digest,
        memoryCount: entries.length,
        replayed: true,
      };
    } else {
      if (history.snapshot.snapshotId !== expectedActiveSnapshotId) throw stale();
      const affected = new Map(
        affectedPolicyRules(history).map((item) => [item.lineage.previous.artifactId, item]),
      );
      if (affected.size !== replacements.length)
        throw surferFailure('The batch requires a fresh proof for every affected policy rule.');
      const verified = [];
      for (const { policyParent, proofId } of replacements) {
        const parent = affected.get(policyParent.artifactId);
        if (!parent || surferDigest(parent.lineage.previous) !== surferDigest(policyParent))
          throw stale();
        const qualified = await verifyPolicyReplacement(session, actor, proofs, parent, proofId);
        verified.push({ policyParent, ...qualified, scope: parent.scope });
      }
      const appended = [];
      for (const [
        index,
        { policyParent, proof, observedAt, policyLineage, scope },
      ] of verified.entries()) {
        const captured = await captureRulePremises(session, proof);
        if (surferDigest(captured.knowledgeScope) !== surferDigest(scope))
          throw surferFailure('Requalifying a policy rule cannot change its access scope.');
        appended.push(
          await appendScopedRule(session, {
            operationId: operationId + ':policy-batch:' + index,
            memoryId: policyParent.artifactId,
            expectedRevision: policyParent.revision,
            storedPayload: {
              contract: SURFER_RULE_MEMORY_DOMAIN,
              proof,
              knowledgeBasis: captured.basis,
              policyLineage,
            },
            scope,
            observedAt,
          }),
        );
      }
      const artifacts = appended.map(({ artifact }) => artifact);
      const updated = new Map(artifacts.map((artifact) => [artifact.artifactId, artifact]));
      const entries = history.snapshot.entries.map(
        (entry) => updated.get(entry.artifactId) ?? entry,
      );
      const { commit } = await session.commit({
        schemaVersion: '2.0.0',
        basis: null,
        command: {
          action: 'PUBLISH_SNAPSHOT',
          operationId: publicationId,
          snapshotId,
          expectedActiveSnapshotId,
          entries,
          engineRevision: batchDomain,
          createdAt: appended[0]!.createdAt,
        },
      });
      result = {
        artifacts,
        snapshotDigest: commit.digest,
        memoryCount: entries.length,
        replayed: false,
      };
    }
    return { schemaVersion: '1.0.0' as const, snapshotId, ...result, modelCalls: 0 as const };
  });
}
