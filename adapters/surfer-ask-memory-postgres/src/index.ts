import { lockAskCrossReviews, readAskCrossReview } from './ask-cross-review.js';
import { readFarPdfPredecessor, sectionPoliciesFor, storeSectionPolicies } from './section-policy.js';
import { readFarMicroPurchaseQuestion } from '../../surfer-memory-query/src/far-micro-purchase.js';
import {
  matchesSurferAskSectionPolicy,
  type SurferAskSectionPolicy,
} from '../../../packages/contracts/src/surfer-ask-policy.js';
import { environmentalPdfObservation, type AskObservationSource } from './environment-pdf.js';
import { pumpReviewFor } from './pump-review.js';
import {
  SURFER_PUMP_REVIEW_PROVIDER,
  type SurferAskPumpReview,
} from '../../../packages/contracts/src/surfer-ask-pump-review.js';
import { selectSurferAskMeaningScope } from '../../../packages/contracts/src/surfer-ask-adoption.js';
import type { Pool, PoolClient } from 'pg';
import type {
  AskMemoryContextPort,
  AskExecutionScope,
  AskClaimedExecution,
  AskExecutionEvidence,
} from '../../../modules/frontend-ask-execution/src/index.js';
import { PostgresSurferSourceSession } from '../../surfer-shotgun-source-postgres/src/index.js';
import { authorizeSurferAskRead } from '../../surfer-shotgun-source-postgres/src/ask-authority.js';
import { ShotgunSurferRoutedMemorySession } from '../../surfer-shotgun-bridge/src/routed-memory.js';
import { SurferGuidedMemoryService } from '../../../modules/surfer-core/src/guided-memory.js';
import { SurferDirectiveMemoryService } from '../../../modules/surfer-core/src/directive-memory.js';
import { SurferScopedRuleMemoryService } from '../../../modules/surfer-learning/src/rule-memory.js';
import { SurferGuidedRuleMemoryService } from '../../../modules/surfer-learning/src/guided-rule-memory.js';
import { isSurferGateArrivalQuestion, SURFER_GATE_ARRIVAL_DOMAIN } from '../../../modules/surfer-learning/src/gate-arrival-records.js';
import { readSurferAskRulePremises } from '../../../modules/surfer-learning/src/ask-rule-premises.js';
import { groundSurferAskRulePremises, compactSurferNhcArchiveCitations } from '../../surfer-memory-query/src/ask-rule-grounding.js';
import { applyDatedPolicyCalculation, calculateDatedPolicy, datedPolicyEdition, groundSurferDatedPolicy } from '../../surfer-memory-query/src/ask-dated-policy.js';
import { recoverDatedPolicyRule } from './dated-policy-history.js';
import {
  groundSurferSourceObservation,
  readSurferSourceObservation,
} from '../../surfer-memory-query/src/ask-source-observation.js';
import {
  isSurferEnvironmentalObservationQuestion,
  isSurferEnvironmentalObservationSource,
  isSurferElevatorReinspectionQuestion,
  isSurferObservationQuestion,
} from '../../../packages/contracts/src/surfer-ask-observation.js';
import {
  groundSurferAskRuleMeanings,
  readSurferRuleFieldLexicon,
  type SurferAskMeaningSource,
} from '../../surfer-memory-query/src/ask-rule-meaning.js';
import { SurferDirectiveScenarioEvaluatorV2 } from '../../surfer-memory-query/src/index.js';
import { PostgresOriginalAssetRepository } from '../../postgres/src/index.js';
import { withSafePostgresTransaction } from '../../../packages/postgres-transaction/src/index.js';
import { ShotgunError } from '../../../packages/contracts/src/errors.js';
import { surferDigest } from '../../../packages/contracts/src/surfer-learning.js';
import { sha256Text } from '../../../packages/contracts/src/document-evidence.js';
import { readSurferEnvironmentalReportText } from '../../../modules/surfer-learning/src/environmental-report.js';
import type { SurferAskEnvironmentalReport } from '../../../packages/contracts/src/surfer-ask-environment.js';
import { readSurferAskThermalRecord } from '../../../packages/contracts/src/surfer-ask-thermal-cycling.js';
import { isSurferFarPdfRevision, SURFER_FAR_PDF_REVISIONS } from '../../../packages/contracts/src/surfer-ask-policy.js';
import {
  pinSurferAskMemory,
  readSurferDatedPolicy,
  decodeSurferAskMemoryContext,
  type SurferAskMemoryContext,
  type SurferAskMemoryPacket,
  type SurferAskSourceHead,
} from '../../../packages/contracts/src/surfer-ask-memory.js';
import type { SurferAskSourceRequest } from '../../../packages/contracts/src/surfer-source.js';
import { decodeSurferAskMeaningProposalReceipt, type SurferAskDiscoveryPin, type SurferAskMeaningProposalReceipt } from '../../../packages/contracts/src/surfer-ask-discovery.js';

import type { SurferCognitiveView } from '../../../packages/contracts/src/surfer-cognition.js';
import type { SurferScopedRuleMemorySession } from '../../../packages/contracts/src/surfer-rule-memory.js';

import { assertAskMeaningProposalReceipt } from '../../surfer-memory-query/src/ask-meaning-discovery.js';
import type { SurferAskMeaningReview } from '../../../packages/contracts/src/surfer-ask-adoption.js';
import {
  reviewSurferMeaningProposal,
  groundSurferAskReviewedMeanings,
} from '../../surfer-memory-query/src/ask-meaning-review.js';

const stale = (sourceChanged = false) =>
  new ShotgunError({
    code: 'STALE_VERSION',
    safeMessage: sourceChanged
      ? 'A selected Source changed during this AnswerRun; the result was not published.'
      : 'The pinned interpretation memory is no longer available for this AnswerRun.',
    module: 'surfer.ask',
    operation: 'memory-context',
    retryable: false,
  });
const actor = (
  projectId: string,
  attemptId: string,
  answerRunId: string,
  workerId: string,
): SurferAskSourceRequest => ({ projectId, ask: { attemptId, answerRunId, leaseOwner: workerId } });
const rank = { public: 0, internal: 1, private: 2, restricted: 3 };
async function selectedSourceHeads(
  db: Pool | PoolClient,
  projectId: string,
  sourceIds: readonly string[],
) {
  const { rows } = await db.query<SurferAskSourceHead>(
    `SELECT source.source_id::text AS "sourceId", latest.source_version_id::text AS "latestSourceVersionId"
     FROM asset.sources AS source
     JOIN LATERAL (
       SELECT version.source_version_id
       FROM asset.source_versions AS version
       WHERE version.source_id = source.source_id
       ORDER BY version.version_number DESC
       LIMIT 1
     ) AS latest ON true
     WHERE source.project_id = $1 AND source.source_id::text = ANY($2::text[])
     ORDER BY source.source_id`,
    [projectId, sourceIds],
  );
  if (rows.length !== sourceIds.length) throw stale(true);
  return rows;
}

async function environmentalReportsFor(
  pool: Pool,
  a: SurferAskSourceRequest,
  evidence: readonly AskExecutionEvidence[],
): Promise<SurferAskEnvironmentalReport[] | undefined> {
  const candidates = evidence.flatMap((e) => {
    if (e.pageNumbers?.length || e.exactQuote.length > 12_000) return [];
    const thermal = readSurferAskThermalRecord(e.exactQuote);
    return thermal ||
      /^\s*\d+(?:\.\d+)+ (?:Non-Operating|Operating) Environmental Tests\b/im.test(e.exactQuote)
      ? [{ e, thermal }]
      : [];
  });
  if (!candidates.length) return undefined;
  const thermalWithinBound =
    new Set(candidates.flatMap(({ e, thermal }) => (thermal ? [e.sourceId] : []))).size <= 4;
  const reports: SurferAskEnvironmentalReport[] = [];
  await new PostgresSurferSourceSession(pool).withRoutedSnapshot(a, 'READ', async ({ session }) => {
    let reportCount = 0;
    for (const { e, thermal } of candidates) {
      if (thermal ? !thermalWithinBound : reportCount === 3) continue;
      if (reports.some(({ source }) => source.sourceId === e.sourceId)) continue;
      const { material } = await session.readMaterialV2(e.sourceId);
      if (
        material.sourceVersionId !== e.sourceVersionId ||
        rank[material.scope.sensitivity] > rank[e.sensitivity]
      )
        throw stale();
      if (
        material.rootEvidenceId !== e.evidenceId ||
        sha256Text(e.exactQuote) !== material.sourceContentHash ||
        !material.evidence.some(
          (span) => span.evidenceId === e.evidenceId && span.quote.exact === e.exactQuote,
        )
      )
        continue;
      const { sourceId, sourceVersionId, revisionId, indexingResultId } = material;
      const pin = {
        evidenceId: e.evidenceId,
        source: { sourceId, sourceVersionId, revisionId, indexingResultId },
      };
      if (thermal) {
        reports.push({ ...pin, thermalRecord: thermal });
        continue;
      }
      const observations = readSurferEnvironmentalReportText(e.exactQuote);
      if (
        !observations.length ||
        observations.length > 8 ||
        observations.some((o) => o.exceptions.length > 8)
      )
        continue;
      reports.push({ ...pin, observations });
      reportCount++;
    }
  });
  return reports.length ? reports : undefined;
}
/** Read-only Evidence-subset recall and scoped rule computation share one Source MVCC. */
async function packetFor(
  pool: Pool,
  sourceSessions: PostgresSurferSourceSession,
  a: SurferAskSourceRequest,
  evidence: readonly AskExecutionEvidence[],
  question: string,
  includeRules = true,
  groundedPremises = true,
  sourceMeanings = true,
  discoverMeanings = false,
  reviewedMeanings = false,
  semanticScopes = false,
  scopeReviews = false,
  crossReviews = false,
  observationSourceIds: readonly string[] = [],
  linkPdfParagraphs = false,
  readPdfPageBreaks = false,
  datedPolicies = false,
  archivedPolicies = false,
  attachmentSourceIds: readonly string[] = [],
): Promise<SurferAskMemoryPacket | null> {
  if (!evidence.length) {
    await authorizeSurferAskRead(pool, a);
    return null;
  }
  return sourceSessions.withRoutedSnapshot(a, 'READ', async (routed) => {
    const sessions = new ShotgunSurferRoutedMemorySession({
      withRoutedSnapshot: async (_a, intent, fn) => {
        if (intent !== 'READ') throw stale();
        return fn(routed);
      },
    });
    return sessions.withReadSession(a, async (session) => {
      const read = await session.read(null);
      if (read.status !== 'CURRENT' || !read.result.isActive) return null;
      const s = reuseActiveSnapshot(session, read), bound = {
          withReadSession: <T>(_a: unknown, fn: (session: typeof s) => Promise<T>) => fn(s),
          withSession: <T>(_a: unknown, fn: (session: typeof s) => Promise<T>) => fn(s),
        },
        evaluator = new SurferDirectiveScenarioEvaluatorV2(),
        catalog = await new SurferGuidedMemoryService(bound, evaluator).catalog(a);
      if (catalog.status !== 'READY' || !catalog.snapshot) return null;
      const service = new SurferDirectiveMemoryService(bound, evaluator),
        items: SurferAskMemoryPacket['items'] = [],
        groups = new Set<string>();
      for (const c of catalog.items) {
        const key = surferDigest([c.subject, c.operation]);
        if (groups.has(key)) continue;
        groups.add(key);
        const result = await service.ask(a, {
          schemaVersion: '1.0.0',
          snapshotId: catalog.snapshot.snapshotId,
          kind: 'RECALL',
          subject: c.subject,
          operation: c.operation,
          observations: [],
          atDate: null,
        });
        if (!result.answers.length) continue;
        // Keep all peers together: omitting an unselected contradictory peer would hide a conflict.
        const eligible = result.answers.every((answer) => {
          const stored = read.result.artifacts.find(
            (x) => x.artifactId === answer.memory.artifactId && x.digest === answer.memory.digest,
          );
          return (
            !!stored &&
            answer.citations.every((citation) => {
              const e = evidence.find(
                (e) =>
                  e.evidenceId === citation.evidenceId &&
                  e.sourceId === citation.sourceId &&
                  e.sourceVersionId === citation.sourceVersionId,
              );
              return (
                !!e &&
                e.exactQuote.includes(citation.quote) &&
                rank[stored.scope.sensitivity] <= rank[e.sensitivity]
              );
            })
          );
        });
        if (!eligible) continue;
        for (const answer of result.answers)
          items.push({
            memory: answer.memory,
            subject: c.subject,
            operation: c.operation,
            declaredMode: answer.declaredMode,
            citations: answer.citations.map((x) => ({
              evidenceId: x.evidenceId,
              sourceId: x.sourceId,
              sourceVersionId: x.sourceVersionId,
              revisionId: x.revisionId,
              quote: x.quote,
            })),
          });
      }
      const rules: NonNullable<SurferAskMemoryPacket['rules']> = [];
      const observationRuleSources = new Set<string>();
      if (includeRules) {
        const definitions: SurferAskMeaningSource[] = [];
        const observationSources: AskObservationSource[] = [];
        if (observationSourceIds.length && isSurferObservationQuestion(question)) {
          const selected = new Set(observationSourceIds);
          const environmental = isSurferEnvironmentalObservationQuestion(question);
          const candidates = evidence.filter(
            (e) =>
              selected.has(e.sourceId) &&
              (readSurferSourceObservation(e.exactQuote) ||
                (environmental && isSurferEnvironmentalObservationSource(e.exactQuote))),
          );
          const pdfSources = new Set<string>();
          if (new Set(candidates.map((e) => e.sourceId)).size <= 4)
            for (const e of candidates) {
              if (pdfSources.has(e.sourceId)) continue;
              const { material } = await routed.session.readMaterialV2(e.sourceId);
              if (environmental && material.documentIR.mediaType === 'application/pdf') {
                const pdf = environmentalPdfObservation(question, material, evidence, linkPdfParagraphs, readPdfPageBreaks);
                if (pdf) observationSources.push(pdf);
                pdfSources.add(e.sourceId);
                continue;
              }
              if (
                material.sourceVersionId !== e.sourceVersionId ||
                material.rootEvidenceId !== e.evidenceId ||
                sha256Text(e.exactQuote) !== material.sourceContentHash ||
                rank[material.scope.sensitivity] > rank[e.sensitivity] ||
                !material.evidence.some((r) => r.evidenceId === e.evidenceId && r.quote.exact === e.exactQuote)
              ) continue;
              observationSources.push({
                sourceId: e.sourceId,
                sourceVersionId: e.sourceVersionId,
                evidenceId: e.evidenceId,
                revisionId: material.revisionId,
                quote: e.exactQuote,
                accessScope: material.scope.accessScope,
              });
            }
        }
        if (sourceMeanings)
          for (const e of evidence) {
            if (!readSurferRuleFieldLexicon(e.exactQuote)) continue;
            const { material } = await routed.session.readMaterialV2(e.sourceId),
              root = material.evidence.find(
                (x) => x.evidenceId === e.evidenceId && x.pointer === '',
              );
            if (!root) continue;
            if (
              material.sourceVersionId !== e.sourceVersionId ||
              root.quote.exact !== e.exactQuote ||
              rank[material.scope.sensitivity] > rank[e.sensitivity]
            )
              throw stale();
            definitions.push({
              sourceId: e.sourceId,
              sourceVersionId: e.sourceVersionId,
              evidenceId: e.evidenceId,
              revisionId: material.revisionId,
              quote: e.exactQuote,
            });
          }
        const catalog = await new SurferGuidedRuleMemoryService(bound).catalog(a),
          consumer = new SurferScopedRuleMemoryService(bound);
        let reviewBudget = 2;
        for (const item of catalog.items) {
          const scenario = datedPolicies ? groundSurferDatedPolicy(question, item.domain, item.fields) : null;
          if (scenario && !scenario.matchesRule) continue;
          const reviews: SurferAskMeaningReview[] = [];
          const reviewDocuments: SurferAskMeaningSource[] = [];
          if (!scenario && reviewedMeanings && item.state === 'ACTIVE' && reviewBudget > 0) {
            const rows = await pool.query(
              `SELECT p.attempt_id,p.receipt,p.digest,c.digest AS context_digest FROM frontend_ask.surfer_meaning_proposals p JOIN frontend_ask.surfer_memory_context c ON c.attempt_id=p.attempt_id JOIN frontend_ask.answer_runs r ON r.answer_run_id=p.answer_run_id WHERE p.project_id=$1 AND r.state='SUCCEEDED' AND p.answer_run_id<>$2 ${crossReviews ? "AND EXISTS (SELECT 1 FROM frontend_command.command_ledger cmd WHERE cmd.command_id=r.create_command_id AND cmd.principal_id=$4 AND cmd.command_type='SUBMIT_QUESTION' AND cmd.target_project_id=p.project_id AND cmd.outcome_state='COMPLETED' AND cmd.completion_disposition='SUCCEEDED')" : ''} AND p.receipt->'candidates' @> $3::jsonb ORDER BY p.created_at DESC,p.attempt_id LIMIT 8`,
              [
                a.projectId,
                a.ask.answerRunId,
                JSON.stringify([{ rule: item.memory }]),
                ...(crossReviews ? [routed.session.snapshot.principalId] : []),
              ],
            );
            if (rows.rows.length) {
              for (const e of evidence) {
                if (e.exactQuote.length > 4096) continue;
                const { material } = await routed.session.readMaterialV2(e.sourceId),
                  root = material.evidence.find(
                    (x) => x.evidenceId === e.evidenceId && x.pointer === '',
                  );
                if (
                  !root ||
                  root.quote.exact !== e.exactQuote ||
                  material.sourceVersionId !== e.sourceVersionId ||
                  rank[material.scope.sensitivity] > rank[e.sensitivity]
                )
                  continue;
                reviewDocuments.push({
                  sourceId: e.sourceId,
                  sourceVersionId: e.sourceVersionId,
                  revisionId: material.revisionId,
                  evidenceId: e.evidenceId,
                  quote: e.exactQuote,
                });
              }
              for (const row of rows.rows) {
                const receipt = decodeSurferAskMeaningProposalReceipt(row.receipt);
                if (row.digest !== receipt.digest || row.context_digest !== receipt.contextDigest)
                  throw stale();
                for (const [candidateIndex, candidate] of receipt.candidates.entries()) {
                  if (
                    reviews.length >= reviewBudget ||
                    surferDigest(candidate.rule) !== surferDigest(item.memory) ||
                    !question.includes(candidate.label) ||
                    reviews.some(
                      (r) =>
                        r.candidate.field === candidate.field &&
                        r.candidate.label === candidate.label,
                    ) ||
                    evidence.some(
                      (e) => e.exactQuote.length > 4096 && e.exactQuote.includes(candidate.label),
                    ) ||
                    !reviewDocuments.some(
                      (d) =>
                        d.sourceId === candidate.source.sourceId &&
                        d.sourceVersionId === candidate.source.sourceVersionId &&
                        d.evidenceId === candidate.source.evidenceId &&
                        d.revisionId === candidate.source.revisionId,
                    )
                  )
                    continue;
                  reviews.push(
                    reviewSurferMeaningProposal({
                      proposal: {
                        attemptId: row.attempt_id,
                        receiptDigest: receipt.digest,
                        candidateIndex,
                      },
                      candidate,
                      ...(scopeReviews
                        ? { scope: selectSurferAskMeaningScope(receipt, candidateIndex) }
                        : {}),
                      ...(crossReviews
                        ? {
                            crossReview: await readAskCrossReview(
                              pool,
                              routed.session,
                              candidate,
                              reviewDocuments,
                            ),
                          }
                        : {}),
                      domain: item.domain,
                      fields: item.fields,
                      documents: reviewDocuments,
                    }),
                  );
                }
              }
            }
          }
          reviewBudget -= reviews.length;
          const parsed = scenario ?? groundCertifiedIntegerPremises(question, item, groundedPremises) ?? (reviews.length
            ? groundSurferAskReviewedMeanings(
                question,
                item.fields,
                item.domain,
                reviewDocuments,
                reviews,
              )
            : groundedPremises
              ? sourceMeanings
                ? groundSurferAskRuleMeanings(question, item.fields, item.domain, definitions)
                : groundSurferAskRulePremises(question, item.fields)
              : { ...readSurferAskRulePremises(question, item.fields), grounding: undefined });
          const gateArrival = item.domain === SURFER_GATE_ARRIVAL_DOMAIN;
          const observationQuestion = isSurferElevatorReinspectionQuestion(question) ||
            (gateArrival && isSurferGateArrivalQuestion(question));
          const sourced =
            item.state === 'ACTIVE' &&
            parsed.grounding?.revision === 'surfer.ask-declared-field-clauses.v1' &&
            !parsed.grounding.bindings.length &&
            parsed.reasons.length === item.fields.length &&
            parsed.reasons.every((reason) => reason.startsWith('MISSING_PREMISE:') ||
              (observationQuestion && reason.startsWith('UNSUPPORTED_QUESTION_SCOPE:')))
              ? groundSurferSourceObservation(question, item.domain, item.fields, observationSources)
              : undefined;
          const premises = sourced ?? (gateArrival
            ? { features: {}, reasons: ['MISSING_GATE_ARRIVAL_SOURCE'], grounding: undefined }
            : parsed);
          const result = await consumer.ask(a, {
            schemaVersion: '1.0.0',
            contract: 'surfer.scoped-rule-question.v1',
            snapshotId: read.result.snapshot.snapshotId,
            memoryId: item.memory.artifactId,
            kind: 'APPLY',
            features: premises.features,
          });
          const answer = result.answers[0];
          if (!answer || answer.validation.status !== 'SCOPE_VALIDATED') continue;
          const policyIndexes = 'policyCitationScopes' in answer
            ? answer.policyCitationScopes?.map(({ index }) => index) ?? [] : [];
          const policyCitations = policyIndexes.map((index) => answer.citations[index]!);
          const edition = scenario && datedPolicyEdition(
            item.domain,
            scenario.policy.date,
            policyCitations,
          );
          if (archivedPolicies && scenario && answer.state === 'ACTIVE' && 'policyLineage' in answer &&
            answer.policyLineage && edition?.outsideDate) {
            const changed = answer.policyLineage.changedSources[0];
            const allowAttachment = !!changed && attachmentSourceIds.includes(changed.sourceId) &&
              policyIndexes.length > 0 && 'policyCitationScopes' in answer &&
              answer.policyCitationScopes?.every(({ index, sensitivity }) => {
                const citation = answer.citations[index];
                return sensitivity === 'public' && !!citation &&
                  citation.sourceId === changed.sourceId && citation.sourceVersionId === changed.currentSourceVersionId &&
                  evidence.some((entry) => entry.sensitivity === 'public' && entry.sourceId === citation.sourceId &&
                    entry.sourceVersionId === citation.sourceVersionId && entry.evidenceId === citation.evidenceId &&
                    entry.exactQuote.includes(citation.quote));
              }) === true;
            const recovered = await recoverDatedPolicyRule({
              routed, session: s, actor: a, lineage: answer.policyLineage, successor: answer.memory,
              scenario, evidence, domain: item.domain, allowAttachment,
              fields: item.fields.map(({ name, type, unit }) => ({ name, type, unit })),
            });
            if (recovered) {
              rules.push(recovered);
              continue;
            }
          }
          const stored = read.result.artifacts.find(
            (x) => x.artifactId === answer.memory.artifactId && x.digest === answer.memory.digest,
          );
          const selectedObservations = sourced
            ? observationSources.filter((source) =>
                sourced.observation.records.some(({ evidenceId }) => evidenceId === source.evidenceId),
              )
            : [];
          const visibleRuleCitations = answer.citations.filter((c, index) =>
            evidence.some((e) =>
              e.evidenceId === c.evidenceId &&
              e.sourceId === c.sourceId &&
              e.sourceVersionId === c.sourceVersionId &&
              e.exactQuote.includes(c.quote) &&
              !!stored &&
              rank[
                ('policyCitationScopes' in answer
                  ? answer.policyCitationScopes?.find((scope) => scope.index === index)?.sensitivity
                  : undefined) ?? stored.scope.sensitivity
              ] <= rank[e.sensitivity],
            ),
          );
          const reasons = [...new Set([...premises.reasons, ...answer.reasons, ...(edition?.reasons ?? [])])];
          if (!item.applySupported && answer.state === 'ACTIVE')
            reasons.push('UNSUPPORTED_FIELD_CATALOG');

          // The consumer already validated the proof and read its current Source basis under this actor.
          const [policyCitation] = policyCitations;
          const developmentIds = new Set(answer.citations
            .filter((_, index) => !policyIndexes.includes(index)).map(({ sourceId }) => sourceId));
          const onlyPublicPolicy = !!stored && !sourced && !!policyCitation &&
            policyCitations.length === 1 && visibleRuleCitations.length === 1 &&
            visibleRuleCitations[0] === policyCitation && developmentIds.size === 1 &&
            !developmentIds.has(policyCitation.sourceId) &&
            attachmentSourceIds.length === 1 && attachmentSourceIds[0] === policyCitation.sourceId &&
            'policyCitationScopes' in answer && answer.policyCitationScopes?.[0]?.sensitivity === 'public' &&
            answer.reviews.length === 0 && !('temporalParent' in answer && answer.temporalParent) &&
            evidence.every((e) => e.sourceId === policyCitation.sourceId &&
              e.sourceVersionId === policyCitation.sourceVersionId && e.sensitivity === 'public');
          const calculated = scenario && answer.state === 'ACTIVE' &&
            !('empirical' in answer && answer.empirical) &&
            (answer.outcome === 'UNKNOWN'
              ? applyDatedPolicyCalculation(item.domain, scenario, policyCitations, reasons)
              : onlyPublicPolicy && !reasons.length &&
                calculateDatedPolicy(item.domain, scenario, policyCitations));
          const publicCalculation = onlyPublicPolicy && calculated &&
            (answer.outcome === 'UNKNOWN' || answer.outcome === calculated.outcome);
          if (
            !stored ||
            !answer.citations.length ||
            (sourced
              ? !selectedObservations.length ||
                selectedObservations.some((source) =>
                  !stored.scope.accessScope.every((tag) => source.accessScope.includes(tag)) ||
                  !evidence.some((e) => e.evidenceId === source.evidenceId &&
                    rank[stored.scope.sensitivity] <= rank[e.sensitivity]),
                )
              : !publicCalculation && visibleRuleCitations.length !== answer.citations.length)
          )
            continue;
          if (sourced)
            for (const citation of answer.citations) observationRuleSources.add(citation.sourceId);
          if (scenario) {
            scenario.policy.policyCitationIndexes = publicCalculation ? [0] : policyIndexes;
            if (publicCalculation) scenario.policy.developmentSourceId = [...developmentIds][0]!;
            if (calculated) scenario.policy.calculation = calculated.calculation;
          }
          rules.push({
            memory: answer.memory,
            description: item.description,
            domain: item.domain,
            state: item.state,
            qualification: {
              proofId: answer.proofId,
              receiptDigest: surferDigest(answer.validation),
              reviewDigest: surferDigest({
                reviews: answer.reviews,
                ...('parentReviews' in answer ? { parentReviews: answer.parentReviews } : {}),
              }),
              generationDigest: surferDigest({
                memory: answer.memory,
                ...('lineage' in answer ? { lineage: answer.lineage } : {}),
                ...('generation' in answer ? { generation: answer.generation } : {}),
              }),
              status: 'SCOPE_VALIDATED',
            },
            outcome: calculated ? calculated.outcome : reasons.length ? 'UNKNOWN' : (answer.outcome as 'TRUE' | 'FALSE' | 'UNKNOWN'),
            reasons: calculated ? calculated.reasons : reasons,
            fields: item.fields.map(({ name, type, unit }) => ({ name, type, unit })),
            premises: Object.entries(premises.features).map(([name, v]) => ({
              name,
              value: v.value as string | number | boolean,
              unit: v.unit ?? null,
            })),
            ...(parsed.grounding ? { grounding: parsed.grounding } : {}),
            ...(sourced ? { sourceObservation: sourced.observation } : {}),
            citations: [
              ...compactSurferNhcArchiveCitations(item.domain, visibleRuleCitations, premises.features).filter(({ evidenceId }) =>
                !selectedObservations.some((source) =>
                  source.evidenceId === evidenceId ||
                  source.measurement?.evidenceId === evidenceId ||
                  source.pdf?.continuationEvidenceIds?.includes(evidenceId),
                ),
              ).map(
                ({ sourceId, sourceVersionId, evidenceId, revisionId, quote }) => ({
                  sourceId,
                  sourceVersionId,
                  evidenceId,
                  revisionId,
                  quote,
                }),
              ),
              ...(parsed.grounding?.sources ?? []),
              ...selectedObservations.flatMap(({ accessScope: _scope, pdf: _pdf, continuation, measurement, ...citation }) =>
                [citation, ...(continuation ?? []), ...(measurement ? [measurement] : [])],
              ),
            ],
          });
        }
      }
      if (!items.length && !rules.length) return null;
      let discovery: SurferAskDiscoveryPin | undefined;
      if (
        discoverMeanings &&
        !rules.some((r) => r.sourceObservation) &&
        rules.some(
          (r) =>
            r.state === 'ACTIVE' &&
            !readSurferDatedPolicy(r.grounding) &&
            r.outcome === 'UNKNOWN' &&
            r.reasons.some((x) => x.startsWith('MISSING_PREMISE:')),
        )
      ) {
        const pins: SurferAskDiscoveryPin['evidence'] = [];
        for (const e of evidence.slice(0, 12)) {
          const { material } = await routed.session.readMaterialV2(e.sourceId),
            original = material.evidence.find((x) => x.evidenceId === e.evidenceId);
          // Partial Evidence quotes remain ordinary answer context, not a new discovery request.
          if (original && original.quote.exact !== e.exactQuote) continue;
          if (
            !original ||
            material.sourceVersionId !== e.sourceVersionId ||
            original.quote.exact !== e.exactQuote ||
            rank[material.scope.sensitivity] > rank[e.sensitivity]
          )
            throw stale();
          pins.push({
            evidenceId: e.evidenceId,
            sourceId: e.sourceId,
            sourceVersionId: e.sourceVersionId,
            revisionId: material.revisionId,
            quoteDigest: surferDigest(e.exactQuote),
          });
        }
        if (pins.length)
          discovery = semanticScopes
            ? {
                revision: 'surfer.ask-meaning-discovery.v2',
                scopeProfile: 'surfer.ask-semantic-scopes.v1',
                evidence: pins,
              }
            : { revision: 'surfer.ask-meaning-discovery.v1', evidence: pins };
      }
      const ids = new Set(
          [...items, ...rules]
            .flatMap((i) => i.citations.map((c) => c.sourceId))
            .concat(discovery?.evidence.map((e) => e.sourceId) ?? [], [...observationRuleSources],
              rules.flatMap((rule) => {
                const policy = readSurferDatedPolicy(rule.grounding);
                return policy?.developmentSourceId
                  ? [policy.developmentSourceId]
                  : policy?.archive?.attachment?.developmentSourceIds ?? [];
              })),
        ),
        sources = routed.session.snapshot.heads
          .filter((h) => ids.has(h.sourceId))
          .map((h) => {
            if (h.readiness !== 'INDEXED' || !h.revisionId || !h.indexingResultId) throw stale();
            return {
              sourceId: h.sourceId,
              sourceVersionId: h.sourceVersionId,
              revisionId: h.revisionId,
              indexingResultId: h.indexingResultId,
            };
          });
      return {
        storage: routed.profile,
        snapshot: catalog.snapshot,
        sources,
        items,
        ...(includeRules ? { rules } : {}),
        ...(discovery ? { discovery } : {}),
      };
    });
  });
}
function usesLinkedPdf(packet: SurferAskMemoryPacket) {
  return packet.rules?.some((rule) =>
    rule.sourceObservation?.records.some(({ pdf }) => pdf?.continuationEvidenceIds !== undefined),
  ) ?? false;
}

function usesUnselectedPolicyDevelopment(packet: SurferAskMemoryPacket | null) {
  return packet?.rules?.some((rule) => {
    const policy = readSurferDatedPolicy(rule.grounding);
    return policy?.developmentSourceId || policy?.archive?.attachment;
  }) ?? false;
}

function usesNumberedPdfPageBreak(packet: SurferAskMemoryPacket) {
  return packet.rules?.some((rule) =>
    rule.sourceObservation?.records.some(({ pdf }) => pdf?.paginationEvidenceIds !== undefined),
  ) ?? false;
}

export class PostgresSurferAskMemory implements AskMemoryContextPort {
  private readonly sourceSessions: PostgresSurferSourceSession;

  constructor(private readonly pool: Pool) {
    this.sourceSessions = new PostgresSurferSourceSession(pool, { immutableAskMaterial: true });
  }
  private request(scope: AskExecutionScope, claimed: AskClaimedExecution) {
    return actor(
      scope.projectId,
      claimed.attempt.attemptId,
      claimed.context.snapshot.answerRunId,
      claimed.attempt.leaseOwner!,
    );
  }
  async prepare(scope: AskExecutionScope, claimed: AskClaimedExecution, options?: { validateBeforeDispatch: true }) {
    const a = this.request(scope, claimed),
      base = claimed.context.resolvedContextDigest;
    const prior = await this.pool.query(
      'SELECT context FROM frontend_ask.surfer_memory_context WHERE attempt_id=$1',
      [a.ask.attemptId],
    );
    if (prior.rows[0]) {
      const pinned = decodeSurferAskMemoryContext(prior.rows[0].context);
      if (pinned.baseContextDigest !== base) throw stale();
      await this.validate(scope, claimed, pinned);
      return pinned;
    }
    let packet: SurferAskMemoryPacket | null;
    let environmentalReports: SurferAskEnvironmentalReport[] | undefined;
    let sourceHeads: SurferAskSourceHead[] | undefined;
    let pumpReview: SurferAskPumpReview | undefined;
    let sectionPolicies: SurferAskSectionPolicy[] | undefined;
    let farPdfArchive: SurferAskMemoryContext['farPdfArchive'];
    if (claimed.attempt.kind === 'RETRY_SAME_CONTEXT') {
      const old = await this.pool.query(
        'SELECT context FROM frontend_ask.surfer_memory_context WHERE project_id=$1 AND answer_run_id=$2 AND attempt_number<$3 ORDER BY attempt_number DESC LIMIT 1',
        [scope.projectId, a.ask.answerRunId, claimed.attempt.attemptNumber],
      );
      const previous = old.rows[0] ? decodeSurferAskMemoryContext(old.rows[0].context) : null;
      if (previous && previous.baseContextDigest !== base) throw stale();
      packet = previous?.packet ?? null;
      environmentalReports = previous?.environmentalReports;
      sourceHeads = previous?.sourceHeads;
      pumpReview = previous?.pumpReview;
      sectionPolicies = previous?.sectionPolicies;
      farPdfArchive = previous?.farPdfArchive;
    } else {
      const hasImages = claimed.context.context.some(
        (c) => c.kind === 'GENERATED_IMAGE_OBSERVATION',
      );
      const sourceIds = [
        ...new Set(claimed.context.snapshot.sourceSelections.map(({ sourceId }) => sourceId)),
      ];
      if (!hasImages)
        pumpReview = await pumpReviewFor(
          this.pool,
          a,
          claimed.context.evidence,
          claimed.context.snapshot.question,
        );
      packet = pumpReview
        ? null
        : await packetFor(
            this.pool,
            this.sourceSessions,
            a,
            claimed.context.evidence,
            claimed.context.snapshot.question,
            true,
            true,
            true,
            !hasImages,
            !hasImages,
            !hasImages,
            !hasImages,
            !hasImages,
            hasImages ? [] : sourceIds,
            true,
            true,
            true,
            true,
            hasImages ? [] : sourceIds,
          );
      if (!pumpReview)
        environmentalReports = await environmentalReportsFor(
          this.pool,
          a,
          claimed.context.evidence,
        );
      // Keep the current head separate from the selected version, which may be historical.
      if (sourceIds.length)
        sourceHeads = await selectedSourceHeads(this.pool, a.projectId, sourceIds);
      if (sourceHeads && !pumpReview && !hasImages) {
        const policies = await sectionPoliciesFor(
          this.pool, this.sourceSessions, a, sourceHeads, claimed.context.evidence,
        );
        if (policies && JSON.stringify({ packet, environmentalReports, sourceHeads, policies }).length < 62_000) {
          sectionPolicies = policies;
          const current = policies.length === 1 ? policies[0] : undefined;
          const date = current && !packet && isSurferFarPdfRevision(current.revision) &&
            sourceHeads.some(({ sourceId, latestSourceVersionId }) => sourceId === current.source.sourceId &&
              latestSourceVersionId === current.source.sourceVersionId)
            ? readFarMicroPurchaseQuestion(claimed.context.snapshot.question).observation?.date.isoDate
            : undefined;
          if (current && date) {
            const archive = await readFarPdfPredecessor(this.pool, a.projectId, scope.accessScope ?? [], current, date);
            if (archive) {
              sectionPolicies = [current, archive.policy];
              farPdfArchive = { date, evidenceId: archive.policy.evidenceId, exactQuote: archive.exactQuote };
            }
          }
        }
      }
    }
    const context = pinSurferAskMemory(
      base, packet, environmentalReports, sourceHeads, pumpReview, sectionPolicies, farPdfArchive,
    );
    if (!options?.validateBeforeDispatch || claimed.attempt.kind === 'RETRY_SAME_CONTEXT' || !packet?.rules?.length) await this.validate(scope, claimed, context);
    return withSafePostgresTransaction(
      this.pool,
      async (client) => {
        await client.query(
          'SELECT answer_run_id FROM frontend_ask.answer_runs WHERE project_id=$1 AND answer_run_id=$2 FOR UPDATE',
          [scope.projectId, a.ask.answerRunId],
        );
        await this.assertPins(client, a, context, scope.accessScope ?? []);
        if (sectionPolicies) await storeSectionPolicies(client, a.projectId, sectionPolicies);
        await client.query(
          `INSERT INTO frontend_ask.surfer_memory_context(attempt_id,answer_run_id,project_id,attempt_number,base_context_digest,context,digest) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7) ON CONFLICT(attempt_id) DO NOTHING`,
          [
            a.ask.attemptId,
            a.ask.answerRunId,
            scope.projectId,
            claimed.attempt.attemptNumber,
            base,
            JSON.stringify(context),
            context.digest,
          ],
        );
        const row = (
            await client.query(
              'SELECT context,digest FROM frontend_ask.surfer_memory_context WHERE attempt_id=$1',
              [a.ask.attemptId],
            )
          ).rows[0],
          stored = decodeSurferAskMemoryContext(row?.context);
        if (stored.digest !== context.digest || row.digest !== stored.digest) throw stale();
        return stored;
      },
      { module: 'surfer.ask', operation: 'pin-memory-context' },
    );
  }
  async validate(
    scope: AskExecutionScope,
    claimed: AskClaimedExecution,
    input: SurferAskMemoryContext,
  ) {
    const context = decodeSurferAskMemoryContext(input),
      a = this.request(scope, claimed);
    if (context.baseContextDigest !== claimed.context.resolvedContextDigest) throw stale();
    await authorizeSurferAskRead(this.pool, a);
    if (context.sectionPolicies?.some((policy) => policy.evidenceId !== context.farPdfArchive?.evidenceId &&
      !claimed.context.evidence.some((e) => e.sensitivity === 'public' && matchesSurferAskSectionPolicy(policy, e))))
      throw stale();
    if (context.farPdfArchive && context.farPdfArchive.date !==
        readFarMicroPurchaseQuestion(claimed.context.snapshot.question).observation?.date.isoDate) throw stale();
    await this.assertFarPdfArchive(this.pool, a.projectId, scope.accessScope ?? [], context);
    if (context.pumpReview) {
      const current = await pumpReviewFor(
        this.pool,
        a,
        claimed.context.evidence,
        claimed.context.snapshot.question,
      );
      if (!current || surferDigest(current) !== surferDigest(context.pumpReview)) throw stale();
    }
    if (context.environmentalReports) {
      const current = await environmentalReportsFor(this.pool, a, claimed.context.evidence);
      if (!current || surferDigest(current) !== surferDigest(context.environmentalReports))
        throw stale();
    }
    if (context.packet) {
      const current = await packetFor(
        this.pool,
        this.sourceSessions,
        a,
        claimed.context.evidence,
        claimed.context.snapshot.question,
        context.revision !== 'surfer.ask-memory.v1',
        [
          'surfer.ask-memory.v3',
          'surfer.ask-memory.v4',
          'surfer.ask-memory.v5',
          'surfer.ask-memory.v6',
          'surfer.ask-memory.v7',
          'surfer.ask-memory.v8',
          'surfer.ask-memory.v9',
        ].includes(context.revision),
        [
          'surfer.ask-memory.v4',
          'surfer.ask-memory.v5',
          'surfer.ask-memory.v6',
          'surfer.ask-memory.v7',
          'surfer.ask-memory.v8',
          'surfer.ask-memory.v9',
        ].includes(context.revision),
        !!context.packet?.discovery,
        [
          'surfer.ask-memory.v6',
          'surfer.ask-memory.v7',
          'surfer.ask-memory.v8',
          'surfer.ask-memory.v9',
        ].includes(context.revision),
        ['surfer.ask-memory.v7', 'surfer.ask-memory.v8', 'surfer.ask-memory.v9'].includes(
          context.revision,
        ),
        ['surfer.ask-memory.v8', 'surfer.ask-memory.v9'].includes(context.revision),
        context.revision === 'surfer.ask-memory.v9',
        context.packet.rules?.some((rule) => rule.sourceObservation)
          ? context.sourceHeads?.map(({ sourceId }) => sourceId)
          : [],
        usesLinkedPdf(context.packet),
        usesNumberedPdfPageBreak(context.packet),
        context.packet.rules?.some((rule) => !!readSurferDatedPolicy(rule.grounding)) ?? false,
        context.packet.rules?.some((rule) => !!readSurferDatedPolicy(rule.grounding)?.archive) ?? false,
        usesUnselectedPolicyDevelopment(context.packet)
          ? context.sourceHeads?.map(({ sourceId }) => sourceId) ?? [] : [],
      );
      if (surferDigest(current) !== surferDigest(context.packet)) throw stale();
    }
  }
  /** Called inside the existing publication transaction, preserving all existing VP guards. */
  async assertPublication(
    client: PoolClient,
    input: {
      scope: AskExecutionScope;
      answerRunId: string;
      attemptId: string;
      workerId: string;
      resolvedContextDigest?: string;
      expectedMemoryDigest?: string;
      meaningProposal?: SurferAskMeaningProposalReceipt;
      provider?: SurferAskMeaningProposalReceipt['producer'];
      reviewOnly?: true;
    },
  ) {
    const row = (
      await client.query(
        'SELECT context,digest FROM frontend_ask.surfer_memory_context WHERE attempt_id=$1 AND answer_run_id=$2 AND project_id=$3',
        [input.attemptId, input.answerRunId, input.scope.projectId],
      )
    ).rows[0];
    if (!row) {
      if (input.reviewOnly || input.expectedMemoryDigest) throw stale();
      return; // Historical/base-only attempts never gain a new memory pin retroactively.
    }
    const context = decodeSurferAskMemoryContext(row.context);
    if (row.digest !== context.digest || context.baseContextDigest !== input.resolvedContextDigest ||
      (input.expectedMemoryDigest && row.digest !== input.expectedMemoryDigest))
      throw stale();
    if (
      Boolean(context.pumpReview) !== Boolean(input.reviewOnly) ||
      (context.pumpReview &&
        (input.provider?.provider !== SURFER_PUMP_REVIEW_PROVIDER.provider ||
          input.provider.model !== SURFER_PUMP_REVIEW_PROVIDER.model ||
          input.provider.adapterVersion !== SURFER_PUMP_REVIEW_PROVIDER.adapterVersion))
    )
      throw stale();
    const a = actor(input.scope.projectId, input.attemptId, input.answerRunId, input.workerId);
    const question = await this.assertPins(
      client,
      a,
      context,
      input.scope.accessScope ?? [],
    );
    if (context.revision === 'surfer.ask-memory.v9') {
      await lockAskCrossReviews(client, input.scope.projectId, context.packet?.discovery ? 'WRITE' : 'READ');
      const jobIds = [
        ...new Set(
          context.packet?.rules?.flatMap(
            (r) =>
              r.grounding?.reviews?.flatMap((v) =>
                v.revision === 'surfer.ask-meaning-review.v3' ? v.crossReview.jobIds : [],
              ) ?? [],
          ) ?? [],
        ),
      ].sort();
      if (jobIds.length) {
        const locked = await client.query(
          'SELECT job_id FROM surfer_meaning.job WHERE project_id=$1 AND job_id=ANY($2::text[]) ORDER BY job_id FOR SHARE',
          [input.scope.projectId, jobIds],
        );
        if (locked.rowCount !== jobIds.length) throw stale();
      }
    }
    const reviews = context.packet?.rules?.flatMap((rule) => rule.grounding?.reviews ?? []) ?? [];
    if (reviews.length) {
      const attemptIds = [...new Set(reviews.map(({ proposal }) => proposal.attemptId))];
      const retained = await client.query<{ attempt_id: string; receipt: unknown; digest: string }>(
        'SELECT attempt_id,receipt,digest FROM frontend_ask.surfer_meaning_proposals ' +
          'WHERE project_id=$1 AND attempt_id=ANY($2::text[]) ORDER BY attempt_id FOR SHARE',
        [input.scope.projectId, attemptIds],
      );
      if (retained.rowCount !== attemptIds.length) throw stale();
      const byAttempt = new Map(retained.rows.map((row) => [row.attempt_id, row]));
      for (const review of reviews) {
        const prior = byAttempt.get(review.proposal.attemptId);
        if (!prior || prior.digest !== review.proposal.receiptDigest) throw stale();
        const receipt = decodeSurferAskMeaningProposalReceipt(prior.receipt);
        if (
          receipt.digest !== prior.digest ||
          surferDigest(receipt.candidates[review.proposal.candidateIndex]) !==
            surferDigest(review.candidate) ||
          (review.revision !== 'surfer.ask-meaning-review.v1' &&
            surferDigest(selectSurferAskMeaningScope(receipt, review.proposal.candidateIndex)) !==
              surferDigest(review.scope))
        )
          throw stale();
      }
    }
    // Reuse the full Source/Core closure validator while the publication transaction holds
    // the mutable knowledge roots. A changed input/head/footprint need not change activeSnapshotId.
    if (context.packet || context.environmentalReports || context.pumpReview) {
      const evidence = await client.query<AskExecutionEvidence>(
        `SELECT evidence_id AS "evidenceId",source_id AS "sourceId",source_version_id AS "sourceVersionId",exact_quote AS "exactQuote",sensitivity
         FROM frontend_ask.answer_attempt_evidence WHERE attempt_id=$1 ORDER BY evidence_ordinal`,
        [input.attemptId],
      );
      if (context.pumpReview) {
        if (!question) throw stale();
        const current = await pumpReviewFor(this.pool, a, evidence.rows, question);
        if (!current || surferDigest(current) !== surferDigest(context.pumpReview)) throw stale();
      }
      if (context.environmentalReports) {
        const current = await environmentalReportsFor(this.pool, a, evidence.rows);
        if (!current || surferDigest(current) !== surferDigest(context.environmentalReports))
          throw stale();
      }
      if (!context.packet) {
        if (input.meaningProposal) throw stale();
        return;
      }
      const current = await packetFor(
        this.pool,
        this.sourceSessions,
        a,
        evidence.rows,
        question,
        context.revision !== 'surfer.ask-memory.v1',
        [
          'surfer.ask-memory.v3',
          'surfer.ask-memory.v4',
          'surfer.ask-memory.v5',
          'surfer.ask-memory.v6',
          'surfer.ask-memory.v7',
          'surfer.ask-memory.v8',
          'surfer.ask-memory.v9',
        ].includes(context.revision),
        [
          'surfer.ask-memory.v4',
          'surfer.ask-memory.v5',
          'surfer.ask-memory.v6',
          'surfer.ask-memory.v7',
          'surfer.ask-memory.v8',
          'surfer.ask-memory.v9',
        ].includes(context.revision),
        !!context.packet?.discovery,
        [
          'surfer.ask-memory.v6',
          'surfer.ask-memory.v7',
          'surfer.ask-memory.v8',
          'surfer.ask-memory.v9',
        ].includes(context.revision),
        ['surfer.ask-memory.v7', 'surfer.ask-memory.v8', 'surfer.ask-memory.v9'].includes(
          context.revision,
        ),
        ['surfer.ask-memory.v8', 'surfer.ask-memory.v9'].includes(context.revision),
        context.revision === 'surfer.ask-memory.v9',
        context.packet.rules?.some((rule) => rule.sourceObservation)
          ? context.sourceHeads?.map(({ sourceId }) => sourceId)
          : [],
        usesLinkedPdf(context.packet),
        usesNumberedPdfPageBreak(context.packet),
        context.packet.rules?.some((rule) => !!readSurferDatedPolicy(rule.grounding)) ?? false,
        context.packet.rules?.some((rule) => !!readSurferDatedPolicy(rule.grounding)?.archive) ?? false,
        usesUnselectedPolicyDevelopment(context.packet)
          ? context.sourceHeads?.map(({ sourceId }) => sourceId) ?? [] : [],
      );
      if (surferDigest(current) !== surferDigest(context.packet)) throw stale();
      if (context.packet.discovery) {
        const receipt = input.meaningProposal;
        if (!receipt || !input.provider) throw stale();
        assertAskMeaningProposalReceipt(
          {
            context,
            question,
            evidence: evidence.rows,
            wire: receipt.wire,
            producer: {
              provider: input.provider.provider,
              model: input.provider.model,
              ...(input.provider.adapterVersion
                ? { adapterVersion: input.provider.adapterVersion }
                : {}),
            },
            responseDigest: receipt.responseDigest,
          },
          receipt,
        );
        await client.query(
          `INSERT INTO frontend_ask.surfer_meaning_proposals(attempt_id,answer_run_id,project_id,context_digest,receipt,digest) VALUES($1,$2,$3,$4,$5::jsonb,$6) ON CONFLICT(attempt_id) DO NOTHING`,
          [
            input.attemptId,
            input.answerRunId,
            input.scope.projectId,
            context.digest,
            JSON.stringify(receipt),
            receipt.digest,
          ],
        );
        const stored = (
          await client.query(
            'SELECT receipt,digest,answer_run_id,project_id,context_digest FROM frontend_ask.surfer_meaning_proposals WHERE attempt_id=$1',
            [input.attemptId],
          )
        ).rows[0];
        if (
          stored?.digest !== receipt.digest ||
          stored.answer_run_id !== input.answerRunId ||
          stored.project_id !== input.scope.projectId ||
          stored.context_digest !== context.digest ||
          surferDigest(stored.receipt) !== surferDigest(receipt)
        )
          throw stale();
      } else if (input.meaningProposal) throw stale();
    }
  }
  private async assertFarPdfArchive(
    db: Pool | PoolClient,
    projectId: string,
    accessScope: readonly string[],
    context: SurferAskMemoryContext,
  ) {
    const pin = context.farPdfArchive;
    if (!pin) return;
    const previous = context.sectionPolicies!.find((p) => p.evidenceId === pin.evidenceId)!;
    const current = context.sectionPolicies!.find((p) => p.evidenceId !== pin.evidenceId)!;
    const archive = await readFarPdfPredecessor(db, projectId, accessScope, current, pin.date);
    if (archive?.exactQuote !== pin.exactQuote || surferDigest(archive.policy) !== surferDigest(previous))
      throw stale();
  }

  private async assertPins(
    client: PoolClient,
    a: SurferAskSourceRequest,
    context: SurferAskMemoryContext,
    accessScope: readonly string[],
  ) {
    const { question } = await authorizeSurferAskRead(client, a);
    const packet = context.packet;
    const sourceIds = [
      ...new Set([
        ...(context.sourceHeads?.map(({ sourceId }) => sourceId) ?? []),
        ...(context.environmentalReports?.map(({ source }) => source.sourceId) ?? []),
        ...(context.sectionPolicies?.map(({ source }) => source.sourceId) ?? []),
        ...(context.pumpReview?.evidence.map(({ source }) => source.sourceId) ?? []),
        ...(packet && (packet.rules?.some((rule) => rule.sourceObservation) || usesUnselectedPolicyDevelopment(packet))
          ? packet.sources.map(({ sourceId }) => sourceId)
          : []),
      ]),
    ];
    if (sourceIds.length) {
      const locked = await client.query(
        'SELECT source_id FROM asset.sources WHERE project_id=$1 AND source_id::text=ANY($2::text[]) ORDER BY source_id FOR SHARE',
        [a.projectId, sourceIds],
      );
      if (locked.rowCount !== sourceIds.length) throw stale(Boolean(context.sourceHeads));
    }
    if (context.sourceHeads) {
      const current = await selectedSourceHeads(
        client,
        a.projectId,
        context.sourceHeads.map(({ sourceId }) => sourceId),
      );
      if (surferDigest(current) !== surferDigest(context.sourceHeads)) throw stale(true);
    }
    await this.assertFarPdfArchive(client, a.projectId, accessScope, context);
    if (!packet && !context.environmentalReports && !context.sectionPolicies &&
        !context.pumpReview?.evidence.length) return question;
    if (packet) {
      const route = (
        await client.query('SELECT mode FROM surfer_rows.route WHERE space_id=$1', [a.projectId])
      ).rows[0];
      const profile = route && ['ROWS', 'SUSPENDED'].includes(route.mode) ? 'ROWS' : 'LEGACY';
      if ((route && ['COPYING', 'CONFLICT'].includes(route.mode)) || profile !== packet.storage)
        throw stale();
      if (profile === 'LEGACY') {
        const core = (
            await client.query(
              'SELECT payload,digest FROM surfer_knowledge.space_state WHERE space_id=$1 FOR SHARE',
              [a.projectId],
            )
          ).rows[0],
          binding = (
            await client.query(
              'SELECT payload,digest FROM surfer_knowledge.source_binding_v2 WHERE space_id=$1 FOR SHARE',
              [a.projectId],
            )
          ).rows[0];
        if (
          !core ||
          !binding ||
          surferDigest(core.payload) !== core.digest ||
          surferDigest(binding.payload) !== binding.digest ||
          // V2 publication deliberately preserves the V1 active pointer. The sidecar owns selection.
          binding.payload.activeSnapshotId !== packet.snapshot.snapshotId ||
          !core.payload.snapshots.some(
            (s: { snapshotId: string; digest: string }) =>
              s.snapshotId === packet.snapshot.snapshotId && s.digest === packet.snapshot.digest,
          )
        )
          throw stale();
      } else {
        const core = (
            await client.query(
              'SELECT payload,digest FROM surfer_rows.space WHERE space_id=$1 FOR SHARE',
              [a.projectId],
            )
          ).rows[0],
          snapshot = (
            await client.query(
              "SELECT payload FROM surfer_rows.record WHERE space_id=$1 AND kind='SNAPSHOT' AND record_id=$2",
              [a.projectId, packet.snapshot.snapshotId],
            )
          ).rows[0];
        if (
          !core ||
          surferDigest(core.payload) !== core.digest ||
          core.payload.activeSnapshotId !== packet.snapshot.snapshotId ||
          snapshot?.payload.digest !== packet.snapshot.digest
        )
          throw stale();
      }
    }
    // Reuse the Source owner for latest versions and active indexing; no SQL client escapes.
    const bound = new Proxy(this.pool, {
        get: (target, property) => {
          if (property === 'query')
            return (...args: unknown[]) => {
              if (typeof args[0] !== 'string' || !/^\s*SELECT\b/i.test(args[0])) throw stale();
              return Reflect.apply(client.query, client, args);
            };
          if (property === 'connect' || property === 'end')
            return () => {
              throw stale();
            };
          const v = Reflect.get(target, property);
          return typeof v === 'function' ? v.bind(target) : v;
        },
      }),
      repository = new PostgresOriginalAssetRepository(bound);
    const archived = (packet?.rules ?? []).flatMap((rule) => {
      const pin = readSurferDatedPolicy(rule.grounding)?.archive?.source;
      return pin ? [pin] : [];
    });
    const farPolicies = (context.sectionPolicies ?? []).filter((policy) => isSurferFarPdfRevision(policy.revision));
    const current = [
      ...(packet?.sources ?? []),
      ...(context.environmentalReports?.map((r) => r.source) ?? []),
      ...(context.sectionPolicies?.filter((r) => !isSurferFarPdfRevision(r.revision)).map((r) => r.source) ?? []),
      ...(context.pumpReview?.evidence.map((pin) => pin.source) ?? []),
    ];
    const versionSourceIds = [...new Set([...current, ...farPolicies.map(({ source }) => source)].map(({ sourceId }) => sourceId))];
    const all = versionSourceIds.length ? await repository.listProjectSourceVersions(a.projectId, versionSourceIds) : [];
    const byVersion = new Map(all.map((row) => [row.sourceVersionId, row]));
    // The repository orders each source's versions oldest first.
    const latestBySource = new Map(all.map((row) => [row.sourceId, row]));
    for (const policy of farPolicies) {
      const pin = policy.source;
      const version = byVersion.get(pin.sourceVersionId);
      if (!version || version.sourceId !== pin.sourceId || version.mediaType !== 'application/pdf' ||
        version.sensitivity !== 'public' || !isSurferFarPdfRevision(policy.revision) ||
        version.contentHash !== SURFER_FAR_PDF_REVISIONS[policy.revision].hash ||
        version.externalSourceRefreshFailed || version.stage3State !== 'STAGE3_COMPLETED')
        throw stale();
    }
    for (const pin of current) {
      const latest = latestBySource.get(pin.sourceId);
      if (
        !latest ||
        latest.sourceVersionId !== pin.sourceVersionId ||
        latest.externalSourceRefreshFailed ||
        latest.stage3State !== 'STAGE3_COMPLETED'
      )
        throw stale();
    }
    if (!(await repository.validateActiveEvidenceRevisions(a.projectId, [
      ...archived, ...farPolicies.map(({ source }) => source), ...current,
    ]))) throw stale();
    return question;
  }
}

/** Capture the typed value. The rule consumer checks the receipt for its applicability. */
function groundCertifiedIntegerPremises(
  question: string,
  item: { certifiedIntegerBrackets?: true; fields: Parameters<typeof groundSurferAskRulePremises>[1] },
  enabled: boolean,
) {
  if (enabled && item.certifiedIntegerBrackets)
    return groundSurferAskRulePremises(question, item.fields, true);
}

/** The reader has already checked this snapshot's full closure in the caller's read transaction. */
function reuseActiveSnapshot(
  session: SurferScopedRuleMemorySession,
  current: Extract<Awaited<ReturnType<typeof session.read>>, { status: 'CURRENT' }>,
): typeof session {
  const snapshot = freezeAskRead(current);
  const observations = new Map<string, SurferCognitiveView>();
  return {
    ...session,
    read: (snapshotId) => snapshotId === null || snapshotId === snapshot.result.snapshot.snapshotId
      ? Promise.resolve(snapshot)
      : session.read(snapshotId),
    source: {
      ...session.source,
      withCurrent: async (actor, basis, selections, apply) => {
        const key = surferDigest([actor, basis, selections]);
        const existing = observations.get(key);
        if (existing) return apply(existing);
        return session.source.withCurrent(actor, basis, selections, (view) => {
          if (observations.size >= 8) return apply(view);
          const sealed = freezeAskRead(view);
          observations.set(key, sealed);
          return apply(sealed);
        });
      },
    },
  };
}

/** These decoded JSON values are private to one actor's read-only snapshot. */
function freezeAskRead<T>(value: T): T {
  if (!value || typeof value !== 'object') return value;
  for (const child of Object.values(value)) freezeAskRead(child);
  return Object.freeze(value);
}
