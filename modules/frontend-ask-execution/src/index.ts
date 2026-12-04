import type { SurferAskMeaningProposalReceipt } from '../../../packages/contracts/src/surfer-ask-discovery.js';
import { randomUUID } from 'node:crypto';
import { readSurferAttachedPolicyEvidence, type SurferAskMemoryContext } from '../../../packages/contracts/src/surfer-ask-memory.js';
import { SURFER_BUILDING_ENERGY_DOMAIN, SURFER_BUILDING_ENERGY_SCORE } from '../../../packages/contracts/src/surfer-building-energy.js';
import { SURFER_NHC_ADVISORY_DOMAIN, SURFER_NHC_SUSTAINED_WIND } from '../../../packages/contracts/src/surfer-nhc-advisory.js';
import {
  SURFER_PUMP_REVIEW_PROVIDER,
  readSurferPumpReviewQuestion,
  type SurferAskPumpReview,
} from '../../../packages/contracts/src/surfer-ask-pump-review.js';

import {
  ShotgunError,
  ASK_REVIEWED_PDF_COMPARISON_MODEL,
  type AskAnswerExportFormat,
  type AskAnswerFeedbackKind,
  type AskAnswerRunEventView,
  type AskAnswerRunProvider,
  type AskAnswerRunRetryMode,
  type AskAnswerRunSnapshot,
  type AskAnswerRunUsage,
  type AskAnswerRunState,
  type AskAnswerRunFailure,
  type AskAnswerRunExportView,
  type AskAnswerRunFeedbackView,
  type AskAnswerRunTransitionSeedRequest,
  type AskTransitionSeedKind,
  type AskTransitionSeedPayload,
  type AskTransitionSeedView,
  type AskCitationView,
  type AskGeneratedImageObservationReference,
  type AskCapability,
  type ExternalSourceFreshnessView,
  type AskProviderPolicyResolverPort,
  type ReviewedPdfTemperatureScope,
  sha256Text,
  stableJson,
} from '../../../packages/contracts/src/index.js';

export const ASK_EXECUTION_COMMAND_TYPES = {
  cancel: 'ask.answer-run.cancel.v1',
  retry: 'ask.answer-run.retry.v1',
  export: 'ask.answer-run.export.v1',
  feedback: 'ask.answer-run.feedback.v1',
  transitionSeed: 'ask.answer-run.transition-seed.v1',
} as const;

export type AskExecutionScope = {
  readonly principalId: string;
  readonly projectId: string;
  readonly accessRevision: string;
  readonly policyContextRevision: string;
  readonly sensitivityClearance: 'public' | 'internal' | 'private' | 'restricted';
  /** Server-derived membership scopes used by authoritative context resolution. */
  readonly accessScope?: readonly string[];
};

export type AskExecutionEvidence = {
  readonly evidenceId: string;
  readonly sourceId: string;
  readonly sourceVersionId: string;
  readonly exactQuote: string;
  readonly sensitivity: AskExecutionScope['sensitivityClearance'];
  /** Page locations explicitly preserved by the SourceMap for this Evidence span. */
  readonly pageNumbers?: readonly number[];
  readonly externalSourceFreshness?: ExternalSourceFreshnessView;
};

export type AskKnowledgeSnapshot = {
  /** Monotonic project epoch observed with this shortlist. */
  readonly knowledgeEpoch: string;
  /** Digest of the accessible latest SourceVersions at the same read point. */
  readonly sourceWatermark: string;
};

export type AskKnowledgeEvidenceSearchResult = AskKnowledgeSnapshot & {
  readonly evidenceIds: readonly string[];
  readonly generatedObservations?: readonly AskExecutionGeneratedImageObservation[];
};

/** Minimal SQL boundary used to keep a VP freshness check in its caller's transaction. */
export type AskKnowledgeQueryExecutor = {
  query<T extends Record<string, unknown> = Record<string, unknown>>(
    text: string,
    values?: unknown[],
  ): Promise<{ readonly rows: readonly T[] }>;
};

/** VP is the authoritative knowledge read boundary for AUTO_PROJECT_KNOWLEDGE. */
export type AskKnowledgeEvidenceSearchPort = {
  search(input: {
    readonly projectId: string;
    readonly question: string;
    readonly accessScope: readonly string[];
    readonly authorizedSensitivities: readonly AskExecutionScope['sensitivityClearance'][];
    readonly limit: number;
    /** Optional caller transaction for a stable Ask resolution and claim. */
    readonly queryExecutor?: AskKnowledgeQueryExecutor;
  }): Promise<AskKnowledgeEvidenceSearchResult>;
  isSnapshotCurrent(input: {
    readonly projectId: string;
    readonly question: string;
    readonly accessScope: readonly string[];
    readonly authorizedSensitivities: readonly AskExecutionScope['sensitivityClearance'][];
    readonly snapshot: AskKnowledgeSnapshot;
    readonly evidenceIds: readonly string[];
    readonly generatedObservationIds?: readonly string[];
    readonly limit: number;
    readonly queryExecutor?: AskKnowledgeQueryExecutor;
  }): Promise<boolean>;
};

export type AskExecutionSourceVersionContext = {
  readonly kind: 'SOURCE_VERSION';
  readonly sourceId: string;
  readonly sourceVersionId: string;
  readonly contentHash: string;
  readonly mediaType: 'text/plain';
  readonly text: string;
  readonly sensitivity: AskExecutionScope['sensitivityClearance'];
};

export type AskExecutionContextItem =
  | ({ readonly kind: 'EVIDENCE' } & AskExecutionEvidence)
  | AskExecutionSourceVersionContext
  | AskExecutionGeneratedImageObservation;

export type AskExecutionGeneratedImageObservation = AskGeneratedImageObservationReference & {
  readonly sensitivity: AskExecutionScope['sensitivityClearance'];
};

export type AskSourceVersionContextReaderPort = {
  resolve(input: {
    readonly scope: AskExecutionScope;
    readonly sourceId: string;
    readonly sourceVersionId: string;
  }): Promise<AskExecutionSourceVersionContext | undefined>;
};

export type AskAnswerProviderCitation = {
  readonly evidenceId: string;
};

export type AskAnswerProviderRequest = {
  readonly surferMemory?: SurferAskMemoryContext;
  readonly answerRunId: string;
  readonly question: string;
  readonly mode: AskAnswerRunSnapshot['mode'];
  readonly context: readonly AskExecutionContextItem[];
  readonly resolvedContextDigest: string;
  readonly queryPlanRevision: string;
  readonly dataPolicyVersion: string;
  readonly effectiveProviderPolicy: {
    readonly eligible: boolean;
    readonly policyFingerprint: string;
  };
  /** Immutable server-owned identity captured before the provider call. */
  readonly executionPin?: AIExecutionPin;
  readonly signal: AbortSignal;
  readonly onPartial: (partialText: string) => Promise<void>;
};

export type AskAnswerProviderResult = {
  readonly meaningProposal?: SurferAskMeaningProposalReceipt;
  readonly answer: string;
  readonly citations: readonly AskAnswerProviderCitation[];
  readonly generatedObservationReferences?: readonly { readonly observationId: string }[];
  readonly answerSupportStatus?: 'SUPPORTED' | 'NO_SUPPORTED_ANSWER';
  readonly providerResponseId?: string;
  readonly provider: AskAnswerRunProvider;
  readonly usage?: AskAnswerRunUsage;
};

export type AskAnswerProviderPort = {
  readonly identity: AskAnswerRunProvider & { readonly dataPolicyVersion: string };
  execute(request: AskAnswerProviderRequest): Promise<AskAnswerProviderResult>;
};

export type AskExecutionAttemptKind = 'INITIAL' | 'RETRY_SAME_CONTEXT' | 'RETRY_CURRENT_POLICY';

export type AIExecutionPin = {
  readonly answerRunId: string;
  readonly projectId: string;
  readonly providerId: string;
  readonly modelId: string;
  readonly aiConfigurationRevision: number;
  readonly credentialId: string;
  readonly credentialRevision: number;
  readonly initialProviderPolicyFingerprint: string;
  readonly createdAt: string;
};

export type AskExecutionAttempt = {
  readonly attemptId: string;
  readonly attemptNumber: number;
  readonly kind: AskExecutionAttemptKind;
  readonly accessRevision: string;
  readonly policyContextRevision: string;
  readonly resolvedContextDigest: string;
  readonly queryPlanRevision: string;
  readonly vpKnowledgeEpoch?: string;
  readonly vpSourceWatermark?: string;
  readonly resolvedSensitivity: AskExecutionScope['sensitivityClearance'];
  readonly dataPolicyVersion?: string;
  readonly effectiveProviderPolicyFingerprint?: string;
  readonly executionPin?: AIExecutionPin;
  readonly providerId?: string;
  readonly modelId?: string;
  readonly aiConfigurationRevision?: number;
  readonly credentialId?: string;
  readonly credentialRevision?: number;
  readonly initialProviderPolicyFingerprint?: string;
  readonly providerResponseId?: string;
  readonly leaseOwner?: string;
};

export type AskWorkerLeaseState = 'OWNED' | 'CANCEL_REQUESTED' | 'LEASE_LOST' | 'TERMINAL';

export type AskExecutionContextStatus = 'SUPPORTED' | 'NO_SUPPORTED_ANSWER';

/**
 * Terminal AnswerRun capabilities are derived from the authoritative context
 * support state, never from browser-visible proposal capabilities. A negative
 * answer is exportable, but it must not seed any governed proposal transition.
 */
export const askSucceededCapabilitiesForContextStatus = (
  contextStatus: AskExecutionContextStatus,
): readonly AskCapability[] =>
  contextStatus === 'NO_SUPPORTED_ANSWER'
    ? ['EXPORT']
    : ['EXPORT', 'CREATE_INTAKE_DRAFT', 'CREATE_DRAFT_CHANGE_SET', 'PROPOSE_DIRECTIVE'];

export const normalizeAskAnswerRunCapabilities = (
  snapshot: AskAnswerRunSnapshot,
  contextStatus: AskExecutionContextStatus,
  hasGeneratedImageContext = false,
): AskAnswerRunSnapshot =>
  snapshot.state === 'SUCCEEDED'
    ? {
        ...snapshot,
        capabilities: hasGeneratedImageContext
          ? ['EXPORT']
          : askSucceededCapabilitiesForContextStatus(contextStatus),
      }
    : snapshot;

export type AskExecutionRunContext = {
  readonly snapshot: AskAnswerRunSnapshot;
  readonly evidence: readonly AskExecutionEvidence[];
  readonly context: readonly AskExecutionContextItem[];
  readonly contextStatus: AskExecutionContextStatus;
  readonly resolvedContextDigest: string;
  readonly queryPlanRevision: string;
  readonly vpKnowledgeEpoch?: string;
  readonly vpSourceWatermark?: string;
  readonly executionPin?: AIExecutionPin;
  readonly reviewedPdfComparison?: readonly AskReviewedPdfComparisonItem[];
};

export type AskReviewedPdfComparisonTarget = Pick<ReviewedPdfTemperatureScope, 'test'> &
  Partial<Pick<ReviewedPdfTemperatureScope, 'attempt' | 'operatingMode'>>;

export type AskReviewedPdfComparisonItem =
  | {
      readonly evidenceId: string;
      readonly scope: ReviewedPdfTemperatureScope;
      readonly temperature: { readonly value: number; readonly unit: 'degF' | 'degC' } | null;
    }
  | {
      readonly evidenceId: null;
      readonly scope: AskReviewedPdfComparisonTarget;
      readonly temperature: null;
    };

export type AskClaimedExecution = {
  readonly attempt: AskExecutionAttempt;
  readonly context: AskExecutionRunContext;
};
export type AskMemoryContextPort = {
  prepare(
    scope: AskExecutionScope,
    claimed: AskClaimedExecution,
    options?: { validateBeforeDispatch: true },
  ): Promise<SurferAskMemoryContext>;
  validate(
    scope: AskExecutionScope,
    claimed: AskClaimedExecution,
    context: SurferAskMemoryContext,
  ): Promise<void>;
};

export type AskExecutionIdentityResolverPort = {
  resolveInitialAIExecutionIdentity(input: {
    readonly principalId: string;
    readonly projectId: string;
    readonly answerRunId: string;
    readonly authorizedContext: AskExecutionRunContext;
  }): Promise<AIExecutionPin>;
  /** Revalidates this exact credential revision; it must never return a newer revision. */
  revalidatePinnedCredential(input: {
    readonly principalId: string;
    readonly projectId: string;
    readonly answerRunId: string;
    readonly executionPin: AIExecutionPin;
  }): Promise<boolean | { readonly available: boolean }>;
};

/**
 * Request-time provider selection. The router is deliberately keyed by the
 * immutable A5 pin, never by Browser input or startup configuration.
 */
export type AskAnswerProviderRouterPort = {
  resolve(input: {
    readonly scope: AskExecutionScope;
    readonly executionPin: AIExecutionPin;
  }): Promise<AskAnswerProviderPort>;
};

export type AskInitialExecutionIdentityResolver = (input: {
  readonly scope: AskExecutionScope;
  readonly answerRunId: string;
}) => Promise<AIExecutionPin>;

const pinFields = (pin: AIExecutionPin): readonly unknown[] => [
  pin.answerRunId,
  pin.projectId,
  pin.providerId,
  pin.modelId,
  pin.aiConfigurationRevision,
  pin.credentialId,
  pin.credentialRevision,
  pin.initialProviderPolicyFingerprint,
  pin.createdAt,
];

export const sameAIExecutionPin = (left: AIExecutionPin, right: AIExecutionPin): boolean =>
  pinFields(left).every((value, index) => value === pinFields(right)[index]);

export const validateAIExecutionPin = (
  pin: AIExecutionPin,
  expected: { readonly projectId: string; readonly answerRunId: string },
): AIExecutionPin => {
  if (pin.projectId !== expected.projectId || pin.answerRunId !== expected.answerRunId) {
    throw executionError(
      'PROJECT_ACCESS_DENIED',
      'The AI execution identity is bound to a different Project or AnswerRun.',
      'validate-execution-pin',
    );
  }
  const identifiers = [
    pin.providerId,
    pin.modelId,
    pin.credentialId,
    pin.initialProviderPolicyFingerprint,
  ];
  if (identifiers.some((value) => typeof value !== 'string' || value.trim().length === 0)) {
    throw executionError(
      'CONFIGURATION_REQUIRED',
      'The AI execution identity is incomplete.',
      'validate-execution-pin',
    );
  }
  if (
    !Number.isSafeInteger(pin.aiConfigurationRevision) ||
    pin.aiConfigurationRevision < 1 ||
    !Number.isSafeInteger(pin.credentialRevision) ||
    pin.credentialRevision < 1 ||
    Number.isNaN(Date.parse(pin.createdAt))
  ) {
    throw executionError(
      'CONFIGURATION_REQUIRED',
      'The AI execution identity contains an invalid revision or timestamp.',
      'validate-execution-pin',
    );
  }
  return Object.freeze({ ...pin });
};

export type AskAnswerExecutionRepositoryPort = {
  readonly verifiesPinnedMemoryAtPublication?: boolean;
  /** VP Ask stays queued while an authorized latest SourceVersion is indexing. */
  isProjectKnowledgePending?(scope: AskExecutionScope): Promise<boolean>;
  /** A status read that does not rebuild or revalidate the answer's Evidence context. */
  getRunSnapshot?(
    scope: AskExecutionScope,
    answerRunId: string,
  ): Promise<AskAnswerRunSnapshot | undefined>;
  getRunContext(
    scope: AskExecutionScope,
    answerRunId: string,
  ): Promise<AskExecutionRunContext | undefined>;
  claimInitial(
    scope: AskExecutionScope,
    answerRunId: string,
    workerId?: string,
    executionPin?: AIExecutionPin,
  ): Promise<AskClaimedExecution | undefined>;
  readExecutionPin(
    scope: AskExecutionScope,
    answerRunId: string,
  ): Promise<AIExecutionPin | undefined>;
  createExecutionPinIfAbsent(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly executionPin: AIExecutionPin;
  }): Promise<AIExecutionPin>;
  readExactAttemptIdentity(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly attemptId: string;
  }): Promise<AskExecutionAttempt | undefined>;
  retryAndClaim(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly mode: AskAnswerRunRetryMode;
    readonly workerId?: string;
  }): Promise<AskClaimedExecution>;
  requestCancel(scope: AskExecutionScope, answerRunId: string): Promise<AskAnswerRunSnapshot>;
  isCancelRequested(scope: AskExecutionScope, answerRunId: string): Promise<boolean>;
  appendPartial(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly attemptId: string;
    readonly attemptNumber: number;
    readonly partialText: string;
    readonly workerId: string;
  }): Promise<void>;
  complete(input: {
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
  }): Promise<AskAnswerRunSnapshot>;
  fail(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly attemptNumber: number;
    readonly failure: AskAnswerRunFailure;
    readonly state: Extract<AskAnswerRunState, 'FAILED' | 'OUTCOME_UNKNOWN' | 'CANCELLED'>;
    readonly workerId: string;
    /** Additive v1 Port option: atomically retain the failed attempt and queue a
     * known stale publication for fresh authorized context. Never for UNKNOWN. */
    readonly requeueForCurrentKnowledge?: boolean;
  }): Promise<AskAnswerRunSnapshot>;
  getEvents(
    scope: AskExecutionScope,
    answerRunId: string,
    afterOrdinal?: number,
  ): Promise<readonly AskAnswerRunEventView[]>;
  setAttemptAudit(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly attemptId: string;
    readonly dataPolicyVersion: string;
    readonly effectiveProviderPolicyFingerprint?: string;
    readonly workerId: string;
  }): Promise<void>;
  heartbeatAttempt(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly attemptId: string;
    readonly workerId: string;
  }): Promise<AskWorkerLeaseState>;
  saveExport(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly format: AskAnswerExportFormat;
    readonly content: string;
    readonly requestId: string;
  }): Promise<AskAnswerRunExportView>;
  saveFeedback(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly kind: AskAnswerFeedbackKind;
    readonly comment?: string;
    readonly requestId: string;
  }): Promise<AskAnswerRunFeedbackView>;
  saveTransitionSeed(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly kind: AskTransitionSeedKind;
    readonly payload: AskTransitionSeedPayload;
    readonly requestId: string;
  }): Promise<AskTransitionSeedView>;
  findExportByRequestId(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly requestId: string;
  }): Promise<AskAnswerRunExportView | undefined>;
  findFeedbackByRequestId(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly requestId: string;
  }): Promise<AskAnswerRunFeedbackView | undefined>;
  findTransitionSeedByRequestId(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly kind: AskTransitionSeedKind;
    readonly requestId: string;
  }): Promise<AskTransitionSeedView | undefined>;
  transaction<T>(action: (transaction: AskExecutionTransactionPort) => Promise<T>): Promise<T>;
  recoverInterrupted(): Promise<number>;
  claimQueuedForWorker(
    workerId?: string,
    limit?: number,
    resolveInitialIdentity?: AskInitialExecutionIdentityResolver,
  ): Promise<
    readonly {
      readonly scope: AskExecutionScope;
      readonly claimed: AskClaimedExecution;
    }[]
  >;
};

export type AskExecutionTransactionPort = {
  readonly rawTransaction: unknown;
  afterCommit(action: () => void): void;
  getRunContext(
    scope: AskExecutionScope,
    answerRunId: string,
  ): Promise<AskExecutionRunContext | undefined>;
  requestCancel(scope: AskExecutionScope, answerRunId: string): Promise<AskAnswerRunSnapshot>;
  retryAndClaim(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly mode: AskAnswerRunRetryMode;
    readonly workerId?: string;
  }): Promise<AskClaimedExecution>;
  saveExport(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly format: AskAnswerExportFormat;
    readonly content: string;
    readonly requestId: string;
  }): Promise<AskAnswerRunExportView>;
  saveFeedback(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly kind: AskAnswerFeedbackKind;
    readonly comment?: string;
    readonly requestId: string;
  }): Promise<AskAnswerRunFeedbackView>;
  saveTransitionSeed(input: {
    readonly scope: AskExecutionScope;
    readonly answerRunId: string;
    readonly kind: AskTransitionSeedKind;
    readonly payload: AskTransitionSeedPayload;
    readonly requestId: string;
  }): Promise<AskTransitionSeedView>;
};

const executionError = (
  code: ConstructorParameters<typeof ShotgunError>[0]['code'],
  message: string,
  operation: string,
  retryable = false,
): ShotgunError =>
  new ShotgunError({
    code,
    safeMessage: message,
    module: 'frontend-ask-execution',
    operation,
    retryable,
  });

const retryableFailureCodes = new Set([
  'RATE_LIMITED',
  'TIMEOUT',
  'RETRYABLE_DEPENDENCY',
  'VALIDATION_ERROR',
  'STALE_VERSION',
]);

/** Ask may refresh a moving VP snapshot twice, then fails closed. */
export const MAX_AUTOMATIC_STALE_VP_ATTEMPTS = 3;

export const canRequeueStaleAskPublication = (input: {
  readonly state: AskAnswerRunState;
  readonly failure: AskAnswerRunFailure;
  readonly attemptNumber: number;
}): boolean =>
  input.state === 'FAILED' &&
  input.failure.code === 'STALE_VERSION' &&
  input.failure.retryable &&
  !input.failure.outcomeUnknown &&
  input.attemptNumber < MAX_AUTOMATIC_STALE_VP_ATTEMPTS;

const sensitivityRank = {
  public: 0,
  internal: 1,
  private: 2,
  restricted: 3,
} as const;

export const highestSensitivity = (
  context: readonly { readonly sensitivity: AskExecutionScope['sensitivityClearance'] }[],
): AskExecutionScope['sensitivityClearance'] =>
  context.reduce<AskExecutionScope['sensitivityClearance']>(
    (highest, item) =>
      sensitivityRank[item.sensitivity] > sensitivityRank[highest] ? item.sensitivity : highest,
    'public',
  );

export const providerPolicyRetryCapabilities = (
  snapshot: AskAnswerRunSnapshot,
  currentEligible: boolean,
): readonly AskCapability[] => {
  if (snapshot.failure?.code !== 'POLICY_DENIED') return snapshot.capabilities;
  return currentEligible ? ['RETRY_CURRENT_POLICY'] : [];
};

export const askExecutionContextDigest = (input: {
  readonly queryPlanRevision: string;
  readonly projectId: string;
  readonly mode: AskAnswerRunSnapshot['mode'];
  readonly question: string;
  readonly context: readonly AskExecutionContextItem[];
  readonly vpKnowledgeEpoch?: string;
  readonly vpSourceWatermark?: string;
  readonly reviewedPdfComparison?: readonly AskReviewedPdfComparisonItem[];
}): string =>
  sha256Text(
    stableJson({
      queryPlanRevision: input.queryPlanRevision,
      projectId: input.projectId,
      mode: input.mode,
      question: input.question,
      ...(input.vpKnowledgeEpoch === undefined ? {} : { vpKnowledgeEpoch: input.vpKnowledgeEpoch }),
      ...(input.vpSourceWatermark === undefined
        ? {}
        : { vpSourceWatermark: input.vpSourceWatermark }),
      ...(input.reviewedPdfComparison === undefined
        ? {}
        : { reviewedPdfComparison: input.reviewedPdfComparison }),
      context: input.context.map((item) =>
        item.kind === 'EVIDENCE'
          ? {
              kind: item.kind,
              evidenceId: item.evidenceId,
              sourceId: item.sourceId,
              sourceVersionId: item.sourceVersionId,
              exactQuote: item.exactQuote,
              ...(item.pageNumbers === undefined ? {} : { pageNumbers: item.pageNumbers }),
              ...(item.externalSourceFreshness === undefined
                ? {}
                : { externalSourceFreshness: item.externalSourceFreshness }),
            }
          : item.kind === 'GENERATED_IMAGE_OBSERVATION'
            ? {
                kind: item.kind,
                observationId: item.observationId,
                sourceId: item.sourceId,
                sourceVersionId: item.sourceVersionId,
                sourceContentHash: item.sourceContentHash,
                derivationId: item.derivationId,
                derivationDigest: item.derivationDigest,
                providerExecutionId: item.providerExecutionId,
                imageMediaType: item.imageMediaType,
                imageWidth: item.imageWidth,
                imageHeight: item.imageHeight,
                region: item.region,
                semanticStatus: item.semanticStatus,
                representationDigest: sha256Text(item.observationText),
              }
            : {
                kind: item.kind,
                sourceId: item.sourceId,
                sourceVersionId: item.sourceVersionId,
                contentHash: item.contentHash,
                mediaType: item.mediaType,
                representationDigest: sha256Text(item.text),
              },
      ),
    }),
  );

const buildAnswer = (snapshot: AskAnswerRunSnapshot): string =>
  snapshot.statements.map((statement) => statement.text).join('\n\n');

const markdownFor = (snapshot: AskAnswerRunSnapshot): string => {
  const citations = snapshot.statements.flatMap((statement) => statement.citations);
  const citationLines = citations.map(
    (citation) =>
      `- ${citation.sourceId}/${citation.sourceVersionId}/${citation.evidenceId}${
        citation.pageNumbers ? ` (pages ${citation.pageNumbers.join(', ')})` : ''
      }${citation.exactQuote ? `: "${citation.exactQuote}"` : ''}`,
  );
  const observationLines = snapshot.statements
    .flatMap((statement) => statement.generatedObservationReferences ?? [])
    .map(
      (reference) =>
        `- UNVERIFIED AI interpretation (not an original quote): ${reference.observationText}\n  SourceVersion: ${reference.sourceId}/${reference.sourceVersionId}; original hash: ${reference.sourceContentHash}; derivation: ${reference.derivationDigest}`,
    );
  return [
    `# ${snapshot.question}`,
    '',
    buildAnswer(snapshot),
    ...(citationLines.length > 0 ? ['', '## Citations', ...citationLines] : []),
    ...(observationLines.length > 0
      ? ['', '## Unverified generated image observations', ...observationLines]
      : []),
  ].join('\n');
};

export class AskAnswerExecutionService {
  private readonly active = new Map<
    string,
    { readonly attemptId: string; readonly controller: AbortController }
  >();
  private readonly inFlight = new Map<string, Promise<AskAnswerRunSnapshot>>();
  private readonly workerId = `ask-worker-${process.pid}-${randomUUID()}`;
  private readonly maxConcurrency: number;
  private wakeWorker?: (reason: 'enqueue' | 'capacity') => void;

  constructor(
    private readonly repository: AskAnswerExecutionRepositoryPort,
    private readonly provider: AskAnswerProviderPort,
    options: {
      readonly maxConcurrency?: number;
      readonly providerPolicy?: AskProviderPolicyResolverPort;
      readonly executionIdentityResolver?: AskExecutionIdentityResolverPort;
      readonly providerRouter?: AskAnswerProviderRouterPort;
      readonly memoryContext?: AskMemoryContextPort;
    } = {},
  ) {
    this.maxConcurrency = Math.max(1, Math.floor(options.maxConcurrency ?? 4));
    this.providerPolicy = options.providerPolicy;
    this.executionIdentityResolver = options.executionIdentityResolver;
    this.providerRouter = options.providerRouter;
    this.memoryContext = options.memoryContext;
  }

  private readonly providerPolicy?: AskProviderPolicyResolverPort;
  private readonly executionIdentityResolver?: AskExecutionIdentityResolverPort;
  private readonly providerRouter?: AskAnswerProviderRouterPort;
  private readonly memoryContext?: AskMemoryContextPort;

  async enqueue(input: AskExecutionScope & { readonly answerRunId: string }): Promise<void> {
    // HTTP enqueue is only a wake hint. The durable worker owns claim and execution.
    void input;
    this.wakeWorker?.('enqueue');
  }

  async execute(scope: AskExecutionScope, answerRunId: string): Promise<AskAnswerRunSnapshot> {
    const current = await this.repository.getRunContext(scope, answerRunId);
    if (!current) throw executionError('NOT_FOUND', 'The AnswerRun was not found.', 'execute');
    if (
      current.snapshot.state === 'QUEUED' &&
      current.snapshot.mode === 'AUTO_PROJECT_KNOWLEDGE' &&
      (await this.repository.isProjectKnowledgePending?.(scope))
    ) {
      return current.snapshot;
    }
    const executionPin =
      current.snapshot.state === 'QUEUED' && this.executionIdentityResolver
        ? await this.resolveExecutionIdentityForClaim(scope, answerRunId)
        : current.executionPin;
    const claimed = await this.repository.claimInitial(
      scope,
      answerRunId,
      this.workerId,
      executionPin,
    );
    if (!claimed) {
      return current.snapshot;
    }
    return this.runClaimed(scope, claimed);
  }

  async cancel(
    scope: AskExecutionScope,
    answerRunId: string,
    transaction?: AskExecutionTransactionPort,
  ): Promise<AskAnswerRunSnapshot> {
    const snapshot = transaction
      ? await transaction.requestCancel(scope, answerRunId)
      : await this.repository.requestCancel(scope, answerRunId);
    const abortActive = () => this.active.get(answerRunId)?.controller.abort();
    if (transaction) transaction.afterCommit(abortActive);
    else abortActive();
    return snapshot;
  }

  async retry(
    scope: AskExecutionScope,
    answerRunId: string,
    mode: AskAnswerRunRetryMode,
    transaction?: AskExecutionTransactionPort,
  ): Promise<AskAnswerRunSnapshot> {
    const current = await this.repository.getRunContext(scope, answerRunId);
    if (!current) throw executionError('NOT_FOUND', 'The AnswerRun was not found.', 'retry');
    if (current.snapshot.failure?.code === 'POLICY_DENIED') {
      if (mode === 'SAME_CONTEXT') {
        throw executionError(
          'POLICY_DENIED',
          'Retrying the same context and privacy policy cannot change this result.',
          'retry',
        );
      }
      const provider = await this.resolveProvider(scope, current.executionPin);
      const eligibility = await this.resolveProviderPolicy(
        scope.projectId,
        current.context,
        provider,
        current.executionPin?.providerId,
      );
      if (!eligibility.eligible) {
        throw executionError('POLICY_DENIED', eligibility.message, 'retry');
      }
    }
    const claimed = transaction
      ? await transaction.retryAndClaim({ scope, answerRunId, mode, workerId: this.workerId })
      : await this.repository.retryAndClaim({ scope, answerRunId, mode, workerId: this.workerId });
    const start = () => void this.runClaimed(scope, claimed);
    if (transaction) transaction.afterCommit(start);
    else start();
    return { ...claimed.context.snapshot, attemptId: claimed.attempt.attemptId };
  }

  async getAnswerRun(scope: AskExecutionScope, answerRunId: string): Promise<AskAnswerRunSnapshot> {
    const snapshot = this.repository.getRunSnapshot
      ? await this.repository.getRunSnapshot(scope, answerRunId)
      : (await this.repository.getRunContext(scope, answerRunId))?.snapshot;
    if (!snapshot)
      throw executionError('NOT_FOUND', 'The AnswerRun was not found.', 'get-answer-run');
    if (snapshot.state !== 'SUCCEEDED' && snapshot.failure?.code !== 'POLICY_DENIED') {
      return snapshot;
    }
    const current = await this.repository.getRunContext(scope, answerRunId);
    if (!current)
      throw executionError('NOT_FOUND', 'The AnswerRun was not found.', 'get-answer-run');
    if (snapshot.failure?.code !== 'POLICY_DENIED') return current.snapshot;
    const provider = await this.resolveProvider(scope, current.executionPin);
    const eligibility = await this.resolveProviderPolicy(
      scope.projectId,
      current.context,
      provider,
      current.executionPin?.providerId,
    );
    return {
      ...current.snapshot,
      capabilities: providerPolicyRetryCapabilities(current.snapshot, eligibility.eligible),
    };
  }

  async withCommandTransaction<T>(
    action: (transaction: AskExecutionTransactionPort) => Promise<T>,
  ): Promise<T> {
    return this.repository.transaction(action);
  }

  async events(
    scope: AskExecutionScope,
    answerRunId: string,
    afterOrdinal?: number,
  ): Promise<readonly AskAnswerRunEventView[]> {
    // The repository checks existence and project access using the run identity.
    // Loading the full context here repeated VP Evidence search on every poll.
    return this.repository.getEvents(scope, answerRunId, afterOrdinal);
  }

  async export(
    scope: AskExecutionScope,
    answerRunId: string,
    format: AskAnswerExportFormat,
    requestId: string = randomUUID(),
    transaction?: AskExecutionTransactionPort,
  ): Promise<AskAnswerRunExportView> {
    const execution: Pick<AskAnswerExecutionRepositoryPort, 'getRunContext' | 'saveExport'> =
      transaction ?? this.repository;
    const context = await execution.getRunContext(scope, answerRunId);
    if (!context) throw executionError('NOT_FOUND', 'The AnswerRun was not found.', 'export');
    if (context.snapshot.state !== 'SUCCEEDED') {
      throw executionError(
        'INVALID_REQUEST',
        'Only a succeeded AnswerRun can be exported.',
        'export',
      );
    }
    const content =
      format === 'MARKDOWN' ? markdownFor(context.snapshot) : stableJson(context.snapshot);
    return execution.saveExport({ scope, answerRunId, format, content, requestId });
  }

  async feedback(
    scope: AskExecutionScope,
    answerRunId: string,
    kind: AskAnswerFeedbackKind,
    comment?: string,
    requestId: string = randomUUID(),
    transaction?: AskExecutionTransactionPort,
  ): Promise<AskAnswerRunFeedbackView> {
    const execution: Pick<AskAnswerExecutionRepositoryPort, 'getRunContext' | 'saveFeedback'> =
      transaction ?? this.repository;
    const context = await execution.getRunContext(scope, answerRunId);
    if (!context) throw executionError('NOT_FOUND', 'The AnswerRun was not found.', 'feedback');
    return execution.saveFeedback({
      scope,
      answerRunId,
      kind,
      ...(comment === undefined ? {} : { comment }),
      requestId,
    });
  }

  async transitionSeed(
    scope: AskExecutionScope,
    answerRunId: string,
    kind: AskTransitionSeedKind,
    requestId: string = randomUUID(),
    transaction?: AskExecutionTransactionPort,
  ): Promise<AskTransitionSeedView> {
    const execution: Pick<
      AskAnswerExecutionRepositoryPort,
      'getRunContext' | 'saveTransitionSeed'
    > = transaction ?? this.repository;
    const context = await execution.getRunContext(scope, answerRunId);
    if (!context)
      throw executionError('NOT_FOUND', 'The AnswerRun was not found.', 'transition-seed');
    if (context.snapshot.state !== 'SUCCEEDED') {
      throw executionError(
        'INVALID_REQUEST',
        'Only a succeeded AnswerRun can create a transition seed.',
        'transition-seed',
      );
    }
    if (context.contextStatus === 'NO_SUPPORTED_ANSWER') {
      throw executionError(
        'INVALID_REQUEST',
        'A NO_SUPPORTED_ANSWER AnswerRun cannot create a transition seed.',
        'transition-seed',
      );
    }
    return execution.saveTransitionSeed({
      scope,
      answerRunId,
      kind,
      payload: {
        question: context.snapshot.question,
        answer: buildAnswer(context.snapshot),
        citations: context.snapshot.statements.flatMap((statement) => statement.citations),
      },
      requestId,
    });
  }

  async findExportByRequestId(
    scope: AskExecutionScope,
    answerRunId: string,
    requestId: string,
  ): Promise<AskAnswerRunExportView | undefined> {
    return this.repository.findExportByRequestId({ scope, answerRunId, requestId });
  }

  async findFeedbackByRequestId(
    scope: AskExecutionScope,
    answerRunId: string,
    requestId: string,
  ): Promise<AskAnswerRunFeedbackView | undefined> {
    return this.repository.findFeedbackByRequestId({ scope, answerRunId, requestId });
  }

  async findTransitionSeedByRequestId(
    scope: AskExecutionScope,
    answerRunId: string,
    kind: AskTransitionSeedKind,
    requestId: string,
  ): Promise<AskTransitionSeedView | undefined> {
    return this.repository.findTransitionSeedByRequestId({
      scope,
      answerRunId,
      kind,
      requestId,
    });
  }

  async startWorker(intervalMs = 1000): Promise<() => Promise<void>> {
    let activeTick: Promise<void> | undefined;
    let stopRequested = false;
    let scanRequested = false;
    let recoveryRequested = false;
    let waitingForCapacity = false;
    const logTickError = (error: unknown) => {
      console.error('[ask-answer-worker] tick failed', error);
    };
    const tick = (recover = false): Promise<void> => {
      if (stopRequested) return Promise.resolve();
      scanRequested = true;
      recoveryRequested ||= recover;
      if (activeTick) return activeTick;
      activeTick = (async () => {
        while (scanRequested && !stopRequested) {
          scanRequested = false;
          if (recoveryRequested) {
            recoveryRequested = false;
            await this.repository.recoverInterrupted();
          }
          if (stopRequested) return;
          const capacity = this.maxConcurrency - this.inFlight.size;
          if (capacity <= 0) {
            waitingForCapacity = true;
            continue;
          }
          waitingForCapacity = false;
          const claimed = await this.repository.claimQueuedForWorker(
            this.workerId,
            capacity,
            this.executionIdentityResolver
              ? ({ scope: queuedScope, answerRunId: queuedAnswerRunId }) =>
                  this.resolveExecutionIdentityForClaim(queuedScope, queuedAnswerRunId)
              : undefined,
          );
          // A full batch may leave additional durable work queued.
          waitingForCapacity ||= claimed.length === capacity;
          for (const { scope, claimed: execution } of claimed) {
            if (this.inFlight.size >= this.maxConcurrency) break;
            void this.runClaimed(scope, execution);
          }
        }
      })().finally(() => {
        activeTick = undefined;
        if (scanRequested && !stopRequested) void tick().catch(logTickError);
      });
      return activeTick;
    };
    const wake: NonNullable<AskAnswerExecutionService['wakeWorker']> = (reason) => {
      if (reason === 'enqueue' || waitingForCapacity) void tick().catch(logTickError);
    };
    this.wakeWorker = wake;
    try {
      await tick(true);
    } catch (error) {
      stopRequested = true;
      if (this.wakeWorker === wake) this.wakeWorker = undefined;
      throw error;
    }
    // Polling is still required for interrupted attempts and work queued by other processes.
    const timer = setInterval(() => {
      void tick(true).catch(logTickError);
    }, intervalMs);
    return async () => {
      stopRequested = true;
      clearInterval(timer);
      if (this.wakeWorker === wake) this.wakeWorker = undefined;
      while (activeTick || this.inFlight.size > 0) {
        const tickInFlight = activeTick;
        if (tickInFlight) await Promise.allSettled([tickInFlight]);
        const executions = [...this.inFlight.values()];
        if (executions.length > 0) await Promise.allSettled(executions);
      }
    };
  }

  private runClaimed(
    scope: AskExecutionScope,
    claimed: AskClaimedExecution,
  ): Promise<AskAnswerRunSnapshot> {
    const key = claimed.attempt.attemptId;
    const existing = this.inFlight.get(key);
    if (existing) return existing;
    const execution = this.executeClaimed(scope, claimed);
    this.inFlight.set(key, execution);
    void execution
      .catch((error: unknown) => {
        console.error('[ask-answer-worker] execution failed', error);
      })
      .finally(() => {
        if (this.inFlight.get(key) === execution) {
          this.inFlight.delete(key);
          this.wakeWorker?.('capacity');
        }
      });
    return execution;
  }

  private async executeClaimed(
    scope: AskExecutionScope,
    claimed: AskClaimedExecution,
  ): Promise<AskAnswerRunSnapshot> {
    const { attempt, context } = claimed;
    const workerId = attempt.leaseOwner ?? this.workerId;
    const controller = new AbortController();
    this.active.set(context.snapshot.answerRunId, {
      attemptId: attempt.attemptId,
      controller,
    });
    let leaseLost = false;
    const heartbeat = setInterval(() => {
      void this.repository
        .heartbeatAttempt({
          scope,
          answerRunId: context.snapshot.answerRunId,
          attemptId: attempt.attemptId,
          workerId,
        })
        .then((state) => {
          if (state === 'CANCEL_REQUESTED') {
            controller.abort();
          } else if (state === 'LEASE_LOST' || state === 'TERMINAL') {
            leaseLost = true;
            controller.abort();
          }
        })
        .catch(() => {
          leaseLost = true;
          controller.abort();
        });
    }, 5_000);
    try {
      const executionPin = attempt.executionPin ?? context.executionPin;
      await this.revalidateExecutionIdentity(scope, context, attempt);
      const provider = await this.resolveProvider(scope, executionPin);
      if (
        executionPin &&
        (provider.identity.provider !== executionPin.providerId ||
          provider.identity.model !== executionPin.modelId)
      ) {
        throw executionError(
          'CONFIGURATION_REQUIRED',
          'The provider invocation does not match the immutable AI execution identity.',
          'validate-provider-identity',
        );
      }
      const baseProviderPolicy = await this.resolveEffectiveProviderPolicy(scope.projectId, context.context, attempt, provider);
      const auditPolicy = (fingerprint: string) => this.repository.setAttemptAudit({
        scope,
        answerRunId: context.snapshot.answerRunId,
        attemptId: attempt.attemptId,
        dataPolicyVersion: fingerprint,
        effectiveProviderPolicyFingerprint: fingerprint,
        workerId,
      });
      await auditPolicy(baseProviderPolicy.policyFingerprint);
      const supportedContext = context.contextStatus !== 'NO_SUPPORTED_ANSWER';
      const comparison = context.reviewedPdfComparison;
      const memory =
        !comparison &&
        this.memoryContext &&
        (supportedContext || readSurferPumpReviewQuestion(context.snapshot.question))
          ? await this.memoryContext.prepare(scope, claimed, { validateBeforeDispatch: true })
          : undefined;
      if (memory) await this.memoryContext!.validate(scope, claimed, memory);
      const attachedEvidence = memory ? readSurferAttachedPolicyEvidence(memory) : null;
      if (attachedEvidence && context.evidence.some((e) => e.evidenceId === attachedEvidence.evidenceId))
        throw executionError('STALE_VERSION', 'Historical policy Evidence overlaps the pinned context.', 'attach-policy-evidence');
      const providerContext = attachedEvidence
        ? [...context.context, { kind: 'EVIDENCE' as const, ...attachedEvidence }]
        : context.context;
      const effectiveProviderPolicy = attachedEvidence
        ? await this.resolveEffectiveProviderPolicy(scope.projectId, providerContext, attempt, provider)
        : baseProviderPolicy;
      if (effectiveProviderPolicy.policyFingerprint !== baseProviderPolicy.policyFingerprint)
        await auditPolicy(effectiveProviderPolicy.policyFingerprint);
      if (!supportedContext && !memory?.pumpReview) {
        return await this.repository.complete({
          scope,
          answerRunId: context.snapshot.answerRunId,
          attemptNumber: attempt.attemptNumber,
          answer: 'No supported answer was found in the authoritative context.',
          citations: [],
          provider: {
            provider: 'shotgun-context-resolver',
            model: 'no-supported-answer',
            adapterVersion: '1.0.0',
          },
          dataPolicyVersion: 'context-resolver-v1',
          resolvedContextDigest: context.resolvedContextDigest,
          queryPlanRevision: context.queryPlanRevision,
          workerId,
        });
      }
      const review = memory?.pumpReview;
      const localResult = comparison
        ? answerReviewedPdfComparison(context.snapshot.question, comparison)
        : review
          ? answerPumpReview(review)
          : answerBuildingEnergyGrade(context.snapshot.question, memory) ??
            answerNhcArchiveClass(context.snapshot.question, memory);
      const result: AskAnswerProviderResult =
        localResult ??
        (await provider.execute({
            ...(memory ? { surferMemory: memory } : {}),
            answerRunId: context.snapshot.answerRunId,
            question: context.snapshot.question,
            mode: context.snapshot.mode,
            context: providerContext,
            resolvedContextDigest: context.resolvedContextDigest,
            queryPlanRevision: context.queryPlanRevision,
            dataPolicyVersion: effectiveProviderPolicy.policyFingerprint,
            effectiveProviderPolicy: {
              eligible: effectiveProviderPolicy.eligible,
              policyFingerprint: effectiveProviderPolicy.policyFingerprint,
            },
            ...(executionPin ? { executionPin } : {}),
            signal: controller.signal,
            onPartial: async (partialText) => {
              // Enhanced answers are published only after final currentness checks.
              if (memory?.packet || memory?.environmentalReports || memory?.sectionPolicies) return;
              if (!partialText.trim() || controller.signal.aborted) return;
              await this.repository.appendPartial({
                scope,
                answerRunId: context.snapshot.answerRunId,
                attemptId: attempt.attemptId,
                attemptNumber: attempt.attemptNumber,
                partialText,
                workerId,
              });
            },
          }));
      if (
        !localResult &&
        executionPin &&
        (result.provider.provider !== executionPin.providerId ||
          result.provider.model !== executionPin.modelId)
      ) {
        throw executionError(
          'CONFIGURATION_REQUIRED',
          'The provider result does not match the immutable AI execution identity.',
          'validate-provider-result-identity',
        );
      }
      const cancellation = await this.cancellationStatus(
        scope,
        context.snapshot.answerRunId,
        controller,
      );
      if (leaseLost || cancellation.lookupError) {
        return this.repository.fail({
          scope,
          answerRunId: context.snapshot.answerRunId,
          attemptNumber: attempt.attemptNumber,
          state: 'OUTCOME_UNKNOWN',
          failure: {
            code: 'OUTCOME_UNKNOWN',
            message: 'The worker lease or cancellation state could not be resolved.',
            retryable: false,
            outcomeUnknown: true,
          },
          workerId,
        });
      }
      if (cancellation.requested) {
        return this.repository.fail({
          scope,
          answerRunId: context.snapshot.answerRunId,
          attemptNumber: attempt.attemptNumber,
          state: 'CANCELLED',
          failure: {
            code: 'CANCELLED',
            message: 'The AnswerRun was cancelled by the user.',
            retryable: true,
            outcomeUnknown: false,
          },
          workerId,
        });
      }
      const citations = this.validateCitations(attachedEvidence ? [...context.evidence, attachedEvidence] : context.evidence, result.citations);
      const transactionVerifiesMemory = Boolean(
        this.repository.verifiesPinnedMemoryAtPublication && memory?.packet?.rules?.length &&
        !memory.pumpReview && !memory.environmentalReports && !memory.sectionPolicies &&
        !memory.packet.discovery && !attachedEvidence,
      );
      if (memory && !transactionVerifiesMemory) await this.memoryContext!.validate(scope, claimed, memory);
      const generatedObservationReferences = this.validateGeneratedObservationReferences(
        context,
        result.generatedObservationReferences ?? [],
      );
      return await this.repository.complete({
        scope,
        answerRunId: context.snapshot.answerRunId,
        attemptNumber: attempt.attemptNumber,
        answer: result.answer,
        ...(review ? { reviewOnly: true as const } : {}),
        ...(result.meaningProposal ? { meaningProposal: result.meaningProposal } : {}),
        ...(transactionVerifiesMemory && memory ? { expectedMemoryDigest: memory.digest } : {}),
        citations,
        ...(generatedObservationReferences.length ? { generatedObservationReferences } : {}),
        ...(result.answerSupportStatus ? { answerSupportStatus: result.answerSupportStatus } : {}),
        provider: result.provider,
        ...(result.providerResponseId === undefined
          ? {}
          : { providerResponseId: result.providerResponseId }),
        dataPolicyVersion: effectiveProviderPolicy.policyFingerprint,
        resolvedContextDigest: context.resolvedContextDigest,
        queryPlanRevision: context.queryPlanRevision,
        ...(result.usage === undefined ? {} : { usage: result.usage }),
        workerId,
      });
    } catch (error) {
      const cancellation = await this.cancellationStatus(
        scope,
        context.snapshot.answerRunId,
        controller,
      );
      if (leaseLost || cancellation.lookupError) {
        return this.repository.fail({
          scope,
          answerRunId: context.snapshot.answerRunId,
          attemptNumber: attempt.attemptNumber,
          state: 'OUTCOME_UNKNOWN',
          failure: {
            code: 'OUTCOME_UNKNOWN',
            message: 'The worker lease or cancellation state could not be resolved.',
            retryable: false,
            outcomeUnknown: true,
          },
          workerId,
        });
      }
      if (cancellation.requested) {
        return this.repository.fail({
          scope,
          answerRunId: context.snapshot.answerRunId,
          attemptNumber: attempt.attemptNumber,
          state: 'CANCELLED',
          failure: {
            code: 'CANCELLED',
            message: 'The AnswerRun was cancelled by the user.',
            retryable: true,
            outcomeUnknown: false,
          },
          workerId,
        });
      }
      const failure = this.failureFrom(error);
      return await this.repository.fail({
        scope,
        answerRunId: context.snapshot.answerRunId,
        attemptNumber: attempt.attemptNumber,
        state: failure.outcomeUnknown ? 'OUTCOME_UNKNOWN' : 'FAILED',
        failure,
        workerId,
        requeueForCurrentKnowledge:
          error instanceof ShotgunError &&
          error.code === 'STALE_VERSION' &&
          error.operation === 'complete-vp-snapshot' &&
          canRequeueStaleAskPublication({
            state: failure.outcomeUnknown ? 'OUTCOME_UNKNOWN' : 'FAILED',
            failure,
            attemptNumber: attempt.attemptNumber,
          }),
      });
    } finally {
      clearInterval(heartbeat);
      const current = this.active.get(context.snapshot.answerRunId);
      if (current?.attemptId === attempt.attemptId) {
        this.active.delete(context.snapshot.answerRunId);
      }
    }
  }

  private async resolveProviderPolicy(
    projectId: string,
    context: readonly AskExecutionContextItem[],
    provider: AskAnswerProviderPort = this.provider,
    providerId?: string,
  ) {
    if (this.providerPolicy) {
      return this.providerPolicy.evaluateContext({
        projectId,
        sensitivities: context.map((item) => item.sensitivity),
        ...(providerId === undefined ? {} : { providerId }),
      });
    }
    return {
      schemaVersion: '1.0.0' as const,
      eligible: true,
      reason: 'ELIGIBLE' as const,
      requiredAction: 'NONE' as const,
      policyFingerprint: provider.identity.dataPolicyVersion,
      policyContextRevision: 'unbound-test-policy',
      provider: {
        displayName: provider.identity.provider,
        model: provider.identity.model,
      },
      message: 'The selected authoritative context is eligible for the configured AI provider.',
    };
  }

  private async resolveEffectiveProviderPolicy(
    projectId: string,
    context: readonly AskExecutionContextItem[],
    attempt: AskExecutionAttempt,
    provider: AskAnswerProviderPort,
  ) {
    if (attempt.kind === 'RETRY_SAME_CONTEXT' && attempt.executionPin) {
      return {
        schemaVersion: '1.0.0' as const,
        eligible: true,
        reason: 'ELIGIBLE' as const,
        requiredAction: 'NONE' as const,
        policyFingerprint: attempt.executionPin.initialProviderPolicyFingerprint,
        policyContextRevision: attempt.policyContextRevision,
        provider: {
          displayName: provider.identity.provider,
          model: provider.identity.model,
        },
        message: 'The original pinned provider policy remains in force for this retry.',
      };
    }
    return this.resolveProviderPolicy(
      projectId,
      context,
      provider,
      attempt.executionPin?.providerId,
    );
  }

  private async resolveProvider(
    scope: AskExecutionScope,
    executionPin?: AIExecutionPin,
  ): Promise<AskAnswerProviderPort> {
    if (!executionPin || !this.providerRouter) return this.provider;
    return this.providerRouter.resolve({ scope, executionPin });
  }

  /**
   * Selects the immutable identity for a queued claim. Recovery and worker
   * reclaim must reuse a durable pin; current Project Settings may establish
   * an identity only for a pinless first claim.
   */
  private async resolveExecutionIdentityForClaim(
    scope: AskExecutionScope,
    answerRunId: string,
  ): Promise<AIExecutionPin> {
    const context = await this.repository.getRunContext(scope, answerRunId);
    if (!context)
      throw executionError(
        'NOT_FOUND',
        'The AnswerRun was not found.',
        'resolve-execution-identity-for-claim',
      );
    if (context.executionPin) {
      return validateAIExecutionPin(context.executionPin, {
        projectId: scope.projectId,
        answerRunId,
      });
    }
    if (!this.executionIdentityResolver) {
      throw executionError(
        'CONFIGURATION_REQUIRED',
        'No AI execution identity resolver is configured.',
        'resolve-execution-identity-for-claim',
      );
    }
    return validateAIExecutionPin(
      await this.executionIdentityResolver.resolveInitialAIExecutionIdentity({
        principalId: scope.principalId,
        projectId: scope.projectId,
        answerRunId,
        authorizedContext: context,
      }),
      { projectId: scope.projectId, answerRunId },
    );
  }

  private async revalidateExecutionIdentity(
    scope: AskExecutionScope,
    context: AskExecutionRunContext,
    attempt: AskExecutionAttempt,
  ): Promise<void> {
    const executionPin = attempt.executionPin ?? context.executionPin;
    if (!executionPin) return;
    if (!this.executionIdentityResolver) {
      throw executionError(
        'AI_CAPABILITY_UNAVAILABLE',
        'The pinned credential cannot be revalidated in this execution process.',
        'revalidate-pinned-credential',
      );
    }
    const result = await this.executionIdentityResolver.revalidatePinnedCredential({
      principalId: scope.principalId,
      projectId: scope.projectId,
      answerRunId: context.snapshot.answerRunId,
      executionPin,
    });
    if (typeof result === 'boolean' ? !result : !result.available) {
      throw executionError(
        'AI_CAPABILITY_UNAVAILABLE',
        'The pinned credential revision is unavailable; no newer credential was substituted.',
        'revalidate-pinned-credential',
      );
    }
  }

  private async cancellationStatus(
    scope: AskExecutionScope,
    answerRunId: string,
    controller: AbortController,
  ): Promise<{ readonly requested: boolean; readonly lookupError?: unknown }> {
    if (controller.signal.aborted) return { requested: true };
    try {
      return {
        requested: await this.repository.isCancelRequested(scope, answerRunId),
      };
    } catch (lookupError) {
      return { requested: false, lookupError };
    }
  }

  private validateCitations(
    evidence: readonly AskExecutionEvidence[],
    citations: readonly AskAnswerProviderCitation[],
  ): readonly AskCitationView[] {
    const byEvidence = new Map(evidence.map((item) => [item.evidenceId, item]));
    return citations.map((citation, index) => {
      const evidence = byEvidence.get(citation.evidenceId);
      if (!evidence) {
        throw executionError(
          'VALIDATION_ERROR',
          `Provider citation ${index + 1} is not part of the selected Evidence.`,
          'validate-citations',
        );
      }
      return {
        citationId: `citation-${randomUUID()}`,
        sourceId: evidence.sourceId,
        sourceVersionId: evidence.sourceVersionId,
        evidenceId: evidence.evidenceId,
        exactQuote: evidence.exactQuote,
        ...(evidence.pageNumbers === undefined ? {} : { pageNumbers: evidence.pageNumbers }),
        ...(evidence.externalSourceFreshness === undefined
          ? {}
          : { externalSourceFreshness: evidence.externalSourceFreshness }),
      };
    });
  }

  private failureFrom(error: unknown): AskAnswerRunFailure {
    if (error instanceof ShotgunError) {
      return {
        code: error.code,
        message: error.message,
        retryable: error.retryable || retryableFailureCodes.has(error.code),
        outcomeUnknown: error.code === 'OUTCOME_UNKNOWN',
      };
    }
    return {
      code: 'TERMINAL_FAILURE',
      message: error instanceof Error ? error.message : 'The AnswerRun provider failed.',
      retryable: false,
      outcomeUnknown: false,
    };
  }

  private validateGeneratedObservationReferences(
    context: AskExecutionRunContext,
    references: readonly { readonly observationId: string }[],
  ): readonly AskGeneratedImageObservationReference[] {
    if (!Array.isArray(references) || references.length > 12)
      throw executionError(
        'VALIDATION_ERROR',
        'Invalid generated observation references.',
        'validate-observation-references',
      );
    const selected = new Map(
      context.context
        .filter(
          (item): item is AskExecutionGeneratedImageObservation =>
            item.kind === 'GENERATED_IMAGE_OBSERVATION',
        )
        .map((item) => [item.observationId, item]),
    );
    const used = new Set<string>();
    const validated: AskGeneratedImageObservationReference[] = [];
    for (let index = 0; index < references.length; index += 1) {
      const reference = references[index];
      if (
        !Object.hasOwn(references, index) ||
        !reference ||
        typeof reference !== 'object' ||
        Object.keys(reference).length !== 1 ||
        !Object.hasOwn(reference, 'observationId') ||
        typeof reference.observationId !== 'string'
      )
        throw executionError(
          'VALIDATION_ERROR',
          'Invalid generated observation reference.',
          'validate-observation-references',
        );
      const observation = selected.get(reference.observationId);
      if (
        !observation ||
        observation.projectId !== context.snapshot.projectId ||
        used.has(reference.observationId)
      )
        throw executionError(
          'VALIDATION_ERROR',
          'Generated observation is not authorized in this exact context.',
          'validate-observation-references',
        );
      used.add(reference.observationId);
      const { sensitivity: _sensitivity, ...view } = observation;
      validated.push({ ...view, referenceId: `image-observation-reference-${randomUUID()}` });
    }
    return validated;
  }
}

function answerReviewedPdfComparison(
  question: string,
  items: readonly AskReviewedPdfComparisonItem[],
): AskAnswerProviderResult {
  const korean = /[가-힣]/u.test(question);
  const citations: AskAnswerProviderCitation[] = [];
  const lines = items.map(({ scope, temperature, evidenceId }) => {
    const missing = evidenceId === null;
    if (!missing) citations.push({ evidenceId });
    const ref = missing ? '' : ` [${citations.length}]`;
    if (korean) {
      const mode = scope.operatingMode === 'NON_OPERATING' ? '비가동 ' : scope.operatingMode === 'OPERATING' ? '가동 ' : '';
      const test = scope.test === 'LOW_TEMPERATURE' ? '저온' : '고온';
      const attempt = scope.attempt === 'RETEST' ? '재시험' : scope.attempt === 'INITIAL' ? '최초 시험' : '시험';
      const finding = missing
        ? '해당 시험의 검토 근거를 확인하지 못했습니다.'
        : temperature
        ? `챔버 온도 ${temperature.value}°${temperature.unit === 'degF' ? 'F' : 'C'}`
        : '시험 완료가 기록됐으며, 챔버 온도는 해당 근거에서 확인되지 않습니다.';
      return `- ${mode}${test} ${attempt} · ${finding}${ref}`;
    }
    const mode = scope.operatingMode === 'NON_OPERATING' ? 'non-operating ' : scope.operatingMode === 'OPERATING' ? 'operating ' : '';
    const test = scope.test === 'LOW_TEMPERATURE' ? 'low-temperature' : 'high-temperature';
    const attempt = scope.attempt === 'RETEST' ? 'retest' : scope.attempt === 'INITIAL' ? 'initial test' : 'test';
    const finding = missing
      ? 'no reviewed evidence was found for this test or attempt.'
      : temperature
      ? `chamber temperature ${temperature.value}°${temperature.unit === 'degF' ? 'F' : 'C'}`
      : 'completion was recorded; the selected evidence gives no chamber temperature.';
    const label = `${mode}${test} ${attempt}`;
    return `- ${label[0]!.toUpperCase()}${label.slice(1)} · ${finding}${ref}`;
  });
  return {
    answer: lines.join('\n'),
    citations,
    provider: {
      provider: 'shotgun-context-resolver',
      model: ASK_REVIEWED_PDF_COMPARISON_MODEL,
      adapterVersion: '1.0.0',
    },
  };
}

function answerPumpReview(review: SurferAskPumpReview): AskAnswerProviderResult {
  const citations = review.evidence.map(({ evidenceId }) => ({ evidenceId }));
  const pending = '정식 활성 등록은 독립 실측 검증 대기 중입니다.';
  if (review.outcome === 'UNKNOWN') {
    const reasons = {
      RIG_OUT_OF_SCOPE: '이 가설의 검토 범위는 ZeMA 시험대입니다.',
      MISSING_EVIDENCE: '현재 선택한 원문에서 승인된 가설과 실측 기록을 모두 확인하지 못했습니다.',
      CYCLE_OUT_OF_SCOPE: '선택한 실측 원문에서 해당 주기의 적용 조건과 FS1 값을 확인하지 못했습니다.',
    };
    return {
      answer: `검토용 판정 — 판단 보류. ${reasons[review.reason]} ${pending}`,
      citations,
      provider: SURFER_PUMP_REVIEW_PROVIDER,
    };
  }
  const signal = review.outcome === 'TRUE' ? '있음' : '없음';
  return {
    answer: `검토용 판정 — 누설 신호 ${signal}. ZeMA ${review.cycle}번 주기(안정 상태, 냉각기 20%)의 FS1 유량 P90−P10은 ${review.flowSpread.toFixed(2)} L/min입니다. 가설은 ${review.limit.toFixed(2)} L/min 이하를 누설 신호로 판정합니다. ${pending}`,
    citations,
    provider: SURFER_PUMP_REVIEW_PROVIDER,
  };
}

function answerBuildingEnergyGrade(
  question: string,
  memory: SurferAskMemoryContext | undefined,
): AskAnswerProviderResult | undefined {
  if (!/(?:^|\n)(?:Does this NYC building qualify for Grade A\?|이 뉴욕시 건물은 에너지 A 등급에 해당하나요\?)\s*$/iu.test(question))
    return;
  const rules = memory?.packet?.rules?.filter((rule) => rule.domain === SURFER_BUILDING_ENERGY_DOMAIN);
  if (rules?.length !== 1) return;
  const rule = rules[0]!;
  const score = rule.premises.find(({ name }) => name === SURFER_BUILDING_ENERGY_SCORE);
  if (
    rule.state !== 'ACTIVE' || typeof score?.value !== 'number' || score.unit !== 'points' ||
    rule.outcome === 'UNKNOWN' || !rule.citations.length ||
    !rule.grounding?.bindings.some(({ name }) => name === SURFER_BUILDING_ENERGY_SCORE)
  ) return;
  const qualifies = rule.outcome === 'TRUE';
  return {
    answer: /[가-힣]/u.test(question)
      ? `에너지스타 점수 ${score.value}점은 뉴욕시 건물 에너지 평가에서 학습한 규칙상 A 등급 ${qualifies ? '범위에 해당합니다' : '범위 밖입니다'}.`
      : `The learned NYC building energy rule puts ${score.value} points ${qualifies ? 'in' : 'outside'} the Grade A range.`,
    citations: rule.citations.map(({ evidenceId }) => ({ evidenceId })),
    provider: { provider: 'shotgun-context-resolver', model: 'surfer-building-energy', adapterVersion: '1.0.0' },
  };
}

function answerNhcArchiveClass(
  question: string,
  memory: SurferAskMemoryContext | undefined,
): AskAnswerProviderResult | undefined {
  if (!/(?:^|\n)(?:Does the learned NHC archive rule classify this as a Hurricane advisory\?|학습한 NHC 보관 기록 규칙에서 허리케인 공보에 해당하나요\?)\s*$/iu.test(question))
    return;
  const rules = memory?.packet?.rules?.filter((rule) => rule.domain === SURFER_NHC_ADVISORY_DOMAIN);
  if (rules?.length !== 1) return;
  const rule = rules[0]!;
  const wind = rule.premises.find(({ name }) => name === SURFER_NHC_SUSTAINED_WIND);
  if (
    rule.state !== 'ACTIVE' || typeof wind?.value !== 'number' || wind.unit !== 'mph' ||
    rule.outcome === 'UNKNOWN' || !rule.citations.length ||
    !rule.grounding?.bindings.some(({ name }) => name === SURFER_NHC_SUSTAINED_WIND)
  ) return;
  const classification = rule.outcome === 'TRUE'
    ? { en: 'Hurricane', ko: '허리케인' }
    : { en: 'Tropical Storm', ko: '열대폭풍' };
  return {
    answer: /[가-힣]/u.test(question)
      ? 'NHC 보관 기록에서 학습한 규칙은 ' + wind.value + ' mph를 ' + classification.ko + ' 공보로 분류합니다.'
      : 'The learned NHC archive rule classifies ' + wind.value + ' mph as a ' + classification.en + ' advisory.',
    citations: rule.citations.map(({ evidenceId }) => ({ evidenceId })),
    provider: { provider: 'shotgun-context-resolver', model: 'surfer-nhc-archive', adapterVersion: '1.0.0' },
  };
}

export type AskAnswerRunTransitionSeedRequestForService = AskAnswerRunTransitionSeedRequest;
