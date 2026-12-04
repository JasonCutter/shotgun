import {
  startApplicationSurferMeaning,
  type SurferMeaningApplicationOptions,
} from './surfer-meaning-runtime.js';
import { createSurferApplicationRuntime } from './surfer-runtime.js';
import { loadSurferMeaningLaunch } from './surfer-meaning-launch.js';
import { loadSurferInspectionLaunch } from './surfer-inspection-launch.js';
import { decodeSurferSourceRequest } from '../../../packages/contracts/src/surfer-source.js';
import { createSurferEngineHost } from './surfer-engine-host.js';
import { PostgresSurferAskMemory } from '../../../adapters/surfer-ask-memory-postgres/src/index.js';
import { prepareIndexedFarPdfPolicy } from '../../../adapters/surfer-ask-memory-postgres/src/section-policy.js';
import {
  createSurferAccountRuntime,
  type SurferAccountApplicationOptions,
} from './surfer-account-runtime.js';
import {
  startApplicationSurferIntake,
  startSurferIntakeScheduler,
  type SurferIntakeApplicationOptions,
  type SurferIntakeScheduleOptions,
} from './surfer-intake-scheduler.js';
import type { SurferPolicyRuleEvaluator } from '../../../packages/contracts/src/surfer-policy-rule-work.js';
import type { SurferBoundedActivationRegistration } from '../../../adapters/surfer-document-memory/src/bounded-rule-activation.js';
import type { SurferInspectionActivationOptions } from './surfer-inspection-activation.js';
import { CredentialBackedAIProviderAdapter } from '../../../adapters/ai-provider-router/src/index.js';
import { PostgresGlobalRelationBudget } from '../../../adapters/vp-global-provider-budget-postgres/src/index.js';
import {
  globalRelationBudgetFromEnvironment,
  relationCredentialFingerprint,
} from '../../../adapters/vp-global-provider-budget-postgres/src/config.js';
import {
  ExecutionBoundVPRelationDispatcher,
  executionBoundRelationLedger,
  executionBoundRelationResolver,
} from '../../../adapters/vp-global-provider-budget-postgres/src/execution-boundary.js';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

import 'dotenv/config';

import type { FastifyInstance } from 'fastify';

import { FakeDraftActionConnector } from '../../../adapters/action-connector-fake/src/index.js';
import { LocalAssetStorage } from '../../../adapters/asset-storage-local/src/index.js';
import { FakeAIProviderAdapter } from '../../../adapters/ai-provider-fake/src/index.js';
import { GeminiAIProviderAdapter } from '../../../adapters/ai-provider-gemini/src/index.js';
import { GeminiConnectivityAdapter } from '../../../adapters/ai-provider-gemini/src/connectivity.js';
import { OpenAIConnectivityAdapter } from '../../../adapters/ai-provider-openai/src/index.js';
import { OpenAIEmbeddingConnectivityAdapter } from '../../../adapters/ai-provider-openai/src/embedding.js';
import { DeepSeekConnectivityAdapter } from '../../../adapters/ai-provider-deepseek/src/index.js';
import { PostgresCredentialVaultRepository } from '../../../adapters/credential-vault-postgres/src/index.js';
import { PostgresProjectAIConfigurationRepository } from '../../../adapters/ai-configuration-postgres/src/index.js';
import { PostgresStandingAIProcessingPolicyRepository } from '../../../adapters/project-standing-ai-policy-postgres/src/index.js';
import { createSourceRefreshRuntime, startSourceRefreshWorker } from './source-refresh-runtime.js';
import { startVPFrontierDiscovery } from './vp-frontier-discovery.js';
import { PostgresProviderExternalTransferApprovalRepository } from '../../../adapters/provider-privacy-deployment-postgres/src/index.js';
import { StructuredAskAnswerProviderAdapter } from '../../../adapters/ai-provider-ask/src/index.js';
import { PostgresFrontendCommandGateway } from '../../../adapters/frontend-command-gateway-postgres/src/index.js';
import { PostgresExternalActionStore } from '../../../adapters/frontend-external-action-postgres/src/index.js';
import { PostgresFrontendKnowledgeDraftRepository } from '../../../adapters/frontend-knowledge-draft-postgres/src/index.js';
import { PostgresFrontendKnowledgeDraftTargetResolver } from '../../../adapters/frontend-knowledge-draft-api-postgres/src/index.js';
import {
  PostgresAskConversationRepository,
  PostgresAskSourceSelectionValidator,
  PostgresAskWorkspaceProjection,
} from '../../../adapters/frontend-ask-write-postgres/src/index.js';
import { PostgresAskAnswerExecutionRepository } from '../../../adapters/frontend-ask-execution-postgres/src/index.js';
import { OriginalAssetAskSourceVersionContextReader } from '../../../adapters/frontend-ask-source-context-original-asset/src/index.js';
import { PostgresAskProviderPolicyAuthorityReader } from '../../../adapters/frontend-ask-provider-policy-postgres/src/index.js';
import {
  InMemoryBackgroundSummaryProjection,
  InMemoryGlobalShellProjection,
  InMemoryNotificationSummaryProjection,
  InMemoryRouteGuardProjection,
} from '../../../adapters/frontend-product-read-in-memory/src/index.js';
import {
  PostgresKnowledgeWorkspaceProjection,
  PostgresSourceLibraryGlobalSearch,
  type KnowledgeWorkspaceQueryExecutor,
} from '../../../adapters/frontend-product-read-postgres/src/index.js';
import { SealedSourcesStagingService } from '../../../adapters/frontend-sources-staging-sealed/src/index.js';
import { PostgresSourcesProductService } from '../../../adapters/frontend-sources-write-postgres/src/product-service.js';
import { PostgresVPImageObservationLedger } from '../../../adapters/vp-knowledge-postgres/src/image-observations.js';
import { PostgresImageObservationExecutionRepository } from '../../../adapters/image-observation-execution-postgres/src/index.js';
import { createImageObservationRuntime } from './image-observation-runtime.js';
import {
  createIsolatedFakeImageExecutionResolver,
  createIsolatedLiveImageExecutionResolver,
} from './image-fake-execution-resolver.js';
import type { IsolatedImageLiveAcceptance } from '../../../modules/image-observation-execution/src/index.js';
import { deriveAuthorizedSensitivities } from '../../../packages/contracts/src/index.js';
import type { DeepSeekConnectivityAdapterOptions } from '../../../adapters/ai-provider-deepseek/src/index.js';
import { PostgresVPRelationJobs } from '../../../adapters/vp-knowledge-postgres/src/relation-jobs.js';
import { PostgresIsolatedNegativeKnowledgeJobs } from '../../../adapters/vp-knowledge-postgres/src/negative-knowledge-isolated.js';
import { DurableIsolatedExplicitNegativeRouter } from '../../../adapters/vp-decision-general-ai/src/explicit-negative-durable-isolated.js';
import { isProductExplicitNegativeRevision } from '../../../modules/vp-decision/src/explicit-negative-isolated.js';
import { IsolatedFakeExplicitNegativeProvider } from './isolated-negative-fake-provider.js';
import type { AIExecutionIdentity } from '../../../packages/contracts/src/ai-candidate-validation.js';
import { startVPCandidatePolicyRefreshWorker } from './vp-candidate-policy-refresh.js';
import { GeneralAIVPDecisionAdapter } from '../../../adapters/vp-decision-general-ai/src/index.js';
import { PostgresStagingAssetLeaseRepository } from '../../../adapters/frontend-sources-staging-postgres/src/index.js';
import { PostgresSourcesActivityRead } from '../../../adapters/frontend-sources-write-postgres/src/activity-read.js';
import { VPRelationJobWorker } from '../../../modules/vp-knowledge-ledger/src/index.js';
import { VPRelationDecisionRouter } from '../../../modules/vp-decision/src/index.js';
import { PostgresAskActivityRead } from '../../../adapters/frontend-ask-execution-postgres/src/activity-read.js';
import { createPostgresActivityReadModelStore } from '../../../adapters/frontend-activity-postgres/src/index.js';
import {
  createPostgresHistoryReadModelStore,
  PostgresPayloadStateStore,
} from '../../../adapters/frontend-history-postgres/src/index.js';
import {
  PostgresDiscoveryReviewResourceRepository,
  PostgresDiscoveryAuthoringBridge,
  PostgresFrontendReviewRepository,
} from '../../../adapters/frontend-review-postgres/src/index.js';
import {
  createPostgresReviewDiscoveryCandidateReader,
  createPostgresReviewDraftSourceReader,
} from '../../../adapters/frontend-review-postgres/src/index.js';
import { LucasAugmentedPlainTextAdapter } from '../../../adapters/plain-text-lucas-augmented/src/index.js';
import { PythonDocumentFormatAdapter } from '../../../adapters/document-format-python/src/index.js';
import {
  createPostgresPool,
  PostgresIntakeRepository,
  PostgresOriginalAssetRepository,
  PostgresPolicyHistoryReadAdapter,
  PostgresProjectAdministrationRepository,
  PostgresProjectBootstrapUnitOfWork,
  PostgresProjectTombstoneStore,
  PostgresSettingsRepository,
} from '../../../adapters/postgres/src/index.js';
import {
  PostgresActionCandidateRepository,
  PostgresActionExecutionRepository,
} from '../../../adapters/postgres-stage11/src/index.js';
import { PostgresCompiledTruthRepository } from '../../../adapters/postgres-stage10/src/index.js';
import {
  PostgresEvidenceRepository,
  PostgresTransformationRepository,
} from '../../../adapters/postgres-stage3/src/index.js';
import {
  PostgresAIProviderCallRepository,
  PostgresCandidateRepository,
  PostgresValidationRepository,
} from '../../../adapters/postgres-stage4/src/index.js';
import {
  PostgresChangeSetReviewRepository,
  PostgresChangeSetReviewV2Repository,
  PostgresComparisonRepository,
  PostgresComparisonV2Repository,
} from '../../../adapters/postgres-stage5/src/index.js';
import { PostgresCanonicalKnowledgeRepository } from '../../../adapters/postgres-stage6/src/index.js';
import { PostgresSearchProjectionRepository } from '../../../adapters/postgres-stage7/src/index.js';
import {
  PostgresKnowledgeModelRepository,
  PostgresTypedPropositionConflictAssertionRepository,
  PostgresTypedPropositionConflictRuleRepository,
} from '../../../adapters/postgres-stage9/src/index.js';
import { PostgresSemanticCorpusSourceSnapshotReader } from '../../../adapters/semantic-corpus-postgres/src/index.js';
import {
  PostgresSemanticActiveGenerationReader,
  PostgresSemanticIndexRepository,
} from '../../../adapters/semantic-index-postgres/src/index.js';
import { PostgresSemanticEmbeddingProfileRepository } from '../../../adapters/semantic-embedding-postgres/src/index.js';
import { PostgresDiscoveryRuntimeRepository } from '../../../adapters/discovery-runtime-postgres/src/index.js';
import { PostgresConnectorRuntimeState } from '../../../adapters/connector-runtime-postgres/src/index.js';
import { Client } from 'pg';
import {
  acquireMaintenanceLock,
  releaseMaintenanceLock,
} from '../../../adapters/postgres-maintenance-lock/src/index.js';
import {
  PostgresDiscoveryApprovedResourceRevisionResolver,
  PostgresDiscoveryReentryFreshnessAuthority,
  PostgresDiscoveryReentryRepository,
} from '../../../adapters/discovery-reentry-postgres/src/index.js';
import { PostgresDiscoveryFindingRepository } from '../../../adapters/discovery-finding-postgres/src/index.js';
import { PostgresDiscoveryFeedbackRepository } from '../../../adapters/discovery-feedback-postgres/src/index.js';
import { PostgresDiscoveryModelProfileRepository } from '../../../adapters/discovery-model-profile-postgres/src/index.js';
import { PostgresDiscoveryScheduleRepository } from '../../../adapters/discovery-trigger-coordinator/src/index.js';
import { PostgresAuthRepository } from '../../../adapters/postgres-auth/src/index.js';
import { PostgresKnowledgeResetPersistence } from '../../../adapters/source-knowledge-reset-postgres/src/index.js';
import { PostgresKnowledgeResetImpactInspector } from '../../../adapters/source-knowledge-reset-postgres/src/impact-inspector.js';
import {
  createKnowledgeResetCoordinator,
  type KnowledgeResetRequestRepositoryPort,
} from '../../../modules/source-knowledge-reset/src/index.js';
import { hasSensitivityClearance } from '../../../packages/authentication/src/index.js';
import {
  ShotgunError,
  GENERATIVE_AI_MODEL_ID,
  type DiscoveryFindingEnvelopeV1,
} from '../../../packages/contracts/src/index.js';
import type { KnowledgeModelRepositoryPort } from '../../../modules/knowledge-model/src/index.js';
import { PersistentDiscoveryWorker } from '../../../modules/discovery-runtime/src/index.js';
import { StandingAIProcessingPolicyService } from '../../../packages/policy/src/index.js';
import {
  KnowledgeModelTypedPropositionConflictAuthorityReader,
  TypedPropositionConflictEvaluatorV1,
  type TypedPropositionConflictAssertionRepositoryPort,
  type TypedPropositionConflictRuleRepositoryPort,
} from '../../../modules/knowledge-model/src/typed-proposition-conflict.js';
import { DiscoveryFindingLifecycleService } from '../../../modules/discovery-finding-lifecycle/src/index.js';
import {
  DiscoveryReentryConsumer,
  DiscoveryEpistemicReentryConsumer,
  DiscoveryReentryFreshnessEvaluator,
  DiscoveryReviewMaterializer,
  PersistentDiscoveryReentryWorker,
} from '../../../modules/discovery-reentry/src/index.js';
import {
  DiscoveryModelProfileService,
  createDiscoveryAIGenerationService,
} from '../../../modules/discovery-ai-generation/src/index.js';
import {
  DiscoveryBudgetControllerV1,
  rankAcceptedDiscoveryCandidatesV1,
} from '../../../modules/discovery-quality-gate/src/index.js';
import {
  createProductDiscoveryExecution,
  observeDiscoveryReconciliation,
} from '../../../adapters/discovery-runtime-product/src/index.js';
import type { DiscoveryCompetingResourcePortV1 } from '../../../modules/discovery-finding-fingerprint/src/index.js';
import {
  createProductionStage3Pipeline,
  SourcesStage3RecoveryDispatcher,
  SourcesStage4ContinuationDispatcher,
} from '../../../adapters/sources-stage3-pipeline/src/index.js';
import {
  PostgresSourcesStage3AtomicPersistence,
  PostgresSourcesStage3ProgressRepository,
  PostgresSourcesStage4ContinuationStore,
} from '../../../adapters/postgres-stage3/src/runtime-data-integrity.js';
import type {
  SourcesStage3EvidenceIndexedInput,
  SourcesStage4ContinuationPort,
} from '../../../modules/frontend-sources-write/src/index.js';
import { JsDiffAdapter } from '../../../adapters/text-diff-jsdiff/src/index.js';
import {
  NodeUrlHopTransport,
  NodeUrlResolver,
} from '../../../adapters/url-acquisition-node/src/index.js';
import { AskCommandCoordinator } from '../../../modules/frontend-ask-write/src/index.js';
import { AskAnswerExecutionService } from '../../../modules/frontend-ask-execution/src/index.js';
import { AskProviderPolicyResolver } from '../../../modules/frontend-ask-provider-policy/src/index.js';
import { parseProviderDeploymentCeiling } from '../../../modules/provider-privacy-policy/src/index.js';
import { ProviderExternalTransferApprovalService } from '../../../modules/provider-privacy-policy/src/index.js';
import {
  AISettingsBackendService,
  StaticAIProviderConnectivityRegistry,
} from '../../../modules/ai-settings-backend/src/index.js';
import type { AIProviderExecutionResolverPort } from '../../../modules/ai-provider/src/index.js';
import {
  EnvironmentCredentialMasterKeyAuthority,
  CredentialVaultService,
} from '../../../modules/credential-vault/src/index.js';
import {
  ProjectAIConfigurationService,
  initialProviderRegistry,
} from '../../../modules/ai-configuration/src/index.js';
import {
  DiscoveryAIExecutionResolver,
  EffectiveAIConfigurationResolver,
  UnavailableAIProviderAdapter,
} from '../../../adapters/ai-runtime-resolution/src/index.js';
import { AIProviderRouter } from '../../../adapters/ai-provider-router/src/index.js';
import { SemanticEmbeddingAuthorityResolver } from '../../../adapters/semantic-embedding-resolution/src/index.js';
import {
  SemanticEmbeddingProfileService,
  initialSemanticEmbeddingRegistry,
} from '../../../modules/semantic-embedding/src/index.js';
import { SemanticEmbeddingRouter } from '../../../adapters/semantic-embedding-resolution/src/router.js';
import {
  SemanticGenerationBuilder,
  SemanticProjectionRefreshService,
} from '../../../modules/semantic-generation/src/index.js';
import {
  DeterministicSemanticQueryClassificationPolicy,
  HybridRetrievalCoordinator,
  LexicalRetriever,
  ProductKnowledgeResourceResolver,
  SemanticRetriever,
} from '../../../modules/hybrid-retrieval/src/index.js';
import { FrontendProductReadCoordinator } from '../../../modules/frontend-product-read/src/index.js';
import {
  createEncryptedDiscoveryProductCursorCodec,
  discoverySemanticFamilyKeyV1,
  FrontendDiscoveryProductReadCoordinator,
} from '../../../modules/frontend-discovery-product/src/index.js';
import { createPostgresFrontendDiscoveryProductReadSource } from '../../../adapters/frontend-discovery-product-postgres/src/index.js';
import {
  PostgresCompiledTruthGraphReadAdapter,
  PostgresFrontendKnowledgeGraphStores,
} from '../../../adapters/frontend-knowledge-graph-postgres/src/index.js';
import {
  createGraphDiscoveryOverlayPort,
  createGraphReadDomain,
} from '../../../modules/frontend-knowledge-graph/src/index.js';
import { SecureUrlAcquisitionCoordinator } from '../../../modules/url-acquisition/src/index.js';
import { configureSourcesWriteRuntime } from './product-api/sources-write-runtime.js';
import {
  decodeShotgunEnvironment,
  formatEnvironmentIssues,
  type RuntimeConfigurationProfile,
} from '../../../packages/runtime-configuration/src/index.js';
import { assertRuntimeSecurityConfiguration } from './runtime-security.js';
import { createApplication, RECOVERY_RUNNER_IDS } from './server.js';
import { installSignalShutdown } from './shutdown.js';
import { AsyncCleanupStack } from './cleanup-stack.js';
import { createMaintenanceSessionGuard } from './runtime-maintenance-session.js';
import { assertNoUnresolvedProjectKnowledgeReset } from './runtime-knowledge-reset-readiness.js';
export type StartShotgunApplicationOptions = {
  /** Explicit product Fake capability. The provider has no network transport. */
  readonly isolatedRelationPolicy?: {
    readonly mode: 'ISOLATED_FAKE';
    readonly revision: string;
    readonly expectedPreviousRevision: string | null;
    readonly projectId: string;
    readonly fakeProvider: IsolatedFakeExplicitNegativeProvider;
    readonly executionIdentity: AIExecutionIdentity;
    readonly accountFingerprint: string;
  };
  /** Explicit isolated-test capability. No environment flag or production
   * fallback can activate image execution. HTTP must be an injected Fake. */
  readonly imageObservationFakeHttp?: NonNullable<DeepSeekConnectivityAdapterOptions['fetch']>;
  /** Explicit user-approved isolated acceptance only; never read from env or
   * enabled by normal application bootstrap. Live calls retain their real kind. */
  readonly imageObservationIsolatedLive?: {
    readonly acceptance: IsolatedImageLiveAcceptance;
    readonly http: NonNullable<DeepSeekConnectivityAdapterOptions['fetch']>;
    readonly baseUrl: string;
  };
  /** Override HOST (defaults to the `HOST` env or `127.0.0.1`). */
  readonly host?: string;
  /** Override PORT (defaults to the `PORT` env or `3000`). */
  readonly port?: number;
  /** LPA-WP4 (D03/D04): absolute path to the built SPA to serve same-origin. */
  readonly spaDirectory?: string;
  /** LPA-WP5 (D12 recovery harness): target a different database (defaults to `DATABASE_URL`). */
  readonly databaseUrl?: string;
  /** Explicit environment injection for deterministic tests/recovery. */
  readonly environment?: NodeJS.ProcessEnv;
  /** Explicit secret injection for deterministic tests/recovery. */
  readonly stagingSecret?: string;
  /** Caller-owned configuration boundary; avoids NODE_ENV-only requiredness. */
  readonly environmentProfile?: RuntimeConfigurationProfile;
  /** LPA-WP5 (D12 recovery harness): target asset root (defaults to `ASSET_STORAGE_ROOT`). */
  readonly assetRoot?: string;
  /**
   * LPA-WP5 (D12 recovery harness): disable bounded Canonical and semantic
   * startup/periodic recovery for this application instance. Explicit Product
   * semantic APIs and the CanonicalCommitted event consumer remain enabled.
   */
  readonly recoveryIntervalMs?: number | false;
  /** Disable or override the bounded Stage 11 Action feedback dispatcher. */
  readonly actionFeedbackOutboxIntervalMs?: number | false;
  /** Test/recovery scheduling override; normal URL refresh remains bounded.
   * This never grants owner, source or provider authority. */
  readonly sourceRefreshIntervalMs?: number | false;
  /** Opt-in server execution/actor capabilities. Normal launch and recovery never bootstrap them. */
  readonly surferIntake?: SurferIntakeApplicationOptions;
  readonly surferPolicyRequalification?: SurferIntakeScheduleOptions & {
    readonly evaluator: SurferPolicyRuleEvaluator;
  };
  readonly surferReplacementEvaluation?: SurferIntakeScheduleOptions & {
    readonly projectId: string;
    readonly approve: Parameters<ReturnType<typeof createSurferApplicationRuntime>['createReplacementEvaluationWorker']>[0];
    readonly experiments: Parameters<ReturnType<typeof createSurferApplicationRuntime>['createReplacementEvaluationWorker']>[1];
  };
  readonly surferBoundedActivation?: SurferIntakeScheduleOptions & {
    readonly registration: SurferBoundedActivationRegistration;
  };
  readonly surferInspectionActivation?: SurferIntakeScheduleOptions & {
    readonly registration: SurferInspectionActivationOptions;
    readonly account?: SurferAccountApplicationOptions;
  };
  /** Explicit review profile/actor capability; no default, recovery or candidate selection hook. */
  readonly surferMeaning?: SurferMeaningApplicationOptions;
  readonly surferMeaningAccount?: SurferAccountApplicationOptions;
  /** Explicit native DeepSeek/Vault/account assembly; no default activation or provisioning. */
  readonly surferAccount?: SurferAccountApplicationOptions;
  /** LPA-WP5 (D12 recovery harness): do not install SIGINT/SIGTERM handlers. */
  readonly noSignals?: boolean;
  /** LPA-WP5 (D12 recovery harness): do NOT start the Ask answer background
   *  worker. Recovery verification must never claim/recover/execute Product
   *  work or call an AI provider — it only runs the existing STARTUP Canonical
   *  Projection Recovery. Defaults to `true` whenever a `databaseUrl` override
   *  is used (recovery harness); the normal launch keeps the Ask worker. */
  readonly disableAskWorker?: boolean;
  /** LPA-WP5 (D12 recovery harness / R3-1): when `false`, the startup AI
   *  Durable Materialization Recovery is NOT run — the recovery harness runs
   *  ONLY the Canonical Projection Recovery. Defaults to `true` (normal
   *  Product startup behavior unchanged). */
  readonly aiDurableMaterializationRecoveryEnabled?: boolean;
  /** R5 verification-only observation; it cannot affect semantic results. */
  readonly semanticNearestNeighborObserver?: () => void;
};

export type RecoveryApplicationOptions = {
  /** The restored target database to verify recovery against. */
  readonly databaseUrl: string;
  /** The restored target asset root (may be empty for the harness). */
  readonly assetRoot: string;
  /** Optional explicit secret for restored staging assets/test fixtures. */
  readonly stagingSecret?: string;
  /** Optional environment injection for recovery verification tests. */
  readonly environment?: NodeJS.ProcessEnv;
};

export type ShotgunApplicationHandle = {
  readonly server: FastifyInstance;
  readonly host: string;
  readonly port: number;
  readonly url: string;
  /** LPA-WP5 (D12): the canonical projection recovery state observed at startup. */
  readonly recoveryState: Awaited<
    ReturnType<typeof createApplication>
  >['state']['canonicalProjectionRecovery'];
  /** LPA-WP5 (D12 recovery harness): whether the Ask answer background worker
   *  was started. Recovery verification must observe `false`. */
  readonly askWorkerStarted: boolean;
  /** LPA-WP5 (D12 recovery harness): bounded owner-safe read of the restored
   *  Canonical project ids — a distinct fact (not an alias of the recovery
   *  report) used for `canonicalReadable`/`productReadable`. */
  readonly readCanonicalProjectIds: () => Promise<readonly string[]>;
  /** Start listening (idempotent). */
  listen(): Promise<void>;
  /** Idempotent graceful shutdown: stop accepting work, server.close(),
   *  Fastify onClose, closeResources (sources runtime, ask worker, pool). */
  close(): Promise<void>;
};

/**
 * Production composition for the existing Discovery competing-resource Port.
 * The evaluator remains the sole typed conflict authority; this adapter only
 * translates the existing bounded Port context and never accepts a browser
 * supplied signal.
 */
export const createTypedPropositionConflictDiscoveryPort = (input: {
  readonly ruleRepository: TypedPropositionConflictRuleRepositoryPort;
  readonly assertionRepository: TypedPropositionConflictAssertionRepositoryPort;
  readonly knowledgeModelRepository: Pick<KnowledgeModelRepositoryPort, 'listGroups'>;
}): DiscoveryCompetingResourcePortV1 => {
  const evaluator = new TypedPropositionConflictEvaluatorV1(
    input.ruleRepository,
    input.assertionRepository,
    new KnowledgeModelTypedPropositionConflictAuthorityReader(input.knowledgeModelRepository),
  );
  return {
    read: async ({ context, resourceRefs }) => {
      const signal = await evaluator.read({
        context: {
          ...context,
          semanticGenerationId: context.discoveryBase.projectionRevision,
          resourceRefs,
          maxResourcesRead: context.bounds.maxResourcesRead,
          maxObservationsReturned: context.bounds.maxObservationsReturned,
        },
      });
      return {
        ...context,
        semanticGenerationId: context.discoveryBase.projectionRevision,
        competitions: signal.competitions,
        completeness: signal.completeness,
      };
    },
  };
};

/**
 * LPA-WP4 (D08): the canonical production composition as a bounded runtime
 * boundary. Both the Backend entrypoint (`main.ts`) and the owner launcher
 * (`scripts/launch-local.ts`) reuse the SAME composition — Product Domain
 * logic is never duplicated into a launcher.
 *
 * LPA-WP4 (D09): SIGINT/SIGTERM are handled here (idempotent shutdown) so any
 * entrypoint that builds the application gets safe, duplicate-free cleanup.
 */
export const startShotgunApplication = async (
  options: StartShotgunApplicationOptions = {},
): Promise<ShotgunApplicationHandle> => {
  const environment = options.environment ?? process.env;
  const environmentProfile =
    options.environmentProfile ??
    (options.databaseUrl !== undefined
      ? 'recovery'
      : environment.VITEST === 'true' || environment.NODE_ENV === 'test'
        ? 'runtime-test'
        : environment.NODE_ENV === 'production'
          ? 'runtime-production'
          : 'runtime-development');
  const configuration = decodeShotgunEnvironment(environment, environmentProfile, {
    databaseUrl: options.databaseUrl,
    stagingSecret: options.stagingSecret,
  });
  if (configuration.issues.length > 0) {
    throw new Error(
      `Environment configuration invalid: ${formatEnvironmentIssues(configuration.issues)}.`,
    );
  }

  const databaseUrl = configuration.databaseUrl as string;
  const stagingSecret = configuration.stagingSecret as string;
  const recoveryHarness = environmentProfile === 'recovery';
  const inspectionLaunch = recoveryHarness ? undefined : await loadSurferInspectionLaunch(environment);
  if (inspectionLaunch && options.surferInspectionActivation)
    throw new Error('Choose one Surfer inspection activation configuration.');
  const meaningLaunch = recoveryHarness ? undefined : await loadSurferMeaningLaunch(environment);
  if (meaningLaunch && (options.surferMeaning || options.surferMeaningAccount))
    throw new Error('Choose one fixed meaning review execution configuration.');
  if (
    meaningLaunch &&
    environmentProfile !== 'runtime-test' &&
    meaningLaunch.options.accountConfig.profile.mode !== 'LIVE'
  )
    throw new Error('A live registered meaning review profile is required for standard launch.');
  const isolatedRelationPolicy = options.isolatedRelationPolicy;
  if (isolatedRelationPolicy !== undefined) {
    const provider = isolatedRelationPolicy.fakeProvider;
    const identity = isolatedRelationPolicy.executionIdentity;
    const authorityUrl = environment.VP_GLOBAL_RELATION_BUDGET_DATABASE_URL?.trim();
    const workload = new URL(databaseUrl);
    const authority = authorityUrl ? new URL(authorityUrl) : undefined;
    const safeTarget = (url: URL): boolean =>
      ['postgres:', 'postgresql:'].includes(url.protocol) &&
      /^\/shotgun_test_[a-z0-9_]+$/u.test(url.pathname) &&
      ![...url.searchParams.keys()].some((key) =>
        ['host', 'port', 'database', 'dbname', 'db', 'service'].includes(key.toLowerCase()),
      );
    const targetHost = (url: URL): string =>
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname.toLowerCase())
        ? 'loopback'
        : url.hostname.toLowerCase();
    if (
      environmentProfile !== 'runtime-test' ||
      isolatedRelationPolicy.mode !== 'ISOLATED_FAKE' ||
      !isProductExplicitNegativeRevision(isolatedRelationPolicy.revision) ||
      !isolatedRelationPolicy.projectId?.trim() ||
      provider?.constructor !== IsolatedFakeExplicitNegativeProvider ||
      provider.identity.provider !== 'isolated-fake' ||
      identity?.providerId !== provider.identity.provider ||
      identity.modelId !== provider.identity.model ||
      identity.credentialId !== provider.accountId ||
      identity.policyContextRevision !== 'isolated-fake-product-v1' ||
      identity.providerPolicyFingerprint !== `sha256:${provider.accountFingerprint}` ||
      !Number.isSafeInteger(identity.aiConfigurationRevision) ||
      identity.aiConfigurationRevision < 1 ||
      identity.credentialRevision !== 1 ||
      isolatedRelationPolicy.accountFingerprint !== provider.accountFingerprint ||
      !safeTarget(workload) ||
      !authority ||
      !safeTarget(authority) ||
      (targetHost(workload) === targetHost(authority) &&
        (workload.port || '5432') === (authority.port || '5432') &&
        workload.pathname === authority.pathname)
    ) {
      throw new Error(
        'Product explicit-negative requires isolated runtime-test Fake identity and separate child authority.',
      );
    }
  }
  const imageFakeHttp = options.imageObservationFakeHttp;
  const imageLiveHttp = options.imageObservationIsolatedLive?.http;
  const imageLiveBaseUrl = options.imageObservationIsolatedLive?.baseUrl;
  const imageLiveAcceptance = options.imageObservationIsolatedLive?.acceptance
    ? Object.freeze({ ...options.imageObservationIsolatedLive.acceptance })
    : undefined;
  const imageObservationEnabled =
    imageFakeHttp !== undefined || options.imageObservationIsolatedLive !== undefined;
  if (
    imageObservationEnabled &&
    (environmentProfile !== 'runtime-test' ||
      (imageFakeHttp !== undefined && options.imageObservationIsolatedLive !== undefined) ||
      (imageFakeHttp === undefined &&
        (typeof imageLiveHttp !== 'function' || imageLiveAcceptance === undefined)) ||
      (imageFakeHttp !== undefined && typeof imageFakeHttp !== 'function') ||
      !/^\/shotgun_test_iso_[a-z0-9_]+$/u.test(new URL(databaseUrl).pathname))
  ) {
    throw new Error(
      options.imageObservationIsolatedLive === undefined
        ? 'Image observation requires an explicit Fake transport and isolated runtime-test database.'
        : 'Live image acceptance requires an explicit grant and isolated runtime-test database.',
    );
  }
  if (
    imageLiveAcceptance &&
    (typeof imageLiveAcceptance.authorize !== 'function' ||
      !imageLiveAcceptance.acceptanceId?.trim() ||
      !/^sha256:[a-f0-9]{64}$/u.test(imageLiveAcceptance.sourceContentHash) ||
      !/^sha256:[a-f0-9]{64}$/u.test(imageLiveAcceptance.credentialFingerprint) ||
      !Number.isFinite(Date.parse(imageLiveAcceptance.expiresAt)) ||
      Date.parse(imageLiveAcceptance.expiresAt) <= Date.now())
  )
    throw new Error('Live image acceptance grant is invalid or expired.');
  if (
    imageLiveAcceptance &&
    (typeof imageLiveBaseUrl !== 'string' ||
      !/^https:\/\/api\.deepseek\.com(?:\/v1)?\/?$/u.test(imageLiveBaseUrl))
  )
    throw new Error('Live image acceptance requires its explicit pinned provider base URL.');

  const cleanupStack = new AsyncCleanupStack();
  if (meaningLaunch)
    cleanupStack.add('Surfer review browser authority', async () => meaningLaunch.clear());
  const pool = createPostgresPool(databaseUrl);
  cleanupStack.add('database pool', () => pool.end());
  const runtimeMaintenanceClient = new Client({
    connectionString: databaseUrl,
    application_name: `shotgun-runtime-maintenance:${process.pid}`,
  });
  let runtimeMaintenanceClientConnected = false;
  let runtimeMaintenanceLockHeld = false;
  const runtimeMaintenanceSession = createMaintenanceSessionGuard({
    onUnexpectedLoss: ({ reason, error }) => {
      console.error(
        `Shotgun runtime maintenance lock session lost unexpectedly (${reason}); fail-stopping.`,
        error,
      );
      // The Windows loader can abort in libuv during process.exit() teardown.
      // Terminate directly so no work continues after the shared lock is lost.
      if (process.platform === 'win32') process.kill(process.pid, 'SIGTERM');
      process.exit(1);
    },
  });
  runtimeMaintenanceClient.on('error', (error: unknown) => {
    // A client error means the dedicated session is no longer a safe target
    // for release/end cleanup. Unexpected errors fail-stop through the guard;
    // expected-shutdown errors simply let cleanup skip the dead session.
    runtimeMaintenanceClientConnected = false;
    runtimeMaintenanceSession.observeError(error);
  });
  runtimeMaintenanceClient.on('end', () => {
    runtimeMaintenanceClientConnected = false;
    runtimeMaintenanceSession.observeEnd();
  });
  let application: Awaited<ReturnType<typeof createApplication>> | undefined;
  try {
    await runtimeMaintenanceClient.connect();
    runtimeMaintenanceClientConnected = true;
    await assertNoUnresolvedProjectKnowledgeReset(runtimeMaintenanceClient);
    const acquired = await acquireMaintenanceLock(runtimeMaintenanceClient, 'shared', true);
    if (!acquired) {
      throw new Error(
        'Shotgun runtime cannot start while exclusive asset-CAS maintenance is active.',
      );
    }
    runtimeMaintenanceLockHeld = true;
    runtimeMaintenanceSession.arm();
    cleanupStack.add('runtime shared maintenance lock', async () => {
      runtimeMaintenanceSession.beginExpectedShutdown();
      if (runtimeMaintenanceLockHeld) {
        try {
          await releaseMaintenanceLock(runtimeMaintenanceClient, 'shared');
        } catch (error) {
          if (!runtimeMaintenanceSession.shutdownExpected) throw error;
        }
        runtimeMaintenanceLockHeld = false;
      }
      if (runtimeMaintenanceClientConnected) {
        try {
          await runtimeMaintenanceClient.end();
        } catch (error) {
          if (!runtimeMaintenanceSession.shutdownExpected) throw error;
        }
        runtimeMaintenanceClientConnected = false;
      }
    });
    const port = options.port ?? Number.parseInt(process.env.PORT ?? '3000', 10);
    const host = options.host ?? process.env.HOST ?? '127.0.0.1';
    const production = environment.NODE_ENV === 'production';
    assertRuntimeSecurityConfiguration({
      host,
      production,
      allowExternalBind: environment.ALLOW_EXTERNAL_BIND === 'true',
      developmentAuthEnabled: environment.SHOTGUN_DEVELOPMENT_AUTH === 'true',
    });
    const storageRoot = options.assetRoot
      ? path.resolve(options.assetRoot)
      : path.resolve(process.env.ASSET_STORAGE_ROOT ?? '.data/assets');
    const assetStorage = new LocalAssetStorage(storageRoot);
    const originalAssetRepository = new PostgresOriginalAssetRepository(pool);
    const commandGateway = new PostgresFrontendCommandGateway(pool);
    const compiledTruthRepository = new PostgresCompiledTruthRepository(pool);
    const knowledgeModelRepository = new PostgresKnowledgeModelRepository(pool);
    const searchProjectionRepository = new PostgresSearchProjectionRepository(pool);
    const urlAcquisition = new SecureUrlAcquisitionCoordinator(
      new NodeUrlResolver(),
      new NodeUrlHopTransport(),
    );
    const stagingLeaseRepository = new PostgresStagingAssetLeaseRepository(pool);
    const staging = new SealedSourcesStagingService(
      assetStorage,
      stagingSecret,
      urlAcquisition,
      () => new Date(),
      stagingLeaseRepository,
      undefined,
      stagingLeaseRepository,
      { imageObservationEnabled },
    );
    const plainTextAdapter = new LucasAugmentedPlainTextAdapter();
    // FE-P5-XP Correction C: Source Intake → Stage 3 Transformation/Evidence
    // production wiring (real path — the product service runs this pipeline after
    // a successful intake materializes a SourceVersion).
    const transformationRepository = new PostgresTransformationRepository(pool);
    const evidenceRepository = new PostgresEvidenceRepository(pool);
    const stage3Progress = new PostgresSourcesStage3ProgressRepository(pool);
    const stage3AtomicPersistence = new PostgresSourcesStage3AtomicPersistence(pool);
    const stage4ContinuationStore = new PostgresSourcesStage4ContinuationStore(pool);
    const transformer = new PythonDocumentFormatAdapter();
    const imageExecutionRepository = imageObservationEnabled
      ? new PostgresImageObservationExecutionRepository(pool)
      : undefined;
    const imageObservationLedger = imageExecutionRepository
      ? new PostgresVPImageObservationLedger(pool, imageExecutionRepository)
      : undefined;
    const imageObservationPipeline =
      imageObservationLedger && (imageFakeHttp || imageLiveHttp)
        ? createImageObservationRuntime({
            runtimeProfile: environmentProfile,
            pool,
            storage: assetStorage,
            transformationRepository,
            ledger: imageObservationLedger,
            ...(imageLiveAcceptance ? { liveAcceptance: imageLiveAcceptance } : {}),
            authorizeSourceInput: async (input) => {
              const security = await resolveOwnerDiscoverySecurity(input.projectId);
              const policy = await standingPolicy.getCurrent(input.projectId);
              if (
                !security ||
                !input.accessScope.every((scope) => security.accessScope.includes(scope)) ||
                !deriveAuthorizedSensitivities(security.sensitivity).includes(input.sensitivity) ||
                !policy?.enabled ||
                policy.providerId !== 'deepseek'
              )
                throw new ShotgunError({
                  code: 'POLICY_DENIED',
                  safeMessage: 'Image Source execution authority unavailable.',
                  module: 'shotgun-app',
                  operation: 'authorize-image-source',
                  retryable: false,
                });
            },
            imageExecutionResolver: {
              resolve: (snapshot) =>
                imageLiveAcceptance && imageLiveHttp
                  ? createIsolatedLiveImageExecutionResolver({
                      runtimeProfile: environmentProfile,
                      executionResolver: stage4AIExecutionResolver,
                      vault: credentialVault,
                      liveHttp: imageLiveHttp,
                      liveAcceptance: imageLiveAcceptance,
                      baseUrl: imageLiveBaseUrl!,
                    }).resolve(snapshot)
                  : createIsolatedFakeImageExecutionResolver({
                      runtimeProfile: environmentProfile,
                      executionResolver: stage4AIExecutionResolver,
                      vault: credentialVault,
                      fakeHttp: imageFakeHttp!,
                    }).resolve(snapshot),
            },
          })
        : undefined;
    const stage4Publisher: {
      current?: (input: SourcesStage3EvidenceIndexedInput) => Promise<void>;
    } = {};
    const sourcesStage4Continuation: SourcesStage4ContinuationPort = {
      onEvidenceIndexed: async (input) => {
        if (!stage4Publisher.current) {
          throw new Error('Stage 4 continuation is not ready.');
        }
        await stage4Publisher.current(input);
      },
    };
    const sourcesStage3Pipeline = createProductionStage3Pipeline({
      storage: assetStorage,
      transformer,
      locator: plainTextAdapter,
      transformationRepository,
      evidenceRepository,
      progress: stage3Progress,
      atomicPersistence: stage3AtomicPersistence,
      stage4: sourcesStage4Continuation,
      ...(imageObservationPipeline ? { imageObservationPipeline } : {}),
    });
    const sourcesProductService = new PostgresSourcesProductService(
      pool,
      staging,
      sourcesStage3Pipeline,
    );
    // R3-3: the recovery harness does NOT configure the process-global
    // Sources write runtime — recovery verification never serves Sources
    // write requests, so no global registration is created (nothing to leak
    // on construction failure). The normal Product assembly keeps it.
    const removeSourcesWriteRuntime = recoveryHarness
      ? () => {}
      : configureSourcesWriteRuntime({
          commandGateway,
          staging,
          productService: sourcesProductService,
          imageObservationEnabled,
        });
    cleanupStack.add('Sources write runtime registration', removeSourcesWriteRuntime);
    const canonicalKnowledgeRepository = new PostgresCanonicalKnowledgeRepository(pool);
    const semanticCorpusSourceSnapshotReader = new PostgresSemanticCorpusSourceSnapshotReader(pool);
    const semanticIndexRepository = new PostgresSemanticIndexRepository(pool, {
      onNearestNeighbors: options.semanticNearestNeighborObserver,
    });
    const semanticActiveGenerationReader = new PostgresSemanticActiveGenerationReader(
      semanticIndexRepository,
    );
    const askConversationRepository = new PostgresAskConversationRepository(pool);
    const askWorkspaceProjection = new PostgresAskWorkspaceProjection(pool, imageObservationLedger);
    const askSourceSelectionValidator = new PostgresAskSourceSelectionValidator(pool);
    const deploymentCeiling = parseProviderDeploymentCeiling({
      providerAllowlist: process.env.AI_PRIVATE_EGRESS_ALLOWED_PROVIDERS,
      legacyGeminiAllowed: process.env.GEMINI_ALLOW_PRIVATE === 'true',
      localOwnerDefault: process.env.SHOTGUN_DEPLOYMENT_MODE !== 'managed',
    });
    const deploymentAllowsPrivateExternalTransfer = deploymentCeiling.allows('google-gemini');
    const settingsRepository = new PostgresSettingsRepository(
      pool,
      deploymentAllowsPrivateExternalTransfer,
    );
    const aiProviderRegistry = initialProviderRegistry();
    const credentialVault = new CredentialVaultService(
      new PostgresCredentialVaultRepository(pool),
      new EnvironmentCredentialMasterKeyAuthority(),
    );
    const projectAIConfiguration = new ProjectAIConfigurationService(
      aiProviderRegistry,
      new PostgresProjectAIConfigurationRepository(pool),
      credentialVault,
      undefined,
      { enforceDeepSeekOnly: true },
    );
    const standingPolicy = new StandingAIProcessingPolicyService(
      new PostgresStandingAIProcessingPolicyRepository(pool),
      { enforceDeepSeekOnly: true },
    );
    const connectivityRegistry = new StaticAIProviderConnectivityRegistry([
      new OpenAIConnectivityAdapter({ baseUrl: process.env.OPENAI_BASE_URL }),
      new DeepSeekConnectivityAdapter({ baseUrl: process.env.DEEPSEEK_BASE_URL }),
      new GeminiConnectivityAdapter(),
    ]);
    const providerApprovalService = new ProviderExternalTransferApprovalService(
      new PostgresProviderExternalTransferApprovalRepository(pool),
      aiProviderRegistry,
    );
    const legacyPrivacy = {
      getLegacyExternalTransferAllowed: async (projectId: string) => {
        const privacy = await settingsRepository.getPrivacyRetention(projectId);
        return privacy.availability === 'AVAILABLE' && privacy.data.externalTransferAllowed;
      },
    };
    const semanticEmbeddingRegistry = initialSemanticEmbeddingRegistry();
    const semanticProfileService = new SemanticEmbeddingProfileService(
      aiProviderRegistry,
      semanticEmbeddingRegistry,
      new PostgresSemanticEmbeddingProfileRepository(pool),
      credentialVault,
    );
    const semanticAuthorityResolver = new SemanticEmbeddingAuthorityResolver(
      aiProviderRegistry,
      semanticEmbeddingRegistry,
      semanticProfileService,
      credentialVault,
      {
        deploymentCeiling,
        approvalAuthority: providerApprovalService,
        legacyExternalTransferAllowed: legacyPrivacy.getLegacyExternalTransferAllowed,
        standingPolicyAuthority: standingPolicy,
      },
    );
    const semanticEmbeddingRouter = new SemanticEmbeddingRouter(
      aiProviderRegistry,
      semanticEmbeddingRegistry,
      credentialVault,
      providerApprovalService,
      deploymentCeiling,
      [new OpenAIEmbeddingConnectivityAdapter({ baseUrl: process.env.OPENAI_BASE_URL })],
      {
        legacyExternalTransferAllowed: legacyPrivacy.getLegacyExternalTransferAllowed,
        standingPolicyAuthority: standingPolicy,
      },
    );
    const semanticGenerationBuilder = new SemanticGenerationBuilder(
      semanticIndexRepository,
      semanticCorpusSourceSnapshotReader,
      semanticAuthorityResolver,
      semanticEmbeddingRouter,
      semanticProfileService,
    );
    const semanticRetriever = new SemanticRetriever(
      semanticIndexRepository,
      semanticAuthorityResolver,
      semanticEmbeddingRouter,
      semanticActiveGenerationReader,
      {
        sourceWatermarkReader: semanticCorpusSourceSnapshotReader,
        queryClassifier: new DeterministicSemanticQueryClassificationPolicy(),
      },
    );
    // One production retrieval authority is shared by Product Search,
    // Comparison and Ask. Ask's CANONICAL_ONLY path must not maintain a
    // second full-question lexical implementation with different semantics.
    const lexicalRetriever = new LexicalRetriever(searchProjectionRepository, async (projectId) =>
      canonicalKnowledgeRepository.getSnapshot(projectId),
    );
    const knowledgeResourceResolver = new ProductKnowledgeResourceResolver(
      canonicalKnowledgeRepository,
      knowledgeModelRepository,
      compiledTruthRepository,
    );
    const hybridRetrievalCoordinator = new HybridRetrievalCoordinator(
      lexicalRetriever,
      semanticRetriever,
      knowledgeResourceResolver,
      {
        getEvidenceSpan: async (projectId, evidenceId) =>
          evidenceRepository.findById(projectId, evidenceId),
      },
      {
        getSourceVersion: async (projectId, sourceVersionId) => {
          const original = await originalAssetRepository.findByVersion(projectId, sourceVersionId);
          if (!original) return undefined;
          return {
            sourceVersionId,
            projectId: original.projectId,
            sourceId: original.sourceId,
          };
        },
      },
      semanticActiveGenerationReader,
    );
    const semanticProjectionRefresh = new SemanticProjectionRefreshService(
      semanticProfileService,
      semanticGenerationBuilder,
    );
    const aiSettingsBackend = new AISettingsBackendService(
      aiProviderRegistry,
      projectAIConfiguration,
      credentialVault,
      connectivityRegistry,
      deploymentCeiling,
      legacyPrivacy,
      providerApprovalService,
      () => new Date().toISOString(),
      {
        isGeminiCredentialConfigured: () => Boolean(process.env.GEMINI_API_KEY?.trim()),
      },
      standingPolicy,
    );
    // The legacy Gemini adapter remains available only for the older durable
    // materialization path. Ask itself uses the A8 request-time router below.
    const aiProvider = recoveryHarness
      ? new FakeAIProviderAdapter()
      : process.env.GEMINI_API_KEY?.trim()
        ? new GeminiAIProviderAdapter({
            apiKey: process.env.GEMINI_API_KEY,
            model: process.env.GEMINI_MODEL ?? 'gemini-3.5-flash',
          })
        : new UnavailableAIProviderAdapter();
    const askAnswerProvider = new StructuredAskAnswerProviderAdapter(
      new UnavailableAIProviderAdapter(),
      {
        allowPrivate: true,
        allowRestricted: false,
        dataPolicyVersion: 'a8-fallback-provider-policy-v1',
      },
    );
    const askProviderPolicy = new AskProviderPolicyResolver(
      new PostgresAskProviderPolicyAuthorityReader(pool, standingPolicy),
      {
        providerId: 'deepseek',
        deploymentPrivateTransferAllowed: deploymentAllowsPrivateExternalTransfer,
        deploymentPrivateTransferAllowedForProvider: (providerId) =>
          deploymentCeiling.allows(providerId),
        providerIdResolver: async (projectId) =>
          (await projectAIConfiguration.getCurrent(projectId))?.activeProviderId,
        providerModelResolver: async (projectId, providerId) => {
          const current = await projectAIConfiguration.getCurrent(projectId);
          return current?.activeProviderId === providerId ? current.activeModelId : undefined;
        },
        providerDescriptor: (providerId, modelId) => {
          const provider = aiProviderRegistry.getProvider(providerId);
          const model = aiProviderRegistry.getModel(
            providerId,
            modelId ?? provider?.models[0]?.modelId ?? '',
          );
          return provider && model
            ? {
                policyIdentity: `${provider.providerPolicyId}:${provider.providerPolicyRevision}`,
                displayName: provider.displayName,
                model: model.modelId,
              }
            : undefined;
        },
        providerPolicyIdentity: askAnswerProvider.identity.dataPolicyVersion,
        providerDisplayName: 'DeepSeek',
        providerModel: GENERATIVE_AI_MODEL_ID,
      },
    );
    const executionIdentityResolver = new EffectiveAIConfigurationResolver(
      aiProviderRegistry,
      projectAIConfiguration,
      credentialVault,
      {
        enforceDeepSeekOnly: true,
        policy: askProviderPolicy,
        legacyAuthority: {
          readLegacyExternalTransferAllowed: legacyPrivacy.getLegacyExternalTransferAllowed,
          readGeminiApproval: (projectId) =>
            providerApprovalService.getCurrent(projectId, 'google-gemini'),
        },
        legacyCredential: () => process.env.GEMINI_API_KEY,
        legacyModelId: aiProviderRegistry.getProvider('google-gemini')?.models[0]?.modelId,
        standingPolicyAuthority: standingPolicy,
      },
    );
    const providerRouter = new AIProviderRouter(
      aiProviderRegistry,
      connectivityRegistry,
      credentialVault,
      { legacyCredential: () => process.env.GEMINI_API_KEY },
    );
    const sourceExecutionResolver = (
      router: AIProviderRouter,
    ): AIProviderExecutionResolverPort => ({
      resolve: async (input) => {
        const resolved = await executionIdentityResolver.resolveSourceAIExecutionIdentity({
          principalId: 'stage4-source-materialization',
          projectId: input.projectId,
          requestId: input.requestId,
          sourceVersionId: input.sourceVersionId,
          sensitivity: input.sensitivity,
          accessScope: input.accessScope,
          dataClassification: input.dataClassification,
          ...(input.existingIdentity === undefined
            ? {}
            : { existingIdentity: input.existingIdentity }),
        });
        const adapter = await router.resolveStructured({
          projectId: input.projectId,
          executionPin: resolved.pin,
        });
        return {
          adapter,
          executionIdentity: resolved.executionIdentity,
        };
      },
    });
    const stage4AIExecutionResolver = sourceExecutionResolver(providerRouter);
    if (options.surferIntake && options.surferAccount)
      throw new Error('Choose one fixed Surfer execution configuration.');
    if (options.surferMeaning && options.surferMeaningAccount)
      throw new Error('Choose one fixed meaning review execution configuration.');
    const createNativeSurferAccount = (account: SurferAccountApplicationOptions) =>
      createSurferAccountRuntime(pool, account, {
        workloadDatabaseUrl: databaseUrl,
        // Surfer owns its codec and response checkpoint, including malformed JSON.
        resolver: sourceExecutionResolver(
          new AIProviderRouter(
            aiProviderRegistry,
            new StaticAIProviderConnectivityRegistry([
              new DeepSeekConnectivityAdapter({
                baseUrl: process.env.DEEPSEEK_BASE_URL,
                structuredContentValidation: 'CALLER',
              }),
            ]),
            credentialVault,
            {},
          ),
        ),
        configuration: projectAIConfiguration,
        vault: credentialVault,
      });
    const surferAccount =
      !recoveryHarness && options.surferAccount
        ? createNativeSurferAccount(options.surferAccount)
        : undefined;
    if (surferAccount) cleanupStack.add('Surfer account binding', () => surferAccount.close());
    const meaningAccountOptions = meaningLaunch?.options ?? options.surferMeaningAccount;
    const meaningAccount =
      !recoveryHarness && meaningAccountOptions
        ? createNativeSurferAccount(meaningAccountOptions)
        : undefined;
    if (meaningAccount)
      cleanupStack.add('Surfer meaning account binding', () => meaningAccount.close());
    const inspectionOptions = options.surferInspectionActivation;
    const inspectionAccountConfig = inspectionLaunch?.account ?? inspectionOptions?.account;
    let inspectionAccount: ReturnType<typeof createNativeSurferAccount> | undefined;
    if (!recoveryHarness && inspectionOptions?.account) {
      const { account, registration } = inspectionOptions;
      if (
        account.runId !== registration.runId ||
        account.projectId !== registration.context.spaceId ||
        registration.model
      ) throw new Error('The inspection provider account must match its approved run and project.');
    }
    if (!recoveryHarness && inspectionAccountConfig) {
      inspectionAccount = createNativeSurferAccount(inspectionAccountConfig);
      const current = inspectionAccount;
      cleanupStack.add('Surfer inspection account binding', () => current.close());
    }
    const meaningOptions = meaningAccount ?? options.surferMeaning;
    const surferIntakeOptions = surferAccount ?? options.surferIntake;
    const surferRuntime = createSurferApplicationRuntime(
      pool,
      recoveryHarness ? undefined : surferIntakeOptions?.execution,
      recoveryHarness ? undefined : meaningOptions?.execution,
      meaningLaunch && {
        notBeforeMs: meaningLaunch.notBeforeMs,
        principalId: meaningLaunch.principalId,
      },
    );
    const surferAskMemory = recoveryHarness ? undefined : new PostgresSurferAskMemory(pool);
    const askAnswerExecution = new AskAnswerExecutionService(
      new PostgresAskAnswerExecutionRepository(
        pool,
        askWorkspaceProjection,
        new OriginalAssetAskSourceVersionContextReader(originalAssetRepository, assetStorage),
        hybridRetrievalCoordinator,
        surferRuntime.createAskEvidenceSearch(imageObservationLedger),
        imageObservationLedger,
        surferAskMemory
          ? (client, input) => surferAskMemory.assertPublication(client, input)
          : undefined,
      ),
      askAnswerProvider,
      {
        maxConcurrency: Number.parseInt(process.env.ASK_WORKER_MAX_CONCURRENCY ?? '4', 10),
        providerPolicy: askProviderPolicy,
        executionIdentityResolver,
        providerRouter,
        memoryContext: surferAskMemory,
      },
    );
    const disableAskWorker = options.disableAskWorker ?? recoveryHarness;
    let wakeReplacementEvaluation: ((projectId: string) => void) | undefined;
    const surferEngine = createSurferEngineHost({
      answers: askAnswerExecution,
      knowledge: surferRuntime,
      startAnswers: () =>
        disableAskWorker
          ? undefined
          : askAnswerExecution.startWorker(
              Number.parseInt(process.env.ASK_WORKER_INTERVAL_MS ?? '1000', 10),
            ),
      startLearning: async () => {
        const learning = new AsyncCleanupStack();
        let active = false;
        try {
          const intake = startApplicationSurferIntake(
            surferRuntime,
            surferIntakeOptions,
            recoveryHarness,
          );
          if (intake) {
            learning.add('Surfer Source intake', () => intake.stop());
            active = true;
          }
          const policy = options.surferPolicyRequalification;
          if (policy && !recoveryHarness) {
            const work = startSurferIntakeScheduler(
              surferRuntime.createPolicyRequalificationWorker(policy.evaluator),
              policy,
              'surfer-policy-requalification',
            );
            learning.add('Surfer policy requalification', () => work.stop());
            active = true;
          }
          const replacement = options.surferReplacementEvaluation;
          if (replacement && !recoveryHarness) {
            const work = startSurferIntakeScheduler(
              surferRuntime.createReplacementEvaluationWorker(replacement.approve, replacement.experiments),
              {
                ...replacement,
                resolveActor: async () => {
                  const actor = await replacement.resolveActor();
                  if (actor == null) return null;
                  const request = decodeSurferSourceRequest(actor);
                  return request.projectId === replacement.projectId && 'sessionToken' in request
                    ? request : null;
                },
              },
              'surfer-replacement-evaluation',
            );
            wakeReplacementEvaluation = (projectId) => {
              if (projectId === replacement.projectId) void work.drainOnce();
            };
            learning.add('Surfer replacement evaluation', async () => {
              wakeReplacementEvaluation = undefined;
              await work.stop();
            });
            active = true;
          }
          const activation = options.surferBoundedActivation;
          if (activation && !recoveryHarness) {
            const work = startSurferIntakeScheduler(
              surferRuntime.createBoundedRuleActivation(activation.registration),
              activation,
              'surfer-bounded-activation',
            );
            learning.add('Surfer initial rule activation', () => work.stop());
            active = true;
          }
          const inspectionRuntime = inspectionLaunch?.create(pool);
          if (inspectionRuntime) {
            learning.add('Surfer inspection proposer', async () => {
              inspectionLaunch!.clear();
              inspectionRuntime.close();
            });
          }
          const approvedInspection = inspectionRuntime?.options ?? inspectionOptions;
          const inspection = approvedInspection && inspectionAccount
            ? {
                ...approvedInspection,
                registration: { ...approvedInspection.registration, model: inspectionAccount.execution },
              }
            : approvedInspection;
          if (inspection && !recoveryHarness) {
            const work = startSurferIntakeScheduler(
              surferRuntime.createInspectionActivation(inspection.registration),
              inspection,
              'surfer-inspection-activation',
            );
            learning.add('Surfer uploaded inspection rule activation', () => work.stop());
            active = true;
          }
          const meaning = startApplicationSurferMeaning(
            surferRuntime,
            meaningOptions,
            recoveryHarness,
          );
          if (meaning) {
            learning.add('Surfer meaning review', () => meaning.stop());
            active = true;
          }
          return active ? () => learning.close() : undefined;
        } catch (error) {
          await learning.close();
          throw error;
        }
      },
    });
    const askCommandCoordinator = new AskCommandCoordinator(
      commandGateway,
      askConversationRepository,
      askWorkspaceProjection,
      askSourceSelectionValidator,
      surferEngine.answers,
      askProviderPolicy,
    );

    const graphReadAdapter = new PostgresCompiledTruthGraphReadAdapter(
      compiledTruthRepository,
      semanticCorpusSourceSnapshotReader,
    );
    const typedPropositionConflictRuleRepository =
      new PostgresTypedPropositionConflictRuleRepository(pool);
    const typedPropositionConflictAssertionRepository =
      new PostgresTypedPropositionConflictAssertionRepository(pool);
    const typedPropositionConflictDiscoveryPort = createTypedPropositionConflictDiscoveryPort({
      ruleRepository: typedPropositionConflictRuleRepository,
      assertionRepository: typedPropositionConflictAssertionRepository,
      knowledgeModelRepository,
    });
    const discoveryProductResourceResolver = new ProductKnowledgeResourceResolver(
      canonicalKnowledgeRepository,
      knowledgeModelRepository,
      compiledTruthRepository,
    );
    const frontendReviewDiscoveryCandidateReader =
      createPostgresReviewDiscoveryCandidateReader(pool);
    const discoveryReviewResourceRepository = recoveryHarness
      ? undefined
      : new PostgresDiscoveryReviewResourceRepository(pool);
    const discoveryRuntimeRepository = new PostgresDiscoveryRuntimeRepository(pool);
    const discoveryFindingRepository = new PostgresDiscoveryFindingRepository(pool);
    const discoveryFindingLifecycleService = new DiscoveryFindingLifecycleService(
      discoveryFindingRepository,
    );
    const discoveryActivityFindingRead = {
      async listActivityFindings(input: {
        readonly projectId: string;
        readonly jobId: string;
        readonly runId: string;
        readonly accessScope?: readonly string[];
        readonly sensitivityClearance?: string;
        readonly limit: number;
      }) {
        const findings = await discoveryFindingRepository.listByJobAndRun({
          projectId: input.projectId,
          jobId: input.jobId,
          runId: input.runId,
          accessScope: input.accessScope,
          sensitivityClearance: input.sensitivityClearance,
          limit: input.limit,
        });
        const visible = findings.filter((finding: DiscoveryFindingEnvelopeV1) => {
          const clearance = input.sensitivityClearance;
          return (
            finding.projectId === input.projectId &&
            finding.accessScope.every((required) => (input.accessScope ?? []).includes(required)) &&
            (clearance === 'public' ||
              clearance === 'internal' ||
              clearance === 'private' ||
              clearance === 'restricted') &&
            hasSensitivityClearance(clearance, finding.sensitivity)
          );
        });
        const rows = await Promise.all(
          visible.map(async (finding) => {
            const current = await discoveryFindingRepository.findLifecycle({
              projectId: finding.projectId,
              findingId: finding.findingId,
              findingRevision: finding.findingRevision,
            });
            if (!current) return undefined;
            const review = await frontendReviewDiscoveryCandidateReader.findByFinding?.(
              finding.projectId,
              finding.findingId,
              finding.findingRevision,
            );
            const reviewEligible =
              current.lifecycleState === 'REVIEW_READY' &&
              review !== undefined &&
              'origin' in review &&
              review.origin === 'DERIVED_DISCOVERY' &&
              review.lineage.projectId === finding.projectId &&
              review.lineage.findingId === finding.findingId &&
              review.lineage.findingRevision === finding.findingRevision &&
              review.resourceRevision > 0;
            const payload = finding.payload as unknown as Record<string, unknown>;
            const title =
              typeof payload.subject === 'string'
                ? payload.subject
                : typeof payload.question === 'string'
                  ? payload.question
                  : typeof payload.suggestedAction === 'string'
                    ? payload.suggestedAction
                    : `Discovery ${finding.findingType.replaceAll('_', ' ').toLowerCase()}`;
            return {
              projectId: finding.projectId,
              findingId: finding.findingId,
              findingRevision: finding.findingRevision,
              runId: finding.runId,
              findingType: finding.findingType,
              lifecycleState: current.lifecycleState,
              title: title.trim().slice(0, 120) || 'Discovery Finding',
              reviewEligible,
              resourceHref: `/knowledge/discoveries/${encodeURIComponent(finding.findingId)}?revision=${finding.findingRevision}`,
            };
          }),
        );
        return rows.filter((row): row is NonNullable<typeof row> => row !== undefined);
      },
      async hasReviewEligibleActivityFinding(input: {
        readonly projectId: string;
        readonly jobId: string;
        readonly runId: string;
        readonly accessScope?: readonly string[];
        readonly sensitivityClearance?: string;
      }) {
        return discoveryFindingRepository.hasReviewEligibleByJobAndRun(input);
      },
    };
    const projectAdminRepository = new PostgresProjectAdministrationRepository(pool);
    const authRepository = new PostgresAuthRepository(pool);
    // Discovery execution and re-entry share the same server-owned
    // project/owner authority. Policy-context revisions carry binding
    // identity only; they are not an authorization DTO.
    const resolveOwnerDiscoverySecurity = async (projectId: string) => {
      const project = await projectAdminRepository.getProjectDetails(projectId);
      const accountId = configuration.runtimeOwnerAccountId;
      if (!project || project.status !== 'ACTIVE' || !project.active || !accountId) {
        return undefined;
      }
      const principal = await authRepository.findPrincipalByAccountId(accountId);
      if (!principal) return undefined;
      const membership = await authRepository.findOwnerMembership(accountId, projectId);
      return membership
        ? {
            projectId,
            accessScope: membership.scopes,
            sensitivity: membership.sensitivityClearance,
          }
        : undefined;
    };
    const discoveryModelProfileService = new DiscoveryModelProfileService(
      aiProviderRegistry,
      projectAIConfiguration,
      credentialVault,
      new PostgresDiscoveryModelProfileRepository(pool),
      undefined,
      { enforceDeepSeekOnly: true },
    );
    const discoveryExecutionWorker = recoveryHarness
      ? undefined
      : new PersistentDiscoveryWorker(
          discoveryRuntimeRepository,
          createProductDiscoveryExecution({
            compiledTruthRepository,
            findingRepository: discoveryFindingRepository,
            runtimeRepository: discoveryRuntimeRepository,
            evidenceRepository,
            semanticRetriever,
            competingResource: typedPropositionConflictDiscoveryPort,
            createGenerationService: (budget, executionContext) =>
              createDiscoveryAIGenerationService({
                profiles: discoveryModelProfileService,
                executionResolver: new DiscoveryAIExecutionResolver(executionIdentityResolver),
                providerRouter: {
                  resolve: async (route) => providerRouter.resolveDiscovery(route),
                },
                budgetController: new DiscoveryBudgetControllerV1(
                  budget,
                  {
                    revision: 'discovery-token-estimator:v1',
                    estimateUpperBound: ({ request }) =>
                      Math.max(
                        1,
                        Math.ceil((request.systemInstruction.length + request.prompt.length) / 4),
                      ),
                  },
                  {
                    revision: 'discovery-cost-estimator:v1',
                    estimate: ({ inputTokenUpperBound, maxOutputTokens }) =>
                      inputTokenUpperBound + maxOutputTokens,
                  },
                  {
                    reserve: async (reservation) => {
                      if (!discoveryRuntimeRepository.reserveProviderCall) return 'NOT_FOUND';
                      return discoveryRuntimeRepository.reserveProviderCall({
                        ...executionContext.claim,
                        reservation: {
                          schemaVersion: '1.0.0',
                          projectId: executionContext.claim.projectId,
                          jobId: executionContext.claim.jobId,
                          runId: executionContext.claim.runId,
                          attemptId: executionContext.claim.attemptId,
                          reservationId: reservation.reservationId,
                          providerId: reservation.providerId,
                          modelId: reservation.modelId,
                          inputTokenUpperBound: reservation.inputTokenUpperBound,
                          maxOutputTokens: reservation.maxOutputTokens,
                          estimatedCostMicros: reservation.estimatedCostMicros,
                          state: 'RESERVED',
                          updatedAt: new Date().toISOString(),
                        },
                      });
                    },
                    finalize: async (reservation) => {
                      if (!discoveryRuntimeRepository.finalizeProviderCall) return 'NOT_FOUND';
                      return discoveryRuntimeRepository.finalizeProviderCall({
                        ...executionContext.claim,
                        reservationId: reservation.reservationId,
                        state: reservation.state,
                        actualInputTokens: reservation.actualInputTokens,
                        actualOutputTokens: reservation.actualOutputTokens,
                        actualCostMicros: reservation.actualCostMicros,
                        updatedAt: new Date().toISOString(),
                      });
                    },
                  },
                ),
              }),
            resolveSecurity: async ({ projectId }) => resolveOwnerDiscoverySecurity(projectId),
            findAuthoritativeEquivalent: async ({ projectId, candidate }) => {
              const projection = await compiledTruthRepository.findProjection(projectId);
              if (!projection) return false;
              const related = candidate.relatedResourceRefs.filter(
                (resource) => resource.projectId === projectId,
              );
              if (
                candidate.findingType === 'KNOWLEDGE_GAP' &&
                related.length > 0 &&
                related.every((resource) => {
                  const item = projection.items.find((entry) => entry.id === resource.resourceId);
                  return item?.source === 'APPROVED_KNOWLEDGE' && item.state !== 'CONFLICT';
                })
              ) {
                return true;
              }
              if (candidate.findingType !== 'RELATION_HYPOTHESIS') return false;
              const payload = candidate.payload;
              return projection.graph.edges.some((edge) => {
                const forward =
                  edge.from === payload.sourceEndpoint.resourceId &&
                  edge.to === payload.targetEndpoint.resourceId;
                const reverse =
                  edge.from === payload.targetEndpoint.resourceId &&
                  edge.to === payload.sourceEndpoint.resourceId;
                return (
                  edge.source === 'APPROVED_TYPED_EDGE' &&
                  edge.relationType === payload.proposedRelationType &&
                  ((payload.direction === 'UNDIRECTED' &&
                    edge.direction === 'UNDIRECTED' &&
                    (forward || reverse)) ||
                    (payload.direction === 'DIRECTED' && edge.direction === 'DIRECTED' && forward))
                );
              });
            },
            findAcceptedReviewResource: async ({ projectId, candidate }) => {
              const source = await frontendReviewDiscoveryCandidateReader.findByFinding?.(
                projectId,
                candidate.findingId,
                candidate.findingRevision,
              );
              if (
                source === undefined ||
                !('origin' in source) ||
                source.origin !== 'DERIVED_DISCOVERY'
              ) {
                return undefined;
              }
              return {
                reviewResourceId: source.reviewResourceId,
                reviewResourceRevision: source.resourceRevision,
              };
            },
            observeReconciliation: observeDiscoveryReconciliation,
          }),
          {
            workerId: `shotgun-discovery-${process.pid}-${randomUUID()}`,
            pollIntervalMs: Number.parseInt(process.env.DISCOVERY_WORKER_INTERVAL_MS ?? '1000', 10),
            leaseDurationMs: Number.parseInt(process.env.DISCOVERY_WORKER_LEASE_MS ?? '30000', 10),
            maxAttempts: Number.parseInt(process.env.DISCOVERY_WORKER_MAX_ATTEMPTS ?? '3', 10),
          },
        );
    const discoveryReentryRepository = recoveryHarness
      ? undefined
      : new PostgresDiscoveryReentryRepository(pool, {
          lifecycleRepository: discoveryFindingRepository,
        });
    const discoveryReentryFreshnessAuthority = new PostgresDiscoveryReentryFreshnessAuthority(
      pool,
      {
        knowledgeModelRepository,
        compiledTruthRepository,
        resolveSecurity: async ({ projectId }) => resolveOwnerDiscoverySecurity(projectId),
      },
    );
    const discoveryReentryFreshnessEvaluator = new DiscoveryReentryFreshnessEvaluator(
      discoveryReentryFreshnessAuthority,
    );
    const discoveryFeedbackRepository = new PostgresDiscoveryFeedbackRepository(pool, {
      semanticFamilyKeyResolver: async ({ projectId, findingId, findingRevision }) => {
        const source = await discoveryFindingRepository.findRevision({
          projectId,
          findingId,
          findingRevision,
        });
        return source === undefined ? undefined : discoverySemanticFamilyKeyV1(source);
      },
    });
    await discoveryFeedbackRepository.rebuildSemanticFamilyProjection();
    const frontendDiscoveryProductReadCoordinator = new FrontendDiscoveryProductReadCoordinator(
      createPostgresFrontendDiscoveryProductReadSource(pool, {
        evidenceRepository,
        resourceResolver: discoveryProductResourceResolver,
        sourceSecurityReader: originalAssetRepository,
        reviewReader: frontendReviewDiscoveryCandidateReader,
      }),
      {
        cursorCodec: createEncryptedDiscoveryProductCursorCodec(stagingSecret),
        graphReadiness: graphReadAdapter,
        activityRead: discoveryRuntimeRepository,
        feedbackRepository: discoveryFeedbackRepository,
        rankingAuthority: rankAcceptedDiscoveryCandidatesV1,
      },
    );
    const graphDiscoveryOverlayPort = createGraphDiscoveryOverlayPort({
      readFinding: async (scope, request) => {
        const context = scope.discoveryContext;
        if (!context || context.activeProject.id !== scope.activeProjectId) return undefined;
        const result = await frontendDiscoveryProductReadCoordinator.readFinding({
          principalId: scope.principalId,
          sessionId: scope.sessionId,
          activeProject: context.activeProject,
          accessibleProjects: context.accessibleProjects,
          accessRevision: scope.accessRevision,
          policyContextRevision: scope.policyContextRevision,
          accessScope: scope.accessScope,
          request: {
            schemaVersion: '1.0.0',
            findingId: request.findingId,
            findingRevision: request.findingRevision,
          },
        });
        return result.projectId === scope.activeProjectId ? result.finding : undefined;
      },
    });
    const graphStores = new PostgresFrontendKnowledgeGraphStores(pool);
    const graphReadDomain = createGraphReadDomain({
      readPort: graphReadAdapter,
      impactPort: graphReadAdapter,
      snapshotContextStore: graphStores,
      healthStore: graphStores,
      discoveryOverlayPort: graphDiscoveryOverlayPort,
    });
    const discoveryReentryWorker =
      recoveryHarness ||
      discoveryReentryRepository === undefined ||
      discoveryReviewResourceRepository === undefined
        ? undefined
        : new PersistentDiscoveryReentryWorker(
            new DiscoveryReentryConsumer(
              discoveryReentryRepository,
              new PostgresDiscoveryApprovedResourceRevisionResolver(pool, {
                canonicalKnowledgeRepository,
                knowledgeModelRepository,
                compiledTruthRepository,
              }),
              undefined,
              { freshnessEvaluator: discoveryReentryFreshnessEvaluator },
            ),
            {
              pollIntervalMs: Number.parseInt(
                process.env.DISCOVERY_REENTRY_WORKER_INTERVAL_MS ?? '1000',
                10,
              ),
              batchLimit: Number.parseInt(
                process.env.DISCOVERY_REENTRY_WORKER_BATCH_LIMIT ?? '25',
                10,
              ),
              reviewMaterializer: new DiscoveryReviewMaterializer(
                discoveryReentryRepository,
                discoveryReviewResourceRepository,
                discoveryReentryFreshnessEvaluator,
                discoveryReentryFreshnessAuthority,
              ),
              epistemicConsumer: new DiscoveryEpistemicReentryConsumer(
                discoveryReentryRepository,
                new PostgresDiscoveryApprovedResourceRevisionResolver(pool, {
                  canonicalKnowledgeRepository,
                  knowledgeModelRepository,
                  compiledTruthRepository,
                }),
                undefined,
                { freshnessEvaluator: discoveryReentryFreshnessEvaluator },
              ),
            },
          );
    const frontendKnowledgeDraftRepository = new PostgresFrontendKnowledgeDraftRepository(pool);
    const frontendReviewStore = new PostgresFrontendReviewRepository(pool);
    const frontendReviewAuthoringBridge = new PostgresDiscoveryAuthoringBridge(
      frontendKnowledgeDraftRepository,
    );
    const knowledgeResetPersistence = new PostgresKnowledgeResetPersistence(pool);
    const knowledgeResetRequestRepository: KnowledgeResetRequestRepositoryPort = {
      insertApproved: (input) => knowledgeResetPersistence.insertApproved(input),
      findById: (projectId, requestId) => knowledgeResetPersistence.findById(projectId, requestId),
      findByIdempotencyKey: (projectId, idempotencyKey) =>
        knowledgeResetPersistence.findByIdempotencyKey(projectId, idempotencyKey),
    };
    const sourceKnowledgeResetCoordinator = recoveryHarness
      ? undefined
      : createKnowledgeResetCoordinator({
          projectState: knowledgeResetPersistence,
          requests: knowledgeResetRequestRepository,
          configurationFingerprint: knowledgeResetPersistence,
          impact: new PostgresKnowledgeResetImpactInspector(pool),
        });

    application = await createApplication({
      surferRuntime: surferEngine.knowledge,
      onSurferMeaningAsk: meaningLaunch?.accept,
      onSurferInspectionSource: inspectionLaunch?.accept,
      connectorRuntimeState: new PostgresConnectorRuntimeState(pool),
      projectAdminRepository,
      projectBootstrapUnitOfWork: new PostgresProjectBootstrapUnitOfWork(pool),
      projectTombstoneStore: new PostgresProjectTombstoneStore(pool),
      settingsRepository,
      aiSettingsBackend: recoveryHarness ? undefined : aiSettingsBackend,
      semanticEmbeddingProfile: recoveryHarness ? undefined : semanticProfileService,
      semanticEmbeddingRegistry: recoveryHarness ? undefined : semanticEmbeddingRegistry,
      semanticEmbeddingResolver: recoveryHarness ? undefined : semanticAuthorityResolver,
      providerExternalTransferApprovals: recoveryHarness ? undefined : providerApprovalService,
      frontendCommandGateway: commandGateway,
      activityExternalActionBoundary: new PostgresExternalActionStore(pool),
      typedPropositionConflictRuleRepository,
      typedPropositionConflictAssertionRepository,
      discoveryFeedbackRepository,
      frontendKnowledgeDraftRepository,
      frontendReviewAuthoringBridge,
      frontendKnowledgeDraftTargetResolver: new PostgresFrontendKnowledgeDraftTargetResolver(pool),
      frontendReviewDraftSourceReader: createPostgresReviewDraftSourceReader(pool),
      frontendReviewDiscoveryCandidateReader,
      frontendDiscoveryProductReadCoordinator,
      frontendDiscoveryFindingLifecycleService: discoveryFindingLifecycleService,
      graphReadDomain,
      discoveryReentryFreshnessEvaluator,
      askCommandCoordinator,
      frontendProductReadCoordinatorFactory: (
        connector,
        actionCenterProjection,
        frontendSourcesReadCoordinator,
      ) =>
        new FrontendProductReadCoordinator(
          new InMemoryGlobalShellProjection(
            undefined,
            async (input) => {
              if (!input.activeProject) return undefined;
              return frontendSourcesReadCoordinator.countUniqueSources({
                principalId: input.principalId,
                sessionId: input.sessionId,
                authorizedProjectId: input.activeProject.id,
                accessScopes: input.accessScope ?? [],
                sensitivityClearance: input.activeProject.sensitivityClearance,
                accessRevision: input.accessRevision,
                policyContextRevision: input.policyContextRevision,
              });
            },
            true,
          ),
          actionCenterProjection,
          new InMemoryBackgroundSummaryProjection(),
          new InMemoryNotificationSummaryProjection(),
          new PostgresSourceLibraryGlobalSearch(frontendSourcesReadCoordinator),
          new InMemoryRouteGuardProjection(undefined, true),
          askWorkspaceProjection,
          new PostgresKnowledgeWorkspaceProjection({
            query: async <TResult>({
              envelope,
            }: Parameters<KnowledgeWorkspaceQueryExecutor['query']>[0]) =>
              (await connector.query<TResult>(envelope)).result.payload,
          }),
        ),
      intakeRepository: new PostgresIntakeRepository(pool),
      originalAssetRepository,
      assetStorage,
      ...(imageObservationLedger
        ? { sourcesImageRead: { imageValidator: transformer, imageObservationLedger } }
        : {}),
      transformationRepository,
      evidenceRepository,
      aiProviderRepository: new PostgresAIProviderCallRepository(pool),
      candidateRepository: new PostgresCandidateRepository(pool),
      validationRepository: new PostgresValidationRepository(pool),
      comparisonRepository: new PostgresComparisonRepository(pool),
      comparisonV2Repository: new PostgresComparisonV2Repository(pool),
      changeSetReviewRepository: new PostgresChangeSetReviewRepository(pool),
      changeSetReviewV2Repository: new PostgresChangeSetReviewV2Repository(pool),
      canonicalSnapshot: canonicalKnowledgeRepository,
      canonicalKnowledgeRepository,
      searchProjectionRepository,
      knowledgeModelRepository,
      compiledTruthRepository,
      semanticCorpusSourceSnapshotReader,
      discoveryRuntimeRepository,
      discoveryScheduleRepository: new PostgresDiscoveryScheduleRepository(pool),
      discoverySchedulerIntervalMs: recoveryHarness ? false : 30_000,
      ...(discoveryExecutionWorker === undefined ? {} : { discoveryExecutionWorker }),
      ...(discoveryReentryWorker === undefined ? {} : { discoveryReentryWorker }),
      discoverySemanticIndexRepository: semanticIndexRepository,
      semanticRetriever,
      semanticActiveGenerationReader,
      semanticProjectionRefresh,
      hybridRetrievalCoordinator,
      actionCandidateRepository: new PostgresActionCandidateRepository(pool),
      actionExecutionRepository: new PostgresActionExecutionRepository(pool),
      authRepository,
      ...(sourceKnowledgeResetCoordinator === undefined ? {} : { sourceKnowledgeResetCoordinator }),
      production,
      frontendReviewStore,
      activitySourcesRead: new PostgresSourcesActivityRead(pool, sourcesProductService),
      activityAskRead: new PostgresAskActivityRead(pool),
      activityDiscoveryRead: discoveryRuntimeRepository,
      activityDiscoveryFindingRead: discoveryActivityFindingRead,
      activityReadModelStore: createPostgresActivityReadModelStore(pool),
      historyReadModelStore: createPostgresHistoryReadModelStore(pool),
      historyPayloadStates: {
        CANONICAL: new PostgresPayloadStateStore(pool, 'CANONICAL'),
        REVIEW: new PostgresPayloadStateStore(pool, 'REVIEW'),
        EXTERNAL_ACTION: new PostgresPayloadStateStore(pool, 'EXTERNAL_ACTION'),
        SETTINGS: new PostgresPayloadStateStore(pool, 'SETTINGS'),
      },
      historyReviewBoundary: new PostgresFrontendReviewRepository(pool),
      policyHistoryRead: new PostgresPolicyHistoryReadAdapter(pool),
      actionConnector: new FakeDraftActionConnector(),
      textDiff: new JsDiffAdapter(),
      transformer,
      evidenceLocator: plainTextAdapter,
      aiProvider: aiProvider,
      askAnswerExecution: surferEngine.answers,
      aiProviderPolicy: {
        // The request-time Stage 4 resolver is the governing private-data
        // authority. This flag is only the legacy module-level safety floor;
        // it must not be used as a provider bypass.
        allowPrivate: true,
        allowRestricted: false,
        maxAttempts: 2,
      },
      aiProviderExecutionResolver: stage4AIExecutionResolver,
      comparisonV2ExecutionResolver: stage4AIExecutionResolver,
      // LPA-WP4 (D03/D04): serve the built SPA from the same origin.
      ...(options.spaDirectory === undefined ? {} : { spaDirectory: options.spaDirectory }),
      // LPA-WP5 (D12 recovery harness): optional recovery worker override.
      ...(options.recoveryIntervalMs === undefined
        ? {}
        : { canonicalProjectionRecoveryIntervalMs: options.recoveryIntervalMs }),
      ...(options.actionFeedbackOutboxIntervalMs === undefined
        ? recoveryHarness
          ? { actionFeedbackOutboxIntervalMs: false }
          : {}
        : { actionFeedbackOutboxIntervalMs: options.actionFeedbackOutboxIntervalMs }),
      // R3-1: recovery harness runs ONLY the Canonical Projection Recovery —
      // the AI Durable Materialization Recovery is disabled for recovery-only
      // composition. The normal launch keeps it enabled (default true).
      ...(options.aiDurableMaterializationRecoveryEnabled === undefined
        ? {}
        : {
            aiDurableMaterializationRecoveryEnabled:
              options.aiDurableMaterializationRecoveryEnabled,
          }),
      cleanupStack,
    });
    const runningApplication = application!;
    const reportStage3Recovery = async (observation: {
      readonly status: 'EMPTY' | 'SUCCEEDED' | 'FAILED' | 'DEFERRED' | 'BREAKER_OPEN';
      readonly code?: string;
    }): Promise<void> => {
      const previous = runningApplication.state.recoveryRegistry.get(
        RECOVERY_RUNNER_IDS.SOURCES_STAGE3,
      );
      const now = new Date().toISOString();
      const deferred = observation.status === 'DEFERRED';
      const breakerOpen = observation.status === 'BREAKER_OPEN';
      const failed = observation.status === 'FAILED' || breakerOpen;
      const retryable = breakerOpen || observation.code?.includes('RETRYABLE') === true;
      const safeCode = breakerOpen
        ? 'STAGE3_RECOVERY_BREAKER_OPEN'
        : (observation.code ?? 'STAGE3_RECOVERY_FAILED');
      runningApplication.state.recoveryRegistry.record({
        runnerId: RECOVERY_RUNNER_IDS.SOURCES_STAGE3,
        executionStatus: failed ? 'FAILED_TO_RUN' : 'COMPLETED',
        outcome: failed ? 'DEGRADED' : 'HEALTHY',
        freshness: 'CURRENT',
        readinessImpact: failed ? 'DEGRADED' : 'NONE',
        startedAt: previous?.startedAt ?? now,
        completedAt: now,
        ...(failed || deferred ? {} : { lastSuccessAt: now }),
        scannedCount:
          (previous?.scannedCount ?? 0) +
          (observation.status === 'EMPTY' || observation.status === 'DEFERRED' || breakerOpen
            ? 0
            : 1),
        succeededCount:
          (previous?.succeededCount ?? 0) + (observation.status === 'SUCCEEDED' ? 1 : 0),
        retryableCount: (previous?.retryableCount ?? 0) + (failed && retryable ? 1 : 0),
        terminalCount: (previous?.terminalCount ?? 0) + (failed && !retryable ? 1 : 0),
        outcomeUnknownCount: previous?.outcomeUnknownCount ?? 0,
        safeCodes: failed ? [...new Set([...(previous?.safeCodes ?? []), safeCode])] : [],
      });
    };
    stage4Publisher.current = async (input) => {
      await prepareIndexedFarPdfPolicy(pool, input);
      await surferEngine.onSourceIndexed({
        projectId: input.projectId,
        sourceId: input.sourceId,
        sourceVersionId: input.sourceVersionId,
        revisionId: input.revisionId,
        evidenceCount: input.evidenceCount,
      });
      wakeReplacementEvaluation?.(input.projectId);
      const delivery = await runningApplication.kernel.connector.publishEvent({
        messageId: randomUUID(),
        messageType: 'EvidenceIndexed',
        messageKind: 'event',
        schemaVersion: '1.0.0',
        producerModule: 'sources-stage3-pipeline',
        producerVersion: '1.0.0',
        correlationId: `sources-stage3:${input.projectId}:${input.sourceVersionId}`,
        projectId: input.projectId,
        actor: { type: 'service', id: 'sources-stage3-pipeline' },
        security: {
          accessScope: [...input.accessScope],
          sensitivity: input.sensitivity,
          dataClassification: input.dataClassification,
        },
        idempotencyKey: `evidence-indexed:${input.projectId}:${input.revisionId}`,
        payload: {
          revisionId: input.revisionId,
          sourceVersionId: input.sourceVersionId,
          evidenceCount: input.evidenceCount,
          reusedCount: input.reusedCount,
        },
        createdAt: new Date().toISOString(),
        traceId: randomUUID(),
      });
      const failed = delivery.consumers.find((consumer) => consumer.status === 'dead-letter');
      if (failed) {
        const code = failed.errorCode;
        const outcomeUnknown = code === 'TIMEOUT' || code === 'OUTCOME_UNKNOWN';
        throw new ShotgunError({
          code: outcomeUnknown
            ? 'OUTCOME_UNKNOWN'
            : code === 'POLICY_DENIED' || code === 'VALIDATION_ERROR' || code === 'CONFLICT'
              ? code
              : 'TERMINAL_FAILURE',
          safeMessage: outcomeUnknown
            ? 'Stage 4 continuation outcome requires reconciliation.'
            : `Stage 4 continuation failed for ${failed.consumerId}.`,
          module: 'shotgun-app',
          operation: 'publish-evidence-indexed',
        });
      }
    };
    // Recovery verification is intentionally limited to Canonical Projection
    // recovery.  Do not claim or publish pending Stage 4 work against the
    // restored database while the recovery harness is running.
    cleanupStack.add('Surfer engine execution host', () => surferEngine.stop());
    await surferEngine.startLearning();
    if (!recoveryHarness) {
      const sourceRefresh = createSourceRefreshRuntime({
        pool,
        auth: authRepository,
        settings: settingsRepository,
        ownerAccountId: configuration.runtimeOwnerAccountId,
        executionResolver: stage4AIExecutionResolver,
        commandGateway,
        staging,
        product: sourcesProductService,
      });
      if (options.sourceRefreshIntervalMs !== false) {
        cleanupStack.add(
          'URL source freshness worker',
          await startSourceRefreshWorker(sourceRefresh, options.sourceRefreshIntervalMs),
        );
      }
      const stage3RecoveryDispatcher = new SourcesStage3RecoveryDispatcher(
        stage3Progress,
        sourcesStage3Pipeline,
        {
          reporter: { report: reportStage3Recovery },
          reconcileCompleted: () => sourcesProductService.reconcileCompletedAutomaticSubmissions(),
        },
      );
      cleanupStack.add(
        'Sources Stage 3 recovery worker',
        await stage3RecoveryDispatcher.startWorker(),
      );
      const stage4Dispatcher = new SourcesStage4ContinuationDispatcher(
        stage4ContinuationStore,
        sourcesStage4Continuation,
      );
      cleanupStack.add('Sources Stage 4 continuation worker', await stage4Dispatcher.startWorker());
    }
    if (!recoveryHarness) await surferEngine.startKnowledgeWorkers(async (register) => {
      register(
        'VP candidate policy refresh worker',
        await startVPCandidatePolicyRefreshWorker(pool, runningApplication.kernel.connector),
      );
      register(
        'VP direct assertion ledger worker',
        await surferEngine.knowledge.startAssertionLedger(),
      );
      if (isolatedRelationPolicy) {
        const authorityPool = createPostgresPool(
          environment.VP_GLOBAL_RELATION_BUDGET_DATABASE_URL!,
        );
        register('VP isolated Fake global authority pool', () => authorityPool.end());
        const globalBudget = new PostgresGlobalRelationBudget(authorityPool, {
          storeId: environment.VP_GLOBAL_RELATION_BUDGET_STORE_ID ?? '',
          authorityId: environment.VP_GLOBAL_RELATION_BUDGET_AUTHORITY_ID ?? '',
          provider: 'isolated-fake',
          accountFingerprint: isolatedRelationPolicy.accountFingerprint,
          dailyLimit: 100,
        });
        await globalBudget.status();
        const revision = isolatedRelationPolicy.revision;
        const projectId = isolatedRelationPolicy.projectId;
        const fakeProvider = isolatedRelationPolicy.fakeProvider;
        const executionIdentity = Object.freeze({ ...isolatedRelationPolicy.executionIdentity });
        const productJobs = new PostgresIsolatedNegativeKnowledgeJobs(
          pool,
          'ISOLATED_FAKE',
          revision,
          projectId,
        );
        await productJobs.bindPolicy({
          expectedPreviousRevision: isolatedRelationPolicy.expectedPreviousRevision,
        });
        await productJobs.recoverExpiredExecutions();
        register(
          'VP product Fake frontier discovery',
          startVPFrontierDiscovery(productJobs, revision, 1_000),
        );
        const fakeResolver: AIProviderExecutionResolverPort = {
          resolve: async (request) => {
            if (request.projectId !== projectId || request.existingIdentity !== undefined)
              throw new Error('Product Fake execution identity is outside its bound project.');
            const standing = await standingPolicy.getCurrent(projectId);
            if (!standing?.enabled)
              throw new Error('Product Fake relation egress requires standing processing policy.');
            return { adapter: fakeProvider, executionIdentity };
          },
        };
        const relationResolver = executionBoundRelationResolver(
          fakeResolver,
          productJobs,
          globalBudget,
          {
            requiredProvider: 'isolated-fake',
            verifyCredential: async (identity, resolvedProjectId, adapter) => {
              if (
                resolvedProjectId !== projectId ||
                adapter !== fakeProvider ||
                identity.providerId !== 'isolated-fake' ||
                identity.modelId !== fakeProvider.identity.model ||
                identity.credentialId !== fakeProvider.accountId ||
                identity.providerPolicyFingerprint !== `sha256:${fakeProvider.accountFingerprint}`
              )
                throw new Error('RELATION_BUDGET_PAUSED: Fake account identity mismatch');
            },
          },
        );
        const worker = new VPRelationJobWorker(
          productJobs,
          new DurableIsolatedExplicitNegativeRouter(
            relationResolver,
            executionBoundRelationLedger(productJobs),
            { mode: 'PRODUCT_FAKE', revision },
          ),
          async (job) =>
            job.projectId === projectId &&
            job.left.sensitivity !== 'restricted' &&
            job.right.sensitivity !== 'restricted' &&
            job.left.accessScope.length > 0 &&
            job.left.accessScope.every((entry) => job.right.accessScope.includes(entry)) &&
            Boolean((await standingPolicy.getCurrent(projectId))?.enabled),
          revision,
          1_000,
          1,
          'FRONTIER',
        );
        const dispatcher = new ExecutionBoundVPRelationDispatcher(
          worker,
          globalBudget,
          'shotgun-app-isolated-fake',
          productJobs,
        );
        register('VP product Fake relation worker', await dispatcher.startWorker(1_000));
      } else {
        // DeepSeek is the sole semantic decision provider until Jev can be
        // evaluated. The existing project AI resolver enforces credentials,
        // standing policy, deployment egress and the DeepSeek-only provider pin.
        const vpRelationJobs = new PostgresVPRelationJobs(
          pool,
          Number(process.env.VP_MAX_DAILY_RELATION_PROVIDER_ATTEMPTS ?? '100'),
          Number(process.env.VP_MAX_RELATION_JOB_ATTEMPTS ?? '3'),
          true,
          true,
        );
        await vpRelationJobs.recoverExpiredExecutions();
        register(
          'VP candidate discovery',
          startVPFrontierDiscovery(vpRelationJobs, 'vp-deepseek-relation-v6-evidence-context'),
        );
        const relationFingerprint =
          process.env.VP_GLOBAL_RELATION_BUDGET_ACCOUNT_FINGERPRINT?.trim() ?? '';
        let relationBudget: ReturnType<typeof globalRelationBudgetFromEnvironment> | undefined;
        try {
          relationBudget = globalRelationBudgetFromEnvironment(databaseUrl, relationFingerprint);
          const globalBudget: PostgresGlobalRelationBudget = relationBudget.budget;
          await globalBudget.status();
        } catch (error) {
          await relationBudget?.close();
          relationBudget = undefined;
          console.warn(
            '[vp-relation-jobs] RELATION_BUDGET_PAUSED: global authority unavailable',
            error,
          );
        }
        if (relationBudget) {
          register('VP global relation budget pool', relationBudget.close);
          const globalBudget = relationBudget.budget;
          const relationResolver = executionBoundRelationResolver(
            stage4AIExecutionResolver,
            vpRelationJobs,
            globalBudget,
            {
              requiredProvider: 'deepseek',
              verifyCredential: async (identity, projectId, adapter) => {
                if (
                  !(adapter instanceof CredentialBackedAIProviderAdapter) ||
                  identity.providerId !== 'deepseek'
                )
                  throw new Error('RELATION_BUDGET_PAUSED: provider context mismatch');
                return adapter.captureSingleUse((secret, metadata) => {
                  if (
                    metadata.projectId !== projectId ||
                    metadata.providerId !== identity.providerId ||
                    metadata.credentialId !== identity.credentialId ||
                    metadata.credentialRevision !== identity.credentialRevision ||
                    relationCredentialFingerprint(secret) !== relationFingerprint
                  ) {
                    throw new Error('RELATION_BUDGET_PAUSED: credential account mismatch');
                  }
                });
              },
            },
          );
          const vpRelationWorker = new VPRelationJobWorker(
            vpRelationJobs,
            new VPRelationDecisionRouter(
              undefined,
              new GeneralAIVPDecisionAdapter(
                relationResolver,
                executionBoundRelationLedger(vpRelationJobs),
              ),
              {
                revision: 'vp-deepseek-relation-v6-evidence-context',
                minimumChoiceProbability: 0.9,
                maximumDeepAnalysisScore: 0,
                maximumInputTokens: 4_000,
                maximumOutputTokens: 256,
              },
            ),
            async (job) =>
              job.left.sensitivity !== 'restricted' &&
              job.right.sensitivity !== 'restricted' &&
              job.left.accessScope.length > 0 &&
              job.left.accessScope.every((entry) => job.right.accessScope.includes(entry)),
            'vp-deepseek-relation-v6-evidence-context',
            60_000,
            1,
            'FRONTIER',
          );
          const budgetedWorker = new ExecutionBoundVPRelationDispatcher(
            vpRelationWorker,
            globalBudget,
            'shotgun-app',
            vpRelationJobs,
          );
          register('VP DeepSeek relation worker', await budgetedWorker.startWorker(60_000));
        }
      }
    });
    const { server } = application;

    const askWorkerStarted = await surferEngine.startAnswers();

    let closed = false;
    let listening = false;
    const close = async (): Promise<void> => {
      if (closed) return;
      closed = true;
      // Mark intent before server.close() begins waiting on in-flight work.
      // The maintenance session may disconnect while that async shutdown is
      // still draining, and that disconnect is expected rather than fatal.
      runtimeMaintenanceSession.beginExpectedShutdown();
      await server.close();
    };
    const listen = async (): Promise<void> => {
      if (listening) return;
      listening = true;
      await server.listen({ host, port });
    };
    const handle: ShotgunApplicationHandle = {
      server,
      host,
      port,
      url: `http://${host}:${port}`,
      recoveryState: runningApplication.state.canonicalProjectionRecovery,
      askWorkerStarted,
      readCanonicalProjectIds: () => runningApplication.repositories.canonical.listProjectIds(),
      listen,
      close,
    };
    // LPA-WP4 (D09): idempotent SIGINT/SIGTERM shutdown (duplicate signals or a
    // close path overlapping a signal can never double-close resources).
    if (!options.noSignals) {
      const removeSignalShutdown = installSignalShutdown({
        close,
        exit: (code) => process.exit(code),
      });
      cleanupStack.add('process signal handlers', removeSignalShutdown);
    }
    return handle;
  } catch (error) {
    // R3-4: startup failure and normal close share the exact same cleanup
    // authority. Preserve the original error while keeping cleanup safe.
    try {
      runtimeMaintenanceSession.beginExpectedShutdown();
      if (application !== undefined) {
        await application.server.close();
      }
      await cleanupStack.close();
      if (runtimeMaintenanceClientConnected) {
        await runtimeMaintenanceClient.end();
        runtimeMaintenanceClientConnected = false;
      }
    } catch {
      // CleanupAggregateError is intentionally not chained into the startup
      // error because it may contain implementation-specific details.
    }
    throw error;
  }
};

/**
 * LPA-WP5 (D12): bounded recovery harness — builds the SAME canonical
 * composition against a restored target database and runs the existing
 * STARTUP Canonical Projection Recovery exactly once (periodic worker off, no
 * signal handlers). The caller must `close()` to release the pool/resources.
 * No new recovery algorithm is introduced — the existing Stage 12.1 path is
 * reused (ADR-097).
 */
export const startRecoveryApplication = async (
  options: RecoveryApplicationOptions,
): Promise<ShotgunApplicationHandle> =>
  startShotgunApplication({
    databaseUrl: options.databaseUrl,
    assetRoot: options.assetRoot,
    environment: options.environment,
    stagingSecret: options.stagingSecret,
    environmentProfile: 'recovery',
    recoveryIntervalMs: false,
    noSignals: true,
    disableAskWorker: true,
    aiDurableMaterializationRecoveryEnabled: false,
  });
