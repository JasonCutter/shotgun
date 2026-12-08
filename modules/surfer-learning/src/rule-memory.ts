import { applySurferGateArrivalReplacement } from './gate-arrival-records.js';
import { readSurferRuleMemorySession } from '../../../packages/contracts/src/surfer-rule-memory.js';
import { readSurferChainState } from './rule-chain-state.js';
import { ShotgunError } from '../../../packages/contracts/src/errors.js';
import type {
  SurferScopedRuleMemorySessionPort,
  SurferScopedRuleProofPort,
  SurferPolicyRuleLineage,
} from '../../../packages/contracts/src/surfer-rule-memory.js';
import {
  assertSurferJson,
  surferDigest,
  surferFailure,
  type SurferObservation,
  type SurferRuleCandidate,
} from '../../../packages/contracts/src/surfer-learning.js';
import type { SurferArtifactRef } from '../../../packages/contracts/src/surfer-knowledge.js';
import { type SurferSourceBasisV2 } from '../../../packages/contracts/src/surfer-source-binding-v2.js';
import { validateSurferScopedRuleProof } from './scoped-rule-proof.js';
import { applySurferProofRuleForQuestion } from './bracketed-rule-application.js';
import { applySurferRuleForQuestion } from './scoped-rule-application.js';
import {
  validateSurferReplacementMemory,
  readSurferReplacementSources,
  replacementKnowledgeBasis,
  replacementArtifactRevision,
} from './replacement-proof.js';
export { applySurferScopedRule } from './scoped-rule-application.js';
import {
  validateSurferRuleMemoryBinding as validateBinding,
  readSurferRuleReviewViews,
  surferRuleUseState,
  surferRuleReviewDiagnoses,
  type SurferAnyRuleMemoryPayload,
  type SurferRuleMemoryPayload as Payload,
  type SurferTemporalRuleLineage,
} from './rule-memory-state.js';
import { validateSurferTemporalReplacement } from './temporal-rule-replacement.js';
import { readSurferRulePolicyView } from './rule-policy-source.js';
import {
  affectedPolicyRules,
  checkPolicyPredecessor,
  verifyPolicyRequalification,
} from './policy-rule-requalification.js';
import { requalifyPolicyRules } from './policy-rule-batch.js';
import {
  appendScopedRule,
  captureRulePremises,
  readQualifiedRuleProof,
} from './scoped-rule-write.js';

const revision = 'surfer.scoped-rule-memory.v1';
type Remember = {
  schemaVersion: '1.0.0';
  contract: typeof revision;
  operationId: string;
  memoryId: string;
  proofId: string;
  expectedRevision: number | null;
  expectedActiveSnapshotId: string | null;
  temporalParent?: SurferArtifactRef;
  policyParent?: SurferArtifactRef;
};
type Question = {
  schemaVersion: '1.0.0';
  contract: 'surfer.scoped-rule-question.v1';
  snapshotId: string | null;
  memoryId: string;
  kind: 'RECALL' | 'APPLY';
  features: Record<string, SurferObservation>;
};
const text = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= max;
const exact = (v: object, keys: string) => Object.keys(v).sort().join(',') === keys;
const stale = () =>
  new ShotgunError({
    code: 'STALE_VERSION',
    safeMessage: 'The rule collection is no longer current.',
    module: 'surfer.learning',
    operation: 'rule-memory',
  });

/** Bounded typed backend. Reuses the existing Source/knowledge MVCC session; grants no Action authority. */
export class SurferScopedRuleMemoryService {
  constructor(
    private readonly sessions: SurferScopedRuleMemorySessionPort,
    private readonly proofs?: SurferScopedRuleProofPort,
  ) {}
  findAffectedPolicyRules(actor: unknown) {
    return readSurferRuleMemorySession(this.sessions, actor, async (session) => {
      if (!session.readPolicyRequalification)
        throw surferFailure('Policy requalification is unavailable for this storage owner.');
      const history = await session.readPolicyRequalification();
      return history ? affectedPolicyRules(history).map(({ lineage }) => lineage) : [];
    });
  }
  async requalifyPolicies(actor: unknown, input: unknown) {
    if (!this.proofs) throw surferFailure('Policy batch requires a trusted rule proof capability.');
    return requalifyPolicyRules(this.sessions, this.proofs, actor, input);
  }
  async remember(actor: unknown, input: unknown) {
    assertSurferJson(input);
    const r = structuredClone(input) as Remember;
    if (
      !r ||
      !exact(
        r,
        'contract,expectedActiveSnapshotId,expectedRevision,memoryId,operationId,' +
          (r.policyParent ? 'policyParent,' : '') +
          'proofId,schemaVersion' +
          (r.temporalParent ? ',temporalParent' : ''),
      ) ||
      r.schemaVersion !== '1.0.0' ||
      r.contract !== revision ||
      !text(r.memoryId, 96) ||
      !text(r.operationId, 112) ||
      !text(r.proofId, 71) ||
      !/^sha256:[a-f0-9]{64}$/.test(r.proofId) ||
      (r.expectedRevision !== null &&
        (!Number.isSafeInteger(r.expectedRevision) || r.expectedRevision < 1)) ||
      (r.expectedActiveSnapshotId !== null && !text(r.expectedActiveSnapshotId, 256)) ||
      (r.temporalParent &&
        (!exact(r.temporalParent, 'artifactId,digest,revision') ||
          !r.expectedActiveSnapshotId ||
          r.temporalParent.artifactId !== r.memoryId ||
          r.temporalParent.revision !== r.expectedRevision ||
          !/^sha256:[a-f0-9]{64}$/.test(r.temporalParent.digest))) ||
      (r.policyParent &&
        (!exact(r.policyParent, 'artifactId,digest,revision') ||
          !r.expectedActiveSnapshotId ||
          r.expectedRevision === null ||
          r.temporalParent ||
          r.policyParent.artifactId !== r.memoryId ||
          r.policyParent.revision !== r.expectedRevision ||
          !/^sha256:[a-f0-9]{64}$/.test(r.policyParent.digest))) ||
      !this.proofs
    )
      throw surferFailure('Invalid scoped rule memory command/proof capability.');
    const proofs = this.proofs;
    return this.sessions.withSession(actor, async (s) => {
      const prior = await s.findCommit(r.operationId + ':publish'),
        selected = prior?.subjectId ?? r.expectedActiveSnapshotId;
      if (prior && prior.subjectKind !== 'SNAPSHOT')
        throw surferFailure('Invalid rule publication replay.');
      let retained: SurferArtifactRef[] = [];
      const peers: { candidate: SurferRuleCandidate; scenario: string }[] = [];
      let predecessor: SurferAnyRuleMemoryPayload | undefined;
      let policyRevision: ReturnType<typeof affectedPolicyRules>[number] | undefined;
      if (!prior && r.policyParent) {
        const history = await s.readPolicyRequalification?.();
        if (!history || history.snapshot.snapshotId !== selected) throw stale();
        policyRevision = affectedPolicyRules(history).find(
          ({ lineage }) => surferDigest(lineage.previous) === surferDigest(r.policyParent),
        );
        if (!policyRevision) throw stale();
        retained = history.snapshot.entries.filter(({ artifactId }) => artifactId !== r.memoryId);
        await checkPolicyPredecessor(s, actor, policyRevision.payload);
      } else if (selected) {
        const read = await s.read(selected);
        if (read.status !== 'CURRENT' || (!prior && !read.result.isActive)) throw stale();
        const previousRule = read.result.artifacts.find((a) => a.artifactId === r.memoryId);
        if (
          !prior &&
          r.expectedRevision !== null &&
          (!previousRule || previousRule.revision !== r.expectedRevision)
        )
          throw surferFailure('An existing rule must be present at its expected active revision.');
        if (
          !prior &&
          !r.temporalParent &&
          previousRule &&
          ((previousRule.payload as unknown as Partial<Payload>).contract !== revision ||
            (previousRule.payload as unknown as Partial<Payload>).proof?.empirical ||
            (previousRule.payload as unknown as Partial<Payload>).proof?.policySource)
        )
          throw surferFailure(
            'Reviewed and temporally qualified rules require a separately evaluated replacement; ordinary remember cannot erase their history.',
          );
        if (!prior && r.temporalParent) {
          if (
            !previousRule ||
            previousRule.digest !== r.temporalParent.digest ||
            previousRule.revision !== r.temporalParent.revision ||
            previousRule.kind !== 'RULE' ||
            previousRule.domain !== revision
          )
            throw stale();
          predecessor = validateBinding(
            previousRule.payload as unknown as SurferAnyRuleMemoryPayload,
          );
          if (
            surferDigest(previousRule.basis) !== surferDigest(predecessor.knowledgeBasis.coreBasis)
          )
            throw surferFailure('Temporal replacement parent Source binding differs.');
        }
        retained = read.result.snapshot.entries
          .filter((e) => e.artifactId !== r.memoryId)
          .map((e) => ({ ...e }));
        if (!prior) {
          for (const artifact of read.result.artifacts) {
            if (
              artifact.artifactId === r.memoryId ||
              artifact.kind !== 'RULE' ||
              artifact.domain !== revision
            )
              continue;
            const peer = artifact.payload as unknown as Partial<SurferAnyRuleMemoryPayload>;
            if (peer.proof?.empirical)
              peers.push({
                candidate: peer.proof.candidate,
                scenario: peer.proof.empirical.scenario,
              });
            if (
              (artifact.payload as { contract?: string }).contract ===
              'surfer.rule-replacement-memory.v1'
            ) {
              const replacement = validateSurferReplacementMemory(artifact.payload);
              if (replacement.prepared.timeline)
                peers.push({
                  candidate: replacement.candidate,
                  scenario: replacement.prepared.parent.proof.empirical!.scenario,
                });
            }
          }
        }
      }
      if (retained.length >= 16)
        throw surferFailure('Rule collection exceeds its 16-entry profile.');
      const { proof, observedAt } = await readQualifiedRuleProof(s, actor, proofs, r.proofId);
      let payload = proof;
      if (
        payload.empirical &&
        peers.some(
          (peer) =>
            peer.scenario === payload.empirical!.scenario &&
            peer.candidate.domain === payload.candidate.domain &&
            peer.candidate.conclusionKey === payload.candidate.conclusionKey,
        )
      )
        throw surferFailure(
          'This scenario already has an empirical rule requiring revision in place.',
        );
      const priorAppend = await s.findCommit(r.operationId + ':append');
      let knowledgeBasis: SurferSourceBasisV2;
      let storedScope = payload.candidate.scope;
      let temporalLineage: SurferTemporalRuleLineage | undefined;
      let policyLineage: SurferPolicyRuleLineage | undefined;
      if (priorAppend) {
        const old = await s.readArtifact({
            artifactId: priorAppend.subjectId,
            revision: priorAppend.revision,
            digest: priorAppend.digest,
          }),
          oldPayload = old.payload as unknown as Payload;
        validateBinding(oldPayload);
        if (
          !r.temporalParent &&
          oldPayload.proof.empirical &&
          !oldPayload.proof.empirical.timeline &&
          payload.empirical?.timeline
        ) {
          // Publications created before the timeline field replay their original persisted bytes.
          const { timeline: _timeline, ...empirical } = payload.empirical;
          payload = { ...payload, empirical };
        }
        if (
          surferDigest(oldPayload.proof) !== surferDigest(payload) ||
          surferDigest(oldPayload.temporalLineage?.parent ?? null) !==
            surferDigest(r.temporalParent ?? null) ||
          surferDigest(oldPayload.policyLineage?.previous ?? null) !==
            surferDigest(r.policyParent ?? null) ||
          (r.policyParent &&
            oldPayload.policyLineage?.previousSnapshotId !== r.expectedActiveSnapshotId)
        )
          throw surferFailure('Rule replay proof changed meaning.');
        temporalLineage = oldPayload.temporalLineage;
        policyLineage = oldPayload.policyLineage;
        await readSurferRuleReviewViews(s.source, actor, oldPayload);
        knowledgeBasis = oldPayload.knowledgeBasis;
        storedScope = old.scope;
      } else {
        if (policyRevision) policyLineage = verifyPolicyRequalification(policyRevision, payload);
        if (r.temporalParent && predecessor) {
          if (
            predecessor.proof.policySource &&
            surferDigest(predecessor.proof.policySource) !==
              surferDigest(payload.policySource ?? null)
          )
            throw surferFailure('Temporal replacement must retain its qualified policy Source.');
          await readSurferRuleReviewViews(s.source, actor, predecessor);
          await s.source.withCurrent(
            actor,
            predecessor.proof.basis,
            predecessor.proof.selections,
            (current) => validateSurferScopedRuleProof(predecessor!.proof, current),
          );
          temporalLineage = {
            parent: r.temporalParent,
            counterexamples: validateSurferTemporalReplacement(predecessor, payload),
          };
        }
        const captured = await captureRulePremises(
          s,
          payload,
          temporalLineage?.counterexamples.map(({ basis }) => basis),
        );
        knowledgeBasis = captured.basis;
        if (temporalLineage || payload.policySource) storedScope = captured.knowledgeScope;
        if (policyRevision && surferDigest(storedScope) !== surferDigest(policyRevision.scope))
          throw surferFailure('Requalifying a policy rule cannot change its access scope.');
      }
      const storedPayload: Payload = {
        contract: revision,
        proof: payload,
        knowledgeBasis,
        ...(policyLineage ? { policyLineage } : {}),
        ...(temporalLineage ? { temporalLineage } : {}),
      };
      const appended = await appendScopedRule(s, {
          operationId: r.operationId + ':append',
          memoryId: r.memoryId,
          expectedRevision: r.expectedRevision,
          storedPayload,
          scope: storedScope,
          observedAt,
        }),
        { artifact, createdAt } = appended,
        snapshotId = r.memoryId + ':rule-snapshot:' + artifact.revision,
        entries = [...retained, artifact].sort((a, b) =>
          a.artifactId < b.artifactId ? -1 : a.artifactId > b.artifactId ? 1 : 0,
        ),
        published = await s.commit({
          schemaVersion: '2.0.0',
          basis: null,
          command: {
            action: 'PUBLISH_SNAPSHOT',
            operationId: r.operationId + ':publish',
            snapshotId,
            expectedActiveSnapshotId: r.expectedActiveSnapshotId,
            entries,
            engineRevision: revision,
            createdAt,
          },
        });
      return {
        schemaVersion: '1.0.0',
        artifact,
        snapshotId,
        snapshotDigest: published.commit.digest,
        memoryCount: entries.length,
        replayed: appended.replayed && published.replayed,
        semanticAssessment: 'NOT_EVALUATED',
        execution: 'ADVISORY_NOT_ACTION',
        modelCalls: 0,
      } as const;
    });
  }
  async ask(actor: unknown, input: unknown) {
    assertSurferJson(input);
    const q = structuredClone(input) as Question;
    if (
      !q ||
      !exact(q, 'contract,features,kind,memoryId,schemaVersion,snapshotId') ||
      q.schemaVersion !== '1.0.0' ||
      q.contract !== 'surfer.scoped-rule-question.v1' ||
      !text(q.memoryId, 96) ||
      (q.snapshotId !== null && !text(q.snapshotId, 256)) ||
      !['RECALL', 'APPLY'].includes(q.kind) ||
      !q.features ||
      typeof q.features !== 'object' ||
      Array.isArray(q.features) ||
      Object.keys(q.features).length > 8 ||
      (q.kind === 'RECALL' && Object.keys(q.features).length)
    )
      throw surferFailure('Invalid scoped rule question.');
    try {
      return await readSurferRuleMemorySession(this.sessions, actor, async (s) => {
        const read = await s.read(q.snapshotId);
        if (read.status !== 'CURRENT')
          return { status: 'SOURCE_UNAVAILABLE', answers: [], modelCalls: 0 } as const;
        if (read.result.artifacts.length > 16)
          throw surferFailure('Rule collection read exceeds its profile.');
        const stored = read.result.artifacts.find(
          (a) => a.artifactId === q.memoryId && a.kind === 'RULE' && a.domain === revision,
        );
        if (!stored) return { status: 'UNKNOWN', answers: [], modelCalls: 0 } as const;
        if (
          (stored.payload as { contract?: string }).contract === 'surfer.superseded-rule-memory.v1'
        )
          return { status: 'UNKNOWN', answers: [], modelCalls: 0 } as const;
        if ((stored.payload as { contract?: string }).contract === 'surfer.rule-chain-memory.v1') {
          const state = await readSurferChainState(s, actor, stored),
            qualified = state.qualifications.at(-1),
            start = qualified?.plan.observations.length ?? 0,
            currentReviews = state.observations.slice(start),
            answer = {
              memory: {
                artifactId: stored.artifactId,
                revision: stored.revision,
                digest: stored.digest,
              },
              candidate: state.candidate,
              validation: qualified?.receipt ?? state.baseline.receipt,
              originalValidation: state.baseline.prepared.parent.proof.receipt,
              proofId: surferDigest({
                baseline: state.manifest!.baseline,
                qualifications: state.manifest!.qualifications,
              }),
              reviews: currentReviews.map((e, i) => ({
                eventId: e.observation.eventId,
                eventGroup: e.observation.eventGroup,
                observationDigest: e.observationDigest,
                diagnosis: state.diagnoses[i]!,
              })),
              parentReviews: surferRuleReviewDiagnoses(state.baseline.prepared.parent),
              state: state.state,
              generation: state.generation,
              lineage: {
                parent: state.manifest!.previous,
                reviewCount: state.observations.length,
                preparationDigest:
                  qualified?.plan.sourceDigest ?? surferDigest(state.baseline.prepared),
              },
              ...(state.state !== 'ACTIVE'
                ? { outcome: 'UNKNOWN', reasons: ['RULE_' + state.state] }
                : q.kind === 'RECALL'
                  ? { outcome: 'RECALLED', reasons: [] }
                  : applySurferRuleForQuestion(
                      state.candidate,
                      state.cases,
                      q.features,
                      currentReviews.flatMap((entry, index) =>
                        state.diagnoses[index]?.classification === 'COMPATIBLE_OBSERVATION'
                          ? [entry.observation]
                          : [],
                      ),
                    )),
              citations: state.views
                .flatMap((v) => v.anchors)
                .map((a) => ({
                  sourceId: a.source.sourceId,
                  sourceVersionId: a.source.sourceVersionId,
                  evidenceId: a.source.evidenceId,
                  revisionId: a.source.revisionId,
                  start: a.position.start,
                  end: a.position.end,
                  quote: a.rawLiteral,
                })),
              assessment: 'SCOPED_CHAIN_EMPIRICAL_NOT_FACT',
            };
          return {
            status: answer.outcome === 'UNKNOWN' ? 'UNKNOWN' : 'ANSWER',
            answers: [answer],
            snapshot: {
              snapshotId: read.result.snapshot.snapshotId,
              digest: read.result.snapshot.digest,
              isActive: read.result.isActive,
            },
            semanticAssessment: 'NOT_EVALUATED',
            premisesOrigin: 'CALLER_SUPPLIED_SCENARIO',
            execution: 'ADVISORY_NOT_ACTION',
            modelCalls: 0,
          } as const;
        }
        if (
          (stored.payload as { contract?: string }).contract === 'surfer.rule-replacement-memory.v1'
        ) {
          const m = validateSurferReplacementMemory(stored.payload);
          if (
            m.prepared.input.successorId !== stored.artifactId ||
            stored.revision !== replacementArtifactRevision(m.prepared) ||
            surferDigest(stored.basis) !== surferDigest(replacementKnowledgeBasis(m).coreBasis) ||
            surferDigest(stored.scope) !== surferDigest(m.prepared.scope)
          )
            throw surferFailure('Stored successor binding differs.');
          const views = await readSurferReplacementSources(s.source, actor, m.prepared),
            answer = {
              memory: {
                artifactId: stored.artifactId,
                revision: stored.revision,
                digest: stored.digest,
              },
              candidate: m.candidate,
              validation: m.receipt,
              ...(m.prepared.timeline && m.stability
                ? {
                    empirical: {
                      scenario: m.prepared.parent.proof.empirical!.scenario,
                      stability: m.stability,
                      timeline: m.prepared.timeline,
                    },
                  }
                : {}),
              originalValidation: m.prepared.parent.proof.receipt,
              proofId: surferDigest(m.prepared),
              reviews: [],
              parentReviews: surferRuleReviewDiagnoses(m.prepared.parent),
              state: 'ACTIVE',
              lineage: {
                parent: m.prepared.input.expectedArtifact,
                reviewCount: m.prepared.parent.reviews.length,
                preparationDigest: surferDigest(m.prepared),
              },
              ...(q.kind === 'RECALL'
                ? { outcome: 'RECALLED', reasons: [] }
                : applySurferGateArrivalReplacement(
                    m.candidate,
                    m.prepared.development.cases,
                    q.features,
                  )),
              citations: views
                .flatMap((v) => v.anchors)
                .map((a) => ({
                  sourceId: a.source.sourceId,
                  sourceVersionId: a.source.sourceVersionId,
                  evidenceId: a.source.evidenceId,
                  revisionId: a.source.revisionId,
                  start: a.position.start,
                  end: a.position.end,
                  quote: a.rawLiteral,
                })),
              assessment: 'SCOPED_AUTHORED_REPLACEMENT_NOT_FACT',
            };
          return {
            status: answer.outcome === 'UNKNOWN' ? 'UNKNOWN' : 'ANSWER',
            answers: [answer],
            snapshot: {
              snapshotId: read.result.snapshot.snapshotId,
              digest: read.result.snapshot.digest,
              isActive: read.result.isActive,
            },
            semanticAssessment: 'NOT_EVALUATED',
            premisesOrigin: 'CALLER_SUPPLIED_SCENARIO',
            execution: 'ADVISORY_NOT_ACTION',
            modelCalls: 0,
          } as const;
        }
        const memoryPayload = stored.payload as unknown as SurferAnyRuleMemoryPayload;
        validateBinding(memoryPayload);
        if (
          memoryPayload.policyLineage &&
          (memoryPayload.policyLineage.previous.artifactId !== stored.artifactId ||
            (memoryPayload.contract === revision
              ? memoryPayload.policyLineage.previous.revision + 1 !== stored.revision
              : memoryPayload.policyLineage.previous.revision >= memoryPayload.previous.revision))
        )
          throw surferFailure('Stored policy rule revision lineage differs.');
        if (
          memoryPayload.temporalLineage &&
          (memoryPayload.temporalLineage.parent.artifactId !== stored.artifactId ||
            (memoryPayload.contract === revision
              ? memoryPayload.temporalLineage.parent.revision + 1 !== stored.revision
              : memoryPayload.temporalLineage.parent.revision >= memoryPayload.previous.revision))
        )
          throw surferFailure('Temporal rule revision lineage differs.');
        if (
          memoryPayload.contract === 'surfer.scoped-rule-memory.v2' &&
          (memoryPayload.previous.artifactId !== stored.artifactId ||
            memoryPayload.previous.revision + 1 !== stored.revision)
        )
          throw surferFailure('Stored rule revision lineage differs.');
        const payload = memoryPayload.proof,
          reviewViews = await readSurferRuleReviewViews(s.source, actor, memoryPayload),
          policyView = await readSurferRulePolicyView(s.source, actor, payload),
          reviewed =
            memoryPayload.contract === 'surfer.scoped-rule-memory.v2' ? memoryPayload.reviews : [],
          diagnoses = surferRuleReviewDiagnoses(memoryPayload),
          state = surferRuleUseState(memoryPayload);
        if (surferDigest(stored.basis) !== surferDigest(memoryPayload.knowledgeBasis.coreBasis))
          throw surferFailure('Stored rule Source premises differ.');
        const answer = await s.source.withCurrent(
          actor,
          payload.basis,
          payload.selections,
          (view) => {
            const p = validateSurferScopedRuleProof(payload, view);
            const anchors = [
                ...view.anchors,
                ...(policyView?.anchors ?? []),
                ...reviewViews.flatMap((v) => v.anchors),
              ],
              levels = { public: 0, internal: 1, private: 2, restricted: 3 },
              scope = {
                spaceId: p.candidate.scope.spaceId,
                accessScope: [...new Set(anchors.flatMap((a) => a.scope.accessScope))].sort(),
                sensitivity: anchors.reduce(
                  (level, a) =>
                    levels[a.scope.sensitivity] > levels[level] ? a.scope.sensitivity : level,
                  'public' as keyof typeof levels,
                ),
              };
            if (surferDigest(stored.scope) !== surferDigest(scope))
              throw surferFailure('Stored rule scope differs.');
            return {
              memory: {
                artifactId: stored.artifactId,
                revision: stored.revision,
                digest: stored.digest,
              },
              candidate: p.candidate,
              validation: p.receipt,
              ...(p.empirical ? { empirical: p.empirical } : {}),
              ...(memoryPayload.temporalLineage
                ? { temporalParent: memoryPayload.temporalLineage.parent }
                : {}),
              ...(memoryPayload.policyLineage
                ? { policyLineage: memoryPayload.policyLineage }
                : {}),
              proofId: p.proofId,
              ...(policyView
                ? {
                    policyCitationScopes: policyView.anchors.map(({ scope }, index) => ({
                      index: view.anchors.length + index,
                      sensitivity: scope.sensitivity,
                    })),
                  }
                : {}),
              state,
              reviews: diagnoses,
              ...(state !== 'ACTIVE'
                ? { outcome: 'UNKNOWN', reasons: ['RULE_' + state] }
                : q.kind === 'RECALL'
                  ? { outcome: 'RECALLED', reasons: [] }
                  : applySurferProofRuleForQuestion(
                      p,
                      q.features,
                      reviewed.flatMap((entry, index) =>
                        diagnoses[index]?.diagnosis.classification === 'COMPATIBLE_OBSERVATION'
                          ? [entry.observation]
                          : [],
                      ),
                    )),
              citations: anchors.map((a) => ({
                sourceId: a.source.sourceId,
                sourceVersionId: a.source.sourceVersionId,
                evidenceId: a.source.evidenceId,
                revisionId: a.source.revisionId,
                start: a.position.start,
                end: a.position.end,
                quote: a.rawLiteral,
              })),
              assessment: p.empirical
                ? 'SCOPED_TEMPORAL_EMPIRICAL_NOT_FACT'
                : 'SCOPED_AUTHORED_RULE_NOT_FACT',
            };
          },
        );
        return {
          status: answer.outcome === 'UNKNOWN' ? 'UNKNOWN' : 'ANSWER',
          answers: [answer],
          snapshot: {
            snapshotId: read.result.snapshot.snapshotId,
            digest: read.result.snapshot.digest,
            isActive: read.result.isActive,
          },
          semanticAssessment: 'NOT_EVALUATED',
          premisesOrigin: 'CALLER_SUPPLIED_SCENARIO',
          execution: 'ADVISORY_NOT_ACTION',
          modelCalls: 0,
        } as const;
      });
    } catch (e) {
      if (
        e instanceof ShotgunError &&
        ['POLICY_DENIED', 'STALE_VERSION', 'NOT_FOUND'].includes(e.code)
      )
        return {
          status:
            e.code === 'POLICY_DENIED'
              ? 'BLOCKED'
              : e.code === 'STALE_VERSION'
                ? 'SOURCE_UNAVAILABLE'
                : 'UNKNOWN',
          answers: [],
          modelCalls: 0,
        } as const;
      throw e;
    }
  }
}
