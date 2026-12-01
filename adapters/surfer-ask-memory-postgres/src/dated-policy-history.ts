import {
  sha256Text,
  unicodeSlice,
  unicodeLength,
} from '../../../packages/contracts/src/document-evidence.js';
import { ShotgunError } from '../../../packages/contracts/src/errors.js';
import {
  readSurferDatedPolicy,
  type SurferAskRule,
} from '../../../packages/contracts/src/surfer-ask-memory.js';
import { surferDigest } from '../../../packages/contracts/src/surfer-learning.js';
import type { SurferArtifactRef } from '../../../packages/contracts/src/surfer-knowledge.js';
import type {
  SurferPolicyRuleLineage,
  SurferScopedRuleMemorySession,
} from '../../../packages/contracts/src/surfer-rule-memory.js';
import type { SurferRoutedSourceSession } from '../../../packages/contracts/src/surfer-source-rows.js';
import type { SurferAskSourceRequest } from '../../../packages/contracts/src/surfer-source.js';
import type { AskExecutionEvidence } from '../../../modules/frontend-ask-execution/src/index.js';
import { SurferKnowledgeService } from '../../../modules/surfer-core/src/index.js';
import { applySurferRuleForQuestion } from '../../../modules/surfer-learning/src/scoped-rule-application.js';
import { validateSurferScopedRuleProof } from '../../../modules/surfer-learning/src/scoped-rule-proof.js';
import {
  validateSurferRuleMemoryBinding,
  type SurferAnyRuleMemoryPayload,
} from '../../../modules/surfer-learning/src/rule-memory-state.js';
import {
  applyDatedPolicyCalculation,
  datedPolicyEdition,
  type GroundedDatedPolicy,
} from '../../surfer-memory-query/src/ask-dated-policy.js';

const rank = { public: 0, internal: 1, private: 2, restricted: 3 };

/** Resolve the immediately superseded qualified edition under the current Ask authority. */
export async function recoverDatedPolicyRule(input: {
  routed: SurferRoutedSourceSession;
  session: SurferScopedRuleMemorySession;
  actor: SurferAskSourceRequest;
  lineage: SurferPolicyRuleLineage;
  successor: SurferArtifactRef;
  scenario: GroundedDatedPolicy;
  evidence: readonly AskExecutionEvidence[];
  domain: string;
  fields: SurferAskRule['fields'];
  allowAttachment: boolean;
}): Promise<SurferAskRule | null> {
  const { routed, session, actor, lineage, successor, scenario, evidence } = input;
  const change = lineage.changedSources[0];
  const readRoot = routed.session.readArchivedPolicyRoot;
  if (
    !readRoot ||
    !scenario.policy.date ||
    scenario.reasons.length ||
    lineage.changedSources.length !== 1 ||
    !change ||
    lineage.previous.artifactId !== successor.artifactId ||
    lineage.previous.revision + 1 !== successor.revision
  )
    return null;
  const automatic = !evidence.some(
    (e) => e.sourceId === change.sourceId && e.sourceVersionId === change.previousSourceVersionId,
  );
  if (automatic && !input.allowAttachment) return null;
  try {
    const prior =
      routed.profile === 'ROWS'
        ? await routed.session.core.readHistoricalSnapshot(lineage.previousSnapshotId)
        : await new SurferKnowledgeService(routed.session.store).readSnapshot(
            lineage.previousSnapshotId,
            'HISTORICAL',
            routed.session.snapshot.context,
          );
    if (
      !prior.snapshot?.entries.some((ref) => surferDigest(ref) === surferDigest(lineage.previous))
    )
      return null;
    const stored = prior.artifacts.find(
      (entry) =>
        entry.artifactId === lineage.previous.artifactId &&
        entry.revision === lineage.previous.revision &&
        entry.digest === lineage.previous.digest,
    );
    if (stored?.kind !== 'RULE' || stored.domain !== 'surfer.scoped-rule-memory.v1') return null;
    const old = validateSurferRuleMemoryBinding(
      stored.payload as unknown as SurferAnyRuleMemoryPayload,
    );
    const proof = old.proof;
    // Reviews and temporal replacement need their own historical qualification path.
    if (
      old.contract !== 'surfer.scoped-rule-memory.v1' ||
      old.temporalLineage ||
      proof.empirical ||
      proof.proofId !== lineage.previousProofId ||
      proof.candidate.domain !== input.domain ||
      surferDigest(old.knowledgeBasis.coreBasis) !== surferDigest(stored.basis) ||
      proof.policySource?.selections.length !== 1
    )
      return null;
    const selection = proof.policySource.selections[0]!;
    if (selection.sourceId !== change.sourceId) return null;
    const selected = evidence.find(
      (e) =>
        e.evidenceId === selection.evidenceId &&
        e.sourceId === change.sourceId &&
        e.sourceVersionId === change.previousSourceVersionId,
    );
    if (!automatic && !selected) return null;
    const root = await readRoot({
      sourceId: change.sourceId,
      sourceVersionId: change.previousSourceVersionId,
      evidenceId: selection.evidenceId,
    });
    if (
      !root ||
      (selected &&
        (root.quote !== selected.exactQuote ||
          rank[root.sensitivity] > rank[selected.sensitivity])) ||
      (automatic && (root.sensitivity !== 'public' || proof.basis.sources.length !== 1)) ||
      selection.end > unicodeLength(root.quote)
    )
      return null;
    const materialDigest = sha256Text(root.quote);
    if (
      !proof.development.cases.every(({ witnesses }) =>
        witnesses.some(
          (w) =>
            w.sourceId === change.sourceId &&
            w.sourceVersionId === change.previousSourceVersionId &&
            w.evidenceId === selection.evidenceId &&
            w.materialDigest === materialDigest,
        ),
      )
    )
      return null;
    const policyCitation = {
      sourceId: change.sourceId,
      sourceVersionId: change.previousSourceVersionId,
      evidenceId: selection.evidenceId,
      revisionId: root.revisionId,
      quote: unicodeSlice(root.quote, selection.start, selection.end),
    };
    if (datedPolicyEdition(input.domain, scenario.policy.date, [policyCitation]).reasons.length)
      return null;

    return await session.source.withCurrent(actor, proof.basis, proof.selections, (view) => {
      const checked = validateSurferScopedRuleProof(proof, view);
      const citations = automatic
        ? []
        : view.anchors.map((a) => ({
            sourceId: a.source.sourceId,
            sourceVersionId: a.source.sourceVersionId,
            evidenceId: a.source.evidenceId,
            revisionId: a.source.revisionId,
            quote: a.rawLiteral,
          }));
      if (
        !citations.every((c) =>
          evidence.some(
            (e) =>
              e.sourceId === c.sourceId &&
              e.sourceVersionId === c.sourceVersionId &&
              e.evidenceId === c.evidenceId &&
              e.exactQuote.includes(c.quote) &&
              rank[stored.scope.sensitivity] <= rank[e.sensitivity],
          ),
        )
      )
        return null;
      const observed = applySurferRuleForQuestion(
        checked.candidate,
        checked.development.cases,
        scenario.features,
      );
      const calculated =
        observed.outcome === 'UNKNOWN' &&
        applyDatedPolicyCalculation(input.domain, scenario, [policyCitation], observed.reasons);
      const result = calculated || observed;
      if (automatic && result.outcome === 'UNKNOWN') return null;
      const grounding = structuredClone(scenario.grounding);
      const policy = readSurferDatedPolicy(grounding)!;
      policy.policyCitationIndexes = [citations.length];
      if (calculated) policy.calculation = calculated.calculation;
      policy.archive = {
        snapshot: { snapshotId: prior.snapshot!.snapshotId, digest: prior.snapshot!.digest },
        successor,
        source: {
          sourceId: change.sourceId,
          sourceVersionId: change.previousSourceVersionId,
          revisionId: root.revisionId,
          indexingResultId: root.indexingResultId,
        },
        ...(automatic
          ? {
              attachment: {
                developmentSourceIds: proof.basis.sources.map(({ sourceId }) => sourceId),
              },
            }
          : {}),
      };
      return {
        memory: lineage.previous,
        description: checked.candidate.description,
        domain: input.domain,
        state: 'ACTIVE' as const,
        qualification: {
          proofId: checked.proofId,
          receiptDigest: surferDigest(checked.receipt),
          reviewDigest: surferDigest({ reviews: [] }),
          generationDigest: surferDigest({
            archive: policy.archive,
            memory: lineage.previous,
          }),
          status: 'SCOPE_VALIDATED' as const,
        },
        outcome: result.outcome,
        reasons: [...result.reasons],
        fields: input.fields,
        premises: Object.entries(scenario.features).map(([name, value]) => ({
          name,
          value: value.value as string | number | boolean,
          unit: value.unit ?? null,
        })),
        citations: [...citations, policyCitation],
        grounding,
      };
    });
  } catch (error) {
    if (
      error instanceof ShotgunError &&
      ['STALE_VERSION', 'POLICY_DENIED', 'NOT_FOUND', 'VALIDATION_ERROR'].includes(error.code)
    )
      return null;
    throw error;
  }
}
