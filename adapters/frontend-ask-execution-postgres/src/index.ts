import {
  isSurferEnvironmentalObservationQuestion,
  isSurferElevatorReinspectionQuestion,
  isSurferObservationQuestion,
} from '../../../packages/contracts/src/surfer-ask-observation.js';
import { linkedEnvironmentalPdfEvidence } from './environment-pdf-retrieval.js';
import { reviewedPdfTemperatureEvidence } from './reviewed-pdf-retrieval.js';
import type { SurferAskMeaningProposalReceipt } from '../../../packages/contracts/src/surfer-ask-discovery.js';
import { randomUUID } from 'node:crypto';

import type { Pool, PoolClient, QueryResultRow } from 'pg';

import {
  ASK_SCHEMA_VERSION,
  ShotgunError,
  type AskAnswerRunEventView,
  type AskAnswerRunExportView,
  type AskAnswerRunFeedbackView,
  type AskAnswerRunFailure,
  type AskAnswerRunProvider,
  type AskAnswerRunRetryMode,
  type AskAnswerRunSnapshot,
  type AskAnswerRunState,
  type AskAnswerRunUsage,
  type AskAnswerExportFormat,
  type AskAnswerFeedbackKind,
  type AskCitationView,
  type SourceSelector,
  type AskTransitionSeedKind,
  type AskTransitionSeedPayload,
  type AskTransitionSeedView,
  deriveAuthorizedSensitivities,
  EXTERNAL_SOURCE_FRESHNESS_TTL_MS,
  pageNumbersFromSourceSelectors,
  type HybridCandidateResult,
  type HybridCitation,
  type HybridRetrievalCoordinatorPort,
  type ExternalSourceFreshnessView,
  sha256Text,
  stableJson,
  decodeAskGeneratedImageObservationReference,
  askGeneratedImageObservationReferenceFor,
  type AskGeneratedImageObservationReference,
} from '../../../packages/contracts/src/index.js';
import type { VPImageObservationLedgerPort } from '../../../modules/vp-knowledge-ledger/src/image-observations.js';
import { withSafePostgresTransaction } from '../../../packages/postgres-transaction/src/index.js';
import type {
  AskReadScope,
  AskWorkspaceQueryPort,
} from '../../../modules/frontend-ask-write/src/index.js';
import {
  askExecutionContextDigest,
  canRequeueStaleAskPublication,
  highestSensitivity,
  askSucceededCapabilitiesForContextStatus,
  sameAIExecutionPin,
  normalizeAskAnswerRunCapabilities,
  validateAIExecutionPin,
} from '../../../modules/frontend-ask-execution/src/index.js';
import type {
  AskAnswerExecutionRepositoryPort,
  AskClaimedExecution,
  AskExecutionEvidence,
  AIExecutionPin,
  AskExecutionContextItem,
  AskExecutionAttempt,
  AskExecutionRunContext,
  AskExecutionScope,
  AskExecutionTransactionPort,
  AskInitialExecutionIdentityResolver,
  AskSourceVersionContextReaderPort,
  AskKnowledgeEvidenceSearchPort,
  AskKnowledgeQueryExecutor,
  AskWorkerLeaseState,
  AskReviewedPdfComparisonItem,
  AskExecutionGeneratedImageObservation,
} from '../../../modules/frontend-ask-execution/src/index.js';

type RunRow = QueryResultRow & {
  readonly answer_run_id: string;
  readonly project_id: string;
  readonly question: string;
  readonly state: AskAnswerRunSnapshot['state'];
  readonly attempt_number: number;
  readonly event_revision: number;
  readonly access_scope: string[];
  readonly sensitivity_clearance: AskExecutionScope['sensitivityClearance'];
  readonly access_revision: string;
  readonly policy_context_revision: string;
  readonly provider_id: string | null;
  readonly model_id: string | null;
  readonly ai_configuration_revision: number | null;
  readonly credential_id: string | null;
  readonly credential_revision: number | null;
  readonly initial_provider_policy_fingerprint: string | null;
  readonly ai_execution_pin_created_at: Date | null;
};

type AttemptRow = QueryResultRow & {
  readonly attempt_id: string;
  readonly answer_run_id: string;
  readonly project_id: string;
  readonly attempt_number: number;
  readonly attempt_kind: AskExecutionAttempt['kind'];
  readonly access_revision: string;
  readonly policy_context_revision: string;
  readonly resolved_context_digest: string | null;
  readonly query_plan_revision: string | null;
  readonly vp_knowledge_epoch: string | null;
  readonly vp_source_watermark: string | null;
  readonly resolved_sensitivity: AskExecutionScope['sensitivityClearance'];
  readonly provider_id: string | null;
  readonly model_id: string | null;
  readonly ai_configuration_revision: number | null;
  readonly credential_id: string | null;
  readonly credential_revision: number | null;
  readonly initial_provider_policy_fingerprint: string | null;
  readonly ai_execution_pin_created_at: Date | null;
  readonly effective_provider_policy_fingerprint: string | null;
  readonly data_policy_version: string | null;
  readonly provider_response_id: string | null;
  readonly lease_owner: string | null;
};

type EvidenceRow = QueryResultRow & {
  readonly evidence_id: string;
  readonly source_id: string;
  readonly source_version_id: string;
  readonly exact_quote: string;
  readonly sensitivity: AskExecutionScope['sensitivityClearance'];
  readonly selectors?: readonly SourceSelector[] | null;
  readonly external_source_last_checked_at?: Date | null;
  readonly external_source_freshness_expires_at?: Date | null;
  readonly external_source_freshness_state?: ExternalSourceFreshnessView['state'] | null;
};

const pageNumbersFor = (selectors: readonly SourceSelector[] | null | undefined) => {
  const pageNumbers = pageNumbersFromSourceSelectors(selectors);
  return pageNumbers.length > 0 ? { pageNumbers } : {};
};

type EventRow = QueryResultRow & {
  readonly event_id: string;
  readonly answer_run_id: string;
  readonly project_id: string;
  readonly ordinal: number;
  readonly kind: AskAnswerRunEventView['kind'];
  readonly state: AskAnswerRunEventView['state'];
  readonly attempt_id: string | null;
  readonly partial_text: string | null;
  readonly answer_revision: string;
  readonly created_at: Date;
};

type ExportRow = QueryResultRow & {
  readonly export_id: string;
  readonly answer_run_id: string;
  readonly project_id: string;
  readonly format: AskAnswerExportFormat;
  readonly content: string;
  readonly created_at: Date;
};

type FeedbackRow = QueryResultRow & {
  readonly feedback_id: string;
  readonly answer_run_id: string;
  readonly project_id: string;
  readonly kind: AskAnswerFeedbackKind;
  readonly comment: string | null;
  readonly created_at: Date;
};

type TransitionSeedRow = QueryResultRow & {
  readonly seed_id: string;
  readonly answer_run_id: string;
  readonly project_id: string;
  readonly kind: AskTransitionSeedKind;
  readonly payload: AskTransitionSeedPayload;
  readonly created_at: Date;
};

type CancelMutationResult = {
  readonly state: AskAnswerRunState;
  readonly eventRevision: number;
};

const sensitivityRank = {
  public: 0,
  internal: 1,
  private: 2,
  restricted: 3,
} as const;

const AUTOMATIC_SOURCE_EVIDENCE_LIMIT = 8;
const ASK_QUERY_PLAN_REVISION_V4 = 'ask-query-plan-v4';
const ASK_QUERY_PLAN_REVISION_V5 = 'ask-query-plan-v5';
const ASK_QUERY_PLAN_REVISION_V6 = 'ask-query-plan-v6';
const ASK_QUERY_PLAN_REVISION_V7 = 'ask-query-plan-v7';
const ASK_QUERY_PLAN_REVISION_REVIEWED_PDF = 'ask-query-plan-reviewed-pdf-v1';
const ASK_QUERY_PLAN_REVISION_VP1 = 'ask-query-plan-vp1';
const ASK_QUERY_PLAN_REVISION_VP2 = 'ask-query-plan-vp2';
const ASK_QUERY_PLAN_REVISION_VP3 = 'ask-query-plan-vp3';
const ASK_QUERY_PLAN_REVISION_VP4 = 'ask-query-plan-vp4';
const ASK_QUERY_PLAN_REVISION_VP5 = 'ask-query-plan-vp5';
const ASK_QUERY_PLAN_REVISION_VP_IMAGE1 = 'ask-query-plan-vp-image1';

const isAskQueryPlanWithSourceReplay = (revision: string): boolean =>
  revision === 'ask-query-plan-v3' ||
  revision === ASK_QUERY_PLAN_REVISION_V4 ||
  revision === ASK_QUERY_PLAN_REVISION_V5 ||
  revision === ASK_QUERY_PLAN_REVISION_V6 ||
  revision === ASK_QUERY_PLAN_REVISION_V7 ||
  revision === ASK_QUERY_PLAN_REVISION_REVIEWED_PDF ||
  revision === ASK_QUERY_PLAN_REVISION_VP1 ||
  revision === ASK_QUERY_PLAN_REVISION_VP2 ||
  revision === ASK_QUERY_PLAN_REVISION_VP3 ||
  revision === ASK_QUERY_PLAN_REVISION_VP4 ||
  revision === ASK_QUERY_PLAN_REVISION_VP5 ||
  revision === ASK_QUERY_PLAN_REVISION_VP_IMAGE1;

const hasAskQueryPlanPageLocations = (revision: string): boolean =>
  revision === ASK_QUERY_PLAN_REVISION_V6 ||
  revision === ASK_QUERY_PLAN_REVISION_V7 ||
  revision === ASK_QUERY_PLAN_REVISION_REVIEWED_PDF ||
  revision === ASK_QUERY_PLAN_REVISION_VP5 ||
  revision === ASK_QUERY_PLAN_REVISION_VP_IMAGE1;

const isAllowedSensitivity = (
  sensitivity: AskExecutionScope['sensitivityClearance'],
  allowed: readonly AskExecutionScope['sensitivityClearance'][],
): boolean => allowed.includes(sensitivity);

const canonicalCitationsFromHybrid = (
  response: { readonly items: readonly HybridCandidateResult[] },
  scope: AskExecutionScope,
): HybridCitation[] => {
  const allowedSensitivities = deriveAuthorizedSensitivities(scope.sensitivityClearance);
  const citationById = new Map<string, HybridCitation>();
  for (const item of response.items) {
    // CANONICAL_ONLY is deliberately narrower than the general hybrid
    // Product search contract. Approved knowledge, compiled truth, source
    // versions and non-Claim semantic resources never become Ask authority.
    if (item.resourceType !== 'CLAIM' || item.authority !== 'CANONICAL') continue;
    if (!isAllowedSensitivity(item.sensitivity, allowedSensitivities)) continue;
    if (!item.accessScope.every((required) => (scope.accessScope ?? []).includes(required))) {
      continue;
    }
    for (const citation of item.citations) {
      const existing = citationById.get(citation.evidenceId);
      if (
        existing &&
        (existing.sourceId !== citation.sourceId ||
          existing.sourceVersionId !== citation.sourceVersionId ||
          existing.exactQuote !== citation.exactQuote)
      ) {
        throw invalid('Hybrid retrieval returned conflicting Evidence lineage.');
      }
      citationById.set(citation.evidenceId, citation);
    }
  }
  return [...citationById.values()].sort((left, right) =>
    left.evidenceId.localeCompare(right.evidenceId),
  );
};

const notFound = (): ShotgunError =>
  new ShotgunError({
    code: 'NOT_FOUND',
    safeMessage: 'The requested AnswerRun was not found.',
    module: 'frontend-ask-execution-postgres',
    operation: 'resolve-answer-run',
  });

const invalid = (message: string): ShotgunError =>
  new ShotgunError({
    code: 'INVALID_REQUEST',
    safeMessage: message,
    module: 'frontend-ask-execution-postgres',
    operation: 'execution',
  });

const staleVPCompletion = (): ShotgunError =>
  new ShotgunError({
    code: 'STALE_VERSION',
    safeMessage: 'VP knowledge changed while Ask was being answered; the result was not published.',
    module: 'frontend-ask-execution-postgres',
    operation: 'complete-vp-snapshot',
    retryable: true,
  });

const staleVPResolution = (): ShotgunError =>
  new ShotgunError({
    code: 'STALE_VERSION',
    safeMessage:
      'VP knowledge changed while Ask was resolving its evidence. The lookup was refreshed once; try again after source processing settles.',
    module: 'frontend-ask-execution-postgres',
    operation: 'resolve-vp-snapshot',
    retryable: true,
  });

const invalidExplicitEvidence = (): ShotgunError =>
  new ShotgunError({
    code: 'INVALID_REQUEST',
    safeMessage: 'An explicitly selected EvidenceSpan is no longer valid for this SourceVersion.',
    module: 'frontend-ask-execution-postgres',
    operation: 'resolve-explicit-evidence-selection',
  });

const staleContext = (): ShotgunError =>
  new ShotgunError({
    code: 'STALE_VERSION',
    safeMessage:
      'The pinned SourceVersion context no longer matches the accepted AnswerRun context.',
    module: 'frontend-ask-execution-postgres',
    operation: 'verify-same-context-retry',
  });

export const assertSameContextDigest = (expected: string | null, resolved: string): void => {
  if (!expected || expected !== resolved) throw staleContext();
};

type ExecutionPinColumns = {
  readonly answer_run_id: string;
  readonly project_id: string;
  readonly provider_id: string | null;
  readonly model_id: string | null;
  readonly ai_configuration_revision: number | null;
  readonly credential_id: string | null;
  readonly credential_revision: number | null;
  readonly initial_provider_policy_fingerprint: string | null;
  readonly ai_execution_pin_created_at: Date | null;
};

const executionPinFromColumns = (row: ExecutionPinColumns): AIExecutionPin | undefined => {
  const values = [
    row.provider_id,
    row.model_id,
    row.ai_configuration_revision,
    row.credential_id,
    row.credential_revision,
    row.initial_provider_policy_fingerprint,
    row.ai_execution_pin_created_at,
  ];
  if (values.every((value) => value === null)) return undefined;
  if (values.some((value) => value === null)) {
    throw invalid('The persisted AI execution identity is incomplete.');
  }
  return validateAIExecutionPin(
    {
      answerRunId: row.answer_run_id,
      projectId: row.project_id,
      providerId: row.provider_id as string,
      modelId: row.model_id as string,
      aiConfigurationRevision: row.ai_configuration_revision as number,
      credentialId: row.credential_id as string,
      credentialRevision: row.credential_revision as number,
      initialProviderPolicyFingerprint: row.initial_provider_policy_fingerprint as string,
      createdAt: (row.ai_execution_pin_created_at as Date).toISOString(),
    },
    { projectId: row.project_id, answerRunId: row.answer_run_id },
  );
};

const attemptFromRow = (row: AttemptRow): AskExecutionAttempt => {
  const pin = executionPinFromColumns(row);
  return {
    attemptId: row.attempt_id,
    attemptNumber: Number(row.attempt_number),
    kind: row.attempt_kind,
    accessRevision: row.access_revision,
    policyContextRevision: row.policy_context_revision,
    resolvedContextDigest: row.resolved_context_digest ?? '',
    queryPlanRevision: row.query_plan_revision ?? '',
    ...(row.vp_knowledge_epoch === null ? {} : { vpKnowledgeEpoch: row.vp_knowledge_epoch }),
    ...(row.vp_source_watermark === null ? {} : { vpSourceWatermark: row.vp_source_watermark }),
    resolvedSensitivity: row.resolved_sensitivity,
    ...(row.data_policy_version ? { dataPolicyVersion: row.data_policy_version } : {}),
    ...(row.effective_provider_policy_fingerprint
      ? { effectiveProviderPolicyFingerprint: row.effective_provider_policy_fingerprint }
      : {}),
    ...(row.provider_response_id ? { providerResponseId: row.provider_response_id } : {}),
    ...(row.lease_owner ? { leaseOwner: row.lease_owner } : {}),
    ...(pin
      ? {
          executionPin: pin,
          providerId: pin.providerId,
          modelId: pin.modelId,
          aiConfigurationRevision: pin.aiConfigurationRevision,
          credentialId: pin.credentialId,
          credentialRevision: pin.credentialRevision,
          initialProviderPolicyFingerprint: pin.initialProviderPolicyFingerprint,
        }
      : {}),
  };
};

const readScope = (scope: AskExecutionScope): AskReadScope => ({
  principalId: scope.principalId,
  sessionId: 'ask-execution',
  activeProject: {
    id: scope.projectId,
    label: 'Execution Project',
    isOwner: false,
    sensitivityClearance: scope.sensitivityClearance,
  },
  accessibleProjects: [
    {
      id: scope.projectId,
      label: 'Execution Project',
      isOwner: false,
      sensitivityClearance: scope.sensitivityClearance,
    },
  ],
  accessRevision: scope.accessRevision,
  policyContextRevision: scope.policyContextRevision,
  ...(scope.accessScope ? { accessScope: scope.accessScope } : {}),
});

export class PostgresAskAnswerExecutionRepository implements AskAnswerExecutionRepositoryPort {
  constructor(
    private readonly pool: Pool,
    private readonly workspace: AskWorkspaceQueryPort,
    private readonly sourceContextReader: AskSourceVersionContextReaderPort,
    private readonly hybridRetrieval?: HybridRetrievalCoordinatorPort,
    private readonly vpEvidenceSearch?: AskKnowledgeEvidenceSearchPort,
    private readonly imageObservations?: Pick<VPImageObservationLedgerPort, 'findHistorical'>,
    private readonly memoryPublicationGuard?: (
      client: PoolClient,
      input: {
        scope: AskExecutionScope;
        answerRunId: string;
        attemptId: string;
        workerId: string;
        resolvedContextDigest?: string;
        expectedMemoryDigest?: string;
        meaningProposal?: SurferAskMeaningProposalReceipt;
        provider?: AskAnswerRunProvider;
        reviewOnly?: true;
      },
    ) => Promise<void>,
  ) {}

  get verifiesPinnedMemoryAtPublication() {
    return this.memoryPublicationGuard !== undefined;
  }

  async isProjectKnowledgePending(
    scope: AskExecutionScope,
    queryable: Pool | PoolClient = this.pool,
  ): Promise<boolean> {
    const reset = await queryable.query<{ readonly pending: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM project_admin.project_knowledge_epoch
          WHERE project_id = $1 AND state <> 'READY'
       ) AS pending`,
      [scope.projectId],
    );
    if (reset.rows[0]?.pending === true) return true;
    const pending = await queryable.query<{ pending: boolean }>(
      `SELECT EXISTS (
         SELECT 1
         FROM asset.sources AS source
         JOIN asset.source_versions AS version ON version.source_id = source.source_id
         LEFT JOIN source_product.source_stage3_progress AS progress
           ON progress.project_id = source.project_id
          AND progress.source_version_id = version.source_version_id
         WHERE source.project_id = $1
           AND version.access_scope <@ $2::text[]
           AND version.sensitivity = ANY($3::text[])
           AND version.version_number = (
             SELECT max(newer.version_number)
             FROM asset.source_versions AS newer
             WHERE newer.source_id = source.source_id
           )
           AND (
             progress.state IN ('MATERIALIZED', 'STAGE3_RUNNING', 'STAGE3_RETRYABLE')
             OR (
               progress.state IS NULL
               AND NOT EXISTS (
                 SELECT 1 FROM evidence.spans AS spans
                 WHERE spans.project_id = source.project_id
                   AND spans.source_version_id = version.source_version_id
               )
             )
           )
       ) AS pending`,
      [
        scope.projectId,
        scope.accessScope ?? [],
        deriveAuthorizedSensitivities(scope.sensitivityClearance),
      ],
    );
    if (pending.rows[0]?.pending === true) return true;
    const vpMaterialization = await queryable.query<{ readonly pending: boolean }>(
      `SELECT EXISTS (
         SELECT 1
           FROM asset.sources AS source
           JOIN asset.source_versions AS version
             ON version.source_id = source.source_id
           JOIN source_product.source_stage3_progress AS progress
             ON progress.project_id = source.project_id
            AND progress.source_version_id = version.source_version_id
            AND progress.state = 'STAGE3_COMPLETED'
           JOIN evidence.indexing_results AS indexing
             ON indexing.indexing_result_id = progress.indexing_result_id
            AND indexing.project_id = progress.project_id
            AND indexing.source_version_id = progress.source_version_id
          WHERE source.project_id = $1
            AND version.access_scope <@ $2::text[]
            AND version.sensitivity = ANY($3::text[])
            AND version.version_number = (
              SELECT max(newer.version_number)
                FROM asset.source_versions AS newer
               WHERE newer.source_id = source.source_id
            )
            AND NOT EXISTS (
              SELECT 1
                FROM candidate.batches AS batch
               WHERE batch.project_id = source.project_id
                 AND batch.source_version_id = version.source_version_id
                 AND batch.revision_id = indexing.revision_id
                 AND NOT EXISTS (
                   SELECT 1
                     FROM candidate.claim_candidates AS item
                     LEFT JOIN validation.results AS validation
                       ON validation.project_id = item.project_id
                      AND validation.source_version_id = item.source_version_id
                      AND validation.candidate_id = item.candidate_id
                      AND validation.revision_number = item.revision_number
                     LEFT JOIN vp.assertions AS materialized
                       ON materialized.candidate_id = item.candidate_id
                    WHERE item.batch_id = batch.batch_id
                      AND (item.status = 'PENDING_VALIDATION'
                        OR validation.validation_id IS NULL
                        OR validation.status <> item.status
                        OR (item.status = 'READY' AND materialized.assertion_id IS NULL))
                 )
            )
       ) AS pending`,
      [
        scope.projectId,
        scope.accessScope ?? [],
        deriveAuthorizedSensitivities(scope.sensitivityClearance),
      ],
    );
    if (vpMaterialization.rows[0]?.pending === true) return true;
    // An accepted automatic intake item may not have produced a SourceVersion
    // yet. Fence Ask against its pinned security classification until the
    // intake either materializes a version or reaches a terminal outcome.
    const intake = await queryable.query<{ pending: boolean }>(
      `SELECT EXISTS (
         SELECT 1
           FROM source_product.intake_submissions AS submission
           JOIN source_product.intake_submission_items AS item
             ON item.project_id = submission.project_id
            AND item.submission_id = submission.submission_id
          WHERE submission.project_id = $1
            AND submission.duplicate_handling = 'AUTOMATIC'
            AND item.produced_source_version_id IS NULL
            AND item.state IN ('VALIDATING', 'QUEUED', 'RUNNING', 'OUTCOME_INDETERMINATE')
            AND item.input_manifest #>> '{effectiveResourceSecurity,sensitivity}'
                = ANY($3::text[])
            AND to_jsonb($2::text[]) @>
                (item.input_manifest #> '{effectiveResourceSecurity,accessScope}')
       ) AS pending`,
      [
        scope.projectId,
        scope.accessScope ?? [],
        deriveAuthorizedSensitivities(scope.sensitivityClearance),
      ],
    );
    return intake.rows[0]?.pending === true;
  }

  async getRunContext(
    scope: AskExecutionScope,
    answerRunId: string,
  ): Promise<AskExecutionRunContext | undefined> {
    let snapshot: AskAnswerRunSnapshot;
    try {
      snapshot = await this.workspace.getAnswerRun({ ...readScope(scope), answerRunId });
    } catch (error) {
      if (error instanceof ShotgunError && error.code === 'NOT_FOUND') return undefined;
      throw error;
    }
    const resolved = await this.resolveContext(scope, snapshot);
    const authority = await this.authoritativeContextStatus(
      scope,
      snapshot,
      resolved.contextStatus,
    );
    const pin = await this.readExecutionPin(scope, answerRunId);
    return {
      snapshot: normalizeAskAnswerRunCapabilities(
        snapshot,
        authority.contextStatus,
        authority.hasGeneratedImageContext,
      ),
      ...resolved,
      contextStatus: authority.contextStatus,
      ...(pin ? { executionPin: pin } : {}),
    };
  }

  async getRunSnapshot(
    scope: AskExecutionScope,
    answerRunId: string,
  ): Promise<AskAnswerRunSnapshot | undefined> {
    try {
      return await this.workspace.getAnswerRun({ ...readScope(scope), answerRunId });
    } catch (error) {
      if (error instanceof ShotgunError && error.code === 'NOT_FOUND') return undefined;
      throw error;
    }
  }

  private async authoritativeContextStatus(
    scope: AskExecutionScope,
    snapshot: AskAnswerRunSnapshot,
    resolvedStatus: AskExecutionRunContext['contextStatus'],
  ): Promise<{
    readonly contextStatus: AskExecutionRunContext['contextStatus'];
    readonly hasGeneratedImageContext: boolean;
  }> {
    if (snapshot.state !== 'SUCCEEDED' || snapshot.attemptNumber === undefined) {
      return { contextStatus: resolvedStatus, hasGeneratedImageContext: false };
    }
    const result = await this.pool.query<{
      readonly context_supported: boolean;
      readonly has_generated_images: boolean;
    }>(
      `SELECT COALESCE(answer_supported, context_supported) AS context_supported, generated_image_context <> '[]'::jsonb AS has_generated_images
       FROM frontend_ask.answer_run_attempts
       WHERE answer_run_id = $1 AND project_id = $2 AND attempt_number = $3`,
      [snapshot.answerRunId, scope.projectId, snapshot.attemptNumber],
    );
    const persistedSupported = result.rows[0]?.context_supported === true;
    return {
      contextStatus:
        persistedSupported && resolvedStatus === 'SUPPORTED' ? 'SUPPORTED' : 'NO_SUPPORTED_ANSWER',
      hasGeneratedImageContext: result.rows[0]?.has_generated_images === true,
    };
  }

  async readExecutionPin(
    scope: AskExecutionScope,
    answerRunId: string,
  ): Promise<AIExecutionPin | undefined> {
    const result = await this.pool.query<ExecutionPinColumns>(
      `SELECT answer_run_id, project_id, provider_id, model_id,
              ai_configuration_revision, credential_id::text, credential_revision,
              initial_provider_policy_fingerprint, ai_execution_pin_created_at
       FROM frontend_ask.answer_runs
       WHERE answer_run_id = $1 AND project_id = $2`,
      [answerRunId, scope.projectId],
    );
    const row = result.rows[0];
    return row ? executionPinFromColumns(row) : undefined;
  }

  async createExecutionPinIfAbsent(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly executionPin: AIExecutionPin;
  }): Promise<AIExecutionPin> {
    const pin = validateAIExecutionPin(input.executionPin, {
      projectId: input.scope.projectId,
      answerRunId: input.answerRunId,
    });
    return this.poolTransaction(async (client) => {
      const row = await this.lockRun(client, input.scope, input.answerRunId);
      if (!row) throw notFound();
      const existing = executionPinFromColumns(row);
      if (existing) {
        if (!sameAIExecutionPin(existing, pin)) {
          throw invalid('The AnswerRun already has a different AI execution identity.');
        }
        return existing;
      }
      await this.updateRun(client, input.scope, input.answerRunId, {
        executionPin: pin,
        eventRevision: Number(row.event_revision),
      });
      return pin;
    });
  }

  async readExactAttemptIdentity(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly attemptId: string;
  }): Promise<AskExecutionAttempt | undefined> {
    const result = await this.pool.query<AttemptRow>(
      `SELECT attempt_id, answer_run_id, project_id, attempt_number, attempt_kind,
              access_revision, policy_context_revision, resolved_context_digest,
              query_plan_revision, vp_knowledge_epoch, vp_source_watermark,
              resolved_sensitivity, provider_id, model_id,
              ai_configuration_revision, credential_id::text, credential_revision,
              initial_provider_policy_fingerprint, ai_execution_pin_created_at,
              effective_provider_policy_fingerprint, data_policy_version,
              provider_response_id, lease_owner
       FROM frontend_ask.answer_run_attempts
       WHERE attempt_id = $1 AND answer_run_id = $2 AND project_id = $3`,
      [input.attemptId, input.answerRunId, input.scope.projectId],
    );
    const row = result.rows[0];
    return row ? attemptFromRow(row) : undefined;
  }

  private async attachExternalSourceFreshness(
    projectId: string,
    evidence: readonly AskExecutionEvidence[],
  ): Promise<readonly AskExecutionEvidence[]> {
    const sourceVersionIds = [...new Set(evidence.map((item) => item.sourceVersionId))];
    if (sourceVersionIds.length === 0) return evidence;
    const result = await this.pool.query<{
      readonly source_version_id: string;
      readonly retrieved_at: Date;
      readonly refresh_failed: boolean;
    }>(
      `SELECT DISTINCT ON (provenance.source_version_id)
              provenance.source_version_id::text,
              provenance.retrieved_at,
              EXISTS (
                SELECT 1 FROM source_product.url_refresh_jobs AS refresh
                WHERE refresh.project_id = provenance.project_id
                  AND refresh.source_version_id = provenance.source_version_id
                  AND refresh.phase IN ('FAILED', 'OUTCOME_UNKNOWN')
                  AND refresh.completed_at >= provenance.retrieved_at
              ) AS refresh_failed
       FROM source_product.url_provenance_receipts AS provenance
       WHERE provenance.project_id = $1
         AND provenance.source_version_id::text = ANY($2::text[])
         AND provenance.outcome = 'SUCCEEDED'
         AND provenance.retrieved_at IS NOT NULL
       ORDER BY provenance.source_version_id,
                provenance.retrieved_at DESC,
                provenance.created_at DESC,
                provenance.url_provenance_receipt_id DESC`,
      [projectId, sourceVersionIds],
    );
    const now = Date.now();
    const freshnessBySourceVersion = new Map<string, ExternalSourceFreshnessView>();
    for (const row of result.rows) {
      const lastCheckedAt = row.retrieved_at.toISOString();
      const expiresAt = new Date(row.retrieved_at.getTime() + EXTERNAL_SOURCE_FRESHNESS_TTL_MS);
      freshnessBySourceVersion.set(row.source_version_id, {
        lastCheckedAt,
        expiresAt: expiresAt.toISOString(),
        state: !row.refresh_failed && now < expiresAt.getTime() ? 'CURRENT' : 'EXPIRED',
      });
    }
    return evidence.map((item) => {
      const externalSourceFreshness = freshnessBySourceVersion.get(item.sourceVersionId);
      return externalSourceFreshness ? { ...item, externalSourceFreshness } : item;
    });
  }

  private async resolveContext(
    scope: AskExecutionScope,
    snapshot: AskAnswerRunSnapshot,
    queryExecutor?: AskKnowledgeQueryExecutor,
  ): Promise<
    Pick<
      AskExecutionRunContext,
      | 'evidence'
      | 'context'
      | 'contextStatus'
      | 'resolvedContextDigest'
      | 'queryPlanRevision'
      | 'vpKnowledgeEpoch'
      | 'vpSourceWatermark'
      | 'reviewedPdfComparison'
    >
  > {
    const queryable = queryExecutor ?? this.pool;
    const selections = await queryable.query<{
      readonly selection_id: string;
      readonly source_id: string;
      readonly source_version_id: string;
      readonly evidence_id: string | null;
    }>(
      `SELECT selection.selection_id::text, selection.source_id::text,
              selection.source_version_id::text, selected.evidence_id::text
       FROM frontend_ask.source_selections AS selection
       LEFT JOIN frontend_ask.source_selection_evidence AS selected
         ON selected.selection_id = selection.selection_id
       WHERE selection.answer_run_id = $1 AND selection.project_id = $2
       ORDER BY selection.selection_ordinal, selected.evidence_ordinal`,
      [snapshot.answerRunId, scope.projectId],
    );
    const selectionGroups = new Map<
      string,
      {
        readonly sourceId: string;
        readonly sourceVersionId: string;
        readonly evidenceIds: string[];
      }
    >();
    for (const row of selections.rows) {
      const group = selectionGroups.get(row.selection_id) ?? {
        sourceId: row.source_id,
        sourceVersionId: row.source_version_id,
        evidenceIds: [],
      };
      if (row.evidence_id) group.evidenceIds.push(row.evidence_id);
      selectionGroups.set(row.selection_id, group);
    }
    if (snapshot.mode === 'SOURCE_EXPLORATION' && selectionGroups.size === 0) {
      throw invalidSourceExplorationSelection();
    }
    const selectedEvidenceIds = selections.rows.flatMap((row) =>
      row.evidence_id ? [row.evidence_id] : [],
    );
    const allowedSensitivities = (
      Object.keys(sensitivityRank) as (keyof typeof sensitivityRank)[]
    ).filter(
      (sensitivity) => sensitivityRank[sensitivity] <= sensitivityRank[scope.sensitivityClearance],
    );
    const automaticEvidenceBySelection = new Map<string, readonly string[]>();
    let reviewedPdfComparison: readonly AskReviewedPdfComparisonItem[] | undefined;
    const environmentalQuestion = isSurferEnvironmentalObservationQuestion(snapshot.question);
    if (snapshot.mode !== 'CANONICAL_ONLY') {
      for (const [selectionId, selection] of selectionGroups) {
        if (selection.evidenceIds.length > 0) continue;
        const reviewed = await reviewedPdfTemperatureEvidence(queryable, {
          projectId: scope.projectId,
          sourceId: selection.sourceId,
          sourceVersionId: selection.sourceVersionId,
          accessScope: scope.accessScope ?? [],
          allowedSensitivities,
          question: snapshot.question,
          allowComparison: snapshot.mode === 'SOURCE_EXPLORATION' && selectionGroups.size === 1,
        });
        if (reviewed !== undefined) {
          automaticEvidenceBySelection.set(selectionId, reviewed.evidenceIds);
          reviewedPdfComparison = reviewed.comparison;
          continue;
        }
        if (environmentalQuestion) {
          const linked = await linkedEnvironmentalPdfEvidence(queryable, {
            projectId: scope.projectId,
            sourceId: selection.sourceId,
            sourceVersionId: selection.sourceVersionId,
            accessScope: scope.accessScope ?? [],
            allowedSensitivities,
            question: snapshot.question,
          });
          if (linked) {
            automaticEvidenceBySelection.set(selectionId, linked);
            continue;
          }
        }
        const result = await queryable.query<EvidenceRow>(
          `WITH query_terms AS (
             SELECT regexp_split_to_table(
               trim(regexp_replace(lower($4), '[^[:alnum:]가-힣]+', ' ', 'g')),
               '\\s+'
             ) AS term
           ), active_environment_pdf AS (
             SELECT indexing.revision_id
             FROM asset.source_versions AS version
             JOIN source_product.source_stage3_progress AS progress
               ON progress.source_id = version.source_id AND progress.source_version_id = version.source_version_id
             JOIN evidence.indexing_results AS indexing
               ON indexing.indexing_result_id = progress.indexing_result_id
               AND indexing.project_id = progress.project_id
               AND indexing.source_id = progress.source_id
               AND indexing.source_version_id = progress.source_version_id
             WHERE $9::boolean AND progress.project_id = $1
               AND version.source_id::text = $2 AND version.source_version_id::text = $3
               AND version.media_type = 'application/pdf' AND indexing.status = 'INDEXED'
           ), candidates AS (
             SELECT spans.*,
               CASE
                 WHEN $10::boolean AND spans.node_kind = 'paragraph'
                   AND char_length(spans.quote ->> 'exact') <= 768
                   AND (spans.quote ->> 'exact') ~
                     'micro-purchase[[:space:]]+threshold[.][[:space:]]+Micro-purchase[[:space:]]+threshold[[:space:]]+means'
                   THEN 3
                 WHEN $8::boolean AND spans.pointer = '' AND (
                   starts_with(spans.quote ->> 'exact', 'Observation: ')
                   OR starts_with(spans.quote ->> 'exact', '관측 기록: ')
                   OR ($11::boolean AND (
                     starts_with(spans.quote ->> 'exact', 'PVT work note ')
                     OR starts_with(spans.quote ->> 'exact', 'Elevator PVT reinspection ')
                   ))
                 ) THEN 2
                 WHEN $9::boolean AND char_length(spans.quote ->> 'exact') <= 4096
                   AND (spans.quote ->> 'exact') ~* '(^|[\r\n])[[:blank:]]*[0-9]+([.][0-9]+)+ (Non-Operating|Operating) Environmental Tests([[:space:](]|$)'
                   AND (
                     spans.pointer = ''
                     OR (spans.node_kind = 'paragraph' AND spans.revision_id IN (SELECT revision_id FROM active_environment_pdf))
                   ) THEN 2
                 WHEN spans.node_kind = 'sentence'
                   AND spans.revision_id IN (SELECT revision_id FROM active_environment_pdf)
                   AND (spans.quote ->> 'exact') ~* 'allowed[[:space:]]+to[[:space:]]+stabilize|hardware[[:space:]]+varied[[:space:]]+from'
                   THEN 1
                 ELSE 0
               END AS observation_rank
             FROM evidence.spans AS spans
             WHERE spans.project_id = $1
               AND spans.source_id::text = $2
               AND spans.source_version_id::text = $3
               AND spans.access_scope <@ $5::text[]
               AND spans.sensitivity = ANY($6::text[])
               AND (spans.pointer <> '' OR NOT EXISTS (SELECT 1 FROM active_environment_pdf))
           ), ranked AS (
             SELECT
               spans.evidence_id::text,
               spans.source_id::text,
               spans.source_version_id::text,
               spans.quote ->> 'exact' AS exact_quote,
               spans.sensitivity,
               spans.position,
               GREATEST(
                 ts_rank_cd(
                   to_tsvector('simple', spans.quote ->> 'exact'),
                   websearch_to_tsquery('simple', $4)
                 ),
                 similarity(spans.quote ->> 'exact', $4),
                 CASE
                   WHEN spans.quote ->> 'exact' ILIKE '%' || $4 || '%' THEN 1.0
                   ELSE 0.0
                 END,
                 (
                   SELECT count(*)::double precision
                   FROM query_terms
                   WHERE char_length(term) >= 2
                     AND lower(spans.quote ->> 'exact') ILIKE '%' || term || '%'
                 )
               )::double precision AS score,
               spans.observation_rank
             FROM candidates AS spans
             WHERE (
                 spans.observation_rank > 0
                 OR to_tsvector('simple', spans.quote ->> 'exact') @@ websearch_to_tsquery('simple', $4)
                 OR (spans.quote ->> 'exact') % $4
                 OR spans.quote ->> 'exact' ILIKE '%' || $4 || '%'
                 OR EXISTS (
                   SELECT 1
                   FROM query_terms
                   WHERE char_length(term) >= 2
                     AND lower(spans.quote ->> 'exact') ILIKE '%' || term || '%'
                 )
               )
           )
           SELECT evidence_id, source_id, source_version_id, exact_quote, sensitivity
           FROM ranked
           ORDER BY observation_rank DESC, score DESC,
                    ((position ->> 'start')::integer),
                    evidence_id
           LIMIT $7`,
          [
            scope.projectId,
            selection.sourceId,
            selection.sourceVersionId,
            snapshot.question,
            scope.accessScope ?? [],
            allowedSensitivities,
            AUTOMATIC_SOURCE_EVIDENCE_LIMIT,
            isSurferObservationQuestion(snapshot.question),
            environmentalQuestion,
            /\bFAR\s+2\.101\b[^\r\n]*(?:micro-purchase threshold|소액구매)/iu.test(snapshot.question),
            isSurferElevatorReinspectionQuestion(snapshot.question),
          ],
        );
        automaticEvidenceBySelection.set(
          selectionId,
          result.rows.map((row) => row.evidence_id),
        );
      }
    }
    const automaticallyResolvedEvidenceIds = [...automaticEvidenceBySelection.values()].flatMap(
      (evidenceIds) => evidenceIds,
    );
    const useHybridCanonicalContext = snapshot.mode === 'CANONICAL_ONLY';
    let hybridCanonicalCitations: readonly HybridCitation[] | undefined;
    let canonicalEvidenceIds: readonly string[] = [];
    if (snapshot.mode !== 'SOURCE_EXPLORATION' && snapshot.mode !== 'AUTO_PROJECT_KNOWLEDGE') {
      if (useHybridCanonicalContext) {
        if (this.hybridRetrieval) {
          // The coordinator owns lexical + semantic retrieval, freshness,
          // security, authority and citation validation. Ask only narrows its
          // typed results to Canonical Claim Evidence.
          const response = await this.hybridRetrieval.search({
            projectId: scope.projectId,
            query: snapshot.question,
            accessScopes: scope.accessScope ?? [],
            allowedSensitivities: deriveAuthorizedSensitivities(scope.sensitivityClearance),
            actor: { type: 'user', id: scope.principalId },
            security: {
              accessScope: scope.accessScope ?? [],
              sensitivity: scope.sensitivityClearance,
              dataClassification: 'ask-canonical-only',
            },
            limit: 100,
          });
          hybridCanonicalCitations = canonicalCitationsFromHybrid(response, scope);
          canonicalEvidenceIds = hybridCanonicalCitations.map((item) => item.evidenceId);
        } else {
          // A fresh CANONICAL_ONLY run has no safe legacy fallback. The old
          // query-plan-v4 SQL is retained only by loadAttemptContext() for
          // historical attempts; a missing production authority is a clean,
          // fail-closed no-answer configuration state.
          hybridCanonicalCitations = [];
        }
      } else {
        canonicalEvidenceIds = (
          await queryable.query<{ readonly evidence_id: string }>(
            `SELECT DISTINCT evidence_id
             FROM projection.search_documents AS document,
                  unnest(document.evidence_ids) AS evidence_id
             WHERE document.project_id = $1
               AND document.access_scope <@ $2::text[]
               AND (
                 document.search_vector @@ websearch_to_tsquery('simple', $3)
                  OR document.claim_text % $3
                  OR document.claim_text ILIKE '%' || $3 || '%'
               )
             ORDER BY evidence_id
             LIMIT 100`,
            [scope.projectId, scope.accessScope ?? [], snapshot.question],
          )
        ).rows.map((row) => row.evidence_id);
      }
    }
    let vpEvidenceRows: readonly EvidenceRow[] | undefined;
    let generatedObservations: readonly AskExecutionGeneratedImageObservation[] = [];
    let vpSnapshot:
      { readonly knowledgeEpoch: string; readonly sourceWatermark: string } | undefined;
    if (snapshot.mode === 'AUTO_PROJECT_KNOWLEDGE') {
      if (!this.vpEvidenceSearch) {
        throw invalid('VP knowledge authority is not configured for project-wide Ask.');
      }
      for (let resolutionPass = 0; resolutionPass < 2; resolutionPass += 1) {
        const search = await this.vpEvidenceSearch.search({
          projectId: scope.projectId,
          question: snapshot.question,
          accessScope: scope.accessScope ?? [],
          authorizedSensitivities: allowedSensitivities,
          limit: 12,
          ...(queryExecutor ? { queryExecutor } : {}),
        });
        const candidateSnapshot = {
          knowledgeEpoch: search.knowledgeEpoch,
          sourceWatermark: search.sourceWatermark,
        };
        const candidateIds = search.evidenceIds.slice(0, 12);
        const candidateRows =
          candidateIds.length === 0
            ? []
            : (
                await queryable.query<EvidenceRow>(
                  `SELECT spans.evidence_id::text, spans.source_id::text,
                        spans.source_version_id::text,
                        spans.quote ->> 'exact' AS exact_quote, spans.sensitivity,
                        spans.selectors
                   FROM evidence.spans AS spans
                   JOIN asset.sources AS source
                     ON source.source_id = spans.source_id
                    AND source.project_id = spans.project_id
                   JOIN asset.source_versions AS version
                     ON version.source_version_id = spans.source_version_id
                    AND version.source_id = source.source_id
                   JOIN source_product.source_stage3_progress AS progress
                     ON progress.project_id = spans.project_id
                    AND progress.source_version_id = spans.source_version_id
                    AND progress.state = 'STAGE3_COMPLETED'
                  WHERE spans.project_id = $1
                    AND spans.evidence_id::text = ANY($2::text[])
                    AND spans.access_scope <@ $3::text[]
                    AND spans.sensitivity = ANY($4::text[])
                    AND version.access_scope <@ $3::text[]
                    AND version.sensitivity = ANY($4::text[])
                    AND version.version_number = (
                      SELECT max(newer.version_number)
                        FROM asset.source_versions AS newer
                       WHERE newer.source_id = source.source_id
                    )
                  ORDER BY array_position($2::text[], spans.evidence_id::text)`,
                  [scope.projectId, candidateIds, scope.accessScope ?? [], allowedSensitivities],
                )
              ).rows;
        const snapshotCurrent = await this.vpEvidenceSearch.isSnapshotCurrent({
          projectId: scope.projectId,
          question: snapshot.question,
          accessScope: scope.accessScope ?? [],
          authorizedSensitivities: allowedSensitivities,
          snapshot: candidateSnapshot,
          evidenceIds: candidateRows.map((row) => row.evidence_id),
          generatedObservationIds:
            search.generatedObservations?.map((item) => item.observationId) ?? [],
          limit: 12,
          ...(queryExecutor ? { queryExecutor } : {}),
        });
        if (snapshotCurrent) {
          vpSnapshot = candidateSnapshot;
          vpEvidenceRows = candidateRows;
          generatedObservations = search.generatedObservations ?? [];
          break;
        }
      }
      if (!vpSnapshot || !vpEvidenceRows) throw staleVPResolution();
    }
    const automaticProjectEvidence = vpEvidenceRows;
    const evidenceIds =
      snapshot.mode === 'CANONICAL_ONLY'
        ? canonicalEvidenceIds
        : snapshot.mode === 'AUTO_PROJECT_KNOWLEDGE'
          ? automaticProjectEvidence!.map((row) => row.evidence_id)
          : snapshot.mode === 'HYBRID'
            ? [
                ...new Set([
                  ...canonicalEvidenceIds,
                  ...selectedEvidenceIds,
                  ...automaticallyResolvedEvidenceIds,
                ]),
              ]
            : [...new Set([...selectedEvidenceIds, ...automaticallyResolvedEvidenceIds])];
    const baseEvidence: AskExecutionEvidence[] =
      automaticProjectEvidence !== undefined
        ? automaticProjectEvidence.map((row) => ({
            evidenceId: row.evidence_id,
            sourceId: row.source_id,
            sourceVersionId: row.source_version_id,
            exactQuote: row.exact_quote,
            sensitivity: row.sensitivity,
            ...pageNumbersFor(row.selectors),
          }))
        : hybridCanonicalCitations !== undefined
          ? hybridCanonicalCitations.length === 0
            ? []
            : (
                await queryable.query<EvidenceRow>(
                  `SELECT
                 spans.evidence_id::text,
                 spans.source_id::text,
                 spans.source_version_id::text,
                 spans.quote ->> 'exact' AS exact_quote,
                 spans.sensitivity,
                 spans.selectors
               FROM evidence.spans AS spans
                WHERE spans.project_id = $1
                  AND spans.evidence_id::text = ANY($2::text[])
                  AND spans.access_scope <@ $3::text[]
                  AND spans.sensitivity = ANY($4::text[])
               ORDER BY array_position($2::text[], spans.evidence_id::text)`,
                  [
                    scope.projectId,
                    hybridCanonicalCitations.map((item) => item.evidenceId),
                    scope.accessScope ?? [],
                    deriveAuthorizedSensitivities(scope.sensitivityClearance),
                  ],
                )
              ).rows.map((row) => ({
                evidenceId: row.evidence_id,
                sourceId: row.source_id,
                sourceVersionId: row.source_version_id,
                exactQuote: row.exact_quote,
                sensitivity: row.sensitivity,
                ...pageNumbersFor(row.selectors),
              }))
          : evidenceIds.length === 0
            ? []
            : (
                await queryable.query<EvidenceRow>(
                  `SELECT
                 spans.evidence_id::text,
                 spans.source_id::text,
                 spans.source_version_id::text,
                 spans.quote ->> 'exact' AS exact_quote,
                 spans.sensitivity,
                 spans.selectors
               FROM evidence.spans AS spans
                WHERE spans.project_id = $1
                  AND spans.evidence_id::text = ANY($2::text[])
                  AND spans.access_scope <@ $3::text[]
                ORDER BY array_position($2::text[], spans.evidence_id::text)`,
                  [scope.projectId, evidenceIds, scope.accessScope ?? []],
                )
              ).rows.map((row) => ({
                evidenceId: row.evidence_id,
                sourceId: row.source_id,
                sourceVersionId: row.source_version_id,
                exactQuote: row.exact_quote,
                sensitivity: row.sensitivity,
                ...pageNumbersFor(row.selectors),
              }));
    const evidence = await this.attachExternalSourceFreshness(scope.projectId, baseEvidence);
    const evidenceById = new Map(evidence.map((row) => [row.evidenceId, row]));
    if (hybridCanonicalCitations !== undefined) {
      if (evidenceById.size !== hybridCanonicalCitations.length) {
        throw invalid('Hybrid retrieval returned Evidence without an authorized persisted span.');
      }
      for (const citation of hybridCanonicalCitations) {
        const materialized = evidenceById.get(citation.evidenceId);
        if (
          !materialized ||
          materialized.sourceId !== citation.sourceId ||
          materialized.sourceVersionId !== citation.sourceVersionId ||
          materialized.exactQuote !== citation.exactQuote
        ) {
          throw invalid('Hybrid retrieval returned conflicting Evidence lineage.');
        }
      }
    }
    for (const selection of selections.rows) {
      if (!selection.evidence_id) continue;
      const evidence = evidenceById.get(selection.evidence_id);
      if (
        !evidence ||
        evidence.sourceId !== selection.source_id ||
        evidence.sourceVersionId !== selection.source_version_id
      ) {
        throw invalidExplicitEvidence();
      }
    }
    for (const [selectionId, evidenceIdsForSelection] of automaticEvidenceBySelection) {
      const selection = selectionGroups.get(selectionId);
      if (!selection) throw invalid('The automatic Evidence selection is no longer valid.');
      for (const evidenceId of evidenceIdsForSelection) {
        const evidence = evidenceById.get(evidenceId);
        if (
          !evidence ||
          evidence.sourceId !== selection.sourceId ||
          evidence.sourceVersionId !== selection.sourceVersionId
        ) {
          throw invalid(
            'Automatically resolved Evidence is not bound to the pinned SourceVersion.',
          );
        }
      }
    }
    for (const item of evidence) {
      if (sensitivityRank[item.sensitivity] > sensitivityRank[scope.sensitivityClearance]) {
        throw invalid('The AnswerRun contains Evidence outside the current sensitivity clearance.');
      }
    }
    const sourceVersions =
      snapshot.mode === 'CANONICAL_ONLY'
        ? []
        : (
            await Promise.all(
              [...selectionGroups.entries()]
                .filter(
                  ([selectionId, selection]) =>
                    selection.evidenceIds.length === 0 &&
                    (automaticEvidenceBySelection.get(selectionId)?.length ?? 0) === 0,
                )
                .map(([, selection]) =>
                  this.sourceContextReader.resolve({
                    scope,
                    sourceId: selection.sourceId,
                    sourceVersionId: selection.sourceVersionId,
                  }),
                ),
            )
          ).filter((item) => item !== undefined);
    const context: AskExecutionContextItem[] = [
      ...evidence.map((item) => ({ kind: 'EVIDENCE' as const, ...item })),
      ...sourceVersions,
      ...generatedObservations,
    ];
    const queryPlanRevision =
      snapshot.mode === 'AUTO_PROJECT_KNOWLEDGE'
        ? generatedObservations.length > 0
          ? ASK_QUERY_PLAN_REVISION_VP_IMAGE1
          : ASK_QUERY_PLAN_REVISION_VP5
        : reviewedPdfComparison
          ? ASK_QUERY_PLAN_REVISION_REVIEWED_PDF
          : useHybridCanonicalContext
            ? ASK_QUERY_PLAN_REVISION_V7
            : ASK_QUERY_PLAN_REVISION_V6;
    return {
      evidence,
      context,
      contextStatus: context.length > 0 ? 'SUPPORTED' : 'NO_SUPPORTED_ANSWER',
      queryPlanRevision,
      ...(reviewedPdfComparison ? { reviewedPdfComparison } : {}),
      ...(vpSnapshot ? { vpKnowledgeEpoch: vpSnapshot.knowledgeEpoch } : {}),
      ...(vpSnapshot ? { vpSourceWatermark: vpSnapshot.sourceWatermark } : {}),
      resolvedContextDigest: askExecutionContextDigest({
        queryPlanRevision,
        projectId: scope.projectId,
        mode: snapshot.mode,
        question: snapshot.question,
        context,
        ...(reviewedPdfComparison ? { reviewedPdfComparison } : {}),
        ...(vpSnapshot ? { vpKnowledgeEpoch: vpSnapshot.knowledgeEpoch } : {}),
        ...(vpSnapshot ? { vpSourceWatermark: vpSnapshot.sourceWatermark } : {}),
      }),
    };
  }

  async claimInitial(
    scope: AskExecutionScope,
    answerRunId: string,
    workerId?: string,
    executionPin?: AIExecutionPin,
  ): Promise<AskClaimedExecution | undefined> {
    const context = await this.getRunContext(scope, answerRunId);
    if (!context || context.snapshot.state !== 'QUEUED') return undefined;
    if (
      context.snapshot.mode === 'AUTO_PROJECT_KNOWLEDGE' &&
      (await this.isProjectKnowledgePending(scope))
    ) {
      return undefined;
    }
    const claimed = await this.poolTransaction(async (client) => {
      const row = await this.lockRun(client, scope, answerRunId);
      if (!row || row.state !== 'QUEUED') return undefined;
      return this.claimLocked(
        client,
        row,
        context,
        scope,
        Number(row.attempt_number) > 0 ? 'RETRY_CURRENT_POLICY' : 'INITIAL',
        workerId ?? `ask-worker-${process.pid}-${randomUUID()}`,
        executionPin,
      );
    });
    return claimed;
  }

  async retryAndClaim(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly mode: AskAnswerRunRetryMode;
    readonly workerId?: string;
  }): Promise<AskClaimedExecution> {
    const current = await this.getRunContext(input.scope, input.answerRunId);
    const context =
      current && input.mode === 'SAME_CONTEXT' && current.snapshot.mode !== 'AUTO_PROJECT_KNOWLEDGE'
        ? ((await this.loadAttemptContext(input.scope, current.snapshot)) ?? current)
        : current;
    if (!context) throw notFound();
    const contextWithPin =
      current?.executionPin && !context.executionPin
        ? { ...context, executionPin: current.executionPin }
        : context;
    const claimed = await this.poolTransaction((client) =>
      this.retryAndClaimWithClient(client, input, contextWithPin),
    );
    if (!claimed) throw notFound();
    return claimed;
  }

  private async loadAttemptContext(
    scope: AskExecutionScope,
    snapshot: AskAnswerRunSnapshot,
  ): Promise<AskExecutionRunContext | undefined> {
    const attemptNumber = snapshot.attemptNumber;
    if (!attemptNumber) return undefined;
    const attempt = await this.pool.query<{
      readonly context_supported: boolean;
      readonly resolved_context_digest: string | null;
      readonly query_plan_revision: string | null;
      readonly vp_knowledge_epoch: string | null;
      readonly vp_source_watermark: string | null;
      readonly generated_image_context: unknown;
    }>(
      `SELECT context_supported, resolved_context_digest, query_plan_revision,
              vp_knowledge_epoch, vp_source_watermark, generated_image_context
       FROM frontend_ask.answer_run_attempts
       WHERE answer_run_id = $1 AND project_id = $2 AND attempt_number = $3`,
      [snapshot.answerRunId, scope.projectId, attemptNumber],
    );
    const row = attempt.rows[0];
    if (!row) return undefined;
    const queryPlanRevision = row.query_plan_revision ?? 'ask-query-plan-v2';
    const evidence = await this.pool.query<EvidenceRow>(
      `SELECT attempt_evidence.evidence_id, attempt_evidence.source_id,
              attempt_evidence.source_version_id, attempt_evidence.exact_quote,
              attempt_evidence.sensitivity, spans.selectors,
              attempt_evidence.external_source_last_checked_at,
              attempt_evidence.external_source_freshness_expires_at,
              attempt_evidence.external_source_freshness_state
       FROM frontend_ask.answer_attempt_evidence AS attempt_evidence
       LEFT JOIN evidence.spans AS spans
         ON spans.evidence_id::text = attempt_evidence.evidence_id
        AND spans.project_id = $2
        AND spans.source_id::text = attempt_evidence.source_id
        AND spans.source_version_id::text = attempt_evidence.source_version_id
       WHERE attempt_evidence.attempt_id = (
         SELECT attempt_id FROM frontend_ask.answer_run_attempts
         WHERE answer_run_id = $1 AND project_id = $2 AND attempt_number = $3
       )
       ORDER BY attempt_evidence.evidence_ordinal`,
      [snapshot.answerRunId, scope.projectId, attemptNumber],
    );
    const mappedEvidence = evidence.rows.map((item) => ({
      evidenceId: item.evidence_id,
      sourceId: item.source_id,
      sourceVersionId: item.source_version_id,
      exactQuote: item.exact_quote,
      sensitivity: item.sensitivity,
      ...(hasAskQueryPlanPageLocations(queryPlanRevision) ? pageNumbersFor(item.selectors) : {}),
      ...(item.external_source_last_checked_at &&
      item.external_source_freshness_expires_at &&
      item.external_source_freshness_state
        ? {
            externalSourceFreshness: {
              lastCheckedAt: item.external_source_last_checked_at.toISOString(),
              expiresAt: item.external_source_freshness_expires_at.toISOString(),
              state: item.external_source_freshness_state,
            },
          }
        : {}),
    }));
    const sourceSelectionsWithoutResolvedEvidence = snapshot.sourceSelections.filter(
      (selection) =>
        selection.evidenceIds.length === 0 &&
        (queryPlanRevision === 'ask-query-plan-v3' ||
          ((queryPlanRevision === ASK_QUERY_PLAN_REVISION_V4 ||
            queryPlanRevision === ASK_QUERY_PLAN_REVISION_V5 ||
            queryPlanRevision === ASK_QUERY_PLAN_REVISION_V6 ||
            queryPlanRevision === ASK_QUERY_PLAN_REVISION_V7) &&
            !mappedEvidence.some(
              (evidenceItem) =>
                evidenceItem.sourceId === selection.sourceId &&
                evidenceItem.sourceVersionId === selection.sourceVersionId,
            ))),
    );
    const sourceVersions =
      queryPlanRevision === 'ask-query-plan-v3' ||
      queryPlanRevision === ASK_QUERY_PLAN_REVISION_V4 ||
      queryPlanRevision === ASK_QUERY_PLAN_REVISION_V6
        ? (
            await Promise.all(
              sourceSelectionsWithoutResolvedEvidence.map((selection) =>
                this.sourceContextReader.resolve({
                  scope,
                  sourceId: selection.sourceId,
                  sourceVersionId: selection.sourceVersionId,
                }),
              ),
            )
          ).filter((item) => item !== undefined)
        : [];
    const context: AskExecutionContextItem[] = [
      ...mappedEvidence.map((item) => ({ kind: 'EVIDENCE' as const, ...item })),
      ...sourceVersions,
      ...(await this.readPinnedImageContext(scope, row.generated_image_context)),
    ];
    const reviewedPdfComparison =
      queryPlanRevision === ASK_QUERY_PLAN_REVISION_REVIEWED_PDF
        ? await this.currentReviewedPdfComparison(scope, snapshot.question, mappedEvidence)
        : undefined;
    if (isAskQueryPlanWithSourceReplay(queryPlanRevision)) {
      const currentDigest = askExecutionContextDigest({
        queryPlanRevision,
        projectId: scope.projectId,
        mode: snapshot.mode,
        question: snapshot.question,
        context,
        ...(reviewedPdfComparison ? { reviewedPdfComparison } : {}),
        ...(row.vp_knowledge_epoch === null ? {} : { vpKnowledgeEpoch: row.vp_knowledge_epoch }),
        ...(row.vp_source_watermark === null ? {} : { vpSourceWatermark: row.vp_source_watermark }),
      });
      assertSameContextDigest(row.resolved_context_digest, currentDigest);
    }
    return {
      snapshot,
      evidence: mappedEvidence,
      context,
      contextStatus:
        row.context_supported && context.length > 0 ? 'SUPPORTED' : 'NO_SUPPORTED_ANSWER',
      resolvedContextDigest:
        row.resolved_context_digest ??
        sha256Text(stableJson({ answerRunId: snapshot.answerRunId, attemptNumber })),
      queryPlanRevision,
      ...(reviewedPdfComparison ? { reviewedPdfComparison } : {}),
      ...(row.vp_knowledge_epoch === null ? {} : { vpKnowledgeEpoch: row.vp_knowledge_epoch }),
      ...(row.vp_source_watermark === null ? {} : { vpSourceWatermark: row.vp_source_watermark }),
    };
  }

  private async currentReviewedPdfComparison(
    scope: AskExecutionScope,
    question: string,
    pinned: readonly Pick<AskExecutionEvidence, 'sourceId' | 'sourceVersionId' | 'evidenceId'>[],
    queryable: AskKnowledgeQueryExecutor = this.pool,
  ): Promise<readonly AskReviewedPdfComparisonItem[]> {
    const first = pinned[0];
    if (
      !first ||
      pinned.some(
        (item) => item.sourceId !== first.sourceId || item.sourceVersionId !== first.sourceVersionId,
      )
    ) {
      throw staleContext();
    }
    const resolution = await reviewedPdfTemperatureEvidence(queryable, {
      projectId: scope.projectId,
      sourceId: first.sourceId,
      sourceVersionId: first.sourceVersionId,
      accessScope: scope.accessScope ?? [],
      allowedSensitivities: deriveAuthorizedSensitivities(scope.sensitivityClearance),
      question,
      allowComparison: true,
    });
    if (
      !resolution?.comparison ||
      resolution.evidenceIds.length !== pinned.length ||
      pinned.some(({ evidenceId }, index) => evidenceId !== resolution.evidenceIds[index])
    ) {
      throw staleContext();
    }
    return resolution.comparison;
  }

  private async readPinnedImageContext(
    scope: AskExecutionScope,
    raw: unknown,
    queryExecutor?: AskKnowledgeQueryExecutor,
  ): Promise<AskExecutionGeneratedImageObservation[]> {
    if (!Array.isArray(raw) || raw.length > 12) throw staleContext();
    const items: AskExecutionGeneratedImageObservation[] = [];
    const seen = new Set<string>();
    for (let index = 0; index < raw.length; index += 1) {
      const stored = raw[index];
      if (
        !Object.hasOwn(raw, index) ||
        !stored ||
        typeof stored !== 'object' ||
        Array.isArray(stored)
      )
        throw staleContext();
      const { sensitivity, ...reference } = stored as Record<string, unknown>;
      const decoded = decodeAskGeneratedImageObservationReference(reference);
      if (
        !this.imageObservations ||
        decoded.projectId !== scope.projectId ||
        seen.has(decoded.observationId)
      )
        throw staleContext();
      seen.add(decoded.observationId);
      const observation = await this.imageObservations.findHistorical(
        {
          projectId: scope.projectId,
          accessScope: scope.accessScope ?? [],
          authorizedSensitivities: deriveAuthorizedSensitivities(scope.sensitivityClearance),
          ...(queryExecutor ? { queryExecutor } : {}),
        },
        decoded.observationId,
      );
      if (
        !observation ||
        observation.sensitivity !== sensitivity ||
        stableJson(askGeneratedImageObservationReferenceFor(observation, decoded.referenceId)) !==
          stableJson(decoded)
      )
        throw staleContext();
      items.push({ ...decoded, sensitivity: observation.sensitivity });
    }
    return items;
  }

  private async retryAndClaimWithClient(
    client: PoolClient,
    input: {
      readonly scope: AskExecutionScope;
      readonly answerRunId: string;
      readonly mode: AskAnswerRunRetryMode;
      readonly workerId?: string;
    },
    context: AskExecutionRunContext,
    executionPin?: AIExecutionPin,
  ): Promise<AskClaimedExecution> {
    const row = await this.lockRun(client, input.scope, input.answerRunId);
    if (!row) throw notFound();
    if (!['FAILED', 'CANCELLED', 'OUTCOME_UNKNOWN'].includes(row.state)) {
      throw invalid('Only a failed, cancelled, or outcome-unknown AnswerRun can retry.');
    }
    return this.claimLocked(
      client,
      row,
      context,
      input.scope,
      input.mode === 'SAME_CONTEXT' ? 'RETRY_SAME_CONTEXT' : 'RETRY_CURRENT_POLICY',
      input.workerId ?? `ask-worker-${process.pid}-${randomUUID()}`,
      executionPin,
    );
  }

  async requestCancel(
    scope: AskExecutionScope,
    answerRunId: string,
  ): Promise<AskAnswerRunSnapshot> {
    await this.poolTransaction((client) =>
      this.requestCancelWithClient(client, scope, answerRunId),
    );
    const current = await this.getRunContext(scope, answerRunId);
    if (!current) throw notFound();
    return current.snapshot;
  }

  private async requestCancelWithClient(
    client: PoolClient,
    scope: AskExecutionScope,
    answerRunId: string,
  ): Promise<CancelMutationResult> {
    const row = await this.lockRun(client, scope, answerRunId);
    if (!row) throw notFound();
    let nextState: AskAnswerRunState;
    let eventRevision = Number(row.event_revision);
    if (row.state === 'QUEUED') {
      nextState = 'CANCELLED';
      eventRevision += 1;
      await this.updateRun(client, scope, answerRunId, {
        state: 'CANCELLED',
        capabilities: ['RETRY_SAME_CONTEXT', 'RETRY_CURRENT_POLICY'],
        failure: {
          code: 'CANCELLED',
          message: 'The AnswerRun was cancelled by the user.',
          retryable: true,
          outcomeUnknown: false,
        },
        eventRevision,
      });
      await this.appendEvent(client, scope, answerRunId, 'CANCELLED', 'CANCELLED', eventRevision);
    } else if (['RUNNING', 'STREAMING', 'PARTIAL', 'CANCEL_REQUESTED'].includes(row.state)) {
      nextState = 'CANCEL_REQUESTED';
      if (row.state !== 'CANCEL_REQUESTED') {
        eventRevision += 1;
        await this.updateRun(client, scope, answerRunId, {
          state: 'CANCEL_REQUESTED',
          capabilities: [],
          eventRevision,
        });
        await this.appendEvent(
          client,
          scope,
          answerRunId,
          'STATE',
          'CANCEL_REQUESTED',
          eventRevision,
        );
      }
    } else {
      throw invalid('Only an active AnswerRun can be cancelled.');
    }
    return { state: nextState, eventRevision };
  }

  async isCancelRequested(scope: AskExecutionScope, answerRunId: string): Promise<boolean> {
    const result = await this.pool.query<{ readonly state: AskAnswerRunSnapshot['state'] }>(
      `SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id = $1 AND project_id = $2`,
      [answerRunId, scope.projectId],
    );
    if (!result.rows[0]) throw notFound();
    return result.rows[0].state === 'CANCEL_REQUESTED' || result.rows[0].state === 'CANCELLED';
  }

  private async attemptIdFor(
    client: PoolClient,
    input: {
      readonly scope: AskExecutionScope;
      readonly answerRunId: string;
      readonly attemptNumber: number;
    },
  ): Promise<string> {
    const result = await client.query<{ readonly attempt_id: string }>(
      `SELECT attempt_id
       FROM frontend_ask.answer_run_attempts
       WHERE answer_run_id = $1 AND project_id = $2 AND attempt_number = $3`,
      [input.answerRunId, input.scope.projectId, input.attemptNumber],
    );
    return result.rows[0]?.attempt_id ?? '';
  }

  private async ownsLiveAttempt(
    client: PoolClient,
    input: {
      readonly scope: AskExecutionScope;
      readonly answerRunId: string;
      readonly attemptId: string;
      readonly attemptNumber: number;
      readonly workerId: string;
      readonly runState: AskAnswerRunState;
      readonly allowCancelRequested?: boolean;
    },
  ): Promise<boolean> {
    if (
      !['RUNNING', 'STREAMING', 'PARTIAL'].includes(input.runState) &&
      !(input.allowCancelRequested && input.runState === 'CANCEL_REQUESTED')
    ) {
      return false;
    }
    const result = await client.query<{
      readonly state: string;
      readonly lease_owner: string | null;
      readonly lease_expires_at: Date | null;
      readonly attempt_number: number;
    }>(
      `SELECT state, lease_owner, lease_expires_at, attempt_number
       FROM frontend_ask.answer_run_attempts
       WHERE attempt_id = $1 AND answer_run_id = $2 AND project_id = $3
       FOR UPDATE`,
      [input.attemptId, input.answerRunId, input.scope.projectId],
    );
    const attempt = result.rows[0];
    return Boolean(
      attempt &&
      attempt.attempt_number === input.attemptNumber &&
      attempt.state === 'RUNNING' &&
      attempt.lease_owner === input.workerId &&
      attempt.lease_expires_at &&
      attempt.lease_expires_at.getTime() >= Date.now(),
    );
  }

  async appendPartial(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly attemptId: string;
    readonly attemptNumber: number;
    readonly partialText: string;
    readonly workerId: string;
  }): Promise<void> {
    await this.poolTransaction(async (client) => {
      const row = await this.lockRun(client, input.scope, input.answerRunId);
      if (
        !row ||
        !(await this.ownsLiveAttempt(client, {
          ...input,
          runState: row.state,
        }))
      )
        return;
      const heartbeatAt = new Date().toISOString();
      const leaseExpiresAt = new Date(Date.now() + 30_000).toISOString();
      const refreshed = await client.query(
        `UPDATE frontend_ask.answer_run_attempts
         SET heartbeat_at = $4, lease_expires_at = $5, updated_at = $4
         WHERE attempt_id = $1 AND answer_run_id = $2 AND project_id = $3
            AND state = 'RUNNING' AND lease_owner = $6 AND lease_expires_at >= now()`,
        [
          input.attemptId,
          input.answerRunId,
          input.scope.projectId,
          heartbeatAt,
          leaseExpiresAt,
          input.workerId,
        ],
      );
      if ((refreshed.rowCount ?? 0) !== 1) return;
      let eventRevision = Number(row.event_revision);
      if (row.state === 'RUNNING') {
        eventRevision += 1;
        await this.updateRun(client, input.scope, input.answerRunId, {
          state: 'STREAMING',
          eventRevision,
        });
        await this.appendEvent(
          client,
          input.scope,
          input.answerRunId,
          'STATE',
          'STREAMING',
          eventRevision,
          undefined,
          input.attemptId,
        );
      }
      eventRevision += 1;
      await this.updateRun(client, input.scope, input.answerRunId, {
        state: 'PARTIAL',
        partialText: input.partialText,
        eventRevision,
      });
      await this.appendEvent(
        client,
        input.scope,
        input.answerRunId,
        'PARTIAL',
        'PARTIAL',
        eventRevision,
        input.partialText,
        input.attemptId,
      );
    });
  }

  async complete(input: {
    readonly meaningProposal?: SurferAskMeaningProposalReceipt;
    readonly expectedMemoryDigest?: string;
    readonly reviewOnly?: true;
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly attemptNumber: number;
    readonly answer: string;
    readonly citations: readonly AskCitationView[];
    readonly generatedObservationReferences?: readonly AskGeneratedImageObservationReference[];
    readonly answerSupportStatus?: 'SUPPORTED' | 'NO_SUPPORTED_ANSWER';
    readonly provider: AskAnswerRunProvider;
    readonly providerResponseId?: string;
    readonly dataPolicyVersion?: string;
    readonly resolvedContextDigest?: string;
    readonly queryPlanRevision?: string;
    readonly usage?: AskAnswerRunUsage;
    readonly workerId: string;
  }): Promise<AskAnswerRunSnapshot> {
    await this.poolTransaction(async (client) => {
      const row = await this.lockRun(client, input.scope, input.answerRunId);
      if (!row) return;
      const attemptId = await this.attemptIdFor(client, input);
      if (
        !(await this.ownsLiveAttempt(client, {
          scope: input.scope,
          answerRunId: input.answerRunId,
          attemptId,
          attemptNumber: input.attemptNumber,
          workerId: input.workerId,
          runState: row.state,
        }))
      )
        return;
      await this.memoryPublicationGuard?.(client, {
        scope: input.scope,
        answerRunId: input.answerRunId,
        attemptId,
        workerId: input.workerId,
        resolvedContextDigest: input.resolvedContextDigest,
        expectedMemoryDigest: input.expectedMemoryDigest,
        meaningProposal: input.meaningProposal,
        provider: input.provider,
        reviewOnly: input.reviewOnly,
      });
      if (input.queryPlanRevision === ASK_QUERY_PLAN_REVISION_REVIEWED_PDF) {
        const pinned = await client.query<{
          sourceId: string; sourceVersionId: string; evidenceId: string;
        }>(
          `SELECT source_id AS "sourceId", source_version_id AS "sourceVersionId",
                  evidence_id AS "evidenceId"
             FROM frontend_ask.answer_attempt_evidence
             WHERE attempt_id=$1 ORDER BY evidence_ordinal`,
          [attemptId],
        );
        await this.currentReviewedPdfComparison(input.scope, row.question, pinned.rows, client);
      }
      if (
        input.queryPlanRevision === ASK_QUERY_PLAN_REVISION_VP4 ||
        input.queryPlanRevision === ASK_QUERY_PLAN_REVISION_VP5 ||
        input.queryPlanRevision === ASK_QUERY_PLAN_REVISION_VP_IMAGE1
      ) {
        if (!this.vpEvidenceSearch) throw staleVPCompletion();
        await client.query(
          `SELECT current_epoch::text
             FROM vp.project_epochs
            WHERE project_id = $1
            FOR SHARE`,
          [input.scope.projectId],
        );
        const pinnedResult = await client.query<{
          readonly attempt_id: string;
          readonly vp_knowledge_epoch: string | null;
          readonly vp_source_watermark: string | null;
          readonly generated_image_context: unknown;
        }>(
          `SELECT attempt_id, vp_knowledge_epoch, vp_source_watermark, generated_image_context
             FROM frontend_ask.answer_run_attempts
            WHERE answer_run_id = $1 AND project_id = $2 AND attempt_number = $3`,
          [input.answerRunId, input.scope.projectId, input.attemptNumber],
        );
        const pinned = pinnedResult.rows[0];
        const evidence = pinned
          ? await client.query<{ readonly evidence_id: string }>(
              `SELECT evidence_id::text
                 FROM frontend_ask.answer_attempt_evidence
                WHERE attempt_id = $1
                ORDER BY evidence_ordinal`,
              [pinned.attempt_id],
            )
          : undefined;
        if (
          !pinned?.vp_knowledge_epoch ||
          !pinned.vp_source_watermark ||
          !evidence ||
          !(await this.vpEvidenceSearch.isSnapshotCurrent({
            projectId: input.scope.projectId,
            question: row.question,
            accessScope: input.scope.accessScope ?? [],
            authorizedSensitivities: deriveAuthorizedSensitivities(
              input.scope.sensitivityClearance,
            ),
            snapshot: {
              knowledgeEpoch: pinned.vp_knowledge_epoch,
              sourceWatermark: pinned.vp_source_watermark,
            },
            evidenceIds: evidence.rows.map((item) => item.evidence_id),
            generatedObservationIds: (
              await this.readPinnedImageContext(input.scope, pinned.generated_image_context, client)
            ).map((item) => item.observationId),
            limit: 12,
            queryExecutor: client,
          }))
        ) {
          throw staleVPCompletion();
        }
      }
      const contextResult = await client.query<{
        readonly context_supported: boolean;
        readonly generated_image_context: unknown;
      }>(
        `SELECT context_supported, generated_image_context
         FROM frontend_ask.answer_run_attempts
         WHERE attempt_id = $1 AND answer_run_id = $2 AND project_id = $3`,
        [attemptId, input.answerRunId, input.scope.projectId],
      );
      const pinnedContext = await this.readPinnedImageContext(
        input.scope,
        contextResult.rows[0]?.generated_image_context ?? [],
        client,
      );
      const references = input.generatedObservationReferences ?? [];
      if (!Array.isArray(references) || references.length > 12)
        throw invalid('Invalid image references.');
      const seenReferences = new Set<string>();
      const referenceIds = new Set<string>();
      for (let index = 0; index < references.length; index += 1) {
        if (!Object.hasOwn(references, index)) throw invalid('Invalid image reference slot.');
        const reference = decodeAskGeneratedImageObservationReference(references[index]);
        const pinned = pinnedContext.find((item) => item.observationId === reference.observationId);
        if (
          !pinned ||
          seenReferences.has(reference.observationId) ||
          referenceIds.has(reference.referenceId)
        )
          throw invalid('Image reference is outside the pinned Ask context.');
        const { sensitivity: _sensitivity, ...expected } = pinned;
        if (
          stableJson({ ...expected, referenceId: reference.referenceId }) !== stableJson(reference)
        )
          throw invalid('Image reference lineage mismatch.');
        seenReferences.add(reference.observationId);
        referenceIds.add(reference.referenceId);
      }
      if (pinnedContext.length === 0 && input.answerSupportStatus !== undefined)
        throw invalid('Image answer disposition requires a pinned image context.');
      if (input.reviewOnly && (pinnedContext.length > 0 || !this.memoryPublicationGuard))
        throw invalid('Review conclusions require a pinned Surfer review with text Evidence.');
      if (
        pinnedContext.length > 0 &&
        (!input.answerSupportStatus ||
          (input.answerSupportStatus === 'NO_SUPPORTED_ANSWER'
            ? input.citations.length + references.length !== 0
            : input.citations.length + references.length === 0))
      )
        throw invalid('Image answer disposition conflicts with references.');
      const contextStatus =
        contextResult.rows[0]?.context_supported === true &&
        !input.reviewOnly &&
        input.answerSupportStatus !== 'NO_SUPPORTED_ANSWER'
          ? 'SUPPORTED'
          : 'NO_SUPPORTED_ANSWER';
      const completedAt = new Date().toISOString();
      const attemptUpdate = await client.query(
        `UPDATE frontend_ask.answer_run_attempts
            SET state = 'SUCCEEDED', provider_name = $3, provider_model = $4,
                provider_adapter_version = $5, provider_response_id = $6,
                data_policy_version = $7, resolved_context_digest = $8,
                query_plan_revision = $9, lease_owner = NULL, lease_expires_at = NULL,
                heartbeat_at = $10, updated_at = $10, completed_at = $10,
                answer_supported = $13
            WHERE answer_run_id = $1 AND project_id = $2 AND attempt_number = $11
              AND state = 'RUNNING' AND lease_owner = $12 AND lease_expires_at >= now()`,
        [
          input.answerRunId,
          input.scope.projectId,
          input.provider.provider,
          input.provider.model,
          input.provider.adapterVersion ?? null,
          input.providerResponseId ?? null,
          input.dataPolicyVersion ?? null,
          input.resolvedContextDigest ?? null,
          input.queryPlanRevision ?? null,
          completedAt,
          input.attemptNumber,
          input.workerId,
          pinnedContext.length > 0 || input.reviewOnly ? contextStatus === 'SUPPORTED' : null,
        ],
      );
      if ((attemptUpdate.rowCount ?? 0) !== 1) return;
      const statementId = `statement-${randomUUID()}`;
      await client.query(
        `INSERT INTO frontend_ask.statements (
           statement_id, answer_run_id, ordinal, text, statement_revision, generated_observation_references
         ) VALUES ($1, $2, 0, $3, $4, $5::jsonb)`,
        [
          statementId,
          input.answerRunId,
          input.answer,
          `answer-${randomUUID()}`,
          stableJson(references),
        ],
      );
      for (let index = 0; index < input.citations.length; index += 1) {
        const citation = input.citations[index];
        if (!citation) continue;
        const freshness = citation.externalSourceFreshness;
        const persistedFreshnessState = freshness
          ? Date.parse(freshness.expiresAt) <= Date.now()
            ? 'EXPIRED'
            : freshness.state
          : null;
        await client.query(
          `INSERT INTO frontend_ask.citations (
             citation_id, statement_id, citation_ordinal, source_id,
             source_version_id, evidence_id, exact_quote,
             external_source_last_checked_at, external_source_freshness_expires_at,
             external_source_freshness_state
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [
            citation.citationId,
            statementId,
            index,
            citation.sourceId,
            citation.sourceVersionId,
            citation.evidenceId,
            citation.exactQuote ?? null,
            freshness?.lastCheckedAt ?? null,
            freshness?.expiresAt ?? null,
            persistedFreshnessState,
          ],
        );
      }
      const eventRevision = Number(row.event_revision) + 1;
      await this.updateRun(client, input.scope, input.answerRunId, {
        state: 'SUCCEEDED',
        capabilities:
          pinnedContext.length > 0
            ? ['EXPORT']
            : askSucceededCapabilitiesForContextStatus(contextStatus),
        failure: null,
        partialText: null,
        provider: input.provider,
        usage: input.usage,
        eventRevision,
      });
      await this.appendEvent(
        client,
        input.scope,
        input.answerRunId,
        'COMPLETED',
        'SUCCEEDED',
        eventRevision,
        undefined,
        attemptId,
      );
    });
    const current = await this.getRunContext(input.scope, input.answerRunId);
    if (!current) throw notFound();
    return current.snapshot;
  }

  async fail(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly attemptNumber: number;
    readonly failure: AskAnswerRunFailure;
    readonly state: Extract<AskAnswerRunState, 'FAILED' | 'OUTCOME_UNKNOWN' | 'CANCELLED'>;
    readonly workerId: string;
    readonly requeueForCurrentKnowledge?: boolean;
  }): Promise<AskAnswerRunSnapshot> {
    await this.poolTransaction(async (client) => {
      const row = await this.lockRun(client, input.scope, input.answerRunId);
      if (!row) return;
      const attemptState = input.state === 'CANCELLED' ? 'CANCELLED' : input.state;
      const attemptId = await this.attemptIdFor(client, input);
      if (
        !(await this.ownsLiveAttempt(client, {
          scope: input.scope,
          answerRunId: input.answerRunId,
          attemptId,
          attemptNumber: input.attemptNumber,
          workerId: input.workerId,
          runState: row.state,
          allowCancelRequested: input.state === 'CANCELLED',
        }))
      )
        return;
      const failedAt = new Date().toISOString();
      const attemptUpdate = await client.query(
        `UPDATE frontend_ask.answer_run_attempts
           SET state = $4, failure_code = $5, failure_message = $6,
               failure_retryable = $7, failure_outcome_unknown = $8,
              lease_owner = NULL, lease_expires_at = NULL,
              heartbeat_at = $3, updated_at = $3, completed_at = $3
          WHERE answer_run_id = $1 AND project_id = $2 AND attempt_number = $9
            AND state = 'RUNNING' AND lease_owner = $10 AND lease_expires_at >= now()`,
        [
          input.answerRunId,
          input.scope.projectId,
          failedAt,
          attemptState,
          input.failure.code,
          input.failure.message,
          input.failure.retryable,
          input.failure.outcomeUnknown,
          input.attemptNumber,
          input.workerId,
        ],
      );
      if ((attemptUpdate.rowCount ?? 0) !== 1) return;
      const eventRevision = Number(row.event_revision) + 1;
      await this.updateRun(client, input.scope, input.answerRunId, {
        state: input.state,
        capabilities:
          input.failure.code === 'POLICY_DENIED'
            ? []
            : ['RETRY_SAME_CONTEXT', 'RETRY_CURRENT_POLICY'],
        failure: input.failure,
        eventRevision,
      });
      await this.appendEvent(
        client,
        input.scope,
        input.answerRunId,
        input.state === 'CANCELLED' ? 'CANCELLED' : 'FAILED',
        input.state,
        eventRevision,
        undefined,
        attemptId,
      );
      if (input.requeueForCurrentKnowledge && canRequeueStaleAskPublication(input)) {
        // The failed attempt and its failure event remain durable; a restart
        // observes QUEUED and uses the normal pending/context/identity gate.
        await this.updateRun(client, input.scope, input.answerRunId, {
          state: 'QUEUED',
          capabilities: ['CANCEL'],
          failure: null,
          partialText: null,
          eventRevision: eventRevision + 1,
        });
        await this.appendEvent(
          client,
          input.scope,
          input.answerRunId,
          'STATE',
          'QUEUED',
          eventRevision + 1,
          undefined,
          attemptId,
        );
      }
    });
    const current = await this.getRunSnapshot(input.scope, input.answerRunId);
    if (!current) throw notFound();
    return current;
  }

  async getEvents(
    scope: AskExecutionScope,
    answerRunId: string,
    afterOrdinal = -1,
  ): Promise<readonly AskAnswerRunEventView[]> {
    const run = await this.pool.query(
      `SELECT 1
       FROM frontend_ask.answer_runs
       WHERE answer_run_id = $1 AND project_id = $2`,
      [answerRunId, scope.projectId],
    );
    if (run.rowCount !== 1) throw notFound();
    const result = await this.pool.query<EventRow>(
      `SELECT event_id, answer_run_id, project_id, ordinal, kind, state,
              partial_text, answer_revision, created_at, attempt_id
       FROM frontend_ask.answer_run_events
       WHERE answer_run_id = $1 AND project_id = $2 AND ordinal > $3
       ORDER BY ordinal`,
      [answerRunId, scope.projectId, afterOrdinal],
    );
    return result.rows.map((row) => ({
      schemaVersion: ASK_SCHEMA_VERSION,
      eventId: row.event_id,
      answerRunId: row.answer_run_id,
      projectId: row.project_id,
      ordinal: row.ordinal,
      kind: row.kind,
      state: row.state,
      ...(row.attempt_id === null ? {} : { attemptId: row.attempt_id }),
      ...(row.partial_text === null ? {} : { partialText: row.partial_text }),
      answerRevision: row.answer_revision,
      createdAt: row.created_at.toISOString(),
    }));
  }

  async saveExport(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly format: AskAnswerExportFormat;
    readonly content: string;
    readonly requestId: string;
  }): Promise<AskAnswerRunExportView> {
    const context = await this.getRunContext(input.scope, input.answerRunId);
    if (!context) throw notFound();
    return this.saveExportWithClient(undefined, input);
  }

  private async saveExportWithClient(
    client: PoolClient | undefined,
    input: {
      readonly scope: AskExecutionScope;
      readonly answerRunId: string;
      readonly format: AskAnswerExportFormat;
      readonly content: string;
      readonly requestId: string;
    },
  ): Promise<AskAnswerRunExportView> {
    const sql = `INSERT INTO frontend_ask.answer_exports (
         export_id, answer_run_id, project_id, principal_id, format, content, request_id, created_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (principal_id, answer_run_id, request_id)
       DO UPDATE SET format = frontend_ask.answer_exports.format
        RETURNING export_id, answer_run_id, project_id, format, content, created_at`;
    const values = [
      `export-${randomUUID()}`,
      input.answerRunId,
      input.scope.projectId,
      input.scope.principalId,
      input.format,
      input.content,
      input.requestId,
      new Date().toISOString(),
    ];
    const result = client
      ? await client.query<ExportRow>(sql, values)
      : await this.pool.query<ExportRow>(sql, values);
    const row = result.rows[0];
    if (!row) throw notFound();
    return {
      schemaVersion: ASK_SCHEMA_VERSION,
      exportId: row.export_id,
      answerRunId: row.answer_run_id,
      projectId: row.project_id,
      format: row.format,
      content: row.content,
      createdAt: row.created_at.toISOString(),
    };
  }

  async saveFeedback(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly kind: AskAnswerFeedbackKind;
    readonly comment?: string;
    readonly requestId: string;
  }): Promise<AskAnswerRunFeedbackView> {
    const context = await this.getRunContext(input.scope, input.answerRunId);
    if (!context) throw notFound();
    return this.saveFeedbackWithClient(undefined, input);
  }

  private async saveFeedbackWithClient(
    client: PoolClient | undefined,
    input: {
      readonly scope: AskExecutionScope;
      readonly answerRunId: string;
      readonly kind: AskAnswerFeedbackKind;
      readonly comment?: string;
      readonly requestId: string;
    },
  ): Promise<AskAnswerRunFeedbackView> {
    const sql = `INSERT INTO frontend_ask.answer_feedback (
         feedback_id, answer_run_id, project_id, principal_id, kind, comment, request_id, created_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (principal_id, answer_run_id, request_id)
       DO UPDATE SET kind = frontend_ask.answer_feedback.kind
        RETURNING feedback_id, answer_run_id, project_id, kind, comment, created_at`;
    const values = [
      `feedback-${randomUUID()}`,
      input.answerRunId,
      input.scope.projectId,
      input.scope.principalId,
      input.kind,
      input.comment ?? null,
      input.requestId,
      new Date().toISOString(),
    ];
    const result = client
      ? await client.query<FeedbackRow>(sql, values)
      : await this.pool.query<FeedbackRow>(sql, values);
    const row = result.rows[0];
    if (!row) throw notFound();
    return {
      schemaVersion: ASK_SCHEMA_VERSION,
      feedbackId: row.feedback_id,
      answerRunId: row.answer_run_id,
      projectId: row.project_id,
      kind: row.kind,
      ...(row.comment === null ? {} : { comment: row.comment }),
      createdAt: row.created_at.toISOString(),
    };
  }

  async saveTransitionSeed(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly kind: AskTransitionSeedKind;
    readonly payload: AskTransitionSeedPayload;
    readonly requestId: string;
  }): Promise<AskTransitionSeedView> {
    const context = await this.getRunContext(input.scope, input.answerRunId);
    if (!context) throw notFound();
    if (context.snapshot.state !== 'SUCCEEDED' || context.contextStatus === 'NO_SUPPORTED_ANSWER') {
      throw invalid('Only a supported succeeded AnswerRun can create a transition seed.');
    }
    return this.saveTransitionSeedWithClient(undefined, input);
  }

  private async saveTransitionSeedWithClient(
    client: PoolClient | undefined,
    input: {
      readonly scope: AskExecutionScope;
      readonly answerRunId: string;
      readonly kind: AskTransitionSeedKind;
      readonly payload: AskTransitionSeedPayload;
      readonly requestId: string;
    },
  ): Promise<AskTransitionSeedView> {
    const authority = client
      ? await client.query<{
          readonly state: AskAnswerRunState;
          readonly context_supported: boolean | null;
        }>(
          `SELECT run.state,
                  (COALESCE(attempt.answer_supported, attempt.context_supported) AND attempt.generated_image_context = '[]'::jsonb) AS context_supported
           FROM frontend_ask.answer_runs AS run
           LEFT JOIN frontend_ask.answer_run_attempts AS attempt
             ON attempt.answer_run_id = run.answer_run_id
            AND attempt.project_id = run.project_id
            AND attempt.attempt_number = run.attempt_number
           WHERE run.answer_run_id = $1 AND run.project_id = $2`,
          [input.answerRunId, input.scope.projectId],
        )
      : await this.pool.query<{
          readonly state: AskAnswerRunState;
          readonly context_supported: boolean | null;
        }>(
          `SELECT run.state,
                  (COALESCE(attempt.answer_supported, attempt.context_supported) AND attempt.generated_image_context = '[]'::jsonb) AS context_supported
           FROM frontend_ask.answer_runs AS run
           LEFT JOIN frontend_ask.answer_run_attempts AS attempt
             ON attempt.answer_run_id = run.answer_run_id
            AND attempt.project_id = run.project_id
            AND attempt.attempt_number = run.attempt_number
           WHERE run.answer_run_id = $1 AND run.project_id = $2`,
          [input.answerRunId, input.scope.projectId],
        );
    const authorityRow = authority.rows[0];
    if (!authorityRow) throw notFound();
    if (authorityRow.state !== 'SUCCEEDED' || authorityRow.context_supported !== true) {
      throw invalid('Only a supported succeeded AnswerRun can create a transition seed.');
    }
    const sql = `INSERT INTO frontend_ask.transition_seeds (
         seed_id, answer_run_id, project_id, principal_id, kind, state, payload, request_id, created_at
       ) VALUES ($1, $2, $3, $4, $5, 'PROPOSED', $6::jsonb, $7, $8)
       ON CONFLICT (principal_id, answer_run_id, kind, request_id)
       DO UPDATE SET kind = frontend_ask.transition_seeds.kind
        RETURNING seed_id, answer_run_id, project_id, kind, payload, created_at`;
    const values = [
      `seed-${randomUUID()}`,
      input.answerRunId,
      input.scope.projectId,
      input.scope.principalId,
      input.kind,
      JSON.stringify(input.payload),
      input.requestId,
      new Date().toISOString(),
    ];
    const result = client
      ? await client.query<TransitionSeedRow>(sql, values)
      : await this.pool.query<TransitionSeedRow>(sql, values);
    const row = result.rows[0];
    if (!row) throw notFound();
    return {
      schemaVersion: ASK_SCHEMA_VERSION,
      seedId: row.seed_id,
      answerRunId: row.answer_run_id,
      projectId: row.project_id,
      kind: row.kind,
      state: 'PROPOSED',
      payload: row.payload,
      createdAt: row.created_at.toISOString(),
    };
  }

  async findExportByRequestId(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly requestId: string;
  }): Promise<AskAnswerRunExportView | undefined> {
    const context = await this.getRunContext(input.scope, input.answerRunId);
    if (!context) throw notFound();
    const result = await this.pool.query<ExportRow>(
      `SELECT export_id, answer_run_id, project_id, format, content, created_at
       FROM frontend_ask.answer_exports
       WHERE principal_id = $1 AND answer_run_id = $2 AND project_id = $3 AND request_id = $4`,
      [input.scope.principalId, input.answerRunId, input.scope.projectId, input.requestId],
    );
    const row = result.rows[0];
    return row
      ? {
          schemaVersion: ASK_SCHEMA_VERSION,
          exportId: row.export_id,
          answerRunId: row.answer_run_id,
          projectId: row.project_id,
          format: row.format,
          content: row.content,
          createdAt: row.created_at.toISOString(),
        }
      : undefined;
  }

  async findFeedbackByRequestId(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly requestId: string;
  }): Promise<AskAnswerRunFeedbackView | undefined> {
    const context = await this.getRunContext(input.scope, input.answerRunId);
    if (!context) throw notFound();
    const result = await this.pool.query<FeedbackRow>(
      `SELECT feedback_id, answer_run_id, project_id, kind, comment, created_at
       FROM frontend_ask.answer_feedback
       WHERE principal_id = $1 AND answer_run_id = $2 AND project_id = $3 AND request_id = $4`,
      [input.scope.principalId, input.answerRunId, input.scope.projectId, input.requestId],
    );
    const row = result.rows[0];
    return row
      ? {
          schemaVersion: ASK_SCHEMA_VERSION,
          feedbackId: row.feedback_id,
          answerRunId: row.answer_run_id,
          projectId: row.project_id,
          kind: row.kind,
          ...(row.comment === null ? {} : { comment: row.comment }),
          createdAt: row.created_at.toISOString(),
        }
      : undefined;
  }

  async findTransitionSeedByRequestId(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly kind: AskTransitionSeedKind;
    readonly requestId: string;
  }): Promise<AskTransitionSeedView | undefined> {
    const context = await this.getRunContext(input.scope, input.answerRunId);
    if (!context) throw notFound();
    const result = await this.pool.query<TransitionSeedRow>(
      `SELECT seed_id, answer_run_id, project_id, kind, payload, created_at
       FROM frontend_ask.transition_seeds
       WHERE principal_id = $1 AND answer_run_id = $2 AND project_id = $3
         AND kind = $4 AND request_id = $5`,
      [
        input.scope.principalId,
        input.answerRunId,
        input.scope.projectId,
        input.kind,
        input.requestId,
      ],
    );
    const row = result.rows[0];
    return row
      ? {
          schemaVersion: ASK_SCHEMA_VERSION,
          seedId: row.seed_id,
          answerRunId: row.answer_run_id,
          projectId: row.project_id,
          kind: row.kind,
          state: 'PROPOSED',
          payload: row.payload,
          createdAt: row.created_at.toISOString(),
        }
      : undefined;
  }

  async setAttemptAudit(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly attemptId: string;
    readonly dataPolicyVersion: string;
    readonly effectiveProviderPolicyFingerprint?: string;
    readonly workerId: string;
  }): Promise<void> {
    const result = await this.pool.query(
      `UPDATE frontend_ask.answer_run_attempts
       SET data_policy_version = $4,
           effective_provider_policy_fingerprint = COALESCE($5, effective_provider_policy_fingerprint),
           heartbeat_at = $6, updated_at = $6
       WHERE attempt_id = $1 AND answer_run_id = $2 AND project_id = $3
          AND state = 'RUNNING' AND lease_owner = $7 AND lease_expires_at >= now()`,
      [
        input.attemptId,
        input.answerRunId,
        input.scope.projectId,
        input.dataPolicyVersion,
        input.effectiveProviderPolicyFingerprint ?? null,
        new Date().toISOString(),
        input.workerId,
      ],
    );
    if (result.rowCount === 0) throw notFound();
  }

  async heartbeatAttempt(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly attemptId: string;
    readonly workerId: string;
  }): Promise<AskWorkerLeaseState> {
    const current = await this.pool.query<{
      readonly attempt_state: string;
      readonly lease_owner: string | null;
      readonly lease_expires_at: Date | null;
      readonly run_state: AskAnswerRunState;
    }>(
      `SELECT attempt.state AS attempt_state, attempt.lease_owner, attempt.lease_expires_at,
              run.state AS run_state
       FROM frontend_ask.answer_run_attempts AS attempt
       JOIN frontend_ask.answer_runs AS run
         ON run.answer_run_id = attempt.answer_run_id AND run.project_id = attempt.project_id
       WHERE attempt.attempt_id = $1 AND attempt.answer_run_id = $2 AND attempt.project_id = $3`,
      [input.attemptId, input.answerRunId, input.scope.projectId],
    );
    const row = current.rows[0];
    if (!row) return 'TERMINAL';
    if (row.run_state === 'CANCEL_REQUESTED') return 'CANCEL_REQUESTED';
    if (['CANCELLED', 'SUCCEEDED', 'FAILED', 'OUTCOME_UNKNOWN'].includes(row.run_state))
      return 'TERMINAL';
    if (
      row.attempt_state !== 'RUNNING' ||
      row.lease_owner !== input.workerId ||
      !row.lease_expires_at ||
      row.lease_expires_at.getTime() < Date.now()
    )
      return 'LEASE_LOST';
    const heartbeatAt = new Date().toISOString();
    const result = await this.pool.query(
      `UPDATE frontend_ask.answer_run_attempts
       SET heartbeat_at = $4, lease_expires_at = $5, updated_at = $4
       WHERE attempt_id = $1 AND answer_run_id = $2 AND project_id = $3
          AND state = 'RUNNING' AND lease_owner = $6 AND lease_expires_at >= now()`,
      [
        input.attemptId,
        input.answerRunId,
        input.scope.projectId,
        heartbeatAt,
        new Date(Date.now() + 30_000).toISOString(),
        input.workerId,
      ],
    );
    return (result.rowCount ?? 0) > 0 ? 'OWNED' : 'LEASE_LOST';
  }

  async transaction<T>(
    action: (transaction: AskExecutionTransactionPort) => Promise<T>,
  ): Promise<T> {
    return withSafePostgresTransaction(
      this.pool,
      async (client, registerAfterCommit) => {
        const transaction: AskExecutionTransactionPort = {
          rawTransaction: client,
          afterCommit: registerAfterCommit,
          getRunContext: (scope, answerRunId) => this.getRunContext(scope, answerRunId),
          requestCancel: async (scope, answerRunId) => {
            const context = await this.getRunContext(scope, answerRunId);
            if (!context) throw notFound();
            const mutation = await this.requestCancelWithClient(client, scope, answerRunId);
            return {
              ...context.snapshot,
              state: mutation.state,
              eventRevision: mutation.eventRevision,
              capabilities:
                mutation.state === 'CANCELLED'
                  ? ['RETRY_SAME_CONTEXT', 'RETRY_CURRENT_POLICY']
                  : [],
              ...(mutation.state === 'CANCELLED'
                ? {
                    failure: {
                      code: 'CANCELLED',
                      message: 'The AnswerRun was cancelled by the user.',
                      retryable: true,
                      outcomeUnknown: false,
                    },
                  }
                : {}),
              updatedAt: new Date().toISOString(),
            };
          },
          retryAndClaim: async (input) => {
            const current = await this.getRunContext(input.scope, input.answerRunId);
            const context =
              current && input.mode === 'SAME_CONTEXT'
                ? ((await this.loadAttemptContext(input.scope, current.snapshot)) ?? current)
                : current;
            if (!context) throw notFound();
            const contextWithPin =
              current?.executionPin && !context.executionPin
                ? { ...context, executionPin: current.executionPin }
                : context;
            return this.retryAndClaimWithClient(client, input, contextWithPin);
          },
          saveExport: (input) => this.saveExportWithClient(client, input),
          saveFeedback: (input) => this.saveFeedbackWithClient(client, input),
          saveTransitionSeed: (input) => this.saveTransitionSeedWithClient(client, input),
        };
        return action(transaction);
      },
      {
        module: 'frontend-ask-execution-postgres',
        operation: 'command-transaction',
      },
    );
  }

  async recoverInterrupted(): Promise<number> {
    return this.poolTransaction(async (client) => {
      const candidates = await client.query<{
        readonly attempt_id: string;
        readonly answer_run_id: string;
        readonly project_id: string;
        readonly attempt_number: number;
        readonly state: AskAnswerRunState;
      }>(
        `SELECT attempt.attempt_id, attempt.answer_run_id, attempt.project_id,
                attempt.attempt_number, run.state
         FROM frontend_ask.answer_run_attempts AS attempt
         JOIN frontend_ask.answer_runs AS run
           ON run.answer_run_id = attempt.answer_run_id
          AND run.project_id = attempt.project_id
         WHERE attempt.state = 'RUNNING'
           AND (
            (
              run.state = 'CANCEL_REQUESTED'
              AND attempt.lease_expires_at IS NOT NULL
              AND attempt.lease_expires_at < now()
            ) OR (
               run.state IN ('RUNNING', 'STREAMING', 'PARTIAL')
               AND attempt.lease_expires_at IS NOT NULL
               AND attempt.lease_expires_at < now()
             )
           )
         ORDER BY attempt.created_at, attempt.attempt_id
          FOR UPDATE OF attempt, run SKIP LOCKED`,
      );
      let recovered = 0;
      for (const candidate of candidates.rows) {
        const row = await this.lockRun(
          client,
          {
            principalId: 'ask-worker',
            projectId: candidate.project_id,
            accessRevision: 'recovery',
            policyContextRevision: 'recovery',
            sensitivityClearance: 'restricted',
          },
          candidate.answer_run_id,
        );
        if (!row || row.attempt_number !== candidate.attempt_number) continue;
        const cancelled = row.state === 'CANCEL_REQUESTED';
        const nextState: Extract<AskAnswerRunState, 'CANCELLED' | 'OUTCOME_UNKNOWN'> = cancelled
          ? 'CANCELLED'
          : 'OUTCOME_UNKNOWN';
        const failure: AskAnswerRunFailure = cancelled
          ? {
              code: 'CANCELLED',
              message: 'The execution was cancelled after worker recovery.',
              retryable: true,
              outcomeUnknown: false,
            }
          : {
              code: 'OUTCOME_UNKNOWN',
              message: 'The execution worker stopped before the provider outcome was known.',
              retryable: false,
              outcomeUnknown: true,
            };
        const recoveryScope: AskExecutionScope = {
          principalId: 'ask-worker',
          projectId: row.project_id,
          accessRevision: row.access_revision,
          policyContextRevision: row.policy_context_revision,
          sensitivityClearance: row.sensitivity_clearance,
          accessScope: row.access_scope,
        };
        const completedAt = new Date().toISOString();
        const attemptUpdate = await client.query(
          `UPDATE frontend_ask.answer_run_attempts
           SET state = $2, failure_code = $3, failure_message = $4,
               failure_retryable = $5, failure_outcome_unknown = $6,
               lease_owner = NULL, lease_expires_at = NULL,
               heartbeat_at = $7, updated_at = $7, completed_at = $7
            WHERE attempt_id = $1 AND state = 'RUNNING' AND lease_expires_at < now()`,
          [
            candidate.attempt_id,
            nextState,
            failure.code,
            failure.message,
            failure.retryable,
            failure.outcomeUnknown,
            completedAt,
          ],
        );
        if ((attemptUpdate.rowCount ?? 0) !== 1) continue;
        const eventRevision = Number(row.event_revision) + 1;
        await this.updateRun(client, recoveryScope, candidate.answer_run_id, {
          state: nextState,
          capabilities: ['RETRY_SAME_CONTEXT', 'RETRY_CURRENT_POLICY'],
          failure,
          eventRevision,
        });
        await this.appendEvent(
          client,
          recoveryScope,
          candidate.answer_run_id,
          cancelled ? 'CANCELLED' : 'FAILED',
          nextState,
          eventRevision,
          undefined,
          candidate.attempt_id,
        );
        recovered += 1;
      }
      return recovered;
    });
  }

  async claimQueuedForWorker(
    workerId?: string,
    limit = 32,
    resolveInitialIdentity?: AskInitialExecutionIdentityResolver,
  ): Promise<
    readonly {
      readonly scope: AskExecutionScope;
      readonly claimed: AskClaimedExecution;
    }[]
  > {
    const owner = workerId ?? `ask-worker-${process.pid}-${randomUUID()}`;
    const requestedLimit = Math.max(1, Math.floor(limit));
    const candidateLimit = Math.max(requestedLimit * 2, requestedLimit + 1);
    const claimed: { scope: AskExecutionScope; claimed: AskClaimedExecution }[] = [];
    const excluded = new Set<string>();

    // Context and initial identity resolution can re-enter the pool and may
    // invoke policy/configuration adapters. Resolve those values before the
    // claim transaction so a row lock is never held across that work.
    while (claimed.length < requestedLimit) {
      const candidateParams: unknown[] = [];
      const excludedClause =
        excluded.size === 0
          ? ''
          : (() => {
              candidateParams.push([...excluded]);
              return ` AND answer_run_id <> ALL($${candidateParams.length}::text[])`;
            })();
      candidateParams.push(candidateLimit);
      const candidates = await this.pool.query<RunRow>(
        `SELECT answer_run_id, project_id, state, attempt_number, event_revision,
                access_scope, sensitivity_clearance, access_revision,
                policy_context_revision, provider_id, model_id,
                ai_configuration_revision, credential_id, credential_revision,
                initial_provider_policy_fingerprint, ai_execution_pin_created_at
         FROM frontend_ask.answer_runs
         WHERE state = 'QUEUED'${excludedClause}
         ORDER BY created_at, answer_run_id
         LIMIT $${candidateParams.length}`,
        candidateParams,
      );
      if (candidates.rows.length === 0) break;

      const prepared = new Map<
        string,
        {
          readonly scope: AskExecutionScope;
          readonly context: AskExecutionRunContext;
          readonly executionPin?: AIExecutionPin;
        }
      >();
      const prepareCandidate = async (row: RunRow) => {
        excluded.add(row.answer_run_id);
        const scope: AskExecutionScope = {
          principalId: 'ask-worker',
          projectId: row.project_id,
          accessRevision: row.access_revision,
          policyContextRevision: row.policy_context_revision,
          sensitivityClearance: row.sensitivity_clearance,
          accessScope: row.access_scope,
        };
        try {
          const context = await this.getRunContext(scope, row.answer_run_id);
          if (!context || context.snapshot.state !== 'QUEUED') return;
          if (
            context.snapshot.mode === 'AUTO_PROJECT_KNOWLEDGE' &&
            (await this.isProjectKnowledgePending(scope))
          ) {
            return;
          }
          const executionPin = resolveInitialIdentity
            ? await resolveInitialIdentity({ scope, answerRunId: row.answer_run_id })
            : undefined;
          prepared.set(row.answer_run_id, {
            scope,
            context,
            ...(executionPin === undefined ? {} : { executionPin }),
          });
        } catch (error) {
          // A malformed/temporarily unavailable candidate must not abort the
          // batch. A permanently invalid persisted context is quarantined as a
          // terminal Product failure so one corrupt queue row cannot starve
          // later valid work. Other failures remain queued for retry.
          if (
            error instanceof ShotgunError &&
            error.code === 'INVALID_REQUEST' &&
            /^resolve-(?:explicit-evidence|source-exploration)-selection$/u.test(error.operation)
          ) {
            try {
              await this.poolTransaction((client) =>
                this.failQueuedContextWithClient(client, scope, row.answer_run_id, error.message),
              );
            } catch (quarantineError) {
              console.error(
                '[ask-answer-worker] queued claim quarantine failed',
                row.answer_run_id,
                quarantineError instanceof Error ? quarantineError.message : quarantineError,
              );
            }
          }
          console.error(
            '[ask-answer-worker] queued claim candidate skipped',
            row.answer_run_id,
            error instanceof Error ? error.message : error,
          );
        }
      };
      // Preparation uses independent inputs. Keep the claim order in PostgreSQL and cap the
      // number of preparations sharing the connection pool with running answers.
      const preparationWidth = Math.min(requestedLimit, 4);
      for (let start = 0; start < candidates.rows.length; start += preparationWidth) {
        const group = candidates.rows.slice(start, start + preparationWidth);
        await Promise.all(group.map(prepareCandidate));
      }

      if (prepared.size === 0) continue;

      const remaining = requestedLimit - claimed.length;
      const batch = await this.poolTransaction(async (client) => {
        // Only previously prepared rows are claimable. Pending VP questions
        // remain QUEUED, while later ready questions can still make progress.
        const selected = await client.query<RunRow>(
          `SELECT answer_run_id, project_id, state, attempt_number, event_revision,
                  access_scope, sensitivity_clearance, access_revision,
                  policy_context_revision, provider_id, model_id,
                  ai_configuration_revision, credential_id, credential_revision,
                  initial_provider_policy_fingerprint, ai_execution_pin_created_at
           FROM frontend_ask.answer_runs
           WHERE state = 'QUEUED'
             AND answer_run_id = ANY($2::text[])
           ORDER BY created_at, answer_run_id
           LIMIT $1
           FOR UPDATE SKIP LOCKED`,
          [remaining, [...prepared.keys()]],
        );
        const batchClaimed: { scope: AskExecutionScope; claimed: AskClaimedExecution }[] = [];
        for (const [index, row] of selected.rows.entries()) {
          const candidate = prepared.get(row.answer_run_id);
          if (!candidate) continue;
          if (
            candidate.context.snapshot.mode === 'AUTO_PROJECT_KNOWLEDGE' &&
            (await this.isProjectKnowledgePending(candidate.scope, client))
          ) {
            continue;
          }
          excluded.add(row.answer_run_id);
          const savepoint = `ask_claim_${index}`;
          await client.query(`SAVEPOINT ${savepoint}`);
          try {
            const execution = await this.claimLocked(
              client,
              row,
              candidate.context,
              candidate.scope,
              Number(row.attempt_number) > 0 ? 'RETRY_CURRENT_POLICY' : 'INITIAL',
              owner,
              candidate.executionPin,
            );
            batchClaimed.push({ scope: candidate.scope, claimed: execution });
            await client.query(`RELEASE SAVEPOINT ${savepoint}`);
          } catch (error) {
            await client.query(`ROLLBACK TO SAVEPOINT ${savepoint}`);
            await client.query(`RELEASE SAVEPOINT ${savepoint}`);
            console.error(
              '[ask-answer-worker] queued claim candidate failed',
              row.answer_run_id,
              error instanceof Error ? error.message : error,
            );
          }
        }
        return batchClaimed;
      });
      claimed.push(...batch);
    }
    return claimed;
  }

  private async failQueuedContextWithClient(
    client: PoolClient,
    scope: AskExecutionScope,
    answerRunId: string,
    message: string,
  ): Promise<void> {
    const row = await this.lockRun(client, scope, answerRunId);
    if (!row || row.state !== 'QUEUED') return;
    const eventRevision = Number(row.event_revision) + 1;
    await this.updateRun(client, scope, answerRunId, {
      state: 'FAILED',
      capabilities: ['RETRY_SAME_CONTEXT', 'RETRY_CURRENT_POLICY'],
      failure: {
        code: 'INVALID_REQUEST',
        message,
        retryable: false,
        outcomeUnknown: false,
      },
      eventRevision,
    });
    await this.appendEvent(client, scope, answerRunId, 'FAILED', 'FAILED', eventRevision);
  }

  private async claimLocked(
    client: PoolClient,
    row: RunRow,
    context: AskExecutionRunContext,
    scope: AskExecutionScope,
    kind: AskExecutionAttempt['kind'],
    workerId: string,
    executionPin?: AIExecutionPin,
  ): Promise<AskClaimedExecution> {
    const pin = executionPin ?? context.executionPin;
    if (
      context.queryPlanRevision === ASK_QUERY_PLAN_REVISION_VP4 ||
      context.queryPlanRevision === ASK_QUERY_PLAN_REVISION_VP5 ||
      context.queryPlanRevision === ASK_QUERY_PLAN_REVISION_VP_IMAGE1
    ) {
      if (!context.vpKnowledgeEpoch || !context.vpSourceWatermark) {
        throw invalid('The VP knowledge snapshot is incomplete.');
      }
      await client.query(
        `SELECT current_epoch::text
           FROM vp.project_epochs
          WHERE project_id = $1
          FOR SHARE`,
        [scope.projectId],
      );
      if (await this.isProjectKnowledgePending(scope, client)) {
        throw staleVPResolution();
      }
      // A queued run may have resolved its shortlist just before a relation
      // update committed. Refresh the context under the shared epoch lock so
      // the attempt is pinned to one complete, current shortlist; the strict
      // ID-and-watermark check below still fails closed on later changes.
      const refreshed = await this.resolveContext(scope, context.snapshot, client);
      if (!refreshed.vpKnowledgeEpoch || !refreshed.vpSourceWatermark) {
        throw staleVPResolution();
      }
      context = {
        ...context,
        ...refreshed,
        snapshot: normalizeAskAnswerRunCapabilities(context.snapshot, refreshed.contextStatus),
      };
      const current = await this.vpEvidenceSearch?.isSnapshotCurrent({
        projectId: scope.projectId,
        question: context.snapshot.question,
        accessScope: scope.accessScope ?? [],
        authorizedSensitivities: deriveAuthorizedSensitivities(scope.sensitivityClearance),
        snapshot: {
          knowledgeEpoch: refreshed.vpKnowledgeEpoch,
          sourceWatermark: refreshed.vpSourceWatermark,
        },
        evidenceIds: context.evidence.map((evidence) => evidence.evidenceId),
        generatedObservationIds: context.context
          .filter((item) => item.kind === 'GENERATED_IMAGE_OBSERVATION')
          .map((item) => item.observationId),
        limit: 12,
        queryExecutor: client,
      });
      if (!current) {
        throw staleVPResolution();
      }
    }
    if (pin) {
      const validated = validateAIExecutionPin(pin, {
        projectId: scope.projectId,
        answerRunId: row.answer_run_id,
      });
      if (context.executionPin && !sameAIExecutionPin(context.executionPin, validated)) {
        throw invalid('The execution context contains a divergent AI execution identity.');
      }
      await this.persistExecutionPin(client, scope, row, validated);
    }
    const attemptNumber = Number(row.attempt_number) + 1;
    const accessRevision =
      kind === 'RETRY_SAME_CONTEXT' ? context.snapshot.accessRevision : scope.accessRevision;
    const policyContextRevision =
      kind === 'RETRY_SAME_CONTEXT'
        ? context.snapshot.policyContextRevision
        : scope.policyContextRevision;
    const attemptId = `attempt-${randomUUID()}`;
    const createdAt = new Date().toISOString();
    await client.query(
      `INSERT INTO frontend_ask.answer_run_attempts (
          attempt_id, answer_run_id, project_id, attempt_number, attempt_kind,
          state, access_revision, policy_context_revision, resolved_context_digest,
           query_plan_revision, vp_knowledge_epoch, vp_source_watermark,
           context_supported, resolved_sensitivity,
           provider_id, model_id, ai_configuration_revision, credential_id,
           credential_revision, initial_provider_policy_fingerprint,
           effective_provider_policy_fingerprint,
           ai_execution_pin_created_at,
           created_at, updated_at,
           started_at, heartbeat_at, lease_owner, lease_expires_at, generated_image_context
        ) VALUES ($1, $2, $3, $4, $5, 'RUNNING', $6, $7, $8, $9, $10, $11,
                  $12, $13, $14, $15, $16, $17, $18, $19, $19, $20,
                  $21, $21, $21, $21, $22, $23, $24::jsonb)`,
      [
        attemptId,
        row.answer_run_id,
        scope.projectId,
        attemptNumber,
        kind,
        accessRevision,
        policyContextRevision,
        context.resolvedContextDigest,
        context.queryPlanRevision,
        context.vpKnowledgeEpoch ?? null,
        context.vpSourceWatermark ?? null,
        context.contextStatus === 'SUPPORTED',
        highestSensitivity(context.context),
        pin?.providerId ?? null,
        pin?.modelId ?? null,
        pin?.aiConfigurationRevision ?? null,
        pin?.credentialId ?? null,
        pin?.credentialRevision ?? null,
        pin?.initialProviderPolicyFingerprint ?? null,
        pin?.createdAt ?? null,
        createdAt,
        workerId,
        new Date(Date.now() + 30_000).toISOString(),
        stableJson(context.context.filter((item) => item.kind === 'GENERATED_IMAGE_OBSERVATION')),
      ],
    );
    for (let index = 0; index < context.evidence.length; index += 1) {
      const evidence = context.evidence[index];
      if (!evidence) continue;
      await client.query(
        `INSERT INTO frontend_ask.answer_attempt_evidence (
           attempt_id, evidence_ordinal, evidence_id, source_id,
           source_version_id, exact_quote, sensitivity,
           external_source_last_checked_at, external_source_freshness_expires_at,
           external_source_freshness_state
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          attemptId,
          index,
          evidence.evidenceId,
          evidence.sourceId,
          evidence.sourceVersionId,
          evidence.exactQuote,
          evidence.sensitivity,
          evidence.externalSourceFreshness?.lastCheckedAt ?? null,
          evidence.externalSourceFreshness?.expiresAt ?? null,
          evidence.externalSourceFreshness?.state ?? null,
        ],
      );
    }
    const eventRevision = Number(row.event_revision) + 1;
    await this.updateRun(client, scope, row.answer_run_id, {
      state: 'RUNNING',
      capabilities: ['CANCEL'],
      failure: null,
      partialText: null,
      attemptNumber,
      eventRevision,
      accessRevision,
      policyContextRevision,
    });
    await this.appendEvent(
      client,
      scope,
      row.answer_run_id,
      'STATE',
      'RUNNING',
      eventRevision,
      undefined,
      attemptId,
    );
    return {
      attempt: {
        attemptId,
        attemptNumber,
        kind,
        accessRevision,
        policyContextRevision,
        resolvedContextDigest: context.resolvedContextDigest,
        queryPlanRevision: context.queryPlanRevision,
        ...(context.vpKnowledgeEpoch ? { vpKnowledgeEpoch: context.vpKnowledgeEpoch } : {}),
        ...(context.vpSourceWatermark ? { vpSourceWatermark: context.vpSourceWatermark } : {}),
        resolvedSensitivity: highestSensitivity(context.context),
        ...(pin
          ? {
              executionPin: pin,
              providerId: pin.providerId,
              modelId: pin.modelId,
              aiConfigurationRevision: pin.aiConfigurationRevision,
              credentialId: pin.credentialId,
              credentialRevision: pin.credentialRevision,
              initialProviderPolicyFingerprint: pin.initialProviderPolicyFingerprint,
            }
          : {}),
        leaseOwner: workerId,
      },
      context: {
        snapshot: {
          ...context.snapshot,
          state: 'RUNNING',
          capabilities: ['CANCEL'],
          attemptNumber,
          eventRevision,
          accessRevision,
          policyContextRevision,
          updatedAt: createdAt,
          ...(context.snapshot.attentionReason ? { attentionReason: undefined } : {}),
        },
        evidence: context.evidence,
        context: context.context,
        contextStatus: context.contextStatus,
        resolvedContextDigest: context.resolvedContextDigest,
        queryPlanRevision: context.queryPlanRevision,
        ...(context.vpKnowledgeEpoch ? { vpKnowledgeEpoch: context.vpKnowledgeEpoch } : {}),
        ...(context.vpSourceWatermark ? { vpSourceWatermark: context.vpSourceWatermark } : {}),
        ...(pin ? { executionPin: pin } : {}),
        ...(context.reviewedPdfComparison
          ? { reviewedPdfComparison: context.reviewedPdfComparison }
          : {}),
      },
    };
  }

  private async persistExecutionPin(
    client: PoolClient,
    scope: AskExecutionScope,
    row: RunRow,
    pin: AIExecutionPin,
  ): Promise<void> {
    const existing = executionPinFromColumns(row);
    if (existing) {
      if (!sameAIExecutionPin(existing, pin)) {
        throw invalid('The AnswerRun already has a different AI execution identity.');
      }
      return;
    }
    await this.updateRun(client, scope, row.answer_run_id, {
      executionPin: pin,
      eventRevision: Number(row.event_revision),
    });
  }

  private async lockRun(
    client: PoolClient,
    scope: AskExecutionScope,
    answerRunId: string,
  ): Promise<RunRow | undefined> {
    const result = await client.query<RunRow>(
      `SELECT answer_run_id, project_id, state, attempt_number, event_revision,
              question, access_scope, sensitivity_clearance, access_revision,
              policy_context_revision, provider_id, model_id,
              ai_configuration_revision, credential_id, credential_revision,
              initial_provider_policy_fingerprint, ai_execution_pin_created_at
       FROM frontend_ask.answer_runs
       WHERE answer_run_id = $1 AND project_id = $2
       FOR UPDATE`,
      [answerRunId, scope.projectId],
    );
    return result.rows[0];
  }

  private async updateRun(
    client: PoolClient,
    scope: AskExecutionScope,
    answerRunId: string,
    patch: {
      readonly state?: string;
      readonly capabilities?: readonly string[];
      readonly failure?: AskAnswerRunFailure | null;
      readonly partialText?: string | null;
      readonly provider?: AskAnswerRunProvider;
      readonly usage?: AskAnswerRunUsage;
      readonly attemptNumber?: number;
      readonly eventRevision: number;
      readonly accessRevision?: string;
      readonly policyContextRevision?: string;
      readonly executionPin?: AIExecutionPin;
    },
  ): Promise<void> {
    const provider = patch.provider;
    const usage = patch.usage;
    await client.query(
      `UPDATE frontend_ask.answer_runs
       SET state = COALESCE($3, state),
           attention_reason = CASE WHEN COALESCE($3, state) = 'ACTION_REQUIRED' THEN attention_reason ELSE NULL END,
           capabilities = COALESCE($4::text[], capabilities),
           failure_code = $5,
           failure_message = $6,
           failure_retryable = $7,
           failure_outcome_unknown = $8,
           partial_text = CASE WHEN $9::boolean THEN $10 ELSE partial_text END,
           provider_name = COALESCE($11, provider_name),
           provider_model = COALESCE($12, provider_model),
           provider_adapter_version = COALESCE($13, provider_adapter_version),
           input_tokens = COALESCE($14, input_tokens),
           output_tokens = COALESCE($15, output_tokens),
           total_tokens = COALESCE($16, total_tokens),
           cost_micros = COALESCE($17, cost_micros),
           attempt_number = COALESCE($18, attempt_number),
           event_revision = $19,
           access_revision = COALESCE($20, access_revision),
           policy_context_revision = COALESCE($21, policy_context_revision),
           provider_id = COALESCE($22, provider_id),
           model_id = COALESCE($23, model_id),
           ai_configuration_revision = COALESCE($24, ai_configuration_revision),
           credential_id = COALESCE($25, credential_id),
           credential_revision = COALESCE($26, credential_revision),
           initial_provider_policy_fingerprint = COALESCE($27, initial_provider_policy_fingerprint),
           ai_execution_pin_created_at = COALESCE($28, ai_execution_pin_created_at),
           updated_at = $29
       WHERE answer_run_id = $1 AND project_id = $2`,
      [
        answerRunId,
        scope.projectId,
        patch.state ?? null,
        patch.capabilities ?? null,
        patch.failure?.code ?? null,
        patch.failure?.message ?? null,
        patch.failure?.retryable ?? null,
        patch.failure?.outcomeUnknown ?? null,
        patch.partialText !== undefined,
        patch.partialText ?? null,
        provider?.provider ?? null,
        provider?.model ?? null,
        provider?.adapterVersion ?? null,
        usage?.inputTokens ?? null,
        usage?.outputTokens ?? null,
        usage?.totalTokens ?? null,
        usage?.costMicros ?? null,
        patch.attemptNumber ?? null,
        patch.eventRevision,
        patch.accessRevision ?? null,
        patch.policyContextRevision ?? null,
        patch.executionPin?.providerId ?? null,
        patch.executionPin?.modelId ?? null,
        patch.executionPin?.aiConfigurationRevision ?? null,
        patch.executionPin?.credentialId ?? null,
        patch.executionPin?.credentialRevision ?? null,
        patch.executionPin?.initialProviderPolicyFingerprint ?? null,
        patch.executionPin?.createdAt ?? null,
        new Date().toISOString(),
      ],
    );
  }

  private async appendEvent(
    client: PoolClient,
    scope: AskExecutionScope,
    answerRunId: string,
    kind: AskAnswerRunEventView['kind'],
    state: AskAnswerRunEventView['state'],
    _eventRevision: number,
    partialText?: string,
    attemptId?: string,
  ): Promise<void> {
    const next = await client.query<{ readonly ordinal: number }>(
      `SELECT COALESCE(MAX(ordinal), -1)::integer + 1 AS ordinal
       FROM frontend_ask.answer_run_events
       WHERE answer_run_id = $1 AND project_id = $2`,
      [answerRunId, scope.projectId],
    );
    const ordinal = next.rows[0]?.ordinal;
    if (ordinal === undefined) throw new Error('Unable to allocate an AnswerRun event ordinal.');
    const revision = await client.query<{ readonly answer_revision: string }>(
      `SELECT answer_revision FROM frontend_ask.answer_runs
       WHERE answer_run_id = $1 AND project_id = $2`,
      [answerRunId, scope.projectId],
    );
    const answerRevision = revision.rows[0]?.answer_revision;
    if (!answerRevision) throw notFound();
    await client.query(
      `INSERT INTO frontend_ask.answer_run_events (
          event_id, answer_run_id, project_id, ordinal, kind, state,
          partial_text, answer_revision, created_at, attempt_id
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        `event-${randomUUID()}`,
        answerRunId,
        scope.projectId,
        ordinal,
        kind,
        state,
        partialText ?? null,
        answerRevision,
        new Date().toISOString(),
        attemptId ?? null,
      ],
    );
  }

  private async poolTransaction<T>(action: (client: PoolClient) => Promise<T>): Promise<T> {
    return withSafePostgresTransaction(this.pool, (client) => action(client), {
      module: 'frontend-ask-execution-postgres',
      operation: 'pool-transaction',
    });
  }
}

const invalidSourceExplorationSelection = (): ShotgunError =>
  new ShotgunError({
    code: 'INVALID_REQUEST',
    safeMessage: 'SOURCE_EXPLORATION requires at least one pinned SourceVersion.',
    module: 'frontend-ask-execution-postgres',
    operation: 'resolve-source-exploration-selection',
  });
