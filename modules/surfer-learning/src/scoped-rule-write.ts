import type {
  SurferScopedRuleMemorySession,
  SurferScopedRuleProof,
  SurferScopedRuleProofPort,
} from '../../../packages/contracts/src/surfer-rule-memory.js';
import type { SurferScope } from '../../../packages/contracts/src/surfer-learning.js';
import type { SurferSourceBasisV2 } from '../../../packages/contracts/src/surfer-source-binding-v2.js';
import { surferDigest, surferFailure } from '../../../packages/contracts/src/surfer-learning.js';
import { validateSurferScopedRuleProof } from './scoped-rule-proof.js';
import { readSurferRulePolicyView } from './rule-policy-source.js';
import { verifySurferInspectionEvaluationSource } from './inspection-evaluation-source.js';
import {
  SURFER_RULE_MEMORY_DOMAIN,
  validateSurferRuleMemoryBinding,
  type SurferRuleMemoryPayload,
} from './rule-memory-state.js';

export async function readQualifiedRuleProof(
  session: SurferScopedRuleMemorySession,
  actor: unknown,
  proofs: SurferScopedRuleProofPort,
  proofId: string,
) {
  const prepared = proofs.prepared(proofId);
  const view = await session.source.withCurrent(
    actor,
    prepared.basis,
    prepared.selections,
    (v) => v,
  );
  const proof = validateSurferScopedRuleProof(await proofs.read(proofId, view), view);
  if (
    proof.proofId !== proofId ||
    surferDigest(proof.basis) !== surferDigest(prepared.basis) ||
    surferDigest(proof.selections) !== surferDigest(prepared.selections) ||
    surferDigest(proof.policySource ?? null) !== surferDigest(prepared.policySource ?? null) ||
    surferDigest(proof.evaluationSource ?? null) !== surferDigest(prepared.evaluationSource ?? null)
  )
    throw surferFailure('Prepared proof capability changed its Source selection.');
  await readSurferRulePolicyView(session.source, actor, proof);
  await verifySurferInspectionEvaluationSource(session.source, actor, proof);
  return { proof, observedAt: view.readReceipt.observedAt };
}

export function captureRulePremises(
  session: SurferScopedRuleMemorySession,
  proof: SurferScopedRuleProof,
  additional: readonly SurferSourceBasisV2[] = [],
) {
  const sourceIds = [
    ...new Set(
      [
        proof.basis,
        ...(proof.policySource ? [proof.policySource.basis] : []),
        ...(proof.evaluationSource ? [proof.evaluationSource.basis] : []),
        ...additional,
      ].flatMap((basis) => basis.sources.map(({ sourceId }) => sourceId)),
    ),
  ].sort();
  return session.captureRule({
    schemaVersion: '2.0.0',
    sourceIds,
    artifacts: [],
    queries: [{ kind: 'EXPLICIT_SOURCE_SET', sourceIds }],
  });
}

export async function appendScopedRule(
  session: SurferScopedRuleMemorySession,
  input: {
    operationId: string;
    memoryId: string;
    expectedRevision: number | null;
    storedPayload: SurferRuleMemoryPayload;
    scope: SurferScope;
    observedAt: string;
  },
) {
  const { storedPayload, operationId, memoryId, expectedRevision, scope } = input;
  validateSurferRuleMemoryBinding(storedPayload);
  const { proof, knowledgeBasis } = storedPayload;
  const createdAt = (await session.priorCreatedAt(operationId)) ?? input.observedAt;
  const { commit, replayed } = await session.commit({
    schemaVersion: '2.0.0',
    basis: knowledgeBasis,
    command: {
      action: 'APPEND_ARTIFACT',
      operationId,
      expectedRevision,
      draft: {
        schemaVersion: '1.0.0',
        artifactId: memoryId,
        revision: (expectedRevision ?? 0) + 1,
        kind: 'RULE',
        origin: 'INDUCTION',
        scope,
        domain: SURFER_RULE_MEMORY_DOMAIN,
        createdAt,
        observedAt: proof.basis.readWatermark.observedAt,
        producer: {
          engineRevision: SURFER_RULE_MEMORY_DOMAIN,
          modelRevision: proof.candidate.proposer.model,
          policyRevision: proof.basis.authority.policyRevision,
          executionId: proof.candidate.proposer.executionId,
        },
        payloadSchema: 'surfer.opaque.v1',
        payload: storedPayload,
        basis: knowledgeBasis.coreBasis,
      },
    },
  });
  const artifact = {
    artifactId: commit.subjectId,
    revision: commit.revision,
    digest: commit.digest,
  };
  return { artifact, replayed, createdAt };
}
