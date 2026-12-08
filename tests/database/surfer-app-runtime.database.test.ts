import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { PostgresSurferMeaningQueue } from '../../adapters/surfer-ask-memory-postgres/src/meaning-queue.js';
import { prepareIndexedFarPdfPolicy } from '../../adapters/surfer-ask-memory-postgres/src/section-policy.js';
import { readSurferDatedPolicy, type SurferAskRule } from '../../packages/contracts/src/surfer-ask-memory.js';
import { farAmountField, farMicroPurchaseDomain } from '../../adapters/surfer-memory-query/src/far-micro-purchase.js';
import { authoredPolicyCorpus } from '../helpers/surfer-policy-corpus.js';
import {
  SurferDeepSeekContextBound,
  readSurferDeepSeekMetadata,
} from '../../adapters/ai-provider-deepseek/src/surfer-budget.js';
import { providerFixture } from '../helpers/surfer-provider-contracts.js';
import { PostgresSurferExecutionStore } from '../../adapters/surfer-execution-postgres/src/index.js';
import { PostgresSurferExperimentStore } from '../../adapters/surfer-experiment-postgres/src/index.js';
import { SurferExecutionLedger } from '../../modules/surfer-execution/src/index.js';
import { unicodeLength } from '../../packages/contracts/src/document-evidence.js';
import type { SurferMeaningApplicationOptions } from '../../assemblies/shotgun-app/src/surfer-meaning-runtime.js';
import {
  meaningOrigin,
  meaningWitness,
  meaningReviewWire,
  meaningReviewWireV2,
} from '../helpers/surfer-meaning-verifier-fixture.js';
import {
  SURFER_MEANING_VERIFIER_REVISION,
  SURFER_MEANING_VERIFIER_REVISION_V2,
  SURFER_MEANING_VERIFIER_REVISION_V3,
  SURFER_MEANING_VERIFIER_REVISION_V4,
  SURFER_MEANING_VERIFIER_REVISION_V5,
  SURFER_MEANING_VERIFIER_REVISION_V6,
  SURFER_MEANING_VERIFIER_REVISION_V7,
  SURFER_MEANING_VERIFIER_REVISION_V8,
  SURFER_MEANING_VERIFIER_REVISION_V9,
  SURFER_MEANING_VERIFIER_REVISION_V10,
  SURFER_MEANING_VERIFIER_REVISION_V11,
  SURFER_MEANING_VERIFIER_REVISION_V12,
  decodeSurferMeaningVerificationWork,
} from '../../packages/contracts/src/surfer-meaning-verification.js';
import { createSurferApplicationRuntime } from '../../assemblies/shotgun-app/src/surfer-runtime.js';
import { PostgresSurferStorageCutover } from '../../adapters/surfer-storage-postgres/src/index.js';
import { projectSurferHistory } from '../../packages/contracts/src/surfer-history.js';
import type { SurferKnowledgeState } from '../../packages/contracts/src/surfer-knowledge.js';
import type { SurferBindingStateV2 } from '../../packages/contracts/src/surfer-source-binding-v2.js';
import { randomUUID, randomBytes, createHash } from 'node:crypto';
import { ruleReviewFixture } from '../helpers/surfer-rule-review-fixture.js';
import { boschEolFixture, boschEolProject } from '../helpers/surfer-bosch-eol-fixture.js';
import { empiricalMissFixture } from '../helpers/surfer-empirical-miss-fixture.js';
import { evaluateTtcFullExtraction } from '../helpers/surfer-ttc-full-policy-oracle.js';
import {
  readTtcPolicy,
  ttcDocuments,
  ttcPolicyCorpus,
} from '../helpers/surfer-ttc-policy-fixture.js';
import { dotBaggageCorpus } from '../helpers/surfer-dot-baggage-fixture.js';
import { gwrDelayCorpus, type GwrPolicyEdition } from '../helpers/surfer-gwr-policy-fixture.js';
import { readSurferChicagoDiagnosticCase } from '../../modules/surfer-learning/src/chicago-reinspection.js';
import { readSurferChicagoCorrections } from '../../modules/surfer-learning/src/chicago-full-inspection.js';
import { readChicagoFollowupEvidence } from '../../modules/surfer-learning/src/chicago-followup-evidence.js';
import { ShotgunError } from '../../packages/contracts/src/errors.js';
import { boundedSourceFixture } from '../helpers/surfer-bounded-source-fixture.js';

import { dryBeanOpticalReports, measuredDryBeanCorpus } from '../helpers/surfer-dry-bean-fixture.js';
import {
  readSurferElevatorCases, readSurferElevatorReview,
  SURFER_ELEVATOR_MAINTENANCE_DOMAIN, SURFER_ELEVATOR_NOTICE_FEATURE,
} from '../../modules/surfer-learning/src/elevator-maintenance-records.js';
import { inspectionSourceSelections } from '../../assemblies/shotgun-app/src/surfer-inspection-activation.js';
import { readSurferInspectionLocked } from '../../modules/surfer-learning/src/inspection-development.js';
import { buildSurferRepairDevelopment, readSurferReplacementInputs } from '../../modules/surfer-learning/src/replacement-proof.js';
import {
  readSurferGateArrivalFuture,
  readSurferGateArrivalInquiry,
  readSurferGateArrivalReview,
  SURFER_GATE_ELAPSED_FEATURE,
} from '../../modules/surfer-learning/src/gate-arrival-records.js';
import { readSurferKingCountyReview } from '../../modules/surfer-learning/src/king-county-inspection.js';
import { validateSurferRuleMemoryBinding, type SurferAnyRuleMemoryPayload } from '../../modules/surfer-learning/src/rule-memory-state.js';
import {
  readSurferSteelFaultRows, readSurferSteelFuture, readSurferSteelReview,
  SURFER_STEEL_DOMAIN, SURFER_STEEL_LUMINOSITY,
} from '../../modules/surfer-learning/src/steel-fault-records.js';

import {
  readSurferDryBeanCases,
  readSurferDryBeanReportFields,
  readSurferDryBeanReview,
  SURFER_DRY_BEAN_DOMAIN,
  SURFER_DRY_BEAN_MINOR_AXIS,
} from '../../modules/surfer-learning/src/dry-bean-report.js';
import { replacementFixture } from '../helpers/surfer-replacement-fixture.js';
import { steelFaultsFixture, steelFaultsScenario } from '../helpers/surfer-steel-faults-fixture.js';
import {
  SURFER_HYDRAULIC_PUMP_DOMAIN,
  SURFER_HYDRAULIC_PUMP_SCENARIO,
} from '../../modules/surfer-learning/src/hydraulic-pump-records.js';
import { environmentalExposureCorpus } from '../helpers/surfer-environment-exposure-fixture.js';
import { sha256Text as hashEnvironmentalSource } from '../../packages/contracts/src/document-evidence.js';
import { applySurferObservedRule } from '../../modules/surfer-learning/src/scoped-rule-application.js';
import { evaluateSurferRule } from '../../modules/surfer-learning/src/rule-interpreter.js';
import {
  hydraulicMemoryFixture,
  hydraulicScenario,
} from '../helpers/surfer-hydraulic-memory-fixture.js';
import { SurferBoundedInductionTrial } from '../../adapters/surfer-document-memory/src/bounded-induction-trial.js';
import { SurferBoundedRuleProofReader } from '../../adapters/surfer-document-memory/src/bounded-rule-proof.js';
import { inspectionProseFixture } from '../helpers/surfer-inspection-prose-fixture.js';
import { environmentalLearningTexts } from '../helpers/surfer-environmental-learning-fixture.js';
import { ShotgunSurferScopedRuleMemorySession } from '../../adapters/surfer-shotgun-bridge/src/rule-memory.js';
import { SurferScopedRuleMemoryService } from '../../modules/surfer-learning/src/rule-memory.js';
import { SurferScopedRuleReviewService } from '../../modules/surfer-learning/src/rule-review.js';
import type {
  SurferPolicyRuleBatch,
  SurferScopedRuleProofPort,
} from '../../packages/contracts/src/surfer-rule-memory.js';
import type { SurferPolicyRuleEvaluator } from '../../packages/contracts/src/surfer-policy-rule-work.js';
import type { SurferLearningCase } from '../../packages/contracts/src/surfer-learning.js';
import type { SurferSourceMaterial } from '../../packages/contracts/src/surfer-source.js';
import { SurferBoundedLocalProposer } from '../../adapters/surfer-symbolic-proposer/src/index.js';
import {
  temporalReplacementFixture,
  temporalReplacementScenario,
} from '../helpers/surfer-temporal-replacement-fixture.js';
import { buildBoundedWorker } from '../helpers/surfer-bounded-induction-fixture.js';
import { replacementWorkerUrl } from '../helpers/surfer-replacement-fixture.js';
import { SurferWorkerThreads } from '../../adapters/surfer-worker-threads/src/index.js';
import { SurferReplacementLocalProposer } from '../../adapters/surfer-symbolic-proposer/src/replacement.js';
import type { SurferRuleReplacementWorkerOptions } from '../../adapters/surfer-document-memory/src/rule-replacement.js';
import { validateSurferReplacementMemory } from '../../modules/surfer-learning/src/replacement-proof.js';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type {
  AskAnswerRunSnapshot,
  AskSourceSelectionView,
} from '../../packages/contracts/src/frontend-ask.js';
import { createDefaultLaunchDeps } from '../../scripts/launch-default-deps.js';
import { Pool, type PoolClient } from 'pg';
import { PostgresSurferSourceSession } from '../../adapters/surfer-shotgun-source-postgres/src/index.js';
import { PostgresAskAnswerExecutionRepository } from '../../adapters/frontend-ask-execution-postgres/src/index.js';
import { SurferDirectiveMemoryService } from '../../modules/surfer-core/src/directive-memory.js';
import { SurferDirectiveScenarioEvaluatorV2 } from '../../adapters/surfer-memory-query/src/index.js';
import { PostgresSurferAskMemory } from '../../adapters/surfer-ask-memory-postgres/src/index.js';
import { lockAskCrossReviews } from '../../adapters/surfer-ask-memory-postgres/src/ask-cross-review.js';
import { beforeAll, afterAll, beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import {
  startShotgunApplication,
  type ShotgunApplicationHandle,
  type StartShotgunApplicationOptions,
} from '../../assemblies/shotgun-app/src/application.js';
import { PostgresAuthRepository } from '../../adapters/postgres-auth/src/index.js';
import { CredentialVaultService } from '../../modules/credential-vault/src/index.js';
import { PostgresCredentialVaultRepository } from '../../adapters/credential-vault-postgres/src/index.js';
import { PostgresProjectAIConfigurationRepository } from '../../adapters/ai-configuration-postgres/src/index.js';
import {
  initialProviderRegistry,
  ProjectAIConfigurationService,
} from '../../modules/ai-configuration/src/index.js';
import { StandingAIProcessingPolicyService } from '../../packages/policy/src/index.js';
import { PostgresStandingAIProcessingPolicyRepository } from '../../adapters/project-standing-ai-policy-postgres/src/index.js';
import { PostgresAskProviderPolicyAuthorityReader } from '../../adapters/frontend-ask-provider-policy-postgres/src/index.js';
import { AskProviderPolicyResolver } from '../../modules/frontend-ask-provider-policy/src/index.js';
import { EffectiveAIConfigurationResolver } from '../../adapters/ai-runtime-resolution/src/index.js';
import { decodeSurferAccountAuthorityConfigV2 } from '../../packages/contracts/src/surfer-account-authority-v2.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { SURFER_BRACKETED_RULE_VALIDATOR, type SurferExperimentReceipt } from '../../packages/contracts/src/surfer-experiment.js';
import type { SurferGuidedCatalog } from '../../packages/contracts/src/surfer-guided-memory.js';
import { executionPolicy } from '../helpers/surfer-execution-contracts.js';
import { memoryFixture } from '../helpers/surfer-memory-fixture.js';
import { createSurferReadinessClient } from '../../packages/shotgun-api-client/src/surfer-readiness-client.js';
import {
  PostgresSurferRegistrationAdmin,
  PostgresSurferAccountBootstrap,
} from '../../adapters/surfer-account-authority-postgres/src/index.js';
import {
  registerSurferAccountAfterDrain,
  bootstrapSurferAccountAfterDrain,
} from '../../modules/surfer-execution/src/runtime-controls.js';
import type { SurferAccountBootstrapCommand } from '../../packages/contracts/src/surfer-account-bootstrap.js';
import type { SurferRegistrationCommand } from '../../packages/contracts/src/surfer-account-registration.js';
import { PostgresSurferIntakeInbox } from '../../adapters/surfer-intake-postgres/src/index.js';
import {
  createSurferSourceFixture,
  migrateSurferSourceDatabase,
} from '../helpers/surfer-source-database.js';

const target = process.env.SURFER_ISOLATED_DATABASE_URL,
  network = globalThis.fetch;
const upgradedClone = process.env.SURFER_APP_UPGRADED_CLONE;
const liveThermalEvidencePath = process.env.SHOTGUN_SURFER_THERMAL_LIVE_EVIDENCE;
const liveOcrEvidenceDirectory = process.env.SHOTGUN_SURFER_PDF_OCR_LIVE_EVIDENCE;
const notebookSoakOutput = process.env.SHOTGUN_SURFER_NOTEBOOK_SOAK;
const ttcFullEvidencePath = process.env.SHOTGUN_SURFER_TTC_FULL_EVIDENCE;
const uspsHoldEvidencePath = process.env.SHOTGUN_SURFER_USPS_HOLD_EVIDENCE;
const dotBaggageEvidencePath = process.env.SHOTGUN_SURFER_DOT_BAGGAGE_EVIDENCE;
const dotBoundaryFollowup = process.env.SHOTGUN_SURFER_DOT_BOUNDARY === '1';
const dotPolicyRequalification = process.env.SHOTGUN_SURFER_DOT_REQUALIFICATION === '1';
const dotPolicyRequalificationRows = process.env.SHOTGUN_SURFER_DOT_REQUALIFICATION_ROWS === '1';
const policyBatchEvidencePath = process.env.SHOTGUN_SURFER_POLICY_BATCH_EVIDENCE;
const policyWorkEvidencePath = process.env.SHOTGUN_SURFER_POLICY_WORK_EVIDENCE;
const gwrPolicyEvidencePath = process.env.SHOTGUN_SURFER_GWR_POLICY_EVIDENCE;
const gwrJourneyEvidencePath = process.env.SHOTGUN_SURFER_GWR_JOURNEY_EVIDENCE;
const gwrHistoryEvidencePath = process.env.SHOTGUN_SURFER_GWR_HISTORY_EVIDENCE;
const gwrAttachmentEvidencePath = process.env.SHOTGUN_SURFER_GWR_ATTACHMENT_EVIDENCE;
const railProfilesEvidencePath = process.env.SHOTGUN_SURFER_RAIL_PROFILES_EVIDENCE;
const farPolicyEvidencePath = process.env.SHOTGUN_SURFER_FAR_POLICY_EVIDENCE;
const farCalculationEvidencePath = process.env.SHOTGUN_SURFER_FAR_CALCULATION_EVIDENCE;
const farCurrentOnlyEvidencePath = process.env.SHOTGUN_SURFER_FAR_CURRENT_ONLY_EVIDENCE;
const farPdfEvidencePath = process.env.SHOTGUN_SURFER_FAR_PDF_EVIDENCE;
const uspsHoldSectionOnly = process.env.SHOTGUN_SURFER_USPS_HOLD_SECTION === 'address';
const uspsHoldCandidateFollowup =
  process.env.SHOTGUN_SURFER_USPS_HOLD_SECTION === 'candidate-followup';
import type { SurferCaseInput } from '../../packages/contracts/src/surfer-experiment.js';

type LiveAsk = {
  gateArrival?: Map<string, 'TRUE' | 'FALSE' | 'UNKNOWN'>;
  archivedGateRepliesOnly?: boolean;
  cases: Map<string, string[]>;
  attempts: { question: string; status: number | null }[];
  policyAtDispatch?: { digest: string; addressBranches: number; scopedBranches: number }[];
  dotPolicyAtDispatch?: { digest: string; exemptBranches: number; scopedBranches: number }[];
  inspectionEvidencePath?: string;
  reviewedPdf?: { resultPath: string; maximumOutputTokens: number };
  fullPolicy?: {
    resultPath: string;
    maximumOutputTokens: number;
    maximumRequestBytes: number;
    replay?: {
      question: string;
      capture: {
        responseId: string;
        model: string;
        content: string;
        finishReason: string;
        promptTokens: number;
        completionTokens: number;
      };
      consumed: boolean;
    };
  };
};
const root = upgradedClone
  ? '.data/surfer-workload-173/' + upgradedClone
  : '.data/surfer-app-runtime-postgres';
describe.skipIf(!target)('Real Shotgun startup with native Surfer and fake HTTP only', () => {
  let pool: Pool, admin: Pool, principalId: string, authorityUrl: string;
  const storeId = randomUUID(),
    applications: ShotgunApplicationHandle[] = [];
  beforeAll(async () => {
    const url = new URL(target!);
    const targetAllowed = upgradedClone
      ? ['127.0.0.1', 'localhost'].includes(url.hostname) &&
        /^shotgun_test_surfer_upgrade_[a-f0-9]{32}$/.test(upgradedClone) &&
        url.pathname === '/' + upgradedClone
      : url.hostname === '127.0.0.1' &&
        url.username === 'surfer_test' &&
        url.pathname === '/shotgun_test_surfer';
    if (!targetAllowed) throw Error('Disposable DB only');
    const databaseUrl = await requireTestDatabaseTarget({
      environment: { ...process.env, TEST_DATABASE_URL: target },
    });
    pool = new Pool({ connectionString: databaseUrl, max: 4, statement_timeout: 15000 });
    if (upgradedClone) {
      const {
        rows: [schema],
      } = await pool.query(`SELECT current_database() AS db,
        (SELECT name FROM runtime.schema_migrations ORDER BY name DESC LIMIT 1) AS migration`);
      expect(schema).toEqual({
        db: upgradedClone,
        migration: '173_surfer_meaning_review_prompt_v12.sql',
      });
    } else await migrateSurferSourceDatabase(pool);
  }, 60000);
  beforeAll(async () => {
    const url = new URL(target!);
    const authorityDb = upgradedClone
      ? 'shotgun_test_surfer_upgrade_account_' + upgradedClone.slice(-32)
      : 'surfer_app_authority_test';
    await pool.query(`CREATE DATABASE "${authorityDb}"`);
    url.pathname = '/' + authorityDb;
    admin = new Pool({ connectionString: url.href, max: 3, statement_timeout: 15000 });
    await migrateSurferSourceDatabase(admin);
    await admin.query('INSERT INTO vp_global_budget.authority_store(store_id) VALUES($1)', [
      storeId,
    ]);
    url.searchParams.set('options', '-c role=shotgun_runtime');
    authorityUrl = url.href;
    principalId = (
      await new PostgresAuthRepository(pool).bootstrapLocalOwnerPrincipal({
        accountId: 'app-' + randomUUID(),
      })
    ).principalId;
    await mkdir(root, { recursive: true });
  }, 60000);
  beforeAll(() => {
    buildBoundedWorker();
  }, 60000);
  beforeEach(() => {
    for (const k of [
      'GEMINI_API_KEY',
      'OPENAI_API_KEY',
      'OPENAI_BASE_URL',
      'DEEPSEEK_BASE_URL',
      'VP_GLOBAL_RELATION_BUDGET_DATABASE_URL',
      'AI_PRIVATE_EGRESS_ALLOWED_PROVIDERS',
    ])
      vi.stubEnv(k, undefined);
    vi.stubEnv('SHOTGUN_CREDENTIAL_MASTER_KEY', Buffer.alloc(32, 9).toString('base64url'));
    vi.stubEnv('SHOTGUN_CREDENTIAL_MASTER_KEY_VERSION', 'fixture-v1');
    vi.stubEnv('SHOTGUN_DEPLOYMENT_MODE', 'local');
  });
  afterEach(async () => {
    for (const a of applications.splice(0)) await a.close();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  afterAll(async () => {
    await admin?.end();
    await pool?.end();
  });
  async function setup(
    seedAccount = true,
    meaningOnly = false,
    meaningV2:
      boolean | 'v3' | 'v4' | 'v5' | 'v6' | 'v7' | 'v8' | 'v9' | 'v10' | 'v11' | 'v12' = false,
    standardMeaningLaunch = false,
    liveAsk?: LiveAsk,
    projectId?: string,
    nativeLiveCredential = false,
  ) {
    const actual = await createSurferSourceFixture(pool, principalId, projectId, notebookSoakOutput ? 3 * 3600_000 : undefined),
      f = memoryFixture();
    const registry = initialProviderRegistry(),
      repository = new PostgresProjectAIConfigurationRepository(pool);
    const masterKey = liveAsk || nativeLiveCredential ? randomBytes(32) : Buffer.alloc(32, 9);
    if (liveAsk || nativeLiveCredential) vi.stubEnv('SHOTGUN_CREDENTIAL_MASTER_KEY', masterKey.toString('base64url'));
    const vault = new CredentialVaultService(new PostgresCredentialVaultRepository(pool), {
      read: () => ({ key: Buffer.from(masterKey), keyVersion: 'fixture-v1' }),
    });
    const liveCredential = (liveAsk || nativeLiveCredential) && process.env.DEEPSEEK_API_KEY;
    if ((liveAsk || nativeLiveCredential) && !liveCredential) throw Error('Configured DeepSeek credential required');
    const secret = Buffer.from(liveCredential || 'ISOLATED_NOT_A_REAL_KEY_' + randomUUID());
    const metadata = await vault.create({
      projectId: actual.projectId,
      providerId: 'deepseek',
      secret,
    });
    const current = {
      projectId: actual.projectId,
      activeProviderId: 'deepseek',
      activeModelId: 'deepseek-flash',
      credentialId: metadata.credentialId,
      credentialRevision: 1,
      aiConfigurationRevision: 1,
      updatedBy: principalId,
      updatedAt: new Date().toISOString(),
    };
    expect(await repository.saveRevision({ expectedRevision: 0, next: current })).toBe('CREATED');
    const configuration = new ProjectAIConfigurationService(
      registry,
      repository,
      vault,
      undefined,
      { enforceDeepSeekOnly: true },
    );
    const standing = new StandingAIProcessingPolicyService(
      new PostgresStandingAIProcessingPolicyRepository(pool),
      { enforceDeepSeekOnly: true },
    );
    await standing.save({
      projectId: actual.projectId,
      expectedRevision: 0,
      enabled: true,
      providerId: 'deepseek',
      aiConfigurationRevision: 1,
      changedBy: principalId,
    });
    const policy = new AskProviderPolicyResolver(
      new PostgresAskProviderPolicyAuthorityReader(pool, standing),
      {
        providerId: 'deepseek',
        deploymentPrivateTransferAllowed: true,
        deploymentPrivateTransferAllowedForProvider: () => true,
        providerIdResolver: async () => 'deepseek',
        providerModelResolver: async () => 'deepseek-flash',
        providerPolicyIdentity: 'a8-fallback-provider-policy-v1',
        providerDisplayName: 'DeepSeek',
        providerModel: 'deepseek-flash',
        providerDescriptor: (id, modelId) => {
          const p = registry.getProvider(id),
            m = registry.getModel(id, modelId!);
          return p && m
            ? {
                policyIdentity: `${p.providerPolicyId}:${p.providerPolicyRevision}`,
                displayName: p.displayName,
                model: m.modelId,
              }
            : undefined;
        },
      },
    );
    const identityResolver = new EffectiveAIConfigurationResolver(registry, configuration, vault, {
      enforceDeepSeekOnly: true,
      policy,
      standingPolicyAuthority: standing,
    });
    const resolveIdentity = () =>
      identityResolver.resolveSourceAIExecutionIdentity({
        principalId,
        projectId: actual.projectId,
        requestId: randomUUID(),
        sourceVersionId: randomUUID(),
        sensitivity: 'private',
        accessScope: ['owner'],
        dataClassification: 'private',
      });
    const resolved = await resolveIdentity();
    const modelMetadata = standardMeaningLaunch
      ? readSurferDeepSeekMetadata(
          {
            object: 'list',
            data: [
              {
                id: 'deepseek-flash',
                name: 'DeepSeek-V4.1-Flash',
                context_window: 1048576,
                max_output_tokens: 4096,
                input_modalities: ['text'],
                output_modalities: ['text'],
              },
            ],
          },
          Date.now(),
        )
      : undefined;
    const bound = modelMetadata ? new SurferDeepSeekContextBound(modelMetadata) : undefined;
    const profile = {
      ...f.p.profile,
      ...(upgradedClone ? { mode: 'LIVE' as const } : {}),
      identity: resolved.executionIdentity,
      authorityRef: randomUUID(),
      accountFingerprint: createHash('sha256').update(secret).digest('hex'),
      allowedResponseModels: ['deepseek-flash'],
      promptRevision: meaningOnly
        ? meaningV2 === 'v12'
          ? SURFER_MEANING_VERIFIER_REVISION_V12
          : meaningV2 === 'v11'
            ? SURFER_MEANING_VERIFIER_REVISION_V11
            : meaningV2 === 'v10'
              ? SURFER_MEANING_VERIFIER_REVISION_V10
              : meaningV2 === 'v9'
                ? SURFER_MEANING_VERIFIER_REVISION_V9
                : meaningV2 === 'v8'
                  ? SURFER_MEANING_VERIFIER_REVISION_V8
                  : meaningV2 === 'v7'
                    ? SURFER_MEANING_VERIFIER_REVISION_V7
                    : meaningV2 === 'v6'
                      ? SURFER_MEANING_VERIFIER_REVISION_V6
                      : meaningV2 === 'v5'
                        ? SURFER_MEANING_VERIFIER_REVISION_V5
                        : meaningV2 === 'v4'
                          ? SURFER_MEANING_VERIFIER_REVISION_V4
                          : meaningV2 === 'v3'
                            ? SURFER_MEANING_VERIFIER_REVISION_V3
                            : meaningV2
                              ? SURFER_MEANING_VERIFIER_REVISION_V2
                              : SURFER_MEANING_VERIFIER_REVISION
        : 'surfer-directive-role-catalog-v3',
      ...(bound ? { inputBoundRevision: bound.revision } : {}),
      maximum: {
        ...f.p.profile.maximum,
        ...(bound ? { inputTokens: 1048576, outputTokens: 4096, moneyMicros: 1052672 } : {}),
        elapsedMs: 10000,
      },
    };
    secret.fill(0);
    const config = decodeSurferAccountAuthorityConfigV2({
      rootPolicy: {
        schemaVersion: '1.1.0',
        rootId: profile.authorityRef,
        storeId,
        provider: 'deepseek',
        accountScopeId: 'app-' + randomUUID(),
        mode: profile.mode,
        currency: 'USD',
        revision: 'fixture-app-v1',
        expiresAtMs: Date.now() + 7200000,
        dailyCallLimit: null,
        surferDailyLimits: null,
      },
      registrationId: randomUUID(),
      profile,
    });
    if (seedAccount) {
      await admin.query(
        'INSERT INTO provider_account.roots(root_id,store_id,policy,policy_digest,enabled) VALUES($1,$2,$3::jsonb,$4,true)',
        [
          config.rootPolicy.rootId,
          storeId,
          JSON.stringify(config.rootPolicy),
          surferDigest(config.rootPolicy),
        ],
      );
      await admin.query(
        "INSERT INTO provider_account.registrations(registration_id,root_id,profile,profile_digest,identity_digest,project_ids,access_scopes,runtime_role,expires_at,enabled) VALUES($1,$2,$3::jsonb,$4,$5,$6,ARRAY['owner'],'shotgun_runtime',clock_timestamp()+interval '1 hour',true)",
        [
          config.registrationId,
          config.rootPolicy.rootId,
          JSON.stringify(config.profile),
          surferDigest(config.profile),
          surferDigest(config.profile.identity),
          [actual.projectId],
        ],
      );
    }
    const control = {
      surfer: 0,
      other: 0,
      raw: f.response.rawText,
      uncertain: false,
      onSend: async () => {},
      ask: 0,
      meaningWire: undefined as unknown,
      askCitationCount: undefined as number | undefined,
      askAnswer: undefined as string | undefined,
      askSystemInstruction: '',
      askPrompts: [] as {
        meaningDiscovery?: unknown;
        sectionPolicyCandidates?: {
          citationRef: string;
          section: string;
          allScopeConditions: string[];
          clause: string;
        }[];
        environmentalObservations?: {
          citationRef: string;
          test: string;
          operatingMode: string;
          exposure: { minimum: number; maximum: number; unit: string } | null;
          status: string;
          reasons: string[];
        }[];
        thermalCyclingObservations?: {
          specimen: string;
          power: { status: string; records: { citationRef: string; lossPercent: number }[] };
          visualInspection: { status: string; records: { citationRef: string; report: string }[] };
        }[];
        interpretationMemory?: {
          contextDigest: string;
          items: unknown[];
          learnedRules?: {
            state: string;
            outcome: string;
            scenario: {
              grounding: {
                proposalReviews: { scopeAssessment: string; crossReviewState?: string }[];
              };
            };
          }[];
        };
        context: { kind: string; citationRef?: string }[];
      }[],
      onAsk: async () => {},
      badAsk: false,
    };
    vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url !== 'https://api.deepseek.com/chat/completions')
        throw Error('Unexpected outbound HTTP blocked');
      const body = JSON.parse(String(init?.body)),
        surfer = body.max_tokens === profile.maximum.outputTokens;
      const askPrompt = body.messages
        .map((m: { content: string }) => {
          try {
            return JSON.parse(m.content);
          } catch {
            return null;
          }
        })
        .find((m: { task?: string } | null) => m?.task?.startsWith('shotgun-ask-answer'));
      if (liveAsk && (!liveAsk.gateArrival || liveAsk.cases.has(askPrompt?.question))) {
        const question = askPrompt?.question;
        const gateOutcome = liveAsk.gateArrival?.get(question);
        const allowed = liveAsk.cases.get(question);
        const inspection = liveAsk.inspectionEvidencePath !== undefined;
        const reviewedPdf = liveAsk.reviewedPdf;
        const bounded = reviewedPdf ?? liveAsk.fullPolicy;
        const replay = liveAsk.fullPolicy?.replay;
        if (
          !allowed ||
          askPrompt.task !== 'shotgun-ask-answer-v1' ||
          (inspection || bounded
            ? (gateOutcome
              ? !askPrompt.interpretationMemory?.learnedRules?.some(
                  (rule: { outcome: string; state: string }) => rule.outcome === gateOutcome && rule.state === 'ACTIVE',
                ) || /"(?:publisher|ArrDel15|observedOutcome)"/u.test(JSON.stringify(askPrompt))
              : Boolean(askPrompt.interpretationMemory)) ||
              (liveAsk.attempts.length >=
                (bounded ? liveAsk.cases.size - Number(Boolean(replay)) : 3) &&
                !(gateOutcome && replay?.question === question))
            : !Array.isArray(askPrompt.thermalCyclingObservations)) ||
          body.model !== 'deepseek-flash' ||
          liveAsk.attempts.some((attempt) => attempt.question === question) ||
          !Array.isArray(askPrompt.context) ||
          askPrompt.context.some((entry: { kind: string }) => entry.kind !== 'EVIDENCE')
        )
          throw Error('Outbound request outside the allowed public Ask cases');
        expect(
          askPrompt.context.map((entry: { exactQuote: string }) => entry.exactQuote).sort(),
        ).toEqual([...allowed].sort());
        if (liveAsk.policyAtDispatch) {
          const candidates = askPrompt.sectionPolicyCandidates as NonNullable<
            (typeof control.askPrompts)[number]['sectionPolicyCandidates']
          >;
          expect(Array.isArray(candidates)).toBe(true);
          expect(
            candidates.every(({ section, allScopeConditions, clause }) =>
              allowed.some((source) =>
                [section, ...allScopeConditions, clause].every((text) => source.includes(text)),
              ),
            ),
          ).toBe(true);
          const addressRules = candidates.filter(({ section }) => section.startsWith('11.5 '));
          expect(addressRules).toHaveLength(3);
          expect(
            addressRules.every(({ allScopeConditions }) =>
              allScopeConditions.some((quote) => /active change-of-address/iu.test(quote)),
            ),
          ).toBe(true);
          expect(candidates.filter(({ section }) => section.startsWith('11.6 '))).toEqual([
            expect.objectContaining({ allScopeConditions: [] }),
          ]);
          liveAsk.policyAtDispatch.push({
            digest: surferDigest(candidates),
            addressBranches: addressRules.length,
            scopedBranches: addressRules.filter(
              ({ allScopeConditions }) => allScopeConditions.length,
            ).length,
          });
        }
        if (liveAsk.dotPolicyAtDispatch) {
          const candidates = askPrompt.sectionPolicyCandidates as NonNullable<
            (typeof control.askPrompts)[number]['sectionPolicyCandidates']
          >;
          expect(Array.isArray(candidates)).toBe(true);
          expect(
            candidates.every(({ section, allScopeConditions, clause }) =>
              allowed.some((source) =>
                [section, ...allScopeConditions, clause].every((text) => source.includes(text)),
              ),
            ),
          ).toBe(true);
          const exemptions = candidates.filter(({ section }) => section.startsWith('(f) '));
          expect(exemptions).toHaveLength(3);
          expect(
            exemptions.every(
              ({ allScopeConditions }) =>
                allScopeConditions.length === 1 &&
                /delay resulted from:/u.test(allScopeConditions[0]!),
            ),
          ).toBe(true);
          for (const paragraph of ['(b)', '(c)', '(d)'])
            expect(candidates.some(({ section }) => section.startsWith(paragraph + ' '))).toBe(
              true,
            );
          liveAsk.dotPolicyAtDispatch.push({
            digest: surferDigest(candidates),
            exemptBranches: exemptions.length,
            scopedBranches: exemptions.filter(({ allScopeConditions }) => allScopeConditions.length)
              .length,
          });
        }
        if (
          bounded &&
          (askPrompt.environmentalObservations ||
            askPrompt.thermalCyclingObservations ||
            askPrompt.meaningDiscovery ||
            body.messages.length !== 2 ||
            body.stream !== false ||
            body.thinking?.type !== 'disabled' ||
            body.response_format?.type !== 'json_object' ||
            Buffer.byteLength(String(init?.body), 'utf8') >
              (liveAsk.fullPolicy?.maximumRequestBytes ?? 8192) ||
            (body.max_tokens !== undefined &&
              (!Number.isSafeInteger(body.max_tokens) || body.max_tokens < 1)))
        ) {
          throw Error('Public request outside the isolated benchmark budget or context');
        }
        control.askPrompts.push(askPrompt);
        if (replay && replay.question === question) {
          if (replay.consumed) throw Error('Archived public answer already replayed');
          replay.consumed = true;
          const c = replay.capture;
          return new Response(
            JSON.stringify({
              id: c.responseId,
              model: c.model,
              choices: [
                {
                  index: 0,
                  message: { role: 'assistant', content: c.content },
                  finish_reason: c.finishReason,
                },
              ],
              usage: {
                prompt_tokens: c.promptTokens,
                completion_tokens: c.completionTokens,
                total_tokens: c.promptTokens + c.completionTokens,
              },
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          );
        }
        if (liveAsk.archivedGateRepliesOnly) throw Error('Gate arrival replay prohibits new paid requests.');
        const attempt = { question, status: null as number | null };
        const attemptPath =
          (bounded?.resultPath ?? liveAsk.inspectionEvidencePath ?? liveThermalEvidencePath!) +
          '.request-' +
          (liveAsk.attempts.length + 1);
        await writeFile(attemptPath, JSON.stringify(attempt), { flag: 'wx' });
        liveAsk.attempts.push(attempt);
        const cap = bounded
          ? Math.min(body.max_tokens ?? bounded.maximumOutputTokens, bounded.maximumOutputTokens)
          : undefined;
        const response = await network(
          input,
          bounded
            ? { ...init, redirect: 'error', body: JSON.stringify({ ...body, max_tokens: cap }) }
            : init,
        );
        attempt.status = response.status;
        await writeFile(attemptPath, JSON.stringify(attempt));
        if (bounded && response.ok) {
          const received = await response.clone().json();
          await writeFile(
            attemptPath + '.response.json',
            JSON.stringify(
              {
                responseId: received.id,
                model: received.model,
                promptTokens: received.usage?.prompt_tokens,
                completionTokens: received.usage?.completion_tokens,
                finishReason: received.choices?.[0]?.finish_reason,
                content: received.choices?.[0]?.message?.content,
                maximumOutputTokens: cap,
                exactQuoteHashes: allowed.map(hashEnvironmentalSource),
              },
              null,
              2,
            ),
            { flag: 'wx' },
          );
        }
        return response;
      }
      let askRaw: string | undefined;
      if (askPrompt) {
        control.ask++;
        control.askPrompts.push(askPrompt);
        control.askSystemInstruction =
          body.messages.find((m: { role: string }) => m.role === 'system')?.content ?? '';
        await control.onAsk();
        askRaw = control.badAsk
          ? '{bad'
          : JSON.stringify({
              ...(askPrompt.meaningDiscovery
                ? {
                    meaningDiscovery: {
                      ...((control.meaningWire as object) ?? {
                        state: 'MISSING',
                        reason: 'No proposed mapping in this fixture',
                        candidates: [],
                      }),
                      ...(askPrompt.meaningDiscovery.semanticScopeProfile
                        ? {
                            semanticScopes:
                              (control.meaningWire as { semanticScopes?: unknown } | undefined)
                                ?.semanticScopes ?? [],
                          }
                        : {}),
                    },
                  }
                : {}),
              answer:
                control.askAnswer ??
                (askPrompt.interpretationMemory
                  ? '기억된 해석과 연결 원문을 확인했습니다.'
                  : '원문을 확인했습니다.'),
              citations: askPrompt.context
                .filter((c: { kind: string }) => c.kind === 'EVIDENCE')
                .slice(
                  0,
                  control.askCitationCount ??
                    (control.meaningWire ||
                    askPrompt.interpretationMemory?.learnedRules?.some(
                      (r: { scenario?: { origin?: string } }) =>
                        r.scenario?.origin === 'CALLER_SCENARIO_WITH_SOURCE_DECLARED_TERMS',
                    )
                      ? 2
                      : 1),
                )
                .map((c: { citationRef: string }) => ({ citationRef: c.citationRef })),
            });
      }
      if (surfer) {
        control.surfer++;
        await control.onSend();
        if (control.uncertain) throw Error('Fake response lost after send');
      } else control.other++;
      return new Response(
        JSON.stringify({
          id: 'fake-app-response',
          model: 'deepseek-flash',
          choices: [
            { message: { content: askRaw ?? (surfer ? control.raw : '{"candidates":[]}') } },
          ],
          usage: { prompt_tokens: 4, completion_tokens: 3, total_tokens: 7 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });
    const execution = {
      projectId: actual.projectId,
      runId: randomUUID(),
      accountConfig: config,
      authorityDatabaseUrl: authorityUrl,
      policy: executionPolicy({
        allowedSpaceIds: [actual.projectId],
        executionIdentity: surferDigest(profile.identity),
        modelRevision: 'deepseek/deepseek-flash',
        egressPolicyRevision: profile.egressPolicyRevision,
        pricingRevision: profile.pricingRevision,
        currency: 'USD',
        ...(modelMetadata ? { deadlineAtMs: modelMetadata.observedAtMs + 3600000 } : {}),
        unitMaxMs: 15000,
        limits: {
          calls: 10,
          inputTokens: bound ? 3000000 : 100000,
          outputTokens: bound ? 15000 : 10000,
          moneyMicros: bound ? 3500000 : 200000,
          elapsedMs: 100000,
        },
        backgroundLimits: {
          calls: 5,
          inputTokens: bound ? 2100000 : 50000,
          outputTokens: bound ? 10000 : 5000,
          moneyMicros: bound ? 2300000 : 100000,
          elapsedMs: 50000,
        },
      }),
      inputBound: { revision: profile.inputBoundRevision, upperBound: () => 100 },
      resolveActor: async () => actual.request,
      intervalMs: 1000,
    };
    let launchFile: string | undefined;
    const configureMeaningLaunch = async (
      notBeforeMs: number,
      deadlineAtMs = execution.policy.deadlineAtMs,
    ) => {
      launchFile = path.resolve(root, 'meaning-launch-' + actual.projectId + '.json');
      await writeFile(
        launchFile,
        JSON.stringify({
          schemaVersion: '1.0.0',
          projectId: actual.projectId,
          principalId,
          runId: execution.runId,
          notBeforeMs,
          accountConfig: config,
          policy: { ...execution.policy, deadlineAtMs },
          metadata: modelMetadata,
        }),
      );
    };
    let app: ShotgunApplicationHandle, base: string;
    const start = async (
      mode: 'native' | 'default' | 'recovery' | 'standard-meaning' = 'native',
      answers = false,
      meaning?: SurferMeaningApplicationOptions,
      policy?: StartShotgunApplicationOptions['surferPolicyRequalification'],
      activation?: StartShotgunApplicationOptions['surferBoundedActivation'],
      inspection?: StartShotgunApplicationOptions['surferInspectionActivation'],
      inspectionProfile?: string,
      inspectionAuthority?: string,
      replacementEvaluation?: StartShotgunApplicationOptions['surferReplacementEvaluation'],
    ) => {
      if (upgradedClone) {
        app = (await createDefaultLaunchDeps().startApplication({
          host: '127.0.0.1',
          port: 0,
          spaDirectory: path.resolve('apps/shotgun-web/dist'),
          environment: {
            ...process.env,
            DATABASE_URL: target!,
            ASSET_STORAGE_ROOT: path.resolve(root, 'assets-' + actual.projectId),
            SHOTGUN_ERASURE_JOURNAL_ROOT: path.resolve(root, 'erasure'),
            SHOTGUN_ERASURE_JOURNAL_HMAC_KEY: '',
            SHOTGUN_SURFER_MEANING_PROFILE_FILE:
              mode === 'standard-meaning' ? launchFile : undefined,
            VP_GLOBAL_RELATION_BUDGET_DATABASE_URL:
              mode === 'standard-meaning' ? authorityUrl : undefined,
            VP_GLOBAL_RELATION_BUDGET_ACCOUNT_FINGERPRINT: '',
          },
          stagingSecret: 'isolated-app-runtime-staging-secret-0001',
          environmentProfile: 'runtime-development',
          noSignals: true,
        })) as ShotgunApplicationHandle;
      } else
        app = await startShotgunApplication({
          databaseUrl: target,
          environmentProfile: mode === 'recovery' ? 'recovery' : 'runtime-test',
          environment: {
            NODE_ENV: 'test',
            DATABASE_URL: target,
            SOURCES_STAGING_SECRET: 'isolated-app-runtime-staging-secret-0001',
            SHOTGUN_SURFER_INSPECTION_PROFILE_FILE: inspectionProfile,
            ...(inspectionAuthority ? { VP_GLOBAL_RELATION_BUDGET_DATABASE_URL: inspectionAuthority } : {}),
            ...(mode === 'standard-meaning'
              ? {
                  SHOTGUN_SURFER_MEANING_PROFILE_FILE: launchFile,
                  VP_GLOBAL_RELATION_BUDGET_DATABASE_URL: authorityUrl,
                }
              : {}),
          },
          assetRoot: path.resolve(root, 'assets-' + actual.projectId),
          host: '127.0.0.1',
          port: 0,
          noSignals: true,
          ...(process.env.SHOTGUN_SURFER_FAR_PDF_BROWSER === '1' || notebookSoakOutput
            ? { spaDirectory: path.resolve('apps/shotgun-web/dist') } : {}),
          disableAskWorker: !answers,
          recoveryIntervalMs: false,
          actionFeedbackOutboxIntervalMs: false,
          sourceRefreshIntervalMs: false,
          aiDurableMaterializationRecoveryEnabled: false,
          ...(mode === 'default' || mode === 'standard-meaning'
            ? {}
            : meaningOnly
              ? { surferMeaningAccount: execution }
              : { surferAccount: execution }),
          ...(meaning ? { surferMeaning: meaning } : {}),
          ...(policy ? { surferPolicyRequalification: policy } : {}),
          ...(activation ? { surferBoundedActivation: activation } : {}),
          ...(inspection ? { surferInspectionActivation: inspection } : {}),
          ...(replacementEvaluation ? { surferReplacementEvaluation: replacementEvaluation } : {}),
        });
      applications.push(app);
      await app.listen();
      base = `http://127.0.0.1:${(app.server.server.address() as AddressInfo).port}`;
      return app;
    };
    const stop = async () => {
      await app.close();
      applications.splice(applications.indexOf(app), 1);
    };
    const post = async (url: string, payload: unknown, auth = true, csrf = true) => {
      const response = await network(base + url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(auth
            ? {
                cookie: `shotgun_session=${actual.session.sessionToken}`,
                ...(csrf ? { 'x-csrf-token': actual.session.csrfToken } : {}),
              }
            : {}),
        },
        body: JSON.stringify(payload),
      });
      return { code: response.status, body: await response.json() };
    };
    const submit = async (file?: {
      fileName: string;
      mediaType: 'application/pdf' | 'text/plain' | 'text/csv';
      bytes: Uint8Array<ArrayBuffer>;
      requestedClassification?: 'public' | 'private';
      requestedSourceId?: string;
    }) => {
      const draftId = 'draft-' + randomUUID(),
        itemId = 'item-' + randomUUID(),
        kind = file ? 'FILE' : 'DIRECT_TEXT',
        label = file?.fileName ?? 'Surfer app fixture',
        query = new URLSearchParams({
          draftId,
          itemId,
          kind,
          label,
          mediaType: file?.mediaType ?? 'text/plain',
          ...(file ? { fileName: file.fileName } : {}),
        });
      const staged = await network(base + '/product-api/frontend/sources/staging/bytes?' + query, {
        method: 'POST',
        headers: {
          'content-type': 'application/octet-stream',
          cookie: `shotgun_session=${actual.session.sessionToken}`,
          'x-csrf-token': actual.session.csrfToken,
        },
        body: file?.bytes ?? f.item.text,
      });
      const staging = await staged.json();
      expect(staged.status, JSON.stringify(staging)).toBe(200);
      const result = await post('/product-api/frontend/sources/submissions', {
        envelopeVersion: '1.0.0',
        commandType: 'sources.intake.submit.v1',
        commandSchemaVersion: '1.0.0',
        clientRequestId: randomUUID(),
        idempotencyKey: randomUUID(),
        projectContext: {
          activeProjectId: actual.projectId,
          targetProjectId: actual.projectId,
          resourceProjectId: actual.projectId,
        },
        policyBinding: { mode: 'CURRENT' },
        preconditions: [],
        clientIssuedAt: new Date().toISOString(),
        payload: {
          draftId,
          ...(file?.requestedSourceId ? { duplicateHandling: 'AUTOMATIC' } : {}),
          inputs: [
            {
              itemId,
              kind,
              label,
              ...(file ? { fileName: file.fileName, mediaType: file.mediaType } : {}),
              ...(file?.requestedClassification
                ? { requestedClassification: file.requestedClassification }
                : {}),
              ...(file?.requestedSourceId ? { requestedSourceId: file.requestedSourceId } : {}),
              stagingReference: staging.receipt.stagingReference,
            },
          ],
        },
      });
      expect(result.code, JSON.stringify(result.body)).toBe(200);
      return result.body;
    };
    const job = async () =>
      (
        await pool.query(
          'SELECT * FROM surfer_intake.job WHERE project_id=$1 ORDER BY created_at DESC LIMIT 1',
          [actual.projectId],
        )
      ).rows[0];
    const wait = async (state: string) => {
      const end = Date.now() + 25000;
      while (Date.now() < end) {
        const j = await job();
        if (j?.state === state) return j;
        await new Promise((r) => setTimeout(r, 50));
      }
      throw Error('Expected ' + state + ';observed ' + JSON.stringify(await job()));
    };
    const grants = async () =>
      (
        await admin.query('SELECT state FROM provider_account.grants WHERE root_id=$1', [
          config.rootPolicy.rootId,
        ])
      ).rows.map((r) => r.state);
    return {
      configureMeaningLaunch,
      actual,
      f,
      profile,
      config,
      control,
      start,
      stop,
      post,
      submit,
      job,
      wait,
      grants,
      vault,
      metadata,
      standing,
      execution,
      httpBase: () => base,
      resolveIdentity,
      repository,
      current,
    };
  }
  it.each(['success', 'source-changed', 'malformed'] as const)(
    'answers a regular natural question with pinned memory through actual HTTP: %s',
    async (scenario) => {
      const f = await setup();
      await f.start('native', true);
      await f.submit();
      await f.wait('COMPLETED');
      const memory = await pool.query(
          'SELECT source_id::text,source_version_id::text FROM surfer_intake.job WHERE project_id=$1',
          [f.actual.projectId],
        ),
        selected = memory.rows[0],
        evidence = (
          await pool.query(
            "SELECT evidence_id::text FROM evidence.spans WHERE project_id=$1 AND source_version_id=$2 AND pointer=''",
            [f.actual.projectId, selected.source_version_id],
          )
        ).rows[0];
      f.control.badAsk = scenario === 'malformed';
      let checkedImmutableMaterial = false;
      if (scenario === 'success') {
        f.control.onAsk = async () => {
          const { rows } = await pool.query<{ answer_run_id: string; attempt_id: string; lease_owner: string }>(
            `SELECT answer_run_id, attempt_id, lease_owner FROM frontend_ask.answer_run_attempts
             WHERE project_id=$1 AND state='RUNNING'`,
            [f.actual.projectId],
          );
          expect(rows).toHaveLength(1);
          const active = rows[0]!;
          const access = {
            projectId: f.actual.projectId,
            ask: { answerRunId: active.answer_run_id, attemptId: active.attempt_id, leaseOwner: active.lease_owner },
          };
          const sources = new PostgresSurferSourceSession(pool, { immutableAskMaterial: true });
          const ordinary = await sources.withSnapshotV2(f.actual.request,
            (session) => session.readMaterialV2(selected.source_id));
          expect(Object.isFrozen(ordinary.material.evidence[0]!.quote)).toBe(false);
          await sources.withRoutedSnapshot(access, 'READ', async ({ session }) => {
            const first = await session.readMaterialV2(selected.source_id);
            const second = await session.readMaterialV2(selected.source_id);
            expect(first.material).toBe(second.material);
            expect(first.proof).toBe(second.proof);
            expect(Object.isFrozen(first.material.evidence[0]!.quote)).toBe(true);
          });
          checkedImmutableMaterial = true;
        };
      }
      if (scenario === 'source-changed')
        f.control.onAsk = async () => {
          await f.actual.source('The source changed during the Ask provider call.', {
            sourceId: selected.source_id,
          });
        };
      const submitted = await f.post('/product-api/frontend/ask/questions', {
        schemaVersion: '1.0.0',
        clientRequestId: randomUUID(),
        idempotencyKey: randomUUID(),
        question: '현재 온도 조건에서 어떤 조치를 해야 하는지 원문과 기억된 해석을 알려줘.',
        mode: 'SOURCE_EXPLORATION',
        sourceSelections: [
          {
            sourceId: selected.source_id,
            sourceVersionId: selected.source_version_id,
            evidenceIds: [evidence.evidence_id],
          },
        ],
      });
      expect(submitted.code, JSON.stringify(submitted.body)).toBe(200);
      const runId = submitted.body.submission.answerRun.answerRunId,
        end = Date.now() + 25000;
      let state: string | undefined;
      while (Date.now() < end) {
        state = (
          await pool.query('SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1', [
            runId,
          ])
        ).rows[0]?.state;
        if (['SUCCEEDED', 'FAILED', 'OUTCOME_UNKNOWN'].includes(state!)) break;
        await new Promise((r) => setTimeout(r, 50));
      }
      expect(state).toBe(scenario === 'success' ? 'SUCCEEDED' : 'FAILED');
      expect(f.control.ask).toBe(1);
      expect(f.control.askPrompts[0]?.interpretationMemory?.items).toHaveLength(1);
      const pinned = (
        await pool.query(
          'SELECT context,digest FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1',
          [runId],
        )
      ).rows;
      expect(pinned).toHaveLength(1);
      expect(pinned[0].context.packet.items).toHaveLength(1);
      expect(pinned[0].context.digest).toBe(
        f.control.askPrompts[0]!.interpretationMemory!.contextDigest,
      );
      expect(
        (
          await pool.query(
            'SELECT count(*)::int AS n FROM frontend_ask.citations c JOIN frontend_ask.statements s ON s.statement_id=c.statement_id WHERE s.answer_run_id=$1',
            [runId],
          )
        ).rows[0].n,
      ).toBe(scenario === 'success' ? 1 : 0);
      if (scenario !== 'success') return;
      expect(checkedImmutableMaterial).toBe(true);
      await f.stop();
      await f.start('native', true);
      expect(
        (
          await pool.query(
            'SELECT context,digest FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1',
            [runId],
          )
        ).rows,
      ).toEqual(pinned);
      expect(f.control.ask).toBe(1);
      await writeFile(
        root + '/ask-context.json',
        JSON.stringify({
          realHttpQuestion: true,
          realAppResolverAndProvider: true,
          sameAnswerRun: true,
          immutablePin: true,
          originalEvidenceCitation: true,
          fakeAskHttp: 1,
          memoryItems: 1,
          modelCalls: 0,
          generalSemanticAcceptance: false,
          learnedRuleApplication: false,
        }),
      );
    },
  );
  async function automaticMeaningCase(
    v2 = false,
    adoption = false,
    launch = false,
    version?: 'v4' | 'v5' | 'v6' | 'v7' | 'v8' | 'v9' | 'v10' | 'v11' | 'v12',
  ) {
    const f = await setup(true, true, version ?? (adoption ? 'v3' : v2), launch),
      learned = await ruleReviewFixture(
        pool,
        principalId,
        root + '/meaning-auto-' + randomUUID(),
        undefined,
        undefined,
        f.actual,
      );
    const domain = learned.development.cases[0]!.domain;
    const station = (id: string, value: string) =>
      '"units": "Cel"\n"name": "온도",\n"description": "temperature",\n"value": ' +
      value +
      '\n"self": "https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations/' +
      id +
      '/datums.json"';
    const setpoint = (facility: string, value: string) =>
      'Facility,Parameter,Setpoint,Unit\n' + facility + ',temperature,' + value + ',Cel';
    const firstCondition = '우회 밸브가 열린 경우';
    const secondCondition = '우회 밸브가 닫힌 경우';
    const firstClause = '세정 단계에서 ' + firstCondition;
    const secondClause = '정상 운전 단계에서 ' + secondCondition;
    const conflictSubject = '배관 B-4의 temperature 유량';
    const conflictCondition = '저부하 순환 단계에서 입구 차단 밸브가 열린 상태일 때';
    const conflictScope = conflictSubject + '은 ' + conflictCondition;
    const commonTime = '야간 교대 기록';
    const commonException = '온도계 검정 중에는 적용하지 않는다';
    const commonSuffix = version === 'v10' ? '\n' + commonTime + '.\n' + commonException + '.' : '';
    const sameScopeConflict = version === 'v8' || version === 'v10';
    const firstRequest = '수동 전환 요청이 들어오지 않은 경우에만 적용한다';
    const secondRequest = '수동 전환 요청이 들어온 경우에만 적용한다';
    const firstOperation = '자동 운전 중이고 ' + firstRequest;
    const secondOperation = '자동 운전 중이고 ' + secondRequest;
    const mixedTime = '저속 단계에서';
    const mixedConditions = [
      '배출 밸브가 닫혀 있으면',
      '배출 밸브가 닫혀 있고 센서 확인 중일 때에만',
    ];
    const mixedValues = ['temperature는 41 Cel이다', 'temperature를 12 Cel로 유지한다'];
    const mixedException = '단, 센서 확인 중에는 41 Cel을 적용하지 않는다.';
    const mixedScopes = mixedConditions.map(
      (condition, i) =>
        mixedTime +
        ' ' +
        condition +
        ' ' +
        mixedValues[i] +
        '.' +
        (i === 0 ? ' ' + mixedException : ''),
    );
    const mixedValueScope = version === 'v11' || version === 'v12';
    const first = mixedValueScope
      ? 'K-4 작업표. ' + mixedScopes[0]
      : version === 'v9'
        ? '혼합조 M-5의 temperature는 18 Cel로 맞춘다. 야간 교대에 ' + firstOperation + '.'
        : sameScopeConflict
          ? conflictScope + ' 정확히 18 Cel이어야 한다.' + commonSuffix
          : version === 'v7'
            ? firstClause + ' 펌프 M-9의 temperature는 18 Cel로 설정한다.'
            : version === 'v6'
              ? setpoint('East depot', '4.0')
              : version === 'v5'
                ? station('9414290', '5.98')
                : adoption
                  ? `${domain} 분야에서 온도는 temperature와 같은 NUMBER 값이며 단위는 Cel이다.`
                  : v2
                    ? meaningOrigin.replace(
                        '온도는 temperature를 뜻하며',
                        '온도와 temperature의 관측값은 모두 20이며',
                      )
                    : meaningOrigin;
    const second = mixedValueScope
      ? 'K-4 점검 메모. ' + mixedScopes[1]
      : version === 'v9'
        ? '혼합조 M-5의 temperature는 32 Cel로 맞춘다. 야간 교대에 ' + secondOperation + '.'
        : sameScopeConflict
          ? conflictScope + ' 정확히 32 Cel이어야 한다.' + commonSuffix
          : version === 'v7'
            ? secondClause + ' 펌프 M-9의 temperature는 32 Cel로 설정한다.'
            : version === 'v6'
              ? setpoint('West depot', '8.5')
              : version === 'v5'
                ? station('8518750', '3.29')
                : adoption
                  ? `${domain} 분야에서 온도는 temperature와 같은 NUMBER 값을 가리키며 단위는 Cel이다.`
                  : v2
                    ? meaningWitness.replace(
                        'temperature 항목을 온도라고 부른다.',
                        'temperature와 온도의 관측값은 각각 20이다.',
                      )
                    : meaningWitness;
    const origin = await f.actual.source(first),
      witness = await f.actual.source(second),
      raw = new PostgresSurferSourceSession(pool);
    const om = await raw.withSnapshotV2(
        f.actual.request,
        async (s) => (await s.readMaterialV2(origin.sourceId)).material,
      ),
      wm = await raw.withSnapshotV2(
        f.actual.request,
        async (s) => (await s.readMaterialV2(witness.sourceId)).material,
      );
    const wire = adoption
      ? {
          ...meaningReviewWireV2(first, second),
          typeAssessment: 'MATCH',
          unitAssessment: 'MATCH',
          typeCitations: [{ passageRef: 'P1', quote: 'NUMBER' }],
          unitCitations: [{ passageRef: 'P1', quote: 'Cel' }],
          facets: Object.fromEntries(
            ['subject', 'time', 'condition', 'exception'].map((facet) => [
              facet,
              { state: 'UNSTATED', reason: 'No additional scope stated.', quotes: [] },
            ]),
          ),
        }
      : v2
        ? {
            ...meaningReviewWireV2(first, second),
            relationBasis: 'OBSERVATION_ONLY',
            documentRole: 'OBSERVATION',
          }
        : meaningReviewWire(first, second);
    const valveQuotes = [
      { passageRef: 'P1', quote: firstCondition },
      { passageRef: 'P2', quote: secondCondition },
    ];
    const quoteBoth = (quote: string) => ['P1', 'P2'].map((passageRef) => ({ passageRef, quote }));
    const requestQuotes = [
      { passageRef: 'P1', quote: firstRequest },
      { passageRef: 'P2', quote: secondRequest },
    ];
    const pairedQuotes = (quotes: string[]) =>
      quotes.map((quote, i) => ({ passageRef: 'P' + (i + 1), quote }));
    const mixedWire = {
      ...wire,
      relation: 'DISTINCT',
      documentRole: 'NORMATIVE',
      roleCitations: pairedQuotes(mixedValues),
      support: pairedQuotes(mixedValues),
      facets: {
        ...wire.facets,
        time: { state: 'STATED', reason: 'Operating phase', quotes: quoteBoth(mixedTime) },
        condition: {
          state: 'STATED',
          reason: 'Valve and check',
          quotes: pairedQuotes(mixedConditions),
        },
        exception: {
          state: 'STATED',
          reason: 'Sensor checking',
          quotes: pairedQuotes([mixedException, '센서 확인 중일 때에만']),
        },
      },
      scopeComparison: {
        state: 'DIFFERENT_SCOPE',
        quotes: pairedQuotes(
          version === 'v12'
            ? mixedConditions.map((condition) => mixedTime + ' ' + condition)
            : mixedScopes,
        ),
      },
      typeCitations: pairedQuotes(mixedValues),
      unitCitations: pairedQuotes(['41 Cel', '12 Cel']),
      counter: [{ passageRef: 'P1', quote: mixedException, kind: 'SCOPE_LIMITATION' }],
    };
    f.control.raw = JSON.stringify(
      mixedValueScope
        ? mixedWire
        : version === 'v9'
          ? {
              ...wire,
              relation: 'DISTINCT',
              documentRole: 'NORMATIVE',
              facets: {
                ...wire.facets,
                time: { state: 'STATED', reason: 'Night shift', quotes: quoteBoth('야간 교대에') },
                condition: {
                  state: 'STATED',
                  reason: 'Different requests',
                  quotes: [
                    { passageRef: 'P1', quote: firstOperation },
                    { passageRef: 'P2', quote: secondOperation },
                  ],
                },
              },
              scopeComparison: { state: 'DIFFERENT_SCOPE', quotes: requestQuotes },
              typeCitations: [{ passageRef: 'P1', quote: '18 Cel' }],
              unitCitations: [{ passageRef: 'P1', quote: '18 Cel' }],
              counter: requestQuotes.map((quote) => ({ ...quote, kind: 'SEMANTIC_CONTRADICTION' })),
            }
          : sameScopeConflict
            ? {
                ...wire,
                relation: 'DISTINCT',
                documentRole: 'NORMATIVE',
                facets: {
                  ...wire.facets,
                  ...(version === 'v10'
                    ? {
                        time: {
                          state: 'STATED',
                          reason: 'Common shift',
                          quotes: quoteBoth(commonTime),
                        },
                        exception: {
                          state: 'STATED',
                          reason: 'Common exclusion',
                          quotes: quoteBoth(commonException),
                        },
                      }
                    : {}),
                  subject: {
                    state: 'STATED',
                    reason: 'Same pipe',
                    quotes: quoteBoth(conflictSubject),
                  },
                  condition: {
                    state: 'STATED',
                    reason: 'Same condition',
                    quotes: quoteBoth(conflictCondition),
                  },
                },
                scopeComparison: { state: 'SAME_SCOPE', quotes: quoteBoth(conflictScope) },
                typeCitations: [{ passageRef: 'P1', quote: '18 Cel' }],
                unitCitations: [{ passageRef: 'P1', quote: '18 Cel' }],
                counter: [
                  {
                    passageRef: 'P2',
                    quote: '정확히 32 Cel이어야 한다',
                    kind: 'SEMANTIC_CONTRADICTION',
                  },
                ],
              }
            : version === 'v7'
              ? {
                  ...wire,
                  relation: 'UNRESOLVED',
                  relationBasis: 'UNRESOLVED',
                  documentRole: 'NORMATIVE',
                  facets: {
                    ...wire.facets,
                    condition: { state: 'STATED', reason: 'Valve condition', quotes: valveQuotes },
                  },
                  scopeComparison: { state: 'DIFFERENT_SCOPE', quotes: valveQuotes },
                  typeAssessment: 'UNRESOLVED',
                  typeCitations: [],
                  unitAssessment: 'UNRESOLVED',
                  unitCitations: [],
                }
              : version === 'v6'
                ? {
                    ...wire,
                    relation: 'UNRESOLVED',
                    relationBasis: 'OBSERVATION_ONLY',
                    documentRole: 'OBSERVATION',
                    scopeComparison: { state: 'NOT_ESTABLISHED', quotes: [] },
                    typeAssessment: 'UNRESOLVED',
                    typeCitations: [],
                    unitAssessment: 'UNRESOLVED',
                    unitCitations: [],
                  }
                : version === 'v5'
                  ? {
                      ...wire,
                      scopeComparison: { state: 'NOT_ESTABLISHED', quotes: [] },
                      typeAssessment: 'UNRESOLVED',
                      typeCitations: [],
                      support: ['P1', 'P2'].map((passageRef) => ({
                        passageRef,
                        quote: '"description": "temperature",',
                      })),
                    }
                  : version === 'v4'
                    ? {
                        ...wire,
                        scopeComparison: { state: 'NOT_ESTABLISHED', quotes: [] },
                        unitCitations: [
                          { passageRef: 'P1', quote: 'Unit is not written like this' },
                        ],
                      }
                    : wire,
    );
    const usesFieldName =
      version === 'v6' ||
      version === 'v7' ||
      sameScopeConflict ||
      version === 'v9' ||
      mixedValueScope;
    const proposedWire = {
      state: 'PROPOSED',
      reason: 'isolated auto fixture',
      candidates: [
        {
          ruleRef: 'R1',
          field: 'temperature',
          label: usesFieldName ? 'temperature' : '온도',
          evidenceRef: 'E2',
          sourceQuote: first,
          questionQuote: usesFieldName ? 'temperature' : '온도',
          scope: 'UNVERIFIED',
        },
      ],
    };
    f.control.meaningWire = proposedWire;
    const question =
      Object.entries(learned.development.cases[0]!.features)
        .map(([n, v]) =>
          n === 'temperature' && usesFieldName
            ? 'temperature 항목을 검토하고'
            : `${n === 'temperature' ? '온도' : n}는 ${v.value}${v.unit ? ' ' + v.unit : ''}`,
        )
        .join('이고 ') + '입니다. 판단해줘.';
    await f.start(launch ? 'default' : 'native', true);
    const payload = {
      schemaVersion: '1.0.0',
      question,
      mode: 'SOURCE_EXPLORATION',
      sourceSelections: [
        {
          sourceId: learned.stored.sourceId,
          sourceVersionId: learned.stored.sourceVersionId,
          evidenceIds: [learned.task.selections[0]!.evidenceId],
        },
        {
          sourceId: origin.sourceId,
          sourceVersionId: origin.sourceVersionId,
          evidenceIds: [om.rootEvidenceId],
        },
        {
          sourceId: witness.sourceId,
          sourceVersionId: witness.sourceVersionId,
          evidenceIds: [wm.rootEvidenceId],
        },
      ],
    };
    const submit = async () => {
      const submitted = await f.post('/product-api/frontend/ask/questions', {
        ...payload,
        clientRequestId: randomUUID(),
        idempotencyKey: randomUUID(),
      });
      expect(submitted.code).toBe(200);
      return submitted.body.submission.answerRun.answerRunId as string;
    };
    const jobSql =
      'SELECT j.state,j.code,j.result,j.work,j.job_id FROM surfer_meaning.job j JOIN frontend_ask.surfer_meaning_proposals p ON p.attempt_id=j.proposal_attempt_id WHERE p.answer_run_id=$1';
    const newOrigin = async (suffix: string) => {
      const text = first + ' ' + suffix;
      const source = await f.actual.source(text);
      const material = await raw.withSnapshotV2(
        f.actual.request,
        async (s) => (await s.readMaterialV2(source.sourceId)).material,
      );
      return {
        sourceId: source.sourceId,
        sourceVersionId: source.sourceVersionId,
        evidenceIds: [material.rootEvidenceId],
        text,
      };
    };
    let olderRun: string | undefined;
    if (launch) {
      const initial = payload.sourceSelections[1]!;
      const { text, ...selection } = await newOrigin('이전 질문용 원문입니다.');
      payload.sourceSelections[1] = selection;
      proposedWire.candidates[0]!.sourceQuote = text;
      olderRun = await submit();
      await expect
        .poll(
          async () =>
            (
              await pool.query(
                `SELECT r.state, p.receipt->>'status' AS proposal, p.receipt->>'reason' AS reason, i.attempt_id IS NOT NULL AS intent
                   FROM frontend_ask.answer_runs r
                   LEFT JOIN frontend_ask.surfer_meaning_proposals p ON p.answer_run_id=r.answer_run_id
                   LEFT JOIN surfer_meaning.intent i ON i.attempt_id=p.attempt_id WHERE r.answer_run_id=$1`,
                [olderRun],
              )
            ).rows[0],
          { timeout: 15000 },
        )
        .toMatchObject({ intent: true });
      payload.sourceSelections[1] = initial;
      proposedWire.candidates[0]!.sourceQuote = first;
      await f.stop();
      const expiredAt = Date.now() - 1;
      await f.configureMeaningLaunch(expiredAt, expiredAt);
      await expect(f.start('standard-meaning', true)).rejects.toThrow(
        'Invalid fixed Surfer meaning review launch profile.',
      );
      await f.configureMeaningLaunch(expiredAt - 1000, expiredAt);
      await f.start('standard-meaning', true);
      const expired = await f.post('/api/v1/surfer/execution/readiness', {});
      expect(expired.code).toBe(200);
      expect(expired.body.state).toBe('RUN_EXPIRED');
      expect(f.control.surfer).toBe(0);
      await f.stop();
      await f.configureMeaningLaunch(Date.now());
      await f.start('standard-meaning', true);
      const readiness = await f.post('/api/v1/surfer/execution/readiness', {});
      expect(readiness.code).toBe(200);
      expect(readiness.body.state).toBe('PROFILE_CONNECTED');
      await new Promise((resolve) => setTimeout(resolve, 1100));
      expect(f.control.surfer).toBe(0);
      f.control.ask = 0;
    }
    const run = await submit();
    let jobs: {
      state: string;
      code: string | null;
      result: {
        effect: string;
        revision: string;
        assessment: string;
        interpretationLimits?: string[];
        producer: { promptRevision: string };
        scopedDatumComparison?: { observations: { stationId: string; valueLiteral: string }[] };
        scopeEvidence?: { state: string; basis: string; quotes: { quote: string }[] };
        findings?: { counterKinds?: string[]; unitCitations?: { quote: string }[] };
        reportedCounterKinds?: string[];
        scopedTableObservations?: { scopeLiteral: string; valueLiteral: string; unit: string }[];
      };
      work: { selections: unknown[] };
    }[] = [];
    for (let i = 0; i < 600; i++) {
      jobs = (await pool.query(jobSql, [run])).rows;
      if (jobs[0]?.state === 'COMPLETED' || jobs[0]?.state === 'BLOCKED') break;
      await new Promise((r) => setTimeout(r, 50));
    }
    const launchState =
      launch && !jobs.length
        ? (
            await pool.query(
              `SELECT r.state, p.receipt->>'status' AS proposal, i.attempt_id IS NOT NULL AS intent, d.code AS delivery
           FROM frontend_ask.answer_runs r
           LEFT JOIN frontend_ask.surfer_meaning_proposals p ON p.answer_run_id=r.answer_run_id
           LEFT JOIN surfer_meaning.intent i ON i.attempt_id=p.attempt_id
           LEFT JOIN surfer_meaning.intent_delivery d ON d.attempt_id=i.attempt_id WHERE r.answer_run_id=$1`,
              [run],
            )
          ).rows
        : undefined;
    expect(jobs, JSON.stringify(launchState)).toHaveLength(1);
    expect(jobs[0]!.state, JSON.stringify({ code: jobs[0]!.code, sends: f.control.surfer })).toBe(
      'COMPLETED',
    );
    expect(jobs[0]!.work.selections).toHaveLength(2);
    expect(jobs[0]!.result.effect).toBe('NO_RULE_OR_KNOWLEDGE_CHANGE');
    expect(jobs[0]!.result.revision).toBe(
      v2 ? 'surfer.meaning-cross-review.v2' : 'surfer.meaning-cross-review.v1',
    );
    if (v2)
      expect(jobs[0]!.result.assessment).toBe(
        sameScopeConflict
          ? 'MODEL_CONTRADICTED_UNVERIFIED'
          : adoption && !version
            ? 'MODEL_SUPPORTED_UNVERIFIED'
            : 'MODEL_UNRESOLVED',
      );
    if (version === 'v4') {
      expect(jobs[0]!.result.producer.promptRevision).toBe(SURFER_MEANING_VERIFIER_REVISION_V4);
      expect(jobs[0]!.result.interpretationLimits).toContain('UNIT_CITATION_UNGROUNDED');
    }
    if (version === 'v5') {
      expect(jobs[0]!.result.producer.promptRevision).toBe(SURFER_MEANING_VERIFIER_REVISION_V5);
      expect(jobs[0]!.result.interpretationLimits).toContain('DISTINCT_STATION_DATUM_SCOPES');
      expect(jobs[0]!.result.scopedDatumComparison?.observations).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ stationId: '9414290', valueLiteral: '5.98' }),
          expect.objectContaining({ stationId: '8518750', valueLiteral: '3.29' }),
        ]),
      );
    }
    if (version === 'v6') {
      expect(jobs[0]!.result.producer.promptRevision).toBe(SURFER_MEANING_VERIFIER_REVISION_V6);
      expect(jobs[0]!.result.scopeEvidence).toMatchObject({
        state: 'DIFFERENT_SCOPE',
        basis: 'EXACT_TABLE_ROWS',
      });
      expect(jobs[0]!.result.scopedTableObservations).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ scopeLiteral: 'East depot', valueLiteral: '4.0', unit: 'Cel' }),
          expect.objectContaining({ scopeLiteral: 'West depot', valueLiteral: '8.5', unit: 'Cel' }),
        ]),
      );
    }
    if (version === 'v7') {
      expect(jobs[0]!.result.producer.promptRevision).toBe(SURFER_MEANING_VERIFIER_REVISION_V7);
      expect(jobs[0]!.result.scopeEvidence).toMatchObject({
        state: 'DIFFERENT_SCOPE',
        basis: 'EXACT_OPERATING_CLAUSES',
        quotes: [{ quote: firstClause }, { quote: secondClause }],
      });
      expect(jobs[0]!.result.interpretationLimits).toContain('OPERATING_PHASE_FROM_SOURCE');
    }
    if (version === 'v8') {
      expect(jobs[0]!.result.producer.promptRevision).toBe(SURFER_MEANING_VERIFIER_REVISION_V8);
      expect(jobs[0]!.result.scopeEvidence).toMatchObject({
        state: 'SAME_SCOPE',
        basis: 'MODEL_CITATIONS',
        quotes: [{ quote: conflictScope }, { quote: conflictScope }],
      });
    }
    if (version === 'v9') {
      expect(jobs[0]!.result.producer.promptRevision).toBe(SURFER_MEANING_VERIFIER_REVISION_V9);
      expect(jobs[0]!.result.scopeEvidence).toMatchObject({
        state: 'DIFFERENT_SCOPE',
        basis: 'MODEL_CITATIONS',
      });
      expect(jobs[0]!.result.scopeEvidence?.quotes.map((quote) => quote.quote)).toEqual([
        '야간 교대에',
        '야간 교대에',
        firstOperation,
        secondOperation,
      ]);
      expect(jobs[0]!.result.findings?.counterKinds).toEqual([
        'SCOPE_LIMITATION',
        'SCOPE_LIMITATION',
      ]);
      expect(jobs[0]!.result.reportedCounterKinds).toEqual([
        'SEMANTIC_CONTRADICTION',
        'SEMANTIC_CONTRADICTION',
      ]);
    }
    if (version === 'v10') {
      expect(jobs[0]!.result.producer.promptRevision).toBe(SURFER_MEANING_VERIFIER_REVISION_V10);
      expect(jobs[0]!.result.scopeEvidence).toMatchObject({
        state: 'SAME_SCOPE',
        basis: 'MODEL_CITATIONS',
      });
      expect(jobs[0]!.result.scopeEvidence?.quotes.map((quote) => quote.quote)).toEqual([
        conflictScope,
        conflictScope,
        commonTime,
        commonTime,
        commonException,
        commonException,
      ]);
      expect(jobs[0]!.result.findings?.counterKinds).toEqual(['SEMANTIC_CONTRADICTION']);
      expect(jobs[0]!.result.reportedCounterKinds).toBeUndefined();
    }
    if (mixedValueScope) {
      expect(jobs[0]!.result.producer.promptRevision).toBe(
        version === 'v12'
          ? SURFER_MEANING_VERIFIER_REVISION_V12
          : SURFER_MEANING_VERIFIER_REVISION_V11,
      );
      expect(jobs[0]!.result.scopeEvidence).toMatchObject({
        state: 'DIFFERENT_SCOPE',
        basis: 'MODEL_CITATIONS',
      });
      expect(jobs[0]!.result.scopeEvidence?.quotes.map((quote) => quote.quote)).toEqual(
        version === 'v12'
          ? [...mixedConditions.map((condition) => mixedTime + ' ' + condition), mixedException]
          : [mixedTime, mixedConditions[0], mixedException, mixedTime, mixedConditions[1]],
      );
      if (version === 'v12')
        expect(jobs[0]!.result.interpretationLimits).not.toContain('UNIT_CITATION_UNGROUNDED');
      expect(jobs[0]!.result.findings?.unitCitations).toMatchObject([
        { quote: mixedValues[0] },
        { quote: '12 Cel' },
      ]);
    }
    expect(f.control.surfer).toBe(1);
    expect(f.control.ask).toBe(1);
    if (launch) {
      expect((await pool.query(jobSql, [olderRun])).rowCount).toBe(0);
      await f.stop();
      await f.start('standard-meaning', true);
      await new Promise((resolve) => setTimeout(resolve, 1100));
      expect(f.control.surfer).toBe(1);
      if (upgradedClone && version === 'v12') {
        const {
          rows: [answer],
        } = await pool.query('SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1', [
          run,
        ]);
        expect(answer?.state).toBe('SUCCEEDED');
        expect((await pool.query(jobSql, [run])).rows).toEqual(jobs);
        expect(await f.grants()).toEqual(['SETTLED']);
        await writeFile(
          path.join(root, 'app-result.json'),
          JSON.stringify(
            {
              questionHttpStatus: 200,
              answerState: answer.state,
              jobState: jobs[0]!.state,
              promptRevision: jobs[0]!.result.producer.promptRevision,
              scopeState: jobs[0]!.result.scopeEvidence?.state,
              scopeQuotes: jobs[0]!.result.scopeEvidence?.quotes.map(({ quote }) => quote),
              unitQuotes: jobs[0]!.result.findings?.unitCitations?.map(({ quote }) => quote),
              effect: jobs[0]!.result.effect,
              settled: 1,
              fakeAskRequests: f.control.ask,
              fakeReviewRequests: f.control.surfer,
              restartResultUnchanged: true,
              restartAdditionalRequests: 0,
              actualModelRequests: 0,
            },
            null,
            2,
          ) + '\n',
          { flag: 'wx' },
        );
      }

      const { text, ...selection } = await newOrigin('권한 회수 검사에 쓰는 원문입니다.');
      payload.sourceSelections[1] = selection;
      proposedWire.candidates[0]!.sourceQuote = text;
      // Force session loss after the real ledger grants dispatch, before gateway generation.
      const dispatch = SurferExecutionLedger.prototype.dispatch;
      const revoke = vi
        .spyOn(SurferExecutionLedger.prototype, 'dispatch')
        .mockImplementation(async function (
          this: SurferExecutionLedger,
          ...args: Parameters<typeof dispatch>
        ) {
          const claimed = await dispatch.apply(this, args);
          if (claimed.granted)
            await pool.query(
              'UPDATE auth.sessions SET revoked_at=clock_timestamp() WHERE session_id=$1',
              [f.actual.session.sessionId],
            );
          return claimed;
        });
      try {
        const revokedRun = await submit();
        await expect
          .poll(async () => (await pool.query(jobSql, [revokedRun])).rows[0]?.state, {
            timeout: 15000,
          })
          .toBe('BLOCKED');
        const {
          rows: [{ job_id }],
        } = await pool.query(jobSql, [revokedRun]);
        expect(
          (
            await admin.query('SELECT 1 FROM provider_account.grants WHERE operation_id=$1', [
              job_id,
            ])
          ).rowCount,
        ).toBe(0);
        expect(f.control.surfer).toBe(1);
      } finally {
        revoke.mockRestore();
      }
      await f.stop();
      return;
    }
    if (adoption) {
      f.control.meaningWire = undefined;
      f.control.askCitationCount = 3;
      const wait = async (answerRunId: string, state: string) => {
        await expect
          .poll(
            async () =>
              (
                await pool.query(
                  'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                  [answerRunId],
                )
              ).rows[0].state,
            { timeout: 15000 },
          )
          .toBe(state);
      };
      const applied = await submit();
      await wait(applied, 'SUCCEEDED');
      const appliedRule = f.control.askPrompts[1]!.interpretationMemory!.learnedRules![0]!;
      expect(appliedRule.outcome).toBe('TRUE');
      expect(appliedRule.scenario.grounding.proposalReviews[0]!.crossReviewState).toBe('SUPPORTED');
      const work = decodeSurferMeaningVerificationWork(jobs[0]!.work);
      f.control.onAsk = async () => {
        await new PostgresSurferMeaningQueue(pool).enqueue(
          {
            projectId: work.basis.authority.projectId,
            principalId: work.basis.authority.principalId,
            runId: 'pending-review-during-answer',
            profileDigest: work.profileDigest,
            leaseMs: 30000,
          },
          work,
        );
      };
      const raced = await submit();
      await wait(raced, 'FAILED');
      f.control.onAsk = async () => {};
      const withheld = await submit();
      await wait(withheld, 'SUCCEEDED');
      expect(f.control.askPrompts[3]!.interpretationMemory!.learnedRules![0]!.outcome).toBe(
        'UNKNOWN',
      );
      const changed = await f.actual.source(second.replace('같은', '다른'), {
        sourceId: witness.sourceId,
      });
      const changedMaterial = await raw.withSnapshotV2(
        f.actual.request,
        async (s) => (await s.readMaterialV2(changed.sourceId)).material,
      );
      payload.sourceSelections[2] = {
        sourceId: changed.sourceId,
        sourceVersionId: changed.sourceVersionId,
        evidenceIds: [changedMaterial.rootEvidenceId],
      };
      const counter = await submit();
      await wait(counter, 'SUCCEEDED');
      const counterRule = f.control.askPrompts[4]!.interpretationMemory!.learnedRules![0]!;
      expect(counterRule.outcome).toBe('UNKNOWN');
      expect(counterRule.scenario.grounding.proposalReviews[0]!.crossReviewState).toBe('WITHHELD');
    }
    await f.stop();
    await f.start('native');
    await new Promise((r) => setTimeout(r, 1100));
    expect(f.control.surfer).toBe(1);
    await f.stop();
  }
  it(
    'automatically reviews a completed HTTP Ask through native Vault/account assembly with no manual enqueue',
    () => automaticMeaningCase(),
    60000,
  );
  it(
    'runs native automatic v2 review after HTTP Ask, preserves unresolved observations and restarts without resend',
    () => automaticMeaningCase(true),
    60000,
  );
  it(
    'applies native reviewed declarations and withholds after a concurrent review or Source counter',
    () => automaticMeaningCase(true, true),
    90000,
  );
  it(
    'launches v3 from a profile file, skips earlier questions, and blocks a revoked owner before provider send',
    () => automaticMeaningCase(true, true, true),
    90000,
  );
  it(
    'launches v4 and saves the exact review with the unsupported unit withheld',
    () => automaticMeaningCase(true, true, true, 'v4'),
    90000,
  );
  it(
    'launches v5 and stores distinct station observations from the selected exact records',
    () => automaticMeaningCase(true, true, true, 'v5'),
    90000,
  );
  it(
    'launches v6 and persists separately grounded CSV values without resend',
    () => automaticMeaningCase(true, true, true, 'v6'),
    90000,
  );
  it(
    'launches v7 and stores both operating phases with their valve conditions',
    () => automaticMeaningCase(true, true, true, 'v7'),
    90000,
  );
  it(
    'launches v8 and persists a Korean same-scope conflict with the exact topic particle',
    () => automaticMeaningCase(true, true, true, 'v8'),
    90000,
  );
  it(
    'launches v9 and stores common conditions with grounded scope limitations',
    () => automaticMeaningCase(true, true, true, 'v9'),
    90000,
  );
  it(
    'launches v10 and persists a same-scope conflict with the paired time and exception',
    () => automaticMeaningCase(true, true, true, 'v10'),
    90000,
  );
  it(
    'launches v11 and persists separated scope qualifiers and a uniquely located repeated unit',
    () => automaticMeaningCase(true, true, true, 'v11'),
    90000,
  );
  it(
    'launches v12 and persists separate setting units and scope exceptions',
    () => automaticMeaningCase(true, true, true, 'v12'),
    90000,
  );
  it.each(['normal', 'unknown', 'drain'] as const)(
    'runs a durable explicit meaning review in the real app and preserves it across restart: %s',
    async (scenario) => {
      const f = await setup(),
        learned = await ruleReviewFixture(
          pool,
          principalId,
          root + '/meaning-queue-' + randomUUID(),
          undefined,
          undefined,
          f.actual,
        ),
        origin = await f.actual.source(meaningOrigin),
        witness = await f.actual.source(meaningWitness),
        raw = new PostgresSurferSourceSession(pool);
      const om = await raw.withSnapshotV2(
          f.actual.request,
          async (s) => (await s.readMaterialV2(origin.sourceId)).material,
        ),
        wm = await raw.withSnapshotV2(
          f.actual.request,
          async (s) => (await s.readMaterialV2(witness.sourceId)).material,
        );
      const g = providerFixture(new PostgresSurferExecutionStore(pool)),
        profile = { ...g.profile, promptRevision: SURFER_MEANING_VERIFIER_REVISION },
        policy = { ...g.policy, allowedSpaceIds: [f.actual.projectId] },
        ledger = new SurferExecutionLedger(new PostgresSurferExecutionStore(pool), policy),
        execution = { runId: 'meaning-app-run', profile, ledger, gateway: g.gateway },
        options: SurferMeaningApplicationOptions = {
          execution,
          resolveActor: async () => f.actual.request,
          intervalMs: 1000,
        };
      g.response.rawText = JSON.stringify(meaningReviewWire());
      if (scenario === 'unknown') g.control.generateError = true;
      let entered!: () => void, release!: () => void;
      const sending = new Promise<void>((r) => (entered = r)),
        gate = new Promise<void>((r) => (release = r));
      if (scenario === 'drain') {
        const base = g.gateway.prepare;
        g.gateway.prepare = async (...args) => {
          const p = await base(...args),
            generate = p.generate;
          p.generate = async (signal) => {
            entered();
            await gate;
            return generate(signal);
          };
          return p;
        };
      }
      const question =
        '😀\n' +
        Object.entries(learned.development.cases[0]!.features)
          .map(
            ([n, v]) =>
              `${n === 'temperature' ? '온도' : n}는 ${v.value}${v.unit ? ' ' + v.unit : ''}`,
          )
          .join('이고 ') +
        '입니다. 이 조건을 판단해줘.';
      f.control.meaningWire = {
        state: 'PROPOSED',
        reason: 'meaning queue app fixture',
        candidates: [
          {
            ruleRef: 'R1',
            field: 'temperature',
            label: '온도',
            evidenceRef: 'E2',
            sourceQuote: meaningOrigin,
            questionQuote: '온도',
            scope: 'UNVERIFIED',
          },
        ],
      };
      const manager = createSurferApplicationRuntime(pool, undefined, execution);
      let _app = await f.start('native', true, scenario === 'normal' ? undefined : options);
      const submitted = await f.post('/product-api/frontend/ask/questions', {
        schemaVersion: '1.0.0',
        clientRequestId: randomUUID(),
        idempotencyKey: randomUUID(),
        question,
        mode: 'SOURCE_EXPLORATION',
        sourceSelections: [
          {
            sourceId: learned.stored.sourceId,
            sourceVersionId: learned.stored.sourceVersionId,
            evidenceIds: [learned.task.selections[0]!.evidenceId],
          },
          {
            sourceId: origin.sourceId,
            sourceVersionId: origin.sourceVersionId,
            evidenceIds: [om.rootEvidenceId],
          },
        ],
      });
      expect(submitted.code).toBe(200);
      const run = submitted.body.submission.answerRun.answerRunId;
      let attempts: { attempt_id: string }[] = [];
      for (let i = 0; i < 500; i++) {
        attempts = (
          await pool.query(
            "SELECT p.attempt_id FROM frontend_ask.surfer_meaning_proposals p JOIN frontend_ask.answer_runs r ON r.answer_run_id=p.answer_run_id WHERE p.answer_run_id=$1 AND r.state='SUCCEEDED'",
            [run],
          )
        ).rows;
        if (attempts.length) break;
        await new Promise((r) => setTimeout(r, 50));
      }
      expect(attempts).toHaveLength(1);
      const input = {
        reference: { attemptId: attempts[0]!.attempt_id, candidateIndex: 0 },
        selections: [
          {
            sourceId: origin.sourceId,
            evidenceId: om.rootEvidenceId,
            start: 0,
            end: unicodeLength(meaningOrigin),
            targetUnit: null,
          },
          {
            sourceId: witness.sourceId,
            evidenceId: wm.rootEvidenceId,
            start: 0,
            end: unicodeLength(meaningWitness),
            targetUnit: null,
          },
        ],
      };
      let queued;
      if (scenario === 'normal') {
        const runtime = createSurferApplicationRuntime(pool, undefined, execution);
        queued = await runtime.meaningReviews.enqueue(f.actual.request, input);
        expect(queued.status).toBe('ENQUEUED');
        if (queued.status !== 'ENQUEUED') throw Error('not configured');
        await new Promise((r) => setTimeout(r, 1100));
        expect(g.control.sends).toBe(0);
        await f.stop();
        _app = await f.start('recovery', false, options);
        await new Promise((r) => setTimeout(r, 1100));
        expect(g.control.sends).toBe(0);
        expect(
          (await pool.query('SELECT state FROM surfer_meaning.job WHERE job_id=$1', [queued.jobId]))
            .rows[0].state,
        ).toBe('READY');
        await f.stop();
        _app = await f.start('native', false, options);
      } else queued = await manager.meaningReviews.enqueue(f.actual.request, input);
      expect(queued.status).toBe('ENQUEUED');
      if (queued.status !== 'ENQUEUED') throw Error('not configured');
      if (scenario === 'drain') {
        await sending;
        let closed = false;
        const closing = f.stop().then(() => {
          closed = true;
        });
        await new Promise((r) => setTimeout(r, 20));
        expect(closed).toBe(false);
        release();
        await closing;
      } else {
        for (let i = 0; i < 500; i++) {
          const row = (
            await pool.query('SELECT state FROM surfer_meaning.job WHERE job_id=$1', [queued.jobId])
          ).rows[0];
          if (['COMPLETED', 'BLOCKED'].includes(row.state)) break;
          await new Promise((r) => setTimeout(r, 50));
        }
        await f.stop();
      }
      const saved = (
        await pool.query('SELECT state,code,work,result FROM surfer_meaning.job WHERE job_id=$1', [
          queued.jobId,
        ])
      ).rows[0];
      expect(saved.state).toBe(scenario === 'unknown' ? 'BLOCKED' : 'COMPLETED');
      expect(saved.code).toBe(scenario === 'unknown' ? 'OUTCOME_UNKNOWN' : null);
      if (scenario !== 'unknown') expect(saved.result.effect).toBe('NO_RULE_OR_KNOWLEDGE_CHANGE');
      expect(g.control.sends).toBe(1);
      _app = await f.start('native', false, options);
      await new Promise((r) => setTimeout(r, 1100));
      expect(g.control.sends).toBe(1);
      const replay = await manager.meaningReviews.enqueue(f.actual.request, input);
      if (replay.status !== 'ENQUEUED') throw Error('not configured');
      expect(replay.replayed).toBe(true);
      expect(
        (
          await pool.query(
            'SELECT state,code,work,result FROM surfer_meaning.job WHERE job_id=$1',
            [queued.jobId],
          )
        ).rows[0],
      ).toEqual(saved);
      expect(f.control.ask).toBe(1);
      await f.stop();
    },
  );
  it.each(['scoped', 'invalid-facet', 'changed-source'] as const)(
    'stores unverified ordinary-prose semantic scopes in the real app: %s',
    async (scenario) => {
      const f = await setup(),
        learned = await ruleReviewFixture(
          pool,
          principalId,
          root + '/ask-scope-' + randomUUID(),
          undefined,
          undefined,
          f.actual,
        ),
        prose =
          '😀 장치A에서는 2026년 가동 중이면 온도는 temperature를 뜻하며, 정비 중에는 제외한다.',
        stored = await f.actual.source(prose),
        material = await new PostgresSurferSourceSession(pool).withSnapshotV2(
          f.actual.request,
          async (s) => (await s.readMaterialV2(stored.sourceId)).material,
        );
      const question =
        '😀\n' +
        Object.entries(learned.development.cases[0]!.features)
          .map(
            ([name, v]) =>
              `${name === 'temperature' ? '온도' : name}는 ${v.value}${v.unit ? ' ' + v.unit : ''}`,
          )
          .join('이고 ') +
        '입니다. 이 조건을 판단해줘.';
      f.control.meaningWire = {
        state: 'PROPOSED',
        reason: 'unverified scoped interpretation',
        candidates: [
          {
            ruleRef: 'R1',
            field: 'temperature',
            label: '온도',
            evidenceRef: 'E2',
            sourceQuote: prose,
            questionQuote: '온도',
            scope: 'UNVERIFIED',
          },
        ],
        semanticScopes: [
          {
            candidateIndex: 0,
            relation: 'EQUIVALENT',
            documentRole: 'DEFINITION',
            facets: {
              subject: scenario === 'invalid-facet' ? '다른 장치' : '장치A',
              time: '2026년',
              condition: '가동 중이면',
              exception: '정비 중에는 제외한다',
            },
          },
        ],
      };
      if (scenario === 'changed-source')
        f.control.onAsk = async () => {
          await f.actual.source('Source가 변경되었다.', { sourceId: stored.sourceId });
        };
      await f.start('native', true);
      const submitted = await f.post('/product-api/frontend/ask/questions', {
        schemaVersion: '1.0.0',
        clientRequestId: randomUUID(),
        idempotencyKey: randomUUID(),
        question,
        mode: 'SOURCE_EXPLORATION',
        sourceSelections: [
          {
            sourceId: learned.stored.sourceId,
            sourceVersionId: learned.stored.sourceVersionId,
            evidenceIds: [learned.task.selections[0]!.evidenceId],
          },
          {
            sourceId: stored.sourceId,
            sourceVersionId: stored.sourceVersionId,
            evidenceIds: [material.rootEvidenceId],
          },
        ],
      });
      expect(submitted.code, JSON.stringify(submitted.body)).toBe(200);
      const runId = submitted.body.submission.answerRun.answerRunId;
      let state = '';
      const end = Date.now() + 25000;
      while (Date.now() < end) {
        state = (
          await pool.query('SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1', [
            runId,
          ])
        ).rows[0].state;
        if (['SUCCEEDED', 'FAILED', 'OUTCOME_UNKNOWN'].includes(state)) break;
        await new Promise((r) => setTimeout(r, 50));
      }
      expect(state).toBe(scenario === 'changed-source' ? 'FAILED' : 'SUCCEEDED');
      expect(f.control.ask).toBe(1);
      expect(f.control.askPrompts[0]!.interpretationMemory!.learnedRules![0]!.outcome).toBe(
        'UNKNOWN',
      );
      const pin = (
        await pool.query(
          'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1',
          [runId],
        )
      ).rows[0].context;
      expect(pin.revision).toBe('surfer.ask-memory.v7');
      const receipts = (
        await pool.query(
          'SELECT receipt FROM frontend_ask.surfer_meaning_proposals WHERE answer_run_id=$1',
          [runId],
        )
      ).rows;
      expect(receipts.length).toBe(scenario === 'changed-source' ? 0 : 1);
      if (scenario !== 'changed-source') {
        const r = receipts[0].receipt;
        expect(r.revision).toBe('surfer.ask-meaning-proposal.v2');
        expect(r.semanticScopes.assessment).toBe(
          scenario === 'scoped' ? 'ANCHORED_SCOPES_UNVERIFIED' : 'EVIDENCE_REJECTED',
        );
        expect(r.semanticAssessment).toBe('NOT_EVALUATED');
        expect(r.effect).toBe('NO_RULE_OR_KNOWLEDGE_CHANGE');
        if (scenario === 'scoped') {
          expect(r.semanticScopes.frames[0].facets.condition.quote).toBe('가동 중이면');
          await f.stop();
          await f.start('native', true);
          expect(f.control.ask).toBe(1);
          expect(
            (
              await pool.query(
                'SELECT receipt FROM frontend_ask.surfer_meaning_proposals WHERE answer_run_id=$1',
                [runId],
              )
            ).rows,
          ).toEqual(receipts);
          const view = await network(
            f.httpBase() + '/product-api/frontend/ask/answer-runs/' + runId,
            { headers: { cookie: `shotgun_session=${f.actual.session.sessionToken}` } },
          );
          expect(view.status).toBe(200);
          expect((await view.json()).answerRun.state).toBe('SUCCEEDED');
        }
      }
    },
  );
  it.each([
    'corroborated',
    'counter',
    'changed-during-send',
    'scope-dispute',
    'scope-equivalent',
  ] as const)(
    'uses a previous proposal in a later ordinary HTTP question with bounded review: %s',
    async (scenario) => {
      const f = await setup(),
        learned = await ruleReviewFixture(
          pool,
          principalId,
          root + '/ask-adoption-' + randomUUID(),
          undefined,
          undefined,
          f.actual,
        ),
        domain = learned.development.cases[0]!.domain,
        prose = `${domain} 분야에서 온도는 temperature와 같은 NUMBER 값이며 단위는 Cel이다.`,
        origin = await f.actual.source(prose),
        material = await new PostgresSurferSourceSession(pool).withSnapshotV2(
          f.actual.request,
          async (s) => (await s.readMaterialV2(origin.sourceId)).material,
        );
      const question =
        '😀\n' +
        Object.entries(learned.development.cases[0]!.features)
          .map(
            ([name, v]) =>
              `${name === 'temperature' ? '온도' : name}는 ${v.value}${v.unit ? ' ' + v.unit : ''}`,
          )
          .join('이고 ') +
        '입니다. 이 조건을 판단해줘.';
      f.control.meaningWire = {
        state: 'PROPOSED',
        reason: 'candidate declaration',
        candidates: [
          {
            ruleRef: 'R1',
            field: 'temperature',
            label: '온도',
            evidenceRef: 'E2',
            sourceQuote: prose,
            questionQuote: '온도',
            scope: 'UNVERIFIED',
          },
        ],
      };
      if (scenario === 'scope-dispute' || scenario === 'scope-equivalent')
        Object.assign(f.control.meaningWire!, {
          semanticScopes: [
            {
              candidateIndex: 0,
              relation: scenario === 'scope-dispute' ? 'DISTINCT' : 'EQUIVALENT',
              documentRole: 'DEFINITION',
              facets: { subject: null, time: null, condition: null, exception: null },
            },
          ],
        });
      const selections = [
        {
          sourceId: learned.stored.sourceId,
          sourceVersionId: learned.stored.sourceVersionId,
          evidenceIds: [learned.task.selections[0]!.evidenceId],
        },
        {
          sourceId: origin.sourceId,
          sourceVersionId: origin.sourceVersionId,
          evidenceIds: [material.rootEvidenceId],
        },
      ];
      await f.start('native', true);
      const submit = async () => {
        const r = await f.post('/product-api/frontend/ask/questions', {
          schemaVersion: '1.0.0',
          clientRequestId: randomUUID(),
          idempotencyKey: randomUUID(),
          question,
          mode: 'SOURCE_EXPLORATION',
          sourceSelections: selections,
        });
        expect(r.code, JSON.stringify(r.body)).toBe(200);
        return r.body.submission.answerRun.answerRunId as string;
      };
      const wait = async (id: string) => {
        let state = '';
        const end = Date.now() + 25000;
        while (Date.now() < end) {
          state = (
            await pool.query('SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1', [
              id,
            ])
          ).rows[0].state;
          if (['SUCCEEDED', 'FAILED', 'OUTCOME_UNKNOWN'].includes(state)) return state;
          await new Promise((r) => setTimeout(r, 50));
        }
        return state;
      };
      const first = await submit();
      expect(await wait(first)).toBe('SUCCEEDED');
      expect(f.control.askPrompts[0]!.interpretationMemory!.learnedRules![0]!.outcome).toBe(
        'UNKNOWN',
      );
      const receipt = (
        await pool.query(
          'SELECT receipt FROM frontend_ask.surfer_meaning_proposals WHERE answer_run_id=$1',
          [first],
        )
      ).rows[0].receipt;
      const witnessText = `${domain} 분야에서 온도는 temperature와 ${scenario === 'counter' ? '다른' : '같은'} NUMBER 값을 가리키며 단위는 Cel이다.`,
        witness = await f.actual.source(witnessText),
        wm = await new PostgresSurferSourceSession(pool).withSnapshotV2(
          f.actual.request,
          async (s) => (await s.readMaterialV2(witness.sourceId)).material,
        );
      selections.push({
        sourceId: witness.sourceId,
        sourceVersionId: witness.sourceVersionId,
        evidenceIds: [wm.rootEvidenceId],
      });
      f.control.meaningWire = undefined;
      f.control.askCitationCount = 3;
      if (scenario === 'changed-during-send')
        f.control.onAsk = async () => {
          if (f.control.ask === 2)
            await f.actual.source(witnessText.replace('같은', '다른'), {
              sourceId: witness.sourceId,
            });
        };
      const second = await submit();
      expect(await wait(second)).toBe(scenario === 'changed-during-send' ? 'FAILED' : 'SUCCEEDED');
      expect(f.control.ask).toBe(2);
      expect(f.control.askPrompts[1]!.interpretationMemory!.learnedRules![0]!.outcome).toBe(
        scenario === 'counter' || scenario === 'scope-dispute' ? 'UNKNOWN' : 'TRUE',
      );
      const context = (
        await pool.query(
          'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1',
          [second],
        )
      ).rows[0].context;
      expect(context.revision).toBe('surfer.ask-memory.v9');
      expect(context.packet.rules[0].grounding.reviews[0].revision).toBe(
        'surfer.ask-meaning-review.v3',
      );
      expect(
        f.control.askPrompts[1]!.interpretationMemory!.learnedRules![0]!.scenario.grounding
          .proposalReviews[0]!.scopeAssessment,
      ).toBe(
        scenario === 'counter' || scenario === 'scope-dispute'
          ? 'UNVERIFIED_SCOPE'
          : 'TYPED_DECLARATIONS_ONLY',
      );
      expect(context.packet.rules[0].grounding.reviews[0].assessment).toBe(
        scenario === 'counter'
          ? 'CONTRADICTED'
          : scenario === 'scope-dispute'
            ? 'UNSUPPORTED'
            : 'SOURCE_CORROBORATED_DECLARATION_ONLY',
      );
      expect(
        (
          await pool.query(
            'SELECT receipt FROM frontend_ask.surfer_meaning_proposals WHERE answer_run_id=$1',
            [first],
          )
        ).rows[0].receipt,
      ).toEqual(receipt);
      const citations = (
        await pool.query(
          'SELECT count(*)::int AS n FROM frontend_ask.citations c JOIN frontend_ask.statements s ON s.statement_id=c.statement_id WHERE s.answer_run_id=$1',
          [second],
        )
      ).rows[0].n;
      expect(citations).toBe(scenario === 'changed-during-send' ? 0 : 3);
      if (
        scenario === 'corroborated' ||
        scenario === 'scope-dispute' ||
        scenario === 'scope-equivalent'
      ) {
        await f.stop();
        await f.start('native', true);
        expect(f.control.ask).toBe(2);
        const view = await network(
          f.httpBase() + '/product-api/frontend/ask/answer-runs/' + second,
          { headers: { cookie: `shotgun_session=${f.actual.session.sessionToken}` } },
        );
        expect(view.status).toBe(200);
        expect((await view.json()).answerRun.state).toBe('SUCCEEDED');
        expect(
          (
            await pool.query(
              'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1',
              [second],
            )
          ).rows[0].context,
        ).toEqual(context);
      }
    },
  );
  it.each(['proposed', 'bad-anchor', 'changed-source', 'malformed-answer'] as const)(
    'journals ordinary prose meaning proposals through the actual app HTTP: %s',
    async (scenario) => {
      const f = await setup(),
        learned = await ruleReviewFixture(
          pool,
          principalId,
          root + '/ask-discovery-' + randomUUID(),
          undefined,
          undefined,
          f.actual,
        ),
        prose = '이 문서에서 온도는 temperature를 가리킨다.',
        stored = await f.actual.source(prose);
      const material = await new PostgresSurferSourceSession(pool).withSnapshotV2(
          f.actual.request,
          async (s) => (await s.readMaterialV2(stored.sourceId)).material,
        ),
        question =
          '😀 ' +
          Object.entries(learned.development.cases[0]!.features)
            .map(
              ([name, v]) =>
                `${name === 'temperature' ? '온도' : name}는 ${v.value}${v.unit ? ' ' + v.unit : ''}`,
            )
            .join('이고 ') +
          '입니다. 이 조건을 판단해줘.';
      f.control.meaningWire = {
        state: 'PROPOSED',
        reason: 'possible definition in prose',
        candidates: [
          {
            ruleRef: 'R1',
            field: 'temperature',
            label: '온도',
            evidenceRef: 'E2',
            sourceQuote: scenario === 'bad-anchor' ? 'invented quote' : prose,
            questionQuote: '온도',
            scope: 'UNVERIFIED',
          },
        ],
      };
      if (scenario === 'changed-source')
        f.control.onAsk = async () => {
          await f.actual.source('원문 변경', { sourceId: stored.sourceId });
        };
      f.control.badAsk = scenario === 'malformed-answer';
      await f.start('native', true);
      const submitted = await f.post('/product-api/frontend/ask/questions', {
        schemaVersion: '1.0.0',
        clientRequestId: randomUUID(),
        idempotencyKey: randomUUID(),
        question,
        mode: 'SOURCE_EXPLORATION',
        sourceSelections: [
          {
            sourceId: learned.stored.sourceId,
            sourceVersionId: learned.stored.sourceVersionId,
            evidenceIds: [learned.task.selections[0]!.evidenceId],
          },
          {
            sourceId: stored.sourceId,
            sourceVersionId: stored.sourceVersionId,
            evidenceIds: [material.rootEvidenceId],
          },
        ],
      });
      expect(submitted.code, JSON.stringify(submitted.body)).toBe(200);
      const runId = submitted.body.submission.answerRun.answerRunId;
      let state = '';
      const end = Date.now() + 25000;
      while (Date.now() < end) {
        state = (
          await pool.query('SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1', [
            runId,
          ])
        ).rows[0].state;
        if (['SUCCEEDED', 'FAILED', 'OUTCOME_UNKNOWN'].includes(state)) break;
        await new Promise((r) => setTimeout(r, 50));
      }
      const failed = ['changed-source', 'malformed-answer'].includes(scenario);
      expect(state).toBe(failed ? 'FAILED' : 'SUCCEEDED');
      expect(f.control.ask).toBe(1);
      expect(f.control.askPrompts[0]!.meaningDiscovery).toBeDefined();
      expect(f.control.askPrompts[0]!.interpretationMemory!.learnedRules![0]!.outcome).toBe(
        'UNKNOWN',
      );
      const journal = (
        await pool.query(
          'SELECT receipt FROM frontend_ask.surfer_meaning_proposals WHERE answer_run_id=$1',
          [runId],
        )
      ).rows;
      expect(journal.length).toBe(failed ? 0 : 1);
      if (!failed) {
        expect(journal[0].receipt.assessment).toBe(
          scenario === 'proposed' ? 'ANCHORED_CANDIDATES_UNVERIFIED' : 'EVIDENCE_REJECTED',
        );
        expect(journal[0].receipt.effect).toBe('NO_RULE_OR_KNOWLEDGE_CHANGE');
        const view = await network(
          f.httpBase() + '/product-api/frontend/ask/answer-runs/' + runId,
          { headers: { cookie: `shotgun_session=${f.actual.session.sessionToken}` } },
        );
        expect(view.status).toBe(200);
        expect((await view.json()).answerRun.state).toBe('SUCCEEDED');
        await f.stop();
        await f.start('native', true);
        expect(
          (
            await pool.query(
              'SELECT receipt FROM frontend_ask.surfer_meaning_proposals WHERE answer_run_id=$1',
              [runId],
            )
          ).rows,
        ).toEqual(journal);
        expect(f.control.ask).toBe(1);
      }
    },
  );
  it.each([
    'applied',
    'missing',
    'review-during-send',
    'sentence',
    'sentence-ambiguous',
    'sentence-alias',
    'sentence-negated',
    'meaning',
    'meaning-conflict',
    'meaning-scope',
    'meaning-changed',
  ] as const)(
    'answers an ordinary HTTP question with server checked learned RULE: %s',
    async (scenario) => {
      const f = await setup(),
        learned = await ruleReviewFixture(
          pool,
          principalId,
          root + '/ask-rule-' + randomUUID(),
          undefined,
          undefined,
          f.actual,
        );
      await f.start('native', true);
      if (scenario === 'review-during-send')
        f.control.onAsk = async () => {
          const g = await learned.ground(learned.observation());
          await learned.review.review(f.actual.request, learned.command(g));
        };
      let question =
        '이 자료에서 학습한 규칙으로 조건을 판단해줘.' +
        (scenario === 'missing'
          ? ''
          : '\n' +
            Object.entries(learned.development.cases[0]!.features)
              .map(([k, v]) => `${k}=${JSON.stringify(v.value)}${v.unit ? ' ' + v.unit : ''}`)
              .join('\n'));
      if (scenario.startsWith('sentence')) {
        question =
          '😀\n' +
          Object.entries(learned.development.cases[0]!.features)
            .map(([name, v]) => `${name}는 ${v.value}${v.unit ? ' ' + v.unit : ''}`)
            .join('이고 ') +
          '입니다. 이 조건을 판단해줘.';
        if (scenario === 'sentence-alias') question = question.replace('temperature', '온도');
        if (scenario === 'sentence-ambiguous') question += ' temperature는 999 Cel.';
        if (scenario === 'sentence-negated') question += ' 이 값은 사실이 아니다.';
      }
      const selections = [
        {
          sourceId: learned.stored.sourceId,
          sourceVersionId: learned.stored.sourceVersionId,
          evidenceIds: [learned.task.selections[0]!.evidenceId],
        },
      ];
      let definitionEvidenceId: string | undefined;
      if (scenario.startsWith('meaning')) {
        const labels: Record<string, string> = {
            temperature: '온도',
            humidity: '습도',
            materialGrade: '재료등급',
          },
          definition = {
            contract: 'surfer.rule-field-lexicon.v1',
            domain: learned.development.cases[0]!.domain,
            subject: scenario === 'meaning-scope' ? 'Device A' : null,
            time: null,
            fields: Object.entries(learned.development.cases[0]!.features).map(([name, v]) => ({
              name,
              type:
                typeof v.value === 'number'
                  ? 'NUMBER'
                  : typeof v.value === 'boolean'
                    ? 'BOOLEAN'
                    : 'TEXT',
              unit: v.unit ?? null,
              aliases: [labels[name]!],
            })),
          };
        if (scenario === 'meaning-conflict')
          definition.fields.find((f) => f.name === 'humidity')!.aliases.push('온도');
        const stored = await learned.actual.source(JSON.stringify(definition)),
          material = await new PostgresSurferSourceSession(pool).withSnapshotV2(
            learned.actual.request,
            async (s) => (await s.readMaterialV2(stored.sourceId)).material,
          );
        definitionEvidenceId = material.rootEvidenceId;
        selections.push({
          sourceId: stored.sourceId,
          sourceVersionId: stored.sourceVersionId,
          evidenceIds: [material.rootEvidenceId],
        });
        question =
          Object.entries(learned.development.cases[0]!.features)
            .map(([name, v]) => `${labels[name]}는 ${v.value}${v.unit ? ' ' + v.unit : ''}`)
            .join('이고 ') + '입니다. 이 조건을 판단해줘.';
        if (scenario === 'meaning-changed')
          f.control.onAsk = async () => {
            await learned.actual.source(
              JSON.stringify({ ...definition, subject: 'changed scope' }),
              { sourceId: stored.sourceId },
            );
          };
      }
      const submitted = await f.post('/product-api/frontend/ask/questions', {
        schemaVersion: '1.0.0',
        clientRequestId: randomUUID(),
        idempotencyKey: randomUUID(),
        question,
        mode: 'SOURCE_EXPLORATION',
        sourceSelections: selections,
      });
      expect(submitted.code, JSON.stringify(submitted.body)).toBe(200);
      const runId = submitted.body.submission.answerRun.answerRunId;
      let state = '';
      const end = Date.now() + 25000;
      while (Date.now() < end) {
        state = (
          await pool.query('SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1', [
            runId,
          ])
        ).rows[0].state;
        if (['SUCCEEDED', 'FAILED', 'OUTCOME_UNKNOWN'].includes(state)) break;
        await new Promise((r) => setTimeout(r, 50));
      }
      const failed = ['review-during-send', 'meaning-changed'].includes(scenario);
      expect(state).toBe(failed ? 'FAILED' : 'SUCCEEDED');
      expect(f.control.ask).toBe(1);
      expect(f.control.askPrompts[0]!.interpretationMemory!.learnedRules![0]).toMatchObject({
        state: 'ACTIVE',
        outcome: [
          'missing',
          'sentence-ambiguous',
          'sentence-alias',
          'sentence-negated',
          'meaning-conflict',
          'meaning-scope',
        ].includes(scenario)
          ? 'UNKNOWN'
          : 'TRUE',
      });
      const pin = (
        await pool.query(
          'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1',
          [runId],
        )
      ).rows[0].context;
      expect(pin.revision).toBe(
        [
          'missing',
          'sentence-ambiguous',
          'sentence-alias',
          'sentence-negated',
          'meaning-conflict',
          'meaning-scope',
        ].includes(scenario)
          ? 'surfer.ask-memory.v7'
          : scenario.startsWith('meaning')
            ? 'surfer.ask-memory.v4'
            : 'surfer.ask-memory.v3',
      );
      expect(pin.packet.rules).toHaveLength(1);
      expect(pin.packet.rules[0].grounding.questionDigest).toBe(surferDigest(question));
      if (scenario === 'sentence') expect(pin.packet.rules[0].grounding.bindings).toHaveLength(3);
      const citations = (
        await pool.query(
          'SELECT count(*)::int AS n FROM frontend_ask.citations c JOIN frontend_ask.statements s ON s.statement_id=c.statement_id WHERE s.answer_run_id=$1',
          [runId],
        )
      ).rows[0].n;
      expect(citations).toBe(failed ? 0 : scenario.startsWith('meaning') ? 2 : 1);
      const visible = await network(
        f.httpBase() + '/product-api/frontend/ask/answer-runs/' + runId,
        { headers: { cookie: `shotgun_session=${f.actual.session.sessionToken}` } },
      );
      expect(visible.status).toBe(200);
      const view = await visible.json();
      expect(view.answerRun.state).toBe(state);
      if (!failed) {
        const observed = view.answerRun.statements[0].citations.find(
          (c: { evidenceId: string }) => c.evidenceId === learned.task.selections[0]!.evidenceId,
        );
        expect(observed).toBeDefined();
        expect(observed.exactQuote).toBeUndefined();
        if (definitionEvidenceId)
          expect(
            view.answerRun.statements[0].citations.some(
              (c: { evidenceId: string }) => c.evidenceId === definitionEvidenceId,
            ),
          ).toBe(true);
        expect(
          (
            await pool.query(
              'SELECT max(length(c.exact_quote)) AS n FROM frontend_ask.citations c JOIN frontend_ask.statements s ON s.statement_id=c.statement_id WHERE s.answer_run_id=$1',
              [runId],
            )
          ).rows[0].n,
        ).toBeGreaterThan(10000);
      }
      if (scenario === 'applied' || scenario === 'sentence' || scenario === 'meaning') {
        await f.stop();
        await f.start('native', true);
        expect(
          (
            await pool.query(
              'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1',
              [runId],
            )
          ).rows[0].context,
        ).toEqual(pin);
        expect(f.control.ask).toBe(1);
      }
    },
  );
  it.skipIf(process.env.SHOTGUN_SURFER_HYDRAULIC_ASK !== '1')(
    'publishes the qualified waveform rule and limits ordinary Ask to its stated rig scenario',
    async () => {
      const app = await setup();
      const diagnostic = await hydraulicMemoryFixture();
      const fixture = await boundedSourceFixture(
        pool,
        principalId,
        path.join(root, 'hydraulic-' + randomUUID()),
        undefined,
        undefined,
        diagnostic.makeCorpus,
        app.actual,
      );
      try {
        const corpus = diagnostic.makeCorpus('', fixture.development.cases[0]!.scope);
        const trial = new SurferBoundedInductionTrial({
          ...fixture.options,
          selection: 'EMPIRICAL_V1',
        });
        const { task, development } = fixture;
        const { windows } = corpus;
        const descriptor = await corpus.evaluation.describe(fixture.context);
        const seal = ({ start, end, digest, revision }: (typeof windows)[number]) => ({
          start,
          end,
          digest,
          revision,
        });
        const prepared = {
          task,
          development,
          descriptor,
          empirical: {
            scenario: hydraulicScenario,
            clock: 'CYCLE_INDEX' as const,
            windows: [seal(windows[0]), seal(windows[1]), seal(windows[2])] as const,
          },
        };
        const reader = new SurferBoundedRuleProofReader(
          prepared,
          fixture.ledger,
          fixture.experiments,
        );
        const result = await trial.run(app.actual.request, task, undefined, {
          windows,
          clock: 'CYCLE_INDEX',
          scenario: hydraulicScenario,
        });
        await expect(
          trial.run(app.actual.request, task, undefined, {
            windows,
            clock: 'CYCLE_INDEX',
            scenario: 'other-test-rig',
          }),
        ).rejects.toThrow('Development records differ from the declared temporal scenario');
        expect(result).toMatchObject({
          status: 'TEMPORAL_EVALUATED',
          temporal: {
            status: 'QUALIFIED',
            stability: [{ correct: 16 }, { correct: 16 }],
            final: { correct: 16 },
          },
        });
        expect(result.candidate?.expression).toMatchObject({
          op: 'lte',
          right: { value: 9380, unit: 'ms' },
        });
        const sessions = new ShotgunSurferScopedRuleMemorySession(fixture.sessions);
        const save = {
          schemaVersion: '1.0.0',
          contract: 'surfer.scoped-rule-memory.v1',
          operationId: 'remember:' + task.runId,
          memoryId: 'hydraulic-rule:' + task.runId,
          proofId: reader.proofId,
          expectedRevision: null,
          expectedActiveSnapshotId: null,
        };
        const missingProof = new SurferBoundedRuleProofReader(prepared, fixture.ledger, {
          readCompleted: async () => null,
        });
        await expect(
          new SurferScopedRuleMemoryService(sessions, missingProof).remember(
            app.actual.request,
            save,
          ),
        ).rejects.toThrow('already-completed locked experiment');
        const memory = new SurferScopedRuleMemoryService(sessions, reader);
        const published = await memory.remember(app.actual.request, save);
        expect(await memory.remember(app.actual.request, save)).toMatchObject({
          artifact: published.artifact,
          replayed: true,
        });
        await expect(
          memory.remember(app.actual.request, {
            ...save,
            operationId: save.operationId + ':overwrite',
            expectedRevision: published.artifact.revision,
            expectedActiveSnapshotId: published.snapshotId,
          }),
        ).rejects.toThrow('require a separately evaluated replacement');
        expect(diagnostic.reads).toEqual(['stability-1', 'stability-2', 'final']);
        const optimal = development.cases.find((row) => row.observedOutcome)!;
        const observations = await readFile('.data/surfer-hydraulic-scope/observations.json');
        expect(createHash('sha256').update(observations).digest('hex')).toBe(
          '309fad20bf043aa82b0136ce67ed388bf4e611fabc42f2780f5392abaa7e9a9b',
        );
        const counterexamples = (
          JSON.parse(observations.toString('utf8')) as {
            cycle: number;
            stable: boolean;
            valve: number;
            features: typeof optimal.features;
          }[]
        ).filter(({ cycle }) => [249, 465, 593].includes(cycle));
        expect(counterexamples.map(({ cycle }) => cycle)).toEqual([249, 465, 593]);
        await app.start('native', true);
        const ask = async (
          scenario: string | null,
          expected: 'TRUE' | 'UNKNOWN',
          features = optimal.features,
          observation?: AskSourceSelectionView,
        ) => {
          const premiseLines = Object.entries(features)
            .filter(([name]) => name !== 'scenario')
            .map(([name, v]) => `${name}=${JSON.stringify(v.value)}${v.unit ? ' ' + v.unit : ''}`);
          const question = [
            '밸브 전환 상태를 판단해줘.',
            ...premiseLines,
            ...(scenario === null ? [] : [`scenario=${JSON.stringify(scenario)}`]),
          ].join('\n');
          const submitted = await app.post('/product-api/frontend/ask/questions', {
            schemaVersion: '1.0.0',
            question,
            mode: 'SOURCE_EXPLORATION',
            clientRequestId: randomUUID(),
            idempotencyKey: randomUUID(),
            sourceSelections: [
              {
                sourceId: fixture.stored.sourceId,
                sourceVersionId: fixture.stored.sourceVersionId,
                evidenceIds: [fixture.task.selections[0]!.evidenceId],
              },
              ...(observation ? [observation] : []),
            ],
          });
          expect(submitted.code, JSON.stringify(submitted.body)).toBe(200);
          const runId = submitted.body.submission.answerRun.answerRunId;
          await expect
            .poll(
              async () =>
                (
                  await pool.query(
                    'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                    [runId],
                  )
                ).rows[0]?.state,
              { timeout: 25_000 },
            )
            .toBe('SUCCEEDED');
          const { rows } = await pool.query(
            'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1',
            [runId],
          );
          expect(rows[0].context.packet.rules).toEqual([
            expect.objectContaining({ outcome: expected, memory: published.artifact }),
          ]);
          expect(app.control.askPrompts.at(-1)?.interpretationMemory?.learnedRules).toEqual([
            expect.objectContaining({
              outcome: expected,
              description: expect.stringContaining(
                `scenario "${hydraulicScenario}". Stability 16/16, 16/16; final 16/16.`,
              ),
            }),
          ]);
          const visible = await network(
            app.httpBase() + '/product-api/frontend/ask/answer-runs/' + runId,
            { headers: { cookie: `shotgun_session=${app.actual.session.sessionToken}` } },
          );
          expect(visible.status).toBe(200);
          expect(await visible.json()).toMatchObject({
            answerRun: {
              state: 'SUCCEEDED',
              statements: expect.arrayContaining([
                expect.objectContaining({
                  citations: expect.arrayContaining([
                    expect.objectContaining({ evidenceId: fixture.task.selections[0]!.evidenceId }),
                    ...(observation
                      ? [expect.objectContaining({ evidenceId: observation.evidenceIds[0] })]
                      : []),
                  ]),
                }),
              ]),
            },
          });
        };
        await ask(hydraulicScenario, 'TRUE');
        await ask(null, 'UNKNOWN');
        await ask('other-test-rig', 'UNKNOWN');
        app.control.askCitationCount = 2;
        const sourceSession = new PostgresSurferSourceSession(pool);
        for (const row of counterexamples) {
          expect(row.stable).toBe(true);
          expect(row.valve).toBe(100);
          expect(evaluateSurferRule(result.candidate!.expression, row.features).outcome).toBe(
            'FALSE',
          );
          const stored = await app.actual.source(
            JSON.stringify({
              archive: 'doi:10.24432/C5CW21',
              cycle: row.cycle,
              stable: row.stable,
              features: row.features,
            }),
          );
          const evidenceId = await sourceSession.withSnapshotV2(
            app.actual.request,
            async (session) =>
              (await session.readMaterialV2(stored.sourceId)).material.rootEvidenceId,
          );
          await ask(hydraulicScenario, 'UNKNOWN', row.features, {
            sourceId: stored.sourceId,
            sourceVersionId: stored.sourceVersionId,
            evidenceIds: [evidenceId],
          });
        }
        expect(app.control.surfer).toBe(0);
      } finally {
        fixture.proposer.close();
      }
    },
    90000,
  );
  it.skipIf(process.env.SHOTGUN_SURFER_BOSCH_EOL !== '1')(
    'qualifies a Bosch pump test phase on disjoint pumps and publishes it to ordinary Ask',
    async () => {
      const app = await setup(false, false, false, false, undefined, boschEolProject);
      const diagnostic = await boschEolFixture();
      const fixture = await boundedSourceFixture(
        pool,
        principalId,
        path.join(root, 'bosch-eol'),
        undefined,
        undefined,
        diagnostic.makeCorpus,
        app.actual,
      );
      const reportPath =
        process.env.SHOTGUN_SURFER_BOSCH_ASK_RESULT_FILE ??
        '.data/surfer-bosch-eol/source-ask-result.json';
      try {
        const corpus = diagnostic.makeCorpus('', fixture.development.cases[0]!.scope);
        const { task, development } = fixture;
        const { windows } = corpus;
        const descriptor = await corpus.evaluation.describe(fixture.context);
        const policy = {
          scenario: diagnostic.scenario,
          clock: 'CYCLE_INDEX' as const,
        };
        const trial = new SurferBoundedInductionTrial({
          ...fixture.options,
          selection: 'EMPIRICAL_V1',
        });
        const result = await trial.run(app.actual.request, task, undefined, { ...policy, windows });
        const score = {
          status: result.status,
          candidate: result.candidate,
          temporal: result.temporal,
          partitionsRead: diagnostic.reads,
        };
        await writeFile(reportPath, JSON.stringify(score, null, 2));
        expect(result).toMatchObject({
          status: 'TEMPORAL_EVALUATED',
          temporal: { status: 'QUALIFIED' },
        });
        expect(diagnostic.reads).toEqual(['stability-1', 'stability-2', 'final']);
        const [first, second, final] = windows.map(({ start, end, digest, revision }) => ({
          start,
          end,
          digest,
          revision,
        }));
        const reader = new SurferBoundedRuleProofReader(
          {
            task,
            development,
            descriptor,
            empirical: { ...policy, windows: [first!, second!, final!] },
          },
          fixture.ledger,
          fixture.experiments,
        );
        const memory = new SurferScopedRuleMemoryService(
          new ShotgunSurferScopedRuleMemorySession(fixture.sessions),
          reader,
        );
        const save = {
          schemaVersion: '1.0.0',
          contract: 'surfer.scoped-rule-memory.v1',
          operationId: 'remember:' + task.runId,
          memoryId: 'bosch-eol-phase:' + task.runId,
          proofId: reader.proofId,
          expectedRevision: null,
          expectedActiveSnapshotId: null,
        };
        const published = await memory.remember(app.actual.request, save);
        expect(await memory.remember(app.actual.request, save)).toMatchObject({
          artifact: published.artifact,
          replayed: true,
        });
        const knownValues = new Set(
          development.cases.map((row) => row.features.sensor4SpreadBand?.value),
        );
        const finalInputs = await diagnostic.loadFinalInputs();
        const queryCases = (['TRUE', 'FALSE'] as const).map((outcome) => {
          const observation = finalInputs.find(
            (item) =>
              knownValues.has(item.features.sensor4SpreadBand.value) &&
              evaluateSurferRule(result.candidate!.expression, item.features).outcome === outcome,
          );
          if (!observation)
            throw new Error('No qualified matched feature in the final Bosch partition.');
          return { observation, expected: outcome, scenario: diagnostic.scenario };
        });
        await app.start('default', true);
        const record = async (
          recordId: string,
          scenario: string | undefined,
          value: string | undefined,
        ) => {
          const text =
            [
              `관측 기록: ${recordId}`,
              '규칙 영역: hydraulic.pump-test-phase',
              ...(scenario === undefined ? [] : [`scenario: ${JSON.stringify(scenario)}`]),
              ...(value === undefined ? [] : [`sensor4SpreadBand: ${value}`]),
            ].join('\n') + '\n';
          const measurement = await app.actual.source(text);
          const evidenceId = await fixture.sessions.withSnapshotV2(
            app.actual.request,
            async (session) =>
              (await session.readMaterialV2(measurement.sourceId)).material.rootEvidenceId,
          );
          return {
            recordId,
            text,
            selection: {
              sourceId: measurement.sourceId,
              sourceVersionId: measurement.sourceVersionId,
              evidenceIds: [evidenceId],
            },
          };
        };
        type Recorded = Awaited<ReturnType<typeof record>>;
        const ask = async (
          question: string,
          observations: Recorded[],
          state = 'SUCCEEDED',
          includeTraining = false,
        ) => {
          app.control.askCitationCount = 1;
          const response = await app.post('/product-api/frontend/ask/questions', {
            schemaVersion: '1.0.0',
            question,
            mode: 'SOURCE_EXPLORATION',
            clientRequestId: randomUUID(),
            idempotencyKey: randomUUID(),
            sourceSelections: [
              ...(includeTraining
                ? [
                    {
                      sourceId: fixture.stored.sourceId,
                      sourceVersionId: fixture.stored.sourceVersionId,
                      evidenceIds: [task.selections[0]!.evidenceId],
                    },
                  ]
                : []),
              ...observations.map(({ selection }) =>
                includeTraining ? selection : { ...selection, evidenceIds: [] },
              ),
            ],
          });
          expect(response.code, JSON.stringify(response.body)).toBe(200);
          const runId = response.body.submission.answerRun.answerRunId;
          await expect
            .poll(
              async () =>
                ['SUCCEEDED', 'FAILED'].includes(
                  (
                    await pool.query(
                      'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                      [runId],
                    )
                  ).rows[0]?.state,
                ),
              { timeout: 25_000, message: question },
            )
            .toBe(true);
          const { rows } = await pool.query(
            'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1',
            [runId],
          );
          const visible = await network(
            app.httpBase() + '/product-api/frontend/ask/answer-runs/' + runId,
            { headers: { cookie: `shotgun_session=${app.actual.session.sessionToken}` } },
          );
          expect(visible.status).toBe(200);
          const { answerRun } = await visible.json();
          expect(answerRun.state, JSON.stringify({ question, failure: answerRun.failure })).toBe(
            state,
          );
          return { rule: rows[0]?.context.packet?.rules?.[0], answerRun };
        };
        const [firstAsk, secondAsk] = queryCases;
        const yes = await record(
          'bosch-1s',
          diagnostic.scenario,
          String(firstAsk!.observation.features.sensor4SpreadBand.value),
        );
        const no = await record(
          'bosch-90s',
          diagnostic.scenario,
          String(secondAsk!.observation.features.sensor4SpreadBand.value),
        );
        const other = await record('bosch-other-version', 'Bosch-EoL-other-version', '2');
        const missing = await record('bosch-missing', diagnostic.scenario, undefined);
        const wrongUnit = await record('bosch-wrong-unit', diagnostic.scenario, '2 ms');
        const conflict = await record(
          yes.recordId,
          diagnostic.scenario,
          String(secondAsk!.observation.features.sensor4SpreadBand.value),
        );
        const cases = [
          {
            id: 'natural-true',
            question: '이 펌프의 검사 기록에서 단계 40에 해당하는지 판단해줘.',
            docs: [yes],
            used: [yes],
            expected: 'TRUE',
          },
          {
            id: 'natural-false',
            question: '이 펌프의 검사 기록에서 단계 40에 해당하는지 판단해줘.',
            docs: [no],
            used: [no],
            expected: 'FALSE',
          },
          {
            id: 'select-record',
            question: '기록 bosch-90s의 단계 40 여부를 판단해줘.',
            docs: [yes, no],
            used: [no],
            expected: 'FALSE',
          },
          {
            id: 'other-version',
            question: '이 원문에서 단계 40 여부를 판단해줘.',
            docs: [other],
            used: [other],
            expected: 'UNKNOWN',
            reason: 'UNOBSERVED_VALUE:scenario',
          },
          {
            id: 'missing',
            question: '이 원문에서 단계 40 여부를 판단해줘.',
            docs: [missing],
            used: [missing],
            expected: 'UNKNOWN',
            reason: 'MISSING_SOURCE_PREMISE:sensor4SpreadBand',
          },
          {
            id: 'wrong-unit',
            question: '이 원문에서 단계 40 여부를 판정해줘.',
            docs: [wrongUnit],
            used: [wrongUnit],
            expected: 'UNKNOWN',
            reason: 'SOURCE_PREMISE_TYPE_OR_UNIT_MISMATCH:sensor4SpreadBand',
          },
          {
            id: 'conflicting-record',
            question: '기록 bosch-1s의 단계 40 여부를 판단해줘.',
            docs: [yes, conflict],
            used: [yes, conflict],
            expected: 'UNKNOWN',
            reason: 'AMBIGUOUS_SOURCE_OBSERVATION',
          },
          {
            id: 'conflicting-target',
            question: '이 원문에서 단계 40 여부를 판단해줘.',
            docs: [yes, no],
            used: [yes, no],
            expected: 'UNKNOWN',
            reason: 'AMBIGUOUS_SOURCE_OBSERVATION',
          },
          {
            id: 'unknown-target',
            question: '기록 bosch-100s의 단계 40 여부를 판단해줘.',
            docs: [yes],
            used: [yes],
            expected: 'UNKNOWN',
            reason: 'REQUESTED_SOURCE_OBSERVATION_MISSING',
          },
        ];
        const asks = [];
        app.control.askAnswer = '제공자 대역의 임의 판정입니다.';
        const descriptions = { TRUE: '해당', FALSE: '비해당', UNKNOWN: '판단 보류' };
        for (const test of cases) {
          if (test.id === 'other-version') {
            await app.stop();
            await app.start('default', true);
          }
          const { rule, answerRun } = await ask(test.question, test.docs);
          expect(rule).toMatchObject({ outcome: test.expected, memory: published.artifact });
          expect(
            rule.sourceObservation.records.map((r: { evidenceId: string }) => r.evidenceId).sort(),
          ).toEqual(test.used.flatMap(({ selection }) => selection.evidenceIds).sort());
          if (test.reason) expect(rule.reasons).toContain(test.reason);
          const statement = answerRun.statements[0];
          expect(statement.text).toContain(
            `규칙 판정은 ${descriptions[test.expected as keyof typeof descriptions]}입니다.`,
          );
          expect(statement.text).not.toContain(app.control.askAnswer);
          expect(statement.citations).toHaveLength(test.used.length);
          for (const { selection } of test.used)
            expect(answerRun.statements[0].citations).toContainEqual(
              expect.objectContaining({ evidenceId: selection.evidenceIds[0] }),
            );
          const received = app.control.askPrompts.at(-1)?.interpretationMemory?.learnedRules?.[0];
          expect(received).toMatchObject({
            outcome: test.expected,
            scenario: { origin: 'SOURCE_OBSERVATION' },
          });
          asks.push({ case: test.id, outcome: test.expected, reason: test.reason, cited: true });
        }
        app.control.askAnswer = undefined;
        const summary = await ask('이 자료를 요약해줘.', [yes], 'SUCCEEDED', true);
        expect(summary.rule.sourceObservation).toBeUndefined();
        const explicit = await ask(
          [
            'Bosch 시험 기록의 단계 40 여부를 판단해줘.',
            `sensor4SpreadBand=${firstAsk!.observation.features.sensor4SpreadBand.value}`,
            `scenario=${JSON.stringify(diagnostic.scenario)}`,
          ].join('\n'),
          [yes],
          'SUCCEEDED',
          true,
        );
        expect(explicit.rule).toMatchObject({ outcome: 'TRUE' });
        expect(explicit.rule.sourceObservation).toBeUndefined();
        app.control.onAsk = async () => {
          app.control.onAsk = async () => {};
          await app.actual.source(yes.text + 'revision: "corrected"\n', {
            sourceId: yes.selection.sourceId,
          });
        };
        const revised = await ask('이 원문에서 단계 40 여부를 판단해줘.', [yes], 'FAILED');
        expect(revised.answerRun.failure?.code).toBe('STALE_VERSION');
        expect(revised.answerRun.statements).toEqual([]);
        expect(app.control.surfer).toBe(0);
        await writeFile(
          reportPath,
          JSON.stringify(
            {
              ...score,
              published,
              asks,
              restartedDuringCases: true,
              ordinarySummaryPreserved: true,
              explicitPremisesPreserved: true,
              revisedSourceRejected: true,
              explicitEvidenceIdsForNaturalCases: 0,
              trainingSelectionsForNaturalCases: 0,
              actualModelCalls: 0,
            },
            null,
            2,
          ),
        );
      } finally {
        fixture.proposer.close();
      }
    },
    90_000,
  );
  it.skipIf(process.env.SHOTGUN_SURFER_ENV_OBSERVATION_RULE !== '1')(
    'binds original environmental report measurements to a qualified rule in ordinary Ask',
    async () => {
      const app = await setup();
      const raw = await readFile('.data/surfer-environment-scope/sources.json', 'utf8');
      expect(hashEnvironmentalSource(raw)).toBe(
        'sha256:3886130b6e3bcd6cfdf03828c71d12ed6bd0e43dd47582b8727c0db337be9968',
      );
      const input = JSON.parse(raw) as { sources: Record<string, { text: string }> };
      const f = await boundedSourceFixture(
        pool,
        principalId,
        path.join(root, 'environment-observation'),
        undefined,
        undefined,
        environmentalExposureCorpus,
        app.actual,
      );
      try {
        const actor = app.actual.request;
        const qualified = await f.trial().run(actor, f.task);
        expect(qualified.status).toBe('LOCKED_EVALUATED');
        expect(qualified.candidate?.expression).toEqual({
          op: 'gte',
          left: { op: 'field', name: 'maximumTemperature' },
          right: { op: 'literal', value: 100, unit: 'degF' },
        });
        const proof = new SurferBoundedRuleProofReader(
          {
            task: f.task,
            development: f.development,
            descriptor: await f.options.dataset.describe(f.context),
          },
          f.ledger,
          f.experiments,
        );
        const memory = new SurferScopedRuleMemoryService(
          new ShotgunSurferScopedRuleMemorySession(f.sessions),
          proof,
        );
        const published = await memory.remember(actor, {
          schemaVersion: '1.0.0',
          contract: 'surfer.scoped-rule-memory.v1',
          operationId: 'remember:' + f.task.runId,
          memoryId: 'environment-exposure:' + f.task.runId,
          proofId: proof.proofId,
          expectedRevision: null,
          expectedActiveSnapshotId: null,
        });
        const source = async (text: string) => {
          const stored = await app.actual.source(text);
          const { rootEvidenceId } = await f.sessions.withSnapshotV2(
            actor,
            async (s) => (await s.readMaterialV2(stored.sourceId)).material,
          );
          return { ...stored, text, rootEvidenceId };
        };
        const operating = await source(input.sources['dominion-38']!.text);
        const nonOperating = await source(input.sources['dominion-35']!.text);
        const retest = await source(input.sources['evs-retest']!.text);
        const conflicting = await source(operating.text.replace('to 100°F', 'to 101°F'));
        expect(conflicting.text).not.toBe(operating.text);
        const compare = (condition: string) => '등록된 온도 규칙으로 ' + condition + ' 판정해줘.';
        const cases = [
          {
            id: 'operating',
            wording: '가동 온도/전원 시험을',
            docs: [operating],
            cited: [operating],
            value: [40, 100],
            outcome: 'TRUE',
          },
          {
            id: 'non-operating-low',
            wording: '비가동 저온 시험을',
            docs: [nonOperating],
            cited: [nonOperating],
            value: [-4, -4],
            outcome: 'FALSE',
          },
          {
            id: 'non-operating-high',
            wording: '비가동 고온 시험을',
            docs: [nonOperating, operating],
            cited: [nonOperating],
            value: [140, 140],
            outcome: 'TRUE',
          },
          {
            id: 'retest',
            wording: '비가동 저온 재시험을',
            docs: [retest],
            cited: [retest],
            outcome: 'UNKNOWN',
            reason: 'ENVIRONMENTAL_ATTEMPT_UNRESOLVED',
          },
          {
            id: 'unreported-retest',
            wording: '비 가동 저온 재시험을',
            docs: [nonOperating],
            cited: [nonOperating],
            outcome: 'UNKNOWN',
            reason: 'ENVIRONMENTAL_ATTEMPT_UNRESOLVED',
          },
          {
            id: 'wrong-scope',
            wording: '가동 저온 시험을',
            docs: [nonOperating],
            cited: [nonOperating],
            outcome: 'UNKNOWN',
            reason: 'ENVIRONMENTAL_SCOPE_NOT_FOUND',
          },
          {
            id: 'mixed-test-kinds',
            wording: '비가동 저온과 고온 시험을',
            docs: [nonOperating],
            cited: [nonOperating],
            outcome: 'UNKNOWN',
            reason: 'ENVIRONMENTAL_SCOPE_NOT_SPECIFIED',
          },
          {
            id: 'conflicting-reports',
            wording: '가동 온도/전원 시험을',
            docs: [operating, conflicting],
            cited: [operating, conflicting],
            outcome: 'UNKNOWN',
            reason: 'AMBIGUOUS_SOURCE_OBSERVATION',
          },
        ];
        await app.start('native', true);
        app.control.askAnswer = '대역이 작성한 판정입니다.';
        const ask = async (
          wording: string,
          docs: (typeof cases)[number]['docs'],
          state = 'SUCCEEDED',
        ) => {
          const submitted = await app.post('/product-api/frontend/ask/questions', {
            schemaVersion: '1.0.0',
            question: compare(wording),
            mode: 'SOURCE_EXPLORATION',
            sourceSelections: docs.map(({ sourceId, sourceVersionId }) => ({
              sourceId,
              sourceVersionId,
              evidenceIds: [],
            })),
            clientRequestId: randomUUID(),
            idempotencyKey: randomUUID(),
          });
          expect(submitted.code, JSON.stringify(submitted.body)).toBe(200);
          const runId = submitted.body.submission.answerRun.answerRunId;
          await expect
            .poll(
              async () =>
                ['SUCCEEDED', 'FAILED'].includes(
                  (
                    await pool.query(
                      'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                      [runId],
                    )
                  ).rows[0]?.state,
                ),
              { timeout: 25_000, message: wording },
            )
            .toBe(true);
          const found = await network(
            app.httpBase() + '/product-api/frontend/ask/answer-runs/' + runId,
            {
              headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken },
            },
          );
          expect(found.status).toBe(200);
          const { answerRun } = await found.json();
          expect(answerRun.state, JSON.stringify(answerRun.failure)).toBe(state);
          const { rows } = await pool.query(
            'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1',
            [runId],
          );
          return { answerRun, rule: rows[0]?.context.packet?.rules?.[0] };
        };
        const results = [];
        for (const example of cases) {
          const { answerRun, rule } = await ask(example.wording, example.docs);
          expect(rule).toMatchObject({ memory: published.artifact, outcome: example.outcome });
          if (example.reason) expect(rule.reasons).toContain(example.reason);
          const expected = example.cited.map(({ rootEvidenceId }) => rootEvidenceId).sort();
          expect(
            rule.sourceObservation.records
              .map(({ evidenceId }: { evidenceId: string }) => evidenceId)
              .sort(),
          ).toEqual(expected);
          const statement = answerRun.statements[0];
          expect(statement.text).not.toContain(app.control.askAnswer);
          const premises = rule.premises.filter(
            ({ unit }: { unit: string | null }) => unit === 'degF',
          );
          if (example.value) {
            expect(premises).toEqual(
              expect.arrayContaining([
                { name: 'minimumTemperature', unit: 'degF', value: example.value[0] },
                { name: 'maximumTemperature', unit: 'degF', value: example.value[1] },
              ]),
            );
            expect(statement.text).toContain('챔버 최고 온도 ' + example.value[1] + '°F');
          } else expect(premises).toEqual([]);
          expect(
            statement.citations.map(({ evidenceId }: { evidenceId: string }) => evidenceId).sort(),
          ).toEqual(expected);
          results.push({
            id: example.id,
            outcome: example.outcome,
            exposure: example.value ?? null,
            reason: example.reason ?? null,
            citations: expected.length,
          });
        }
        app.control.onAsk = async () => {
          app.control.onAsk = async () => {};
          await app.actual.source(operating.text + '\nRevised report.', {
            sourceId: operating.sourceId,
          });
        };
        const changed = await ask('가동 온도/전원 시험을', [operating], 'FAILED');
        expect(changed.answerRun.failure?.code).toBe('STALE_VERSION');
        expect(changed.answerRun.statements).toEqual([]);
        expect(app.control.surfer).toBe(0);
        await writeFile(
          '.data/surfer-environment-scope/exposure-rule-result.json',
          JSON.stringify(
            {
              rule: qualified.candidate?.expression,
              ruleTraining: 'SYNTHETIC',
              cases: results,
              revisedSourceRejected: true,
              actualModelCalls: 0,
            },
            null,
            2,
          ),
        );
      } finally {
        f.proposer.close();
      }
    },
    90_000,
  );
  it.skipIf(process.env.SHOTGUN_SURFER_PDF_OCR_TEST !== '1')(
    'stores OCR from real scan pages with boxes and keeps it out of ordinary Ask evidence',
    async () => {
      const app = await setup();
      const runtime = path.resolve('.data/surfer-environment-scope/tesseract-5.5.3');
      vi.stubEnv('SHOTGUN_PDF_OCR_EXECUTABLE', path.join(runtime, 'tesseract.exe'));
      vi.stubEnv('SHOTGUN_PDF_OCR_DATA_DIR', path.join(runtime, 'tessdata'));
      await app.start('native', true);
      const raw = await readFile('.data/surfer-environment-scope/evs-scan-88-89.pdf');
      const submitted = await app.submit({
        fileName: 'evs-scan-88-89.pdf',
        mediaType: 'application/pdf',
        bytes: new Uint8Array(raw),
      });
      const submissionId = submitted.submission.submissionId;
      await expect
        .poll(
          async () =>
            (
              await pool.query(
                'SELECT state FROM source_product.intake_submissions WHERE submission_id=$1',
                [submissionId],
              )
            ).rows[0]?.state,
          { timeout: 60_000 },
        )
        .toBe('SUCCEEDED');
      const {
        rows: [source],
      } = await pool.query(
        'SELECT produced_source_id AS "sourceId", produced_source_version_id AS "sourceVersionId" FROM source_product.intake_submission_items WHERE submission_id=$1',
        [submissionId],
      );
      await expect
        .poll(
          async () =>
            (
              await pool.query(
                'SELECT count(*)::int AS count FROM evidence.spans WHERE source_version_id=$1',
                [source.sourceVersionId],
              )
            ).rows[0]?.count,
          { timeout: 60_000 },
        )
        .toBeGreaterThan(0);
      const {
        rows: [revision],
      } = await pool.query(
        'SELECT source_map, source_content_hash, transformer_version FROM transformation.revisions WHERE source_version_id=$1',
        [source.sourceVersionId],
      );
      const manifest = JSON.parse(
        await readFile('.data/surfer-environment-scope/evs-scan-equivalence.json', 'utf8'),
      );
      const rawHash = createHash('sha256').update(raw).digest('hex');
      expect(manifest.originalSha256).toBe(
        '562a19fb81bace90b44b6ed467ff3ea2e08432bd97f8f31ecf99ef972aa782e5',
      );
      expect(rawHash).toBe(manifest.excerptSha256);
      expect(revision.source_content_hash).toBe('sha256:' + rawHash);
      expect(revision.transformer_version).toBe('1.20.0');
      const entries = revision.source_map.entries as {
        pointer: string;
        nodeKind: string;
        origin: string;
        quote: { exact: string; prefix?: string; suffix?: string };
        position: { start: number; end: number };
        selectors: { type: string; page?: number; width?: number; height?: number }[];
      }[];
      expect(entries.find(({ pointer }) => pointer === '')?.origin).toBe('annotation');
      const annotations = entries.filter(
        ({ nodeKind, origin }) => nodeKind === 'paragraph' && origin === 'annotation',
      );
      const located = [
        {
          name: 'scope',
          uploadedPage: 1,
          originalPage: 88,
          pattern: /^Non-Operating Environmental Tests$/u,
        },
        {
          name: 'initialLow',
          uploadedPage: 1,
          originalPage: 88,
          pattern: /chamber temperature was lowered to .*?-4.*?F/u,
        },
        {
          name: 'retestReason',
          uploadedPage: 1,
          originalPage: 88,
          pattern: /This anomaly required testing to be repeated/u,
        },
        {
          name: 'retestCompletion',
          uploadedPage: 2,
          originalPage: 89,
          pattern: /Upon completion of the second attempt/u,
        },
        {
          name: 'high',
          uploadedPage: 2,
          originalPage: 89,
          pattern: /chamber temperature was raised to 140.*?F/u,
        },
      ].map(({ name, uploadedPage, originalPage, pattern }) => {
        const found = annotations.find(({ quote }) => pattern.test(quote.exact));
        expect(found, name).toBeDefined();
        const box = found!.selectors.find(({ type }) => type === 'BoundingBoxSelector');
        expect(box).toMatchObject({ page: uploadedPage, unit: 'pt' });
        expect(box?.width).toBeGreaterThan(0);
        expect(box?.height).toBeGreaterThan(0);
        expect(found!.selectors).toContainEqual({ type: 'PageSelector', page: uploadedPage });
        return { name, uploadedPage, originalPage, text: found!.quote.exact, box };
      });
      const { rows: evidence } = await pool.query(
        "SELECT pointer, quote->>'exact' AS text FROM evidence.spans WHERE source_version_id=$1",
        [source.sourceVersionId],
      );
      const literalPointers = new Set(
        entries.filter(({ origin }) => origin === 'source').map(({ pointer }) => pointer),
      );
      expect(evidence.every(({ pointer }) => literalPointers.has(pointer))).toBe(true);
      expect(evidence.some(({ text }) => text.includes('Certification Test Plan'))).toBe(true);
      const literal = entries.filter(({ origin }) => origin === 'source');
      for (const entry of literal) {
        const parent = literal.find(
          ({ pointer, nodeKind }) =>
            nodeKind === 'paragraph' &&
            (entry.pointer === pointer || entry.pointer.startsWith(pointer + '/')),
        );
        expect(parent).toBeDefined();
        expect(unicodeLength(entry.quote.prefix ?? '')).toBeLessThanOrEqual(
          entry.position.start - parent!.position.start,
        );
        expect(unicodeLength(entry.quote.suffix ?? '')).toBeLessThanOrEqual(
          parent!.position.end - entry.position.end,
        );
      }

      const response = await app.post('/product-api/frontend/ask/questions', {
        schemaVersion: '1.0.0',
        question:
          '선택한 PDF에서 비가동 저온 재시험과 고온 시험의 실제 챔버 온도를 근거와 함께 알려줘.',
        mode: 'SOURCE_EXPLORATION',
        sourceSelections: [{ ...source, evidenceIds: [] }],
        clientRequestId: randomUUID(),
        idempotencyKey: randomUUID(),
      });
      expect(response.code, JSON.stringify(response.body)).toBe(200);
      const answerRunId = response.body.submission.answerRun.answerRunId;
      await expect
        .poll(
          async () =>
            (
              await pool.query(
                'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                [answerRunId],
              )
            ).rows[0]?.state,
          { timeout: 45_000 },
        )
        .toBe('SUCCEEDED');
      const visible = await network(
        app.httpBase() + '/product-api/frontend/ask/answer-runs/' + answerRunId,
        { headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken } },
      );
      expect(visible.status).toBe(200);
      const { answerRun } = await visible.json();
      expect(app.control.askPrompts).toEqual([]);
      const { rows: pinned } = await pool.query(
        `SELECT 1 FROM frontend_ask.answer_attempt_evidence e
         JOIN frontend_ask.answer_run_attempts a USING (attempt_id) WHERE a.answer_run_id=$1`,
        [answerRunId],
      );
      expect(pinned).toEqual([]);
      const answer = JSON.stringify(answerRun.statements);
      expect(answer).not.toMatch(/lowered to|raised to|140°F|-4°F|second attempt/u);
      await writeFile(
        '.data/surfer-environment-scope/pdf-ocr-app-result.json',
        JSON.stringify(
          {
            sourceSha256: rawHash,
            annotations: annotations.length,
            nativeEvidence: evidence.length,
            located,
            transformerVersion: revision.transformer_version,
            http: [response.code, visible.status],
            askState: answerRun.state,
            statements: answerRun.statements,
            boundEvidence: pinned.length,
            ocrEvidence: 0,
            actualModelCalls: 0,
          },
          null,
          2,
        ),
      );
    },
    150_000,
  );
  it.skipIf(process.env.SHOTGUN_SURFER_PDF_OCR_REVIEW_TEST !== '1').each([
    {
      selection: 'individually reviewed',
      automatic: false,
      report: 'E',
      profile: 'u3-evs-scan-review-profile.json',
    },
    {
      selection: 'automatically selected Appendix E',
      automatic: true,
      report: 'E',
      profile: 'u3-evs-scoped-scan-review-profile.json',
    },
    {
      selection: 'automatically selected Appendix F',
      automatic: true,
      report: 'F',
      profile: 'u3-evs-appendix-f-scoped-scan-profile.json',
    },
  ])(
    'cites $selection PDF scan regions in ordinary Ask and rejects changed bytes',
    async ({ automatic, report, profile: fileName }) => {
      const secondReport = report === 'F';
      const annotationCount = secondReport ? 130 : 84;
      const runtime = path.resolve('.data/surfer-environment-scope/tesseract-5.5.3');
      vi.stubEnv('SHOTGUN_PDF_OCR_EXECUTABLE', path.join(runtime, 'tesseract.exe'));
      vi.stubEnv('SHOTGUN_PDF_OCR_DATA_DIR', path.join(runtime, 'tessdata'));
      const profilePath = path.resolve('docs/implementation/surfer-2026-10-27/execution', fileName);
      vi.stubEnv('SHOTGUN_PDF_SCAN_REVIEW_FILE', profilePath);
      const profileBytes = await readFile(profilePath);
      const profile = JSON.parse(profileBytes.toString('utf8')) as {
        pdfSha256: string;
        regions: { page: number; transcription: string; temperatureScope?: unknown }[];
      };
      const profileDigest = createHash('sha256').update(profileBytes).digest('hex');
      let approvedCases:
        | { name: string; question: string; valueDegF: number | null; originalPage: number }[]
        | undefined;
      let live: LiveAsk | undefined;
      if (liveOcrEvidenceDirectory) {
        expect(automatic).toBe(true);
        expect(upgradedClone).toBeUndefined();
        const protocolBytes = await readFile(
          'docs/implementation/surfer-2026-10-27/execution/u3-evs-ocr-live-protocol.json',
        );
        expect(createHash('sha256').update(protocolBytes).digest('hex')).toBe(
          '8d25a2ccf66e686c29f7c46cd2f3a1b46c283efab7a93de4ffe9c912f827b7c3',
        );
        const protocol = JSON.parse(protocolBytes.toString('utf8'));
        expect(protocol.model).toBe('deepseek-flash');
        expect(protocol.maximumOutputTokens).toBe(512);
        expect(protocol.reports[report].profileSha256).toBe(profileDigest);
        approvedCases = protocol.reports[report].cases;
        expect(approvedCases).toHaveLength(profile.regions.length);
        live = {
          cases: new Map(
            approvedCases!.map(({ question }, index) => [
              question,
              [profile.regions[index]!.transcription],
            ]),
          ),
          attempts: [],
          reviewedPdf: {
            resultPath: path.join(liveOcrEvidenceDirectory, report.toLowerCase() + '.json'),
            maximumOutputTokens: protocol.maximumOutputTokens,
          },
        };
      }
      const app = await setup(!live, false, false, false, live);
      const raw = await readFile(
        secondReport
          ? '.data/surfer-environment-scope/evs-second-214-216-probe.pdf'
          : '.data/surfer-environment-scope/pdf-ocr-evidence-20261123/evs-scan-88-89.pdf',
      );
      expect(createHash('sha256').update(raw).digest('hex')).toBe(profile.pdfSha256);
      await app.start('native', true);
      const upload = async (fileName: string, bytes: Buffer) => {
        const submitted = await app.submit({
          fileName,
          mediaType: 'application/pdf',
          bytes: new Uint8Array(bytes),
          ...(live ? { requestedClassification: 'public' as const } : {}),
        });
        const submissionId = submitted.submission.submissionId;
        await expect
          .poll(
            async () =>
              (
                await pool.query(
                  `SELECT progress.state FROM source_product.intake_submission_items i
                   JOIN source_product.source_stage3_progress progress
                     ON progress.source_version_id=i.produced_source_version_id
                   WHERE i.submission_id=$1`,
                  [submissionId],
                )
              ).rows[0]?.state,
            { timeout: 60_000 },
          )
          .toBe('STAGE3_COMPLETED');
        return (
          await pool.query(
            'SELECT produced_source_id AS "sourceId", produced_source_version_id AS "sourceVersionId" FROM source_product.intake_submission_items WHERE submission_id=$1',
            [submissionId],
          )
        ).rows[0];
      };
      const source = await upload('reviewed-evs-scan.pdf', raw);
      if (live) {
        const { rows } = await pool.query(
          'SELECT sensitivity FROM asset.source_versions WHERE source_version_id=$1',
          [source.sourceVersionId],
        );
        expect(rows).toEqual([{ sensitivity: 'public' }]);
      }
      const {
        rows: [revision],
      } = await pool.query(
        'SELECT source_map, transformer_version FROM transformation.revisions WHERE source_version_id=$1',
        [source.sourceVersionId],
      );
      expect(revision.transformer_version).toBe(
        (automatic ? '1.18.0' : '1.17.0') + '-review.' + profileDigest,
      );
      expect(revision.source_map.entries[0]?.origin).toBe('annotation');
      const scopes = revision.source_map.entries.filter(
        (entry: { reviewedPdfTemperature?: unknown }) => entry.reviewedPdfTemperature !== undefined,
      );
      expect(scopes).toHaveLength(automatic ? profile.regions.length : 0);
      if (automatic) {
        for (const region of profile.regions) {
          expect(scopes).toContainEqual(
            expect.objectContaining({
              nodeKind: 'paragraph',
              origin: 'source',
              reviewedPdfTemperature: region.temperatureScope,
              quote: expect.objectContaining({ exact: region.transcription }),
            }),
          );
        }
      }
      expect(
        revision.source_map.entries.filter(
          (e: { origin: string; nodeKind: string }) =>
            e.origin === 'annotation' && e.nodeKind === 'paragraph',
        ),
      ).toHaveLength(annotationCount);
      const readSpans = async (sourceVersionId: string) =>
        (
          await pool.query(
            `SELECT evidence_id::text AS "evidenceId", quote->>'exact' AS text, selectors
             FROM evidence.spans WHERE source_version_id=$1 AND node_kind='paragraph'`,
            [sourceVersionId],
          )
        ).rows;
      const spans = await readSpans(source.sourceVersionId);
      expect(spans.some(({ text }) => text.includes('~-4°F'))).toBe(false);
      const evidenceResponse = await network(
        app.httpBase() +
          `/product-api/frontend/sources/${source.sourceId}/versions/${source.sourceVersionId}/evidence`,
        { headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken } },
      );
      expect(evidenceResponse.status).toBe(200);
      const { evidence: visibleEvidence } = await evidenceResponse.json();
      const cases = [
        {
          name: 'initial-low',
          question: '선택한 근거에서 최초 저온 시험의 챔버 온도를 알려줘.',
          answer: '최초 챔버 온도는 -4°F였습니다.',
          value: -4,
        },
        {
          name: 'high',
          question: '선택한 근거에서 고온 시험의 챔버 온도를 알려줘.',
          answer: '고온 시험 챔버 온도는 140°F였습니다.',
          value: 140,
        },
        {
          name: 'retest',
          question: '선택한 근거에서 저온 재시험의 챔버 온도를 알려줘.',
          answer: '해당 구절에는 재시험 완료가 기록되어 있으며 챔버 온도는 확인되지 않습니다.',
          value: null,
        },
      ];
      if (secondReport) cases.pop();
      if (automatic) {
        cases[0]!.question = secondReport
          ? '저온 시험 챔버 온도를 알려줘.'
          : '비가동 최초 저온 시험의 챔버 온도를 알려줘.';
        cases[1]!.question = '고온 시험의 챔버 온도를 알려줘.';
        if (cases[2]) cases[2].question = '비가동 저온 재시험의 챔버 온도를 알려줘.';
      }
      for (const [index, approved] of (approvedCases ?? []).entries()) {
        const example = cases[index]!;
        expect(example.name).toBe(approved.name);
        expect(example.value).toBe(approved.valueDegF);
        expect(profile.regions[index]!.page + (secondReport ? 213 : 87)).toBe(
          approved.originalPage,
        );
        example.question = approved.question;
      }
      const ask = async (selected: typeof source, question: string, evidenceIds: string[]) => {
        const response = await app.post('/product-api/frontend/ask/questions', {
          schemaVersion: '1.0.0',
          question,
          mode: 'SOURCE_EXPLORATION',
          sourceSelections: [{ ...selected, evidenceIds }],
          clientRequestId: randomUUID(),
          idempotencyKey: randomUUID(),
        });
        expect(response.code, JSON.stringify(response.body)).toBe(200);
        const runId = response.body.submission.answerRun.answerRunId;
        await expect
          .poll(
            async () =>
              (
                await pool.query(
                  'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                  [runId],
                )
              ).rows[0]?.state,
            { timeout: 45_000 },
          )
          .toMatch(live ? /^(SUCCEEDED|FAILED|OUTCOME_UNKNOWN)$/u : /^SUCCEEDED$/u);
        const http = await network(
          app.httpBase() + '/product-api/frontend/ask/answer-runs/' + runId,
          {
            headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken },
          },
        );
        expect(http.status).toBe(200);
        return (await http.json()).answerRun;
      };
      const results = [];
      app.control.askCitationCount = 1;
      for (const [index, example] of cases.entries()) {
        const region = profile.regions[index]!;
        const span = spans.find(({ text }) => text === region.transcription);
        expect(span).toBeDefined();
        expect(span!.selectors).toContainEqual({ type: 'PageSelector', page: region.page });
        const box = span!.selectors.find(
          ({ type }: { type: string }) => type === 'BoundingBoxSelector',
        );
        expect(box).toMatchObject({ page: region.page, unit: 'pt' });
        expect(box.width).toBeGreaterThan(0);
        expect(box.height).toBeGreaterThan(0);
        expect(visibleEvidence.items).toContainEqual(
          expect.objectContaining({
            evidenceId: span!.evidenceId,
            exactText: region.transcription,
            locators: expect.arrayContaining([box]),
          }),
        );
        if (example.value === null) expect(span!.text).not.toMatch(/-4|140|°F/u);
        else expect(span!.text).toContain(example.value + '°F');
        app.control.askAnswer = example.answer;
        const answer = await ask(source, example.question, automatic ? [] : [span!.evidenceId]);
        const statement = answer.statements[0];
        const citation = statement?.citations[0];
        const expectedCitation = {
          ...source,
          evidenceId: span!.evidenceId,
          exactQuote: region.transcription,
          pageNumbers: [region.page],
        };
        const boundCitation =
          statement?.citations.length === 1 &&
          citation?.sourceId === source.sourceId &&
          citation?.sourceVersionId === source.sourceVersionId &&
          citation?.evidenceId === span!.evidenceId &&
          citation?.exactQuote === region.transcription &&
          JSON.stringify(citation?.pageNumbers) === JSON.stringify([region.page]);
        if (!live) {
          expect(statement.text).toBe(example.answer);
          expect(statement.citations).toHaveLength(1);
          expect(citation).toMatchObject(expectedCitation);
        }
        const wire = app.control.askPrompts[index]?.context;
        expect(wire?.filter(({ kind }) => kind === 'EVIDENCE')).toEqual([
          expect.objectContaining({ exactQuote: region.transcription }),
        ]);
        expect(JSON.stringify(wire)).not.toContain('~-4°F');
        results.push({
          name: example.name,
          uploadedPage: region.page,
          originalPage: region.page + (secondReport ? 213 : 87),
          valueDegF: example.value,
          quoteSha256: hashEnvironmentalSource(region.transcription),
          box,
          boundCitation,
          evidenceHttpLocator: true,
          ...(live
            ? {
                question: example.question,
                answer: statement?.text,
                state: answer.state,
                failureCode: answer.failure?.code,
                returnedCitationCount: statement?.citations.length ?? 0,
                provider: answer.provider,
                usage: answer.usage,
              }
            : {}),
        });
      }
      const changed = await upload(
        'reviewed-evs-changed-bytes.pdf',
        Buffer.concat([raw, Buffer.from('\n% Review digest negative control\n')]),
      );
      const changedSpans = await readSpans(changed.sourceVersionId);
      expect(
        changedSpans.some(({ text }) => profile.regions.some((r) => r.transcription === text)),
      ).toBe(false);
      const fallback = await ask(changed, cases[0]!.question, []);
      expect(fallback.statements[0]).toMatchObject({
        text: 'No supported answer was found in the authoritative context.',
        citations: [],
      });
      expect(app.control.askPrompts).toHaveLength(cases.length);
      const heldQuestions = [];
      const comparisons = [];
      const comparisonQuestion = secondReport
        ? 'What chamber temperatures were recorded for the high-temperature test and the low-temperature test?'
        : '비가동 최초 저온 시험, 고온 시험, 저온 재시험의 챔버 온도를 구분해서 알려줘.';
      if (automatic && !live) {
        const requests = [
          { question: comparisonQuestion, order: secondReport ? [1, 0] : [0, 1, 2] },
          ...(!secondReport
            ? [
                {
                  question: '저온 재시험과 비가동 최초 저온 시험의 챔버 온도를 비교해줘.',
                  order: [2, 0],
                },
              ]
            : [
                {
                  question: '최초 저온 시험과 고온 재시험의 챔버 온도를 알려줘.',
                  order: [0, null],
                },
                {
                  question: '고온 재시험과 최초 저온 시험의 챔버 온도를 알려줘.',
                  order: [null, 0],
                },
              ]),
        ];
        for (const { question, order } of requests) {
          const answer = await ask(source, question, []);
          expect(answer.provider, JSON.stringify(answer.statements[0])).toMatchObject({
            provider: 'shotgun-context-resolver',
            model: 'reviewed-pdf-comparison',
          });
          const statement = answer.statements[0];
          const lines = statement.text.split('\n') as string[];
          expect(lines).toHaveLength(order.length);
          expect(statement.citations).toHaveLength(order.filter((item) => item !== null).length);
          let citationIndex = 0;
          const records = order.map((caseIndex, index) => {
            const line = lines[index]!;
            if (caseIndex === null) {
              expect(line).toMatch(/재시험.+검토 근거를 확인하지 못했습니다/u);
              expect(line).not.toMatch(/\d+\s*°[CF]|\[\d+\]/u);
              return {
                case: 'missing-reviewed-evidence',
                valueDegF: null,
                citation: null,
                originalPage: null,
              };
            }
            const region = profile.regions[caseIndex]!;
            const example = cases[caseIndex]!;
            expect(line.endsWith(`[${citationIndex + 1}]`)).toBe(true);
            if (example.value === null) {
              expect(line).toMatch(/재시험.+완료.+온도.+확인되지 않습니다/u);
              expect(line).not.toMatch(/\d+\s*°[CF]/u);
            } else {
              expect(line).toContain(example.value + '°F');
              expect(line).toMatch(
                example.name === 'initial-low' ? /저온|low-temperature/u : /고온|high-temperature/u,
              );
            }
            const span = spans.find(({ text }) => text === region.transcription);
            expect(statement.citations[citationIndex]).toMatchObject({
              ...source,
              evidenceId: span!.evidenceId,
              exactQuote: region.transcription,
              pageNumbers: [region.page],
            });
            return {
              case: example.name,
              valueDegF: example.value,
              citation: ++citationIndex,
              originalPage: region.page + (secondReport ? 213 : 87),
              quoteSha256: hashEnvironmentalSource(region.transcription),
            };
          });
          comparisons.push({ question, records, answer: statement.text, providerDispatches: 0 });
        }
        expect(app.control.askPrompts).toHaveLength(cases.length);
      }
      if (automatic) {
        const uncertain = [
          secondReport
            ? ['missing-low-retest', '저온 재시험 챔버 온도를 알려줘.']
            : ['missing-attempt', '저온 시험 챔버 온도를 알려줘.'],
          ['alternative-tests', '최초 저온 또는 고온 시험 챔버 온도를 알려줘.'],
          ['missing-high-retest', '고온 재시험 챔버 온도를 알려줘.'],
          ['different-mode', '가동 상태의 최초 저온 시험 챔버 온도를 알려줘.'],
          ['missing-test', '챔버 온도를 알려줘.'],
          ['registered-rule', '등록된 온도 규칙으로 비가동 최초 저온 시험을 판정해줘.'],
          ...(!live
            ? [
                ['unattached-retest', '최초 저온과 고온 시험 그리고 재시험 챔버 온도를 알려줘.'],
                [
                  secondReport ? 'missing-all-comparison-evidence' : 'ambiguous-compound-attempt',
                  secondReport
                    ? '저온 재시험과 고온 재시험의 챔버 온도를 알려줘.'
                    : '저온 시험과 고온 시험의 챔버 온도를 알려줘.',
                ],
              ]
            : []),
        ];
        for (const [name, question] of uncertain) {
          const held = await ask(source, question!, []);
          expect(held.statements[0]).toMatchObject({
            text: 'No supported answer was found in the authoritative context.',
            citations: [],
          });
          heldQuestions.push({ name, citations: 0 });
        }
        await app.actual.source('A superseding non-PDF SourceVersion.', {
          sourceId: source.sourceId,
        });
        const archived = await ask(source, cases[0]!.question, []);
        expect(archived.statements[0]).toMatchObject({
          text: 'No supported answer was found in the authoritative context.',
          citations: [],
        });
        heldQuestions.push({ name: 'superseded-version', citations: 0 });
        if (!live) {
          const archivedComparison = await ask(source, comparisonQuestion, []);
          expect(archivedComparison.statements[0]).toMatchObject({
            text: 'No supported answer was found in the authoritative context.',
            citations: [],
          });
          heldQuestions.push({ name: 'superseded-comparison', citations: 0 });
        }
        expect(app.control.askPrompts).toHaveLength(cases.length);
      }
      await writeFile(
        live?.reviewedPdf?.resultPath ??
          (automatic
            ? '.data/surfer-environment-scope/pdf-ocr-partial-' +
              report.toLowerCase() +
              '-result.json'
            : '.data/surfer-environment-scope/pdf-ocr-review-app-result.json'),
        JSON.stringify(
          {
            profileSha256: profileDigest,
            pdfSha256: profile.pdfSha256,
            results,
            unreviewedAnnotations: annotationCount,
            changedBytesRejected: true,
            changedBytesCitations: 0,
            stubAskCalls: live ? 0 : cases.length,
            actualModelCalls: live?.attempts.length ?? 0,
            ...(automatic ? { sourceOnlySelections: true, heldQuestions } : {}),
            ...(comparisons.length ? { comparisons } : {}),
          },
          null,
          2,
        ),
      );
    },
    150_000,
  );
  it.skipIf(process.env.SHOTGUN_SURFER_PDF_NASA_TEST !== '1')(
    'binds NASA archival scan comparisons and keeps an unreviewed attempt uncited',
    async () => {
      const app = await setup();
      const directory = '.data/surfer-environment-scope';
      const runtime = path.resolve(directory, 'tesseract-5.5.3');
      vi.stubEnv('SHOTGUN_PDF_OCR_EXECUTABLE', path.join(runtime, 'tesseract.exe'));
      vi.stubEnv('SHOTGUN_PDF_OCR_DATA_DIR', path.join(runtime, 'tessdata'));
      const profilePath = path.resolve(
        'docs/implementation/surfer-2026-10-27/execution/u3-nasa-19680027849-scoped-scan-profile.json',
      );
      vi.stubEnv('SHOTGUN_PDF_SCAN_REVIEW_FILE', profilePath);
      const encodedProfile = await readFile(profilePath);
      const profile = JSON.parse(encodedProfile.toString('utf8')) as {
        pdfSha256: string;
        regions: { page: number; transcription: string }[];
      };
      const raw = await readFile(directory + '/nasa-19680027849-scan-20-23.pdf');
      expect(createHash('sha256').update(raw).digest('hex')).toBe(profile.pdfSha256);
      await app.start('native', true);
      const submission = await app.submit({
        fileName: 'ntrs-19680027849-scan.pdf',
        mediaType: 'application/pdf',
        bytes: new Uint8Array(raw),
      });
      const submissionId = submission.submission.submissionId;
      await expect
        .poll(
          async () =>
            (
              await pool.query(
                `SELECT progress.state FROM source_product.intake_submission_items i
             JOIN source_product.source_stage3_progress progress
               ON progress.source_version_id=i.produced_source_version_id
            WHERE i.submission_id=$1`,
                [submissionId],
              )
            ).rows[0]?.state,
          { timeout: 60_000 },
        )
        .toBe('STAGE3_COMPLETED');
      const {
        rows: [source],
      } = await pool.query(
        'SELECT produced_source_id AS "sourceId", produced_source_version_id AS "sourceVersionId" FROM source_product.intake_submission_items WHERE submission_id=$1',
        [submissionId],
      );
      const {
        rows: [revision],
      } = await pool.query(
        'SELECT source_map FROM transformation.revisions WHERE source_version_id=$1',
        [source.sourceVersionId],
      );
      expect(revision.source_map.entries[0].origin).toBe('annotation');
      expect(revision.source_map.entries).toContainEqual(
        expect.objectContaining({
          origin: 'annotation',
          quote: expect.objectContaining({ exact: expect.stringContaining('+160°R') }),
        }),
      );
      const { rows: evidence } = await pool.query(
        `SELECT evidence_id::text AS "evidenceId", quote->>'exact' AS text, selectors
           FROM evidence.spans WHERE source_version_id=$1 AND node_kind='paragraph'`,
        [source.sourceVersionId],
      );
      expect(evidence).toHaveLength(2);
      const scenarios = [
        {
          id: 'distinct-attempts',
          question: '가동 최초 고온 시험과 가동 고온 재시험의 챔버 온도를 비교해줘.',
          order: [0, 1],
        },
        {
          id: 'partial-nasa',
          question: '가동 저온 재시험과 가동 고온 재시험의 챔버 온도를 비교해줘.',
          order: [null, 1],
        },
        {
          id: 'not-the-operating-mode',
          question: '비가동 최초 고온 시험과 비가동 고온 재시험의 챔버 온도를 비교해줘.',
          order: [],
        },
      ];
      const results = [];
      for (const { id, question, order } of scenarios) {
        const response = await app.post('/product-api/frontend/ask/questions', {
          schemaVersion: '1.0.0',
          question,
          mode: 'SOURCE_EXPLORATION',
          sourceSelections: [{ ...source, evidenceIds: [] }],
          clientRequestId: randomUUID(),
          idempotencyKey: randomUUID(),
        });
        expect(response.code).toBe(200);
        const runId = response.body.submission.answerRun.answerRunId;
        await expect
          .poll(
            async () =>
              (
                await pool.query(
                  'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                  [runId],
                )
              ).rows[0]?.state,
            { timeout: 45_000 },
          )
          .toBe('SUCCEEDED');
        const visible = await network(
          app.httpBase() + '/product-api/frontend/ask/answer-runs/' + runId,
          {
            headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken },
          },
        );
        expect(visible.status).toBe(200);
        const { answerRun } = await visible.json();
        const statement = answerRun.statements[0];
        const lines = statement.text.split('\n') as string[];
        expect(statement.citations).toHaveLength(order.filter((index) => index !== null).length);
        let citation = 0;
        if (!order.length)
          expect(statement.text).toBe(
            'No supported answer was found in the authoritative context.',
          );
        const records = order.map((index, lineIndex) => {
          const line = lines[lineIndex]!;
          if (index === null) {
            expect(line).toMatch(/저온 재시험.+검토 근거를 확인하지 못했습니다/u);
            expect(line).not.toMatch(/\d+\s*°[CF]|\[\d+\]/u);
            return { temperatureDegF: null, originalPage: null, citation: null };
          }
          expect(line).toContain(index === 0 ? '최초 시험' : '재시험');
          expect(line).toContain(`160°F [${citation + 1}]`);
          const region = profile.regions[index]!;
          const span = evidence.find(({ text }) => text === region.transcription);
          expect(span?.selectors).toContainEqual(
            expect.objectContaining({ type: 'BoundingBoxSelector', page: region.page }),
          );
          expect(statement.citations[citation++]).toMatchObject({
            ...source,
            evidenceId: span?.evidenceId,
            exactQuote: region.transcription,
            pageNumbers: [region.page],
          });
          return { temperatureDegF: 160, originalPage: index === 0 ? 20 : 23, citation };
        });
        results.push({ id, records, answer: statement.text });
      }
      expect(app.control.askPrompts).toEqual([]);
      await writeFile(
        directory + '/pdf-ocr-partial-nasa-result.json',
        JSON.stringify(
          {
            profileSha256: createHash('sha256').update(encodedProfile).digest('hex'),
            pdfSha256: profile.pdfSha256,
            results,
            actualModelCalls: 0,
          },
          null,
          2,
        ),
      );
    },
    150_000,
  );
  it.skipIf(process.env.SHOTGUN_SURFER_PDF_CANDIDATES_TEST !== '1')(
    'uses a visually approved scan candidate without citing its unapproved neighboring trial',
    async () => {
      const app = await setup();
      const directory = '.data/surfer-environment-scope';
      const runtime = path.resolve(directory, 'tesseract-5.5.3');
      vi.stubEnv('SHOTGUN_PDF_OCR_EXECUTABLE', path.join(runtime, 'tesseract.exe'));
      vi.stubEnv('SHOTGUN_PDF_OCR_DATA_DIR', path.join(runtime, 'tessdata'));
      const name = 'nasa-19680027849-scan-20-23';
      const candidateFile = await readFile(path.join(directory, name + '-reread.json'), 'utf8');
      const { pdfSha256, candidates } = JSON.parse(candidateFile.replace(/^\uFEFF/u, ''));
      const [blocked, ready] = candidates;
      expect(candidates).toHaveLength(2);
      expect(blocked).toMatchObject({
        region: { page: 1, firstLine: 18 },
        issues: ['UNRESOLVED_TEST_OR_ATTEMPT', 'UNRESOLVED_UNIT', 'OCR_REREAD_DISAGREEMENT'],
        reread: {
          measurement: {
            status: 'DISAGREES',
            primaryText: expect.stringContaining('+160°R'),
            secondaryText: expect.stringContaining('+160°F'),
          },
          heading: { status: 'UNRESOLVED', secondaryText: '10.1 High Temperature - Attempt No. 1' },
        },
        reviewRegion: null,
      });
      expect(ready).toMatchObject({
        region: { page: 2, firstLine: 22 },
        anchors: { testHeadingLine: 9, powerLines: [22, 23] },
        reread: { measurement: { status: 'AGREES' }, heading: { status: 'AGREES' } },
        issues: [],
      });
      const pinnedReview = JSON.parse(
        await readFile(
          'docs/implementation/surfer-2026-10-27/execution/u3-nasa-19680027849-scoped-scan-profile.json',
          'utf8',
        ),
      );
      // Compare the proposed region to the previously visually reviewed trial before approval.
      const { transcription, ...reviewedRegion } = pinnedReview.regions[1];
      expect(ready.reviewRegion).toEqual({
        ...reviewedRegion,
        transcription: 'chamber temperature was raised to +160°F',
      });
      expect(transcription).toBe(ready.reviewRegion.transcription + ' in one hour.');
      const profileFile = path.resolve(
        root,
        'nasa-approved-retest-' + app.actual.projectId + '.json',
      );
      await writeFile(
        profileFile,
        JSON.stringify({ schemaVersion: '1.1.0', pdfSha256, regions: [ready.reviewRegion] }),
      );
      vi.stubEnv('SHOTGUN_PDF_SCAN_REVIEW_FILE', profileFile);
      const raw = await readFile(path.join(directory, name + '.pdf'));
      expect(createHash('sha256').update(raw).digest('hex')).toBe(pdfSha256);
      await app.start('native', true);
      const submission = await app.submit({
        fileName: name + '.pdf',
        mediaType: 'application/pdf',
        bytes: new Uint8Array(raw),
      });
      const submissionId = submission.submission.submissionId;
      await expect
        .poll(
          async () =>
            (
              await pool.query(
                `SELECT progress.state FROM source_product.intake_submission_items i
             JOIN source_product.source_stage3_progress progress
               ON progress.source_version_id=i.produced_source_version_id
            WHERE i.submission_id=$1`,
                [submissionId],
              )
            ).rows[0]?.state,
          { timeout: 60_000 },
        )
        .toBe('STAGE3_COMPLETED');
      const {
        rows: [source],
      } = await pool.query(
        'SELECT produced_source_id AS "sourceId", produced_source_version_id AS "sourceVersionId" FROM source_product.intake_submission_items WHERE submission_id=$1',
        [submissionId],
      );
      const {
        rows: [revision],
      } = await pool.query(
        'SELECT source_map FROM transformation.revisions WHERE source_version_id=$1',
        [source.sourceVersionId],
      );
      expect(revision.source_map.entries).toContainEqual(
        expect.objectContaining({
          origin: 'annotation',
          quote: expect.objectContaining({ exact: expect.stringContaining('+160°R') }),
        }),
      );
      const { rows: evidence } = await pool.query(
        `SELECT evidence_id::text AS "evidenceId", quote->>'exact' AS text, selectors
           FROM evidence.spans WHERE source_version_id=$1 AND node_kind='paragraph'`,
        [source.sourceVersionId],
      );
      expect(evidence).toEqual([
        expect.objectContaining({ text: ready.reviewRegion.transcription }),
      ]);
      expect(evidence[0].selectors).toContainEqual(
        expect.objectContaining({ type: 'BoundingBoxSelector', page: 2 }),
      );
      const response = await app.post('/product-api/frontend/ask/questions', {
        schemaVersion: '1.0.0',
        question: '가동 최초 고온 시험과 가동 고온 재시험의 챔버 온도를 비교해줘.',
        mode: 'SOURCE_EXPLORATION',
        sourceSelections: [{ ...source, evidenceIds: [] }],
        clientRequestId: randomUUID(),
        idempotencyKey: randomUUID(),
      });
      expect(response.code).toBe(200);
      const runId = response.body.submission.answerRun.answerRunId;
      await expect
        .poll(
          async () =>
            (
              await pool.query(
                'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                [runId],
              )
            ).rows[0]?.state,
          { timeout: 45_000 },
        )
        .toBe('SUCCEEDED');
      const visible = await network(
        app.httpBase() + '/product-api/frontend/ask/answer-runs/' + runId,
        {
          headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken },
        },
      );
      expect(visible.status).toBe(200);
      const { answerRun } = await visible.json();
      const statement = answerRun.statements[0];
      const [initial, retest] = statement.text.split('\n') as string[];
      expect(initial).toMatch(/최초 시험.+검토 근거를 확인하지 못했습니다/u);
      expect(initial).not.toMatch(/160|\[\d+\]/u);
      expect(retest).toContain('160°F [1]');
      expect(statement.citations).toEqual([
        expect.objectContaining({
          ...source,
          evidenceId: evidence[0].evidenceId,
          exactQuote: ready.reviewRegion.transcription,
          pageNumbers: [2],
        }),
      ]);
      expect(app.control.askPrompts).toEqual([]);
      await writeFile(
        path.join(directory, 'pdf-ocr-reread-app-result.json'),
        JSON.stringify(
          {
            pdfSha256,
            initialOcrAnnotationOnly: true,
            approvedParagraphs: evidence.length,
            initialSecondarySuggests160F: true,
            discordantRegionExcluded: true,
            answer: statement.text,
            citations: [{ uploadPage: 2, originalPage: 23 }],
            actualModelCalls: 0,
          },
          null,
          2,
        ),
      );
    },
    150_000,
  );
  it.skipIf(process.env.SHOTGUN_SURFER_PDF_CONTINUATION_TEST !== '1')(
    'cites an approved continuation temperature from its measurement page',
    async () => {
      const app = await setup();
      const directory = '.data/surfer-environment-scope';
      const runtime = path.resolve(directory, 'tesseract-5.5.3');
      vi.stubEnv('SHOTGUN_PDF_OCR_EXECUTABLE', path.join(runtime, 'tesseract.exe'));
      vi.stubEnv('SHOTGUN_PDF_OCR_DATA_DIR', path.join(runtime, 'tessdata'));
      const name = 'scan-continuation-controlled';
      const candidateFile = await readFile(
        path.join(directory, name + '-continuation.json'),
        'utf8',
      );
      const { pdfSha256, candidates } = JSON.parse(candidateFile.replace(/^\uFEFF/u, ''));
      expect(candidates).toHaveLength(2);
      const [continued, local] = candidates;
      expect(continued).toMatchObject({
        region: { page: 2 },
        pageContinuation: { reportId: 'SYN-THERM-01', printedPages: [8, 9], heading: { page: 1 } },
        reread: { measurement: { status: 'AGREES' }, heading: { page: 1, status: 'AGREES' } },
        reviewRegion: {
          page: 2,
          transcription: 'chamber temperature was lowered to 12°F',
          temperatureScope: {
            test: 'LOW_TEMPERATURE',
            attempt: 'INITIAL',
            operatingMode: 'NON_OPERATING',
          },
        },
      });
      expect(local.pageContinuation).toBeUndefined();
      expect(local.reviewRegion).toMatchObject({
        page: 2,
        transcription: 'chamber temperature was raised to 140°F',
      });
      const profileFile = path.resolve(
        root,
        'scan-continuation-approved-' + app.actual.projectId + '.json',
      );
      await writeFile(
        profileFile,
        JSON.stringify({
          schemaVersion: '1.1.0',
          pdfSha256,
          regions: [continued.reviewRegion, local.reviewRegion],
        }),
      );
      vi.stubEnv('SHOTGUN_PDF_SCAN_REVIEW_FILE', profileFile);
      const raw = await readFile(path.join(directory, name + '.pdf'));
      expect(createHash('sha256').update(raw).digest('hex')).toBe(pdfSha256);
      await app.start('native', true);
      const submission = await app.submit({
        fileName: name + '.pdf',
        mediaType: 'application/pdf',
        bytes: new Uint8Array(raw),
      });
      const submissionId = submission.submission.submissionId;
      await expect
        .poll(
          async () =>
            (
              await pool.query(
                `SELECT progress.state FROM source_product.intake_submission_items i
             JOIN source_product.source_stage3_progress progress
               ON progress.source_version_id=i.produced_source_version_id
            WHERE i.submission_id=$1`,
                [submissionId],
              )
            ).rows[0]?.state,
          { timeout: 60_000 },
        )
        .toBe('STAGE3_COMPLETED');
      const {
        rows: [source],
      } = await pool.query(
        'SELECT produced_source_id AS "sourceId", produced_source_version_id AS "sourceVersionId" FROM source_product.intake_submission_items WHERE submission_id=$1',
        [submissionId],
      );
      const response = await app.post('/product-api/frontend/ask/questions', {
        schemaVersion: '1.0.0',
        question: '비가동 최초 저온 시험과 비가동 최초 고온 시험의 챔버 온도를 비교해줘.',
        mode: 'SOURCE_EXPLORATION',
        sourceSelections: [{ ...source, evidenceIds: [] }],
        clientRequestId: randomUUID(),
        idempotencyKey: randomUUID(),
      });
      expect(response.code).toBe(200);
      const runId = response.body.submission.answerRun.answerRunId;
      await expect
        .poll(
          async () =>
            (
              await pool.query(
                'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                [runId],
              )
            ).rows[0]?.state,
          { timeout: 45_000 },
        )
        .toBe('SUCCEEDED');
      const visible = await network(
        app.httpBase() + '/product-api/frontend/ask/answer-runs/' + runId,
        {
          headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken },
        },
      );
      expect(visible.status).toBe(200);
      const { answerRun } = await visible.json();
      const statement = answerRun.statements[0];
      expect(statement.text.split('\n')).toEqual([
        expect.stringContaining('12°F [1]'),
        expect.stringContaining('140°F [2]'),
      ]);
      expect(statement.citations).toEqual(
        [continued, local].map(({ reviewRegion }) =>
          expect.objectContaining({
            ...source,
            exactQuote: reviewRegion.transcription,
            pageNumbers: [2],
          }),
        ),
      );
      expect(
        new Set(statement.citations.map(({ evidenceId }: { evidenceId: string }) => evidenceId))
          .size,
      ).toBe(2);
      expect(app.control.askPrompts).toEqual([]);
      await writeFile(
        path.join(directory, 'pdf-ocr-continuation-app-result.json'),
        JSON.stringify(
          {
            pdfSha256,
            headingPage: 1,
            measurementPage: 2,
            printedPages: [8, 9],
            answer: statement.text,
            citations: [
              { valueDegF: 12, uploadPage: 2 },
              { valueDegF: 140, uploadPage: 2 },
            ],
            actualModelCalls: 0,
          },
          null,
          2,
        ),
      );
    },
    150_000,
  );
  it.skipIf(process.env.SHOTGUN_SURFER_PDF_WYLE_APPROVAL_TEST !== '1')(
    'cites Wyle public scan values only after the corresponding visual approval',
    async () => {
      const app = await setup();
      const directory = '.data/surfer-environment-scope';
      const runtime = path.resolve(directory, 'tesseract-5.5.3');
      vi.stubEnv('SHOTGUN_PDF_OCR_EXECUTABLE', path.join(runtime, 'tesseract.exe'));
      vi.stubEnv('SHOTGUN_PDF_OCR_DATA_DIR', path.join(runtime, 'tessdata'));
      const name = 'evs-second-214-216-probe';
      const raw = await readFile(path.join(directory, name + '.pdf'));
      const profilePath = path.resolve(
        'docs/implementation/surfer-2026-10-27/execution/u3-evs-appendix-f-scoped-scan-profile.json',
      );
      const encodedProfile = await readFile(profilePath);
      const profile = JSON.parse(encodedProfile.toString('utf8')) as {
        schemaVersion: string;
        pdfSha256: string;
        regions: {
          page: number;
          firstLine: number;
          transcription: string;
          temperatureScope: { test: string };
        }[];
      };
      expect(createHash('sha256').update(raw).digest('hex')).toBe(profile.pdfSha256);
      const [low, high] = profile.regions;
      expect(low).toMatchObject({
        page: 3,
        firstLine: 9,
        temperatureScope: { test: 'LOW_TEMPERATURE' },
      });
      expect(low!.transcription).toContain('-4°F');
      expect(high).toMatchObject({
        page: 3,
        firstLine: 24,
        temperatureScope: { test: 'HIGH_TEMPERATURE' },
      });
      expect(high!.transcription).toContain('140°F');
      const candidateFile = await readFile(
        path.join(directory, name + '-continuation.json'),
        'utf8',
      );
      const report = JSON.parse(candidateFile.replace(/^\uFEFF/u, ''));
      expect(report.pdfSha256).toBe(profile.pdfSha256);
      expect(report.candidates[0]).toMatchObject({
        region: { page: 3, firstLine: 9 },
        pageContinuation: { heading: { page: 2 } },
        reread: { heading: { status: 'AGREES' }, measurement: { status: 'DISAGREES' } },
        reviewRegion: null,
      });
      const highOnlyPath = path.resolve(root, 'wyle-high-only-' + app.actual.projectId + '.json');
      await writeFile(highOnlyPath, JSON.stringify({ ...profile, regions: [high] }));

      const compare = async (fileName: string, duplicate: boolean) => {
        const submission = await app.submit({
          fileName,
          mediaType: 'application/pdf',
          bytes: new Uint8Array(raw),
        });
        const submissionId = submission.submission.submissionId;
        if (duplicate) {
          expect(submission.submission.state).toBe('ACTION_REQUIRED');
          const decisionId = submission.submission.items[0]?.duplicateDecisionId;
          expect(typeof decisionId).toBe('string');
          const resolved = await app.post(
            '/product-api/frontend/sources/duplicate-decisions/resolve',
            {
              envelopeVersion: '1.0.0',
              commandType: 'sources.duplicate.resolve.v1',
              commandSchemaVersion: '1.0.0',
              clientRequestId: randomUUID(),
              idempotencyKey: randomUUID(),
              projectContext: {
                activeProjectId: app.actual.projectId,
                targetProjectId: app.actual.projectId,
                resourceProjectId: app.actual.projectId,
              },
              policyBinding: { mode: 'CURRENT' },
              preconditions: [],
              clientIssuedAt: new Date().toISOString(),
              payload: { decisionId, disposition: 'CREATE_SEPARATE_SOURCE' },
            },
          );
          expect(resolved.code, JSON.stringify(resolved.body)).toBe(200);
        }
        await expect
          .poll(
            async () =>
              (
                await pool.query(
                  `SELECT progress.state FROM source_product.intake_submission_items i
               JOIN source_product.source_stage3_progress progress
                 ON progress.source_version_id=i.produced_source_version_id
              WHERE i.submission_id=$1`,
                  [submissionId],
                )
              ).rows[0]?.state,
            { timeout: 60_000 },
          )
          .toBe('STAGE3_COMPLETED');
        const {
          rows: [source],
        } = await pool.query(
          'SELECT produced_source_id AS "sourceId", produced_source_version_id AS "sourceVersionId" FROM source_product.intake_submission_items WHERE submission_id=$1',
          [submissionId],
        );
        const response = await app.post('/product-api/frontend/ask/questions', {
          schemaVersion: '1.0.0',
          question: '비가동 최초 저온 시험과 비가동 최초 고온 시험의 챔버 온도를 비교해줘.',
          mode: 'SOURCE_EXPLORATION',
          sourceSelections: [{ ...source, evidenceIds: [] }],
          clientRequestId: randomUUID(),
          idempotencyKey: randomUUID(),
        });
        expect(response.code).toBe(200);
        const runId = response.body.submission.answerRun.answerRunId;
        await expect
          .poll(
            async () =>
              (
                await pool.query(
                  'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                  [runId],
                )
              ).rows[0]?.state,
            { timeout: 45_000 },
          )
          .toBe('SUCCEEDED');
        const visible = await network(
          app.httpBase() + '/product-api/frontend/ask/answer-runs/' + runId,
          {
            headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken },
          },
        );
        expect(visible.status).toBe(200);
        const { answerRun } = await visible.json();
        const { rows: evidence } = await pool.query(
          `SELECT e.evidence_id::text AS "evidenceId", e.quote->>'exact' AS text, e.selectors
             FROM evidence.spans e JOIN transformation.revisions r USING (revision_id)
            WHERE e.source_version_id=$1 AND e.node_kind='paragraph'
              AND EXISTS (SELECT 1 FROM jsonb_array_elements(r.source_map->'entries') AS items(entry)
                           WHERE entry->>'pointer'=e.pointer AND entry ? 'reviewedPdfTemperature')
            ORDER BY (e.position->>'start')::integer`,
          [source.sourceVersionId],
        );
        return { source, evidence, statement: answerRun.statements[0] };
      };

      vi.stubEnv('SHOTGUN_PDF_SCAN_REVIEW_FILE', highOnlyPath);
      await app.start('native', true);
      const before = await compare('wyle-pending-low.pdf', false);
      expect(before.evidence.map(({ text }) => text)).toEqual([high!.transcription]);
      const [held, approvedHigh] = before.statement.text.split('\n') as string[];
      expect(held).toMatch(/저온 최초 시험.+검토 근거를 확인하지 못했습니다/u);
      expect(held).not.toMatch(/-4|44|140|°F|\[\d+\]/u);
      expect(approvedHigh).toContain('140°F [1]');
      expect(before.statement.citations).toEqual([
        expect.objectContaining({
          ...before.source,
          evidenceId: before.evidence[0].evidenceId,
          exactQuote: high!.transcription,
          pageNumbers: [3],
        }),
      ]);
      await app.stop();

      vi.stubEnv('SHOTGUN_PDF_SCAN_REVIEW_FILE', profilePath);
      await app.start('native', true);
      const after = await compare('wyle-verified-low.pdf', true);
      expect(after.source.sourceId).not.toBe(before.source.sourceId);
      expect(after.source.sourceVersionId).not.toBe(before.source.sourceVersionId);
      expect(after.evidence.map(({ text }) => text)).toEqual([
        low!.transcription,
        high!.transcription,
      ]);
      expect(after.statement.text.split('\n')).toEqual([
        expect.stringMatching(/저온 최초 시험.+-4°F \[1\]/u),
        expect.stringMatching(/고온 최초 시험.+140°F \[2\]/u),
      ]);
      expect(after.statement.citations).toEqual(
        after.evidence.map(({ evidenceId, text }) =>
          expect.objectContaining({
            ...after.source,
            evidenceId,
            exactQuote: text,
            pageNumbers: [3],
          }),
        ),
      );
      const boxes = after.evidence.map(({ selectors }) =>
        selectors.find(({ type }: { type: string }) => type === 'BoundingBoxSelector'),
      );
      expect(boxes).toEqual([
        expect.objectContaining({ page: 3 }),
        expect.objectContaining({ page: 3 }),
      ]);
      expect(boxes[0].y + boxes[0].height).toBeLessThan(boxes[1].y);
      expect(app.control.askPrompts).toEqual([]);
      await writeFile(
        path.join(directory, 'pdf-ocr-wyle-approval-app-result.json'),
        JSON.stringify(
          {
            pdfSha256: profile.pdfSha256,
            approvedProfileSha256: createHash('sha256').update(encodedProfile).digest('hex'),
            sameProject: true,
            separatelyIndexedVersions: true,
            originalPage: 216,
            uploadPage: 3,
            before: { answer: before.statement.text, valuesDegF: [null, 140], citations: 1 },
            after: { answer: after.statement.text, valuesDegF: [-4, 140], citations: 2, boxes },
            actualModelCalls: 0,
          },
          null,
          2,
        ),
      );
    },
    170_000,
  );
  it.skipIf(process.env.SHOTGUN_SURFER_ENV_PDF_RULE !== '1')(
    'uploads the full environmental PDF and cites the measurement sentence and physical page in ordinary Ask',
    async () => {
      const app = await setup();
      const raw = await readFile('.data/surfer-environment-scope/dominion.pdf');
      const pdfHash = createHash('sha256').update(raw).digest('hex');
      expect(pdfHash).toBe('0af5ec6d311f850c226df239c30043a1b97b73799b09711d75de9d8717a6b490');
      const f = await boundedSourceFixture(
        pool,
        principalId,
        path.join(root, 'environment-pdf-rule'),
        undefined,
        undefined,
        environmentalExposureCorpus,
        app.actual,
      );
      try {
        const actor = app.actual.request;
        expect((await f.trial().run(actor, f.task)).status).toBe('LOCKED_EVALUATED');
        const proof = new SurferBoundedRuleProofReader(
          {
            task: f.task,
            development: f.development,
            descriptor: await f.options.dataset.describe(f.context),
          },
          f.ledger,
          f.experiments,
        );
        const memory = new SurferScopedRuleMemoryService(
          new ShotgunSurferScopedRuleMemorySession(f.sessions),
          proof,
        );
        const published = await memory.remember(actor, {
          schemaVersion: '1.0.0',
          contract: 'surfer.scoped-rule-memory.v1',
          operationId: 'remember:' + f.task.runId,
          memoryId: 'environment-pdf:' + f.task.runId,
          proofId: proof.proofId,
          expectedRevision: null,
          expectedActiveSnapshotId: null,
        });
        await app.start('native', true);
        const uploadPdf = async (fileName: string, bytes: Uint8Array<ArrayBuffer>) => {
          const submitted = await app.submit({
            fileName,
            mediaType: 'application/pdf',
            bytes,
          });
          const submissionId = submitted.submission.submissionId;
          await expect
            .poll(
              async () =>
                (
                  await pool.query(
                    'SELECT state FROM source_product.intake_submissions WHERE submission_id=$1',
                    [submissionId],
                  )
                ).rows[0]?.state,
              { timeout: 60_000 },
            )
            .toBe('SUCCEEDED');
          const stored = (
            await pool.query(
              'SELECT produced_source_id AS "sourceId", produced_source_version_id AS "sourceVersionId" FROM source_product.intake_submission_items WHERE submission_id=$1',
              [submissionId],
            )
          ).rows[0];
          expect(stored.sourceId).toBeTruthy();
          expect(stored.sourceVersionId).toBeTruthy();
          await expect
            .poll(
              async () =>
                (
                  await pool.query(
                    'SELECT state FROM source_product.source_stage3_progress WHERE source_version_id=$1',
                    [stored.sourceVersionId],
                  )
                ).rows[0]?.state,
              { timeout: 60_000 },
            )
            .toBe('STAGE3_COMPLETED');
          const { material } = await f.sessions.withSnapshotV2(actor, (s) =>
            s.readMaterialV2(stored.sourceId),
          );
          expect(material.sourceContentHash).toBe(
            'sha256:' + createHash('sha256').update(bytes).digest('hex'),
          );
          expect(material.documentIR.mediaType).toBe('application/pdf');
          expect(material.sourceVersionId).toBe(stored.sourceVersionId);
          return { stored, material };
        };
        const original = await uploadPdf('dominion.pdf', new Uint8Array(raw));
        const { stored, material } = original;
        const made = [
          {
            id: 'operating',
            test: '가동 온도·전원 변동 시험을',
            page: 38,
            outcome: 'TRUE',
            quote: /varied from 40°F to 100°F/u,
          },
          {
            id: 'non-operating-low',
            test: '비가동 저온 시험을',
            page: 35,
            outcome: 'FALSE',
            quote: /lowered to -4°F/u,
          },
          {
            id: 'non-operating-high',
            test: '비가동 고온 시험을',
            page: 35,
            outcome: 'TRUE',
            quote: /raised to 140°F/u,
          },
          { id: 'scope-mismatch', test: '가동 저온 시험을', outcome: 'UNKNOWN' },
          { id: 'retest-not-attributed', test: '비가동 저온 재시험을', outcome: 'UNKNOWN' },
        ];
        app.control.askAnswer = '대역의 임의 판정입니다.';
        const ask = async (test: string, state = 'SUCCEEDED', document = original) => {
          const response = await app.post('/product-api/frontend/ask/questions', {
            schemaVersion: '1.0.0',
            question: '등록된 온도 규칙으로 ' + test + ' 판정해줘.',
            mode: 'SOURCE_EXPLORATION',
            sourceSelections: [{ ...document.stored, evidenceIds: [] }],
            clientRequestId: randomUUID(),
            idempotencyKey: randomUUID(),
          });
          expect(response.code, JSON.stringify(response.body)).toBe(200);
          const runId = response.body.submission.answerRun.answerRunId;
          await expect
            .poll(
              async () =>
                ['SUCCEEDED', 'FAILED'].includes(
                  (
                    await pool.query(
                      'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                      [runId],
                    )
                  ).rows[0]?.state,
                ),
              { timeout: 45_000, message: test },
            )
            .toBe(true);
          const visible = await network(
            app.httpBase() + '/product-api/frontend/ask/answer-runs/' + runId,
            {
              headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken },
            },
          );
          expect(visible.status).toBe(200);
          const { answerRun } = await visible.json();
          expect(answerRun.state, JSON.stringify(answerRun.failure)).toBe(state);
          const { rows } = await pool.query(
            'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1',
            [runId],
          );
          const pinnedPdfRoot = await pool.query(
            'SELECT 1 FROM frontend_ask.answer_attempt_evidence e JOIN frontend_ask.answer_run_attempts a USING (attempt_id) WHERE a.answer_run_id=$1 AND e.evidence_id=$2',
            [runId, document.material.rootEvidenceId],
          );
          expect(pinnedPdfRoot.rows).toEqual([]);
          return { answerRun, rule: rows[0]?.context.packet?.rules?.[0] };
        };
        const results = [];
        for (const example of made) {
          const { answerRun, rule } = await ask(example.test);
          expect(rule).toMatchObject({ memory: published.artifact, outcome: example.outcome });
          const observation = rule.sourceObservation.records[0];
          expect(observation.pdf).toMatchObject({ completeScope: true });
          const statement = answerRun.statements[0];
          expect(statement.text).not.toContain(app.control.askAnswer);
          expect(statement.citations).toHaveLength(1);
          const citation = statement.citations[0];
          const indexed = material.evidence.find(
            ({ evidenceId }) => evidenceId === citation.evidenceId,
          );
          expect(citation.sourceVersionId).toBe(stored.sourceVersionId);
          expect(citation.exactQuote).toBe(indexed?.quote.exact);
          if (example.page) {
            expect(indexed?.nodeKind).toBe('sentence');
            expect(citation.pageNumbers).toEqual([example.page]);
            expect(citation.exactQuote).toMatch(example.quote!);
            expect(observation.pdf.measurementEvidenceId).toBe(citation.evidenceId);
          } else {
            expect(rule.premises.every(({ unit }: { unit: string | null }) => unit === null)).toBe(
              true,
            );
            expect(citation.pageNumbers).toHaveLength(1);
          }
          results.push({
            id: example.id,
            outcome: example.outcome,
            page: citation.pageNumbers[0],
            exactSentence: indexed?.nodeKind === 'sentence',
            evidenceQuoteSha256: hashEnvironmentalSource(citation.exactQuote),
          });
        }
        const continuationCases = [];
        let staleTarget = original;
        const withContinuation = process.env.SHOTGUN_SURFER_ENV_PDF_CONTINUATION === '1';
        if (withContinuation) {
          const examples = [
            { id: 'adjacent', outcome: 'FALSE', pages: [1, 2] },
            { id: 'same-page', outcome: 'FALSE', pages: [1] },
            { id: 'gap', outcome: 'UNKNOWN', pages: [1] },
            { id: 'changed-scope', outcome: 'UNKNOWN', pages: [1] },
          ];
          for (const example of examples) {
            const filename = example.id + '.pdf';
            const bytes = await readFile(
              '.data/surfer-environment-scope/pdf-continuation-fixtures/' + filename,
            );
            const source = await uploadPdf(filename, new Uint8Array(bytes));
            if (example.id === 'adjacent') staleTarget = source;
            const { answerRun, rule } = await ask('비가동 저온 시험을', 'SUCCEEDED', source);
            expect(rule).toMatchObject({ memory: published.artifact, outcome: example.outcome });
            const observation = rule.sourceObservation.records[0];
            const statement = answerRun.statements[0];
            const citations = statement.citations as {
              evidenceId: string;
              pageNumbers: number[];
              exactQuote: string;
            }[];
            const citedPages = [
              ...new Set(citations.flatMap(({ pageNumbers }) => pageNumbers)),
            ].sort();
            expect(citedPages).toEqual(example.pages);
            for (const citation of citations) {
              const original = source.material.evidence.find(
                ({ evidenceId }) => evidenceId === citation.evidenceId,
              );
              expect(citation.exactQuote).toBe(original?.quote.exact);
            }
            if (example.outcome !== 'UNKNOWN') {
              expect(observation.pdf.continuationEvidenceIds.length).toBeGreaterThan(0);
              expect(citations).toHaveLength(2);
              expect(citations[0]?.exactQuote).toContain('Non-Operating Environmental Tests');
              expect(citations[1]?.exactQuote).toContain('lowered to -4°F');
              expect(observation.pdf.measurementEvidenceId).toBe(citations[1]?.evidenceId);
            } else {
              expect(observation.pdf.continuationEvidenceIds).toEqual([]);
              expect(rule.reasons).toContain(
                example.id === 'gap'
                  ? 'PDF_ENVIRONMENTAL_SCOPE_UNRESOLVED'
                  : 'ENVIRONMENTAL_EXPOSURE_UNRESOLVED',
              );
              expect(
                rule.premises.some(({ unit }: { unit: string | null }) => unit === 'degF'),
              ).toBe(false);
              expect(
                citations.every(({ exactQuote }) => !exactQuote.includes('lowered to -4°F')),
              ).toBe(true);
            }
            continuationCases.push({
              id: example.id,
              outcome: example.outcome,
              citedPages,
              citations: citations.length,
              continuationParagraphs: observation.pdf.continuationEvidenceIds.length,
              reasons: rule.reasons,
              rawPdfSha256: createHash('sha256').update(bytes).digest('hex'),
            });
          }
        }
        const numberedPageCases = [];
        const withWyle = process.env.SHOTGUN_SURFER_WYLE_PAGE_BREAK === '1';
        if (withWyle) {
          const directory = '.data/surfer-environment-scope/public-pdf-continuation/';
          const bytes = await readFile(directory + 'wyle-pages-1-7.pdf');
          const equivalence = JSON.parse(
            await readFile(directory + 'wyle-page-equivalence.json', 'utf8'),
          );
          expect(createHash('sha256').update(bytes).digest('hex')).toBe(
            equivalence.uploadedPdfSha256,
          );
          expect(equivalence.confirmedPages.map(({ page }: { page: number }) => page)).toEqual([
            1, 2, 3, 4, 5, 6, 7,
          ]);
          const wyle = await uploadPdf('wyle-pages-1-7.pdf', new Uint8Array(bytes));
          staleTarget = wyle;
          const { answerRun, rule } = await ask('비가동 저온 시험을', 'SUCCEEDED', wyle);
          expect(rule).toMatchObject({ memory: published.artifact, outcome: 'FALSE' });
          expect(rule.premises).toEqual(
            expect.arrayContaining([
              { name: 'minimumTemperature', value: -4, unit: 'degF' },
              { name: 'maximumTemperature', value: -4, unit: 'degF' },
            ]),
          );
          const statement = answerRun.statements[0];
          const cited = statement.citations as {
            evidenceId: string;
            pageNumbers: number[];
            exactQuote: string;
          }[];
          expect(cited.map(({ pageNumbers }) => pageNumbers)).toEqual([[5], [5], [6]]);
          expect(cited[0]!.exactQuote).toContain('2.1.1 Low Temperature Test');
          expect(cited[1]!.exactQuote).toContain('lowered to -4°F');
          expect(cited[2]!.exactQuote).toContain('and allowed to stabilize');
          expect(rule.sourceObservation.records[0].pdf.paginationEvidenceIds).toEqual(
            cited.map(({ evidenceId }) => evidenceId),
          );
          for (const citation of cited)
            expect(citation.exactQuote).toBe(
              wyle.material.evidence.find(({ evidenceId }) => evidenceId === citation.evidenceId)
                ?.quote.exact,
            );
          expect(statement.text).not.toContain(app.control.askAnswer);
          numberedPageCases.push({
            id: 'wyle-numbered-continuation',
            outcome: 'FALSE',
            temperatures: [-4, -4],
            citedPages: cited.map(({ pageNumbers }) => pageNumbers[0]),
            quoteDigests: cited.map(({ exactQuote }) => hashEnvironmentalSource(exactQuote)),
          });
          const retest = await ask('비가동 저온 재시험을', 'SUCCEEDED', wyle);
          expect(retest.rule.outcome).toBe('UNKNOWN');
          expect(
            retest.rule.premises.some(({ unit }: { unit: string | null }) => unit === 'degF'),
          ).toBe(false);
          numberedPageCases.push({ id: 'wyle-retest-unreported', outcome: 'UNKNOWN' });
        }
        app.control.onAsk = async () => {
          app.control.onAsk = async () => {};
          await app.actual.source('Superseding source version.', {
            sourceId: staleTarget.stored.sourceId,
          });
        };
        const changed = await ask(
          withContinuation || withWyle ? '비가동 저온 시험을' : made[0]!.test,
          'FAILED',
          staleTarget,
        );
        expect(changed.answerRun.failure?.code).toBe('STALE_VERSION');
        expect(changed.answerRun.statements).toEqual([]);
        await writeFile(
          withWyle
            ? '.data/surfer-environment-scope/pdf-numbered-result.json'
            : withContinuation
              ? '.data/surfer-environment-scope/pdf-continuation-result.json'
              : '.data/surfer-environment-scope/pdf-rule-result.json',
          JSON.stringify(
            {
              originalPdfSha256: pdfHash,
              registeredUsingProduct: true,
              ruleTraining: 'SYNTHETIC',
              wholePdfTextOmittedFromProviderContext: true,
              actualModelCalls: 0,
              revisedSourceRejected: true,
              cases: results,
              ...(withContinuation ? { continuationCases } : {}),
              ...(withWyle ? { numberedPageCases } : {}),
            },
            null,
            2,
          ),
        );
      } finally {
        f.proposer.close();
      }
    },
    205_000,
  );
  it('preserves a cancelled ordinary Ask after application restart without dispatching it', async () => {
    const app = await setup(false);
    const stored = await app.actual.source('Disposable cancellation fixture. Inspection observed 7 bar.');
    const material = await new PostgresSurferSourceSession(pool).withSnapshotV2(
      app.actual.request, async (session) => (await session.readMaterialV2(stored.sourceId)).material,
    );
    await app.start('default', false);
    const sent = await app.post('/product-api/frontend/ask/questions', {
      schemaVersion: '1.0.0', clientRequestId: randomUUID(), idempotencyKey: randomUUID(),
      mode: 'SOURCE_EXPLORATION', question: '검사 기록의 압력은 얼마였나요?',
      sourceSelections: [{ sourceId: stored.sourceId, sourceVersionId: stored.sourceVersionId,
        evidenceIds: [material.rootEvidenceId] }],
    });
    expect(sent.code).toBe(200);
    const runId = sent.body.submission.answerRun.answerRunId;
    const cancelled = await app.post(`/product-api/frontend/ask/answer-runs/${runId}/cancel`, {
      schemaVersion: '1.0.0', clientRequestId: randomUUID(), idempotencyKey: randomUUID(),
    });
    expect(cancelled.code).toBe(200);
    expect(cancelled.body.answerRun.state).toBe('CANCELLED');
    await app.stop();
    await app.start('default', true);
    const response = await network(`${app.httpBase()}/product-api/frontend/ask/answer-runs/${runId}`, {
      headers: { cookie: `shotgun_session=${app.actual.session.sessionToken}` },
    });
    expect(response.status).toBe(200);
    expect((await response.json()).answerRun.state).toBe('CANCELLED');
    expect(app.control.ask).toBe(0);
    await app.stop();
  }, 60_000);

  it.skipIf(!process.env.SHOTGUN_SURFER_NYC_RECHECK_EVIDENCE).each(['initial', 'correction', 'qualification-control'] as const)(
    'runs the standard approval profile with a separate city inspection cohort: %s',
    async (phase) => {
      const app = await setup(false);
      app.control.askCitationCount = 3;
      const data = '.data/surfer-u3-approved-inspection-recheck';
      const manifest = await readFile(`${data}/manifest.json`);
      expect(createHash('sha256').update(manifest).digest('hex')).toBe('ab595ed620c7da91cd5e62d48aa65298647cb70d70a556c96691b13518b229de');
      const { hashes } = JSON.parse(manifest.toString('utf8')) as { hashes: Record<string, string> };
      if (phase === 'correction') {
        const prepared = await readFile(`${data}/correction-manifest.json`);
        expect(createHash('sha256').update(prepared).digest('hex')).toBe('9c6f6287ab61b799814f14ac5c61a25ba3899f1a9fc7208afcbd7b326c6d6d7c');
        const correction = JSON.parse(prepared.toString('utf8'));
        expect(correction.independentFutureHash).toBe(hashes['uploads/future.txt']);
        hashes['uploads/correction-development.txt'] = correction.developmentSha256;
      }
      const controlled = (partition: 'development' | 'locked') => {
        const offset = partition === 'development' ? 0 : 32;
        const count = partition === 'development' ? 32 : 16;
        return Array.from({ length: count }, (_, i) => {
          const score = 8 + i % 12;
          const id = (i + offset).toString(16).padStart(12, '0');
          return `Inspection record NYC-${id}. Inspection date 2026-01-01. Inspection type: Cycle Inspection / Re-inspection. Observed score: ${score} points. Recorded grade: ${score <= 13 ? 'A' : 'B'}.`;
        }).join('\n\n') + '\n';
      };
      const upload = async (partition: 'development' | 'locked') => {
        const name = phase === 'correction' ? partition === 'development' ? 'correction-development' : 'future' : partition;
        const relative = `uploads/${name}.txt`;
        const bytes = phase === 'qualification-control'
          ? new TextEncoder().encode(controlled(partition))
          : new Uint8Array(await readFile(`${data}/${relative}`));
        if (phase !== 'qualification-control') expect(createHash('sha256').update(bytes).digest('hex')).toBe(hashes[relative]);
        const receipt = await app.submit({ fileName: `nyc-${partition}.txt`, mediaType: 'text/plain', bytes, requestedClassification: 'public' });
        const id = receipt.submission.submissionId;
        const load = async () => (await pool.query<{ sourceId: string; sourceVersionId: string; state: string }>(
          `SELECT i.produced_source_id AS "sourceId", p.source_version_id AS "sourceVersionId", p.state
           FROM source_product.intake_submission_items i JOIN source_product.source_stage3_progress p
             ON p.source_version_id=i.produced_source_version_id WHERE i.submission_id=$1`, [id],
        )).rows[0];
        await expect.poll(async () => (await load())?.state, { timeout: 30_000 }).toBe('STAGE3_COMPLETED');
        return { id, ...(await load())! };
      };
      await app.start('default', true);
      const training = await upload('development');
      const locked = await upload('locked');
      await app.stop();

      const runId = randomUUID();
      const file = path.resolve(root, `nyc-approved-${runId}.json`);
      const config = {
        schemaVersion: '1.0.0', principalId, projectId: app.actual.projectId, runId,
        expiresAtMs: Date.now() + (notebookSoakOutput ? 3 * 3600_000 : 180_000), expectedActiveSnapshotId: null,
        developmentSourceIds: [training.sourceId], evaluationSourceIds: [locked.sourceId],
      };
      await writeFile(file, JSON.stringify(config), { flag: 'wx' });
      const submission = (authorized: boolean) => network(app.httpBase() + `/product-api/frontend/sources/submissions/${locked.id}`, {
        headers: authorized ? { cookie: `shotgun_session=${app.actual.session.sessionToken}` } : {},
      });
      const receiptRows = async () => (await pool.query<{ state: string; receipt: SurferExperimentReceipt }>(
        'SELECT state, receipt FROM frontend_ask.surfer_inspection_experiments WHERE project_id=$1', [app.actual.projectId],
      )).rows;
      const runtime = createSurferApplicationRuntime(pool);
      const commit = () => runtime.sessions.withReadSession(app.actual.request, (s) => s.findCommit(`bounded-activation:${runId}:publish`));
      await app.start('default', true, undefined, undefined, undefined, undefined, file);
      expect((await submission(false)).status).toBe(401);
      expect(await receiptRows()).toEqual([]);
      if (phase === 'qualification-control') {
        await writeFile(file, JSON.stringify({ ...config, evaluationSourceIds: [training.sourceId] }));
        expect((await submission(true)).status).toBe(200);
        await new Promise((resolve) => setTimeout(resolve, 1250));
        expect(await receiptRows()).toEqual([]);
        expect((await pool.query('SELECT count(*)::int AS total FROM surfer_execution.budget_state WHERE budget_id=$1', [
          `inspection:${surferDigest([app.actual.projectId, runId])}`,
        ])).rows[0]?.total).toBe(0);
        await writeFile(file, JSON.stringify(config));
      }
      expect((await submission(true)).status).toBe(200);
      await expect.poll(async () => (await receiptRows())[0]?.state, { timeout: 30_000 }).toBe('SUCCEEDED');
      const evaluated = (await receiptRows())[0]!.receipt;
      expect(evaluated).toMatchObject({ validatorRevision: 'surfer-guarded-rule-validator-v1', total: 16 });
      expect(evaluated.caseResults).toHaveLength(16);
      const qualified = evaluated.correct === 16 && !evaluated.unknown;
      if (phase === 'initial') expect(evaluated).toMatchObject({ correct: 9, unknown: 7, status: 'INSUFFICIENT' });
      if (phase === 'correction') expect(evaluated).toMatchObject({ correct: 16, unknown: 0, status: 'SCOPE_VALIDATED' });
      if (phase === 'qualification-control') expect(evaluated).toMatchObject({ correct: 16, unknown: 0, status: 'SCOPE_VALIDATED' });
      if (qualified) await expect.poll(commit).not.toBeNull();
      else expect(await commit()).toBeNull();
      if (phase === 'qualification-control') {
        const asRuntime = new URL(target!);
        asRuntime.searchParams.set('options', '-c role=shotgun_runtime');
        const scopedPool = new Pool({ connectionString: asRuntime.href, max: 2 });
        try {
          const store = new PostgresSurferExperimentStore(scopedPool, app.actual.projectId);
          expect(await store.readCompleted(evaluated.experimentId)).toEqual(evaluated);
          expect(await new PostgresSurferExperimentStore(scopedPool, 'different-project')
            .readCompleted(evaluated.experimentId)).toBeNull();
          const sealed = (await pool.query<{ selection_key: string; meaning_digest: string }>(
            'SELECT selection_key, meaning_digest FROM frontend_ask.surfer_inspection_experiments WHERE project_id=$1 AND experiment_id=$2',
            [app.actual.projectId, evaluated.experimentId],
          )).rows[0]!;
          await expect(store.claim({
            experimentId: 'different-run', selectionKey: sealed.selection_key, meaningDigest: sealed.meaning_digest,
          })).rejects.toThrow('already been reserved');
          await expect(scopedPool.query('DELETE FROM frontend_ask.surfer_inspection_experiments WHERE project_id=$1',
            [app.actual.projectId],
          )).rejects.toMatchObject({ code: '42501' });
        } finally {
          await scopedPool.end();
        }
      }
      await app.stop();

      await app.start('default', true, undefined, undefined, undefined, undefined, file);
      expect((await submission(true)).status).toBe(200);
      const { rootEvidenceId } = await new PostgresSurferSourceSession(pool).withSnapshotV2(app.actual.request,
        async (s) => (await s.readMaterialV2(training.sourceId)).material);
      const questions: { score: number; expected: 'TRUE' | 'FALSE' | null }[] = [];
      if (phase === 'correction') {
        const bytes = await readFile(`${data}/inputs/future.json`);
        expect(createHash('sha256').update(bytes).digest('hex')).toBe(hashes['inputs/future.json']);
        const inputs = JSON.parse(bytes.toString('utf8')) as { caseId: string; score: number }[];
        for (const expected of ['TRUE', 'FALSE'] as const) {
          const id = evaluated.caseResults.find((row) => row.prediction === expected)!.caseId.split(':').at(-1);
          questions.push({ expected, score: inputs.find((row) => row.caseId === id)!.score });
        }
      } else questions.push({ score: 12, expected: qualified ? 'TRUE' : null });
      const asks = [];
      for (const { score, expected } of questions) {
        const response = await app.post('/product-api/frontend/ask/questions', {
          schemaVersion: '1.0.0', clientRequestId: randomUUID(), idempotencyKey: randomUUID(), mode: 'SOURCE_EXPLORATION',
          question: `이 정기검사 재검 기록의 A 등급 여부를 검토해 주세요.\nscore=${score} points\ninspectionType="Cycle Inspection / Re-inspection"`,
          sourceSelections: [{ sourceId: training.sourceId, sourceVersionId: training.sourceVersionId, evidenceIds: [rootEvidenceId] }],
        });
        expect(response.code).toBe(200);
        const askId = response.body.submission.answerRun.answerRunId;
        await expect.poll(async () => (await pool.query('SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1', [askId])).rows[0]?.state,
          { timeout: 25_000 }).toBe('SUCCEEDED');
        const askContext = (await pool.query('SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1', [askId])).rows[0]?.context;
        const answers = askContext?.packet?.rules ?? [];
        if (expected === null) expect(answers).toEqual([]);
        else expect(answers).toEqual([expect.objectContaining({ outcome: expected, citations: expect.arrayContaining([
          expect.objectContaining({ evidenceId: rootEvidenceId }),
        ]) })]);
        const citations = (await pool.query<{ evidence_id: string }>(
          'SELECT c.evidence_id::text FROM frontend_ask.citations c JOIN frontend_ask.statements s ON s.statement_id=c.statement_id WHERE s.answer_run_id=$1',
          [askId],
        )).rows;
        expect(citations.some((citation) => citation.evidence_id === rootEvidenceId)).toBe(true);
        asks.push({ score, outcome: expected, ruleCount: answers.length, citedTrainingSource: true });
      }
      expect(await receiptRows()).toEqual([{ state: 'SUCCEEDED', receipt: evaluated }]);
      expect(app.control.ask).toBe(questions.length);
      expect(app.control.surfer).toBe(0);
      await writeFile(`${process.env.SHOTGUN_SURFER_NYC_RECHECK_EVIDENCE!}-${phase}.json`, JSON.stringify({
        phase,
        manifestDigest: createHash('sha256').update(manifest).digest('hex'),
        receipt: { total: evaluated.total, correct: evaluated.correct, unknown: evaluated.unknown, status: evaluated.status, validatorRevision: evaluated.validatorRevision, cases: evaluated.caseResults.map(({ caseId, ...row }) => ({ caseId: caseId.split(':').at(-1), ...row })) },
        published: Boolean(await commit()), ordinaryAskState: 'SUCCEEDED', asks,
        retainedReceiptAcrossRestart: true, unauthenticatedSubmissionDenied: true, modelCalls: 0,
        changedProfileBlocked: phase === 'qualification-control',
      }, null, 2) + '\n', { flag: 'wx' });
      if (phase === 'correction' && notebookSoakOutput) {
        const { runSurferNotebookSoak } = await import('../helpers/surfer-notebook-soak.js');
        const browserSession = await new PostgresAuthRepository(pool).createSession(
          principalId, app.actual.projectId, new Date(Date.now() + 3 * 3600_000).toISOString(),
        );
        await runSurferNotebookSoak({
          base: app.httpBase(), sessionToken: browserSession.sessionToken,
          container: 'shotgun-surfer-next-five-soak', output: notebookSoakOutput,
          seconds: Number(process.env.SHOTGUN_SURFER_NOTEBOOK_SECONDS ?? 7200),
          idleSeconds: Number(process.env.SHOTGUN_SURFER_NOTEBOOK_IDLE_SECONDS ?? 600),
          ask: async (score) => {
            const request = await app.post('/product-api/frontend/ask/questions', {
              schemaVersion: '1.0.0', clientRequestId: randomUUID(), idempotencyKey: randomUUID(), mode: 'SOURCE_EXPLORATION',
              question: `이 정기검사 재검 기록의 A 등급 여부를 검토해 주세요.\nscore=${score} points\ninspectionType="Cycle Inspection / Re-inspection"`,
              sourceSelections: [{ sourceId: training.sourceId, sourceVersionId: training.sourceVersionId, evidenceIds: [rootEvidenceId] }],
            });
            expect(request.code, request.body?.failure?.code ?? request.body?.code).toBe(200);
            const answerRunId = request.body.submission.answerRun.answerRunId;
            await expect.poll(async () => (await pool.query('SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1', [answerRunId])).rows[0]?.state,
              { timeout: 30_000, interval: 200 }).toBe('SUCCEEDED');
            const packet = (await pool.query('SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1', [answerRunId])).rows[0]?.context.packet;
            expect(packet?.rules).toEqual([expect.objectContaining({ outcome: score === 11 ? 'TRUE' : 'FALSE' })]);
            app.control.askPrompts.length = 0;
          },
          intake: async (sequence) => {
            const upload = await app.submit({ fileName: `soak-note-${sequence}.txt`, mediaType: 'text/plain',
              bytes: new TextEncoder().encode(`Notebook integration fixture note ${sequence}.`), requestedClassification: 'public' });
            await expect.poll(async () => (await pool.query('SELECT state FROM source_product.intake_submissions WHERE submission_id=$1',
              [upload.submission.submissionId])).rows[0]?.state, { timeout: 30_000 }).toBe('SUCCEEDED');
          },
        });
      }
      await app.stop();
    },
    notebookSoakOutput ? 8_400_000 : 130_000,
  );

  it('submits an Ask when the project has 500 previous conversations', async () => {
    const app = await setup();
    const prefix = 'history-' + randomUUID();
    await pool.query(
      `WITH seeded AS (
        INSERT INTO frontend_ask.conversations
          (conversation_id, project_id, title, active_branch_id, conversation_revision, created_at, updated_at)
        SELECT $2 || '-' || n, $1, 'Existing conversation', $2 || '-branch-' || n,
          'revision-1', timestamptz '2020-01-01' + n * interval '1 second',
          timestamptz '2020-01-01' + n * interval '1 second'
        FROM generate_series(1, 500) AS n
        RETURNING conversation_id, active_branch_id, created_at, updated_at
      )
      INSERT INTO frontend_ask.branches
        (branch_id, conversation_id, label, branch_revision, created_at, updated_at)
      SELECT active_branch_id, conversation_id, 'Main', 'revision-1', created_at, updated_at
      FROM seeded`,
      [app.actual.projectId, prefix],
    );

    await app.start('default');
    const submitted = await app.post('/product-api/frontend/ask/questions', {
      schemaVersion: '1.0.0',
      clientRequestId: randomUUID(),
      idempotencyKey: randomUUID(),
      mode: 'AUTO_PROJECT_KNOWLEDGE',
      question: 'Can I start a conversation in this project?',
      sourceSelections: [],
    });
    expect(submitted.code, JSON.stringify(submitted.body)).toBe(200);
    const { workspace } = submitted.body.submission;
    expect(workspace.conversations).toHaveLength(500);
    expect(workspace.conversations[0].conversationId).toBe(workspace.selectedConversation.conversationId);

    const older = prefix + '-1';
    const response = await network(app.httpBase() + '/product-api/frontend/ask?conversationId=' + older, {
      headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken },
    });
    expect(response.status).toBe(200);
    const selected = (await response.json()).workspace;
    expect(selected.selectedConversation.conversationId).toBe(older);
    expect(selected.conversations).toHaveLength(500);
    expect(selected.conversations).toContainEqual(expect.objectContaining({ conversationId: older }));
  });

  it.skipIf(!process.env.SURFER_U3_MODEL_INDUCTION_EVIDENCE)(
    'publishes only a verified native model proposal from approved document uploads',
    async () => {
      const output = process.env.SURFER_U3_MODEL_INDUCTION_EVIDENCE!;
      const live = process.env.SURFER_U3_MODEL_INDUCTION_LIVE === '1';
      const throughFile = process.env.SURFER_U3_MODEL_INDUCTION_FILE === '1';
      const lost = process.env.SURFER_U3_MODEL_INDUCTION_LOST === '1';
      const selection = process.env.SURFER_U3_MODEL_INDUCTION_CORPUS;
      const csvInitial = selection === 'building-csv-initial';
      const steelDirtiness = selection === 'steel-dirtiness';
      const hydraulicPump = selection === 'hydraulic-fs1';
      const mixedAskProbe = selection === 'building-csv-mixed-ask';
      const mixedLive = selection === 'building-csv-mixed-live';
      const mixedCase = process.env.SURFER_U3_MIXED_ASK_CASE;
      const mixedScore = mixedCase === 'out-of-grade' ? 84 : mixedCase === 'unobserved' ? 52 : 85;
      const mixedOutcome = mixedScore === 84 ? 'FALSE' : mixedScore === 52 ? 'UNKNOWN' : 'TRUE';
      const mixedQuestion = `ENERGY STAR score is ${mixedScore} points.\nUsing the three selected sources, give the NYC label issue date, the learned rule's Grade A assessment for this score, and the action in the saved J72 instruction at 38 °C. Cite the applicable sources.`;
      const csvInterval = selection === 'building-csv-interval';
      const csvFuture = csvInterval || selection === 'building-csv-future';
      const csvCorrected = csvFuture || mixedAskProbe || mixedLive || selection === 'building-csv-corrected';
      const csv = csvInitial || csvCorrected;
      const reject = csvInitial || process.env.SURFER_U3_MODEL_INDUCTION_REJECT === '1';
      const futureNhc = selection === 'nhc-discussion';
      const fullNhc = selection === 'nhc-full' || futureNhc;
      const nhc = fullNhc || selection === 'nhc-archive';
      const corpus = nhc ? {
        dir: 'tests/fixtures/surfer-nhc-advisory',
        prefix: fullNhc ? 'full-' : '',
        manifestDigest: futureNhc ? '5c122a7352eaaa5a0925e26ee2c7ce07ecb82f7e4cef545de999b55f617d28c0'
          : fullNhc ? '776e2ce163987569a83a05204ebda24d79b27f0c87d15ac6d920133604a48813'
            : 'a0a072a82b898a05b0edc0ad03a52f6d33e3c745c615a14e7957d1e66f9c89fd',
        field: 'maximumSustainedWind',
        unit: 'mph',
        lower: 70,
        upper: 75,
        model: 'surfer-nhc-archive',
        question: (value: number) => 'Maximum sustained wind is ' + value + ' mph.\nDoes the learned NHC archive rule classify this as a Hurricane advisory?',
        answer: (qualifies: boolean) => qualifies ? 'as a Hurricane advisory' : 'as a Tropical Storm advisory',
      } : hydraulicPump ? {
        dir: 'tests/fixtures/surfer-hydraulic-fs1', prefix: '',
        manifestDigest: '4340406b2e5e47d4c2b42c275e3f3a856b150e03193a99f287a6b90b013c0009',
        field: 'pumpWorkingFlowBand', lower: 37, upper: 38, unit: undefined,
        model: 'surfer-hydraulic-pump',
        question: (value: number) => 'Does this stable UCI 447 pump cycle indicate severe internal leakage?\npumpWorkingFlowBand='
          + value + '\nscenario=' + JSON.stringify(SURFER_HYDRAULIC_PUMP_SCENARIO),
        answer: (qualifies: boolean) => qualifies ? 'severe internal leakage' : 'no severe internal leakage',
      } : steelDirtiness ? {
        dir: 'tests/fixtures/surfer-steel-dirtiness', prefix: '',
        manifestDigest: 'c063747a5ada9b89f9e2042c7880ddb6c6f62034dd7f171b402f0c80157cd4ff',
        field: 'compactAreaBand', lower: 4, upper: 11, unit: undefined,
        model: 'surfer-steel-dirtiness',
        question: (value: number) => 'Classify this steel defect as K_Scatch.\ncompactAreaBand=' + value,
        answer: (qualifies: boolean) => qualifies ? 'K_Scatch' : 'Dirtiness',
      } : {
        dir: csv ? 'tests/fixtures/surfer-building-energy-original' : 'tests/fixtures/surfer-building-energy-native',
        prefix: csv ? '' : reject ? '' : 'qualified-',
        manifestDigest: csv ? '96855e4e5ff1654c101e06af7f7bf9de888149ab091e3f575ac9e477437931a5' : reject
          ? 'df371ace060931a103323e39208dfefaab4359df969e980cf48fec13c06a1e1f'
          : 'd6eb733b90f4f68f9c1cbe34675b555d4db2f1b8ad64b93acd777b0ad5b32c54',
        field: 'energyStarScore',
        unit: 'points',
        lower: 84,
        upper: 85,
        model: 'surfer-building-energy',
        question: (value: number) => 'ENERGY STAR score is ' + value + ' points.\nDoes this NYC building qualify for Grade A?',
        answer: (qualifies: boolean) => qualifies ? 'in the Grade A range' : 'outside the Grade A range',
      };
      expect(nhc && reject).toBe(false);
      const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
      const manifest = await readFile(corpus.dir + '/' + corpus.prefix + (futureNhc ? 'future-' : '') + 'manifest.json');
      expect(hash(manifest)).toBe(corpus.manifestDigest);
      const { hashes, cohorts, developmentRevision } = JSON.parse(manifest.toString('utf8')) as {
        hashes: Record<string, string>;
        cohorts?: Record<'development' | 'locked', { storm: string }[]>;
        developmentRevision?: { index: number };
      };
      const developmentStorms = nhc ? cohorts?.development.map(({ storm }) => storm).sort() : undefined;
      if (nhc) {
        const evaluationStorms = cohorts?.locked.map(({ storm }) => storm) ?? [];
        expect(developmentStorms).toHaveLength(32);
        expect(evaluationStorms).toHaveLength(16);
        expect(new Set([...developmentStorms!, ...evaluationStorms]).size).toBe(48);
        expect(Math.max(...developmentStorms!.map((id) => Number(id.slice(-4)))))
          .toBeLessThan(Math.min(...evaluationStorms.map((id) => Number(id.slice(-4)))));
      }
      const steelPartitions = steelDirtiness ? (JSON.parse(manifest.toString('utf8')) as {
        partitions: Record<string, { rows: number[]; sha256: string }>;
      }).partitions : undefined;
      if (steelPartitions) {
        expect(Object.values(steelPartitions).map(({ rows }) => rows.length)).toEqual([32, 16, 16, 16, 16]);
        expect(new Set(Object.values(steelPartitions).flatMap(({ rows }) => rows)).size).toBe(96);
      }
      const csvCohorts = csv ? JSON.parse(manifest.toString('utf8')).cohorts as Record<string, string[]> : undefined;
      const csvPrefix = csvInitial ? 'initial-' : 'corrected-';
      const intervalManifestFile = csvInterval ? await readFile(corpus.dir + '/interval-manifest.json') : undefined;
      const intervalManifest = intervalManifestFile ? JSON.parse(intervalManifestFile.toString('utf8')) as {
        developmentSha256: string; lockedBuildingIds: string[]; lockedSha256: string; futureSha256: string;
      } : undefined;
      if (intervalManifestFile && intervalManifest) {
        expect(hash(intervalManifestFile)).toBe('5e3f51baa954834cae2e51691eaa94e31241d482d77ef2049650ee840066e08e');
        expect(intervalManifest.developmentSha256).toBe(hashes['corrected-development']);
        expect(intervalManifest.lockedBuildingIds).toHaveLength(16);
        const previouslyUsed = new Set(Object.values(csvCohorts!).flat());
        expect(intervalManifest.lockedBuildingIds.every((bbl) => !previouslyUsed.has(bbl))).toBe(true);
      }
      if (csvCohorts) {
        const all = [...csvCohorts['initial-development']!, ...csvCohorts['initial-locked']!,
          ...csvCohorts['corrected-locked']!];
        expect(new Set(all).size).toBe(64);
        expect(csvCohorts['corrected-development']!.filter((bbl) => !all.includes(bbl))).toHaveLength(1);
      }
      const app = await setup(false, false, false, false, undefined, undefined, live || mixedLive);
      const { SURFER_APPROVED_INDUCTION_REVISION } = await import('../../adapters/surfer-structure-extraction/src/induction.js');
      const { SurferDeepSeekContextBound } = await import('../../adapters/ai-provider-deepseek/src/surfer-budget.js');
      const metadata = throughFile ? readSurferDeepSeekMetadata({
        object: 'list', data: [{ id: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash',
          context_window: 1048576, max_output_tokens: 4096,
          input_modalities: ['text'], output_modalities: ['text'] }],
      }, Date.now()) : undefined;
      const ceiling = metadata ? new SurferDeepSeekContextBound(metadata) : undefined;
      const profile = { ...app.profile, mode: 'LIVE' as const, promptRevision: SURFER_APPROVED_INDUCTION_REVISION,
        ...(ceiling ? { inputBoundRevision: ceiling.revision } : {}),
        maximum: { calls: 1, inputTokens: metadata?.contextWindow ?? 24_000,
          outputTokens: metadata ? 4096 : 1200, moneyMicros: metadata ? 1_100_000 : 60_000, elapsedMs: 45_000 } };
      const accountConfig = decodeSurferAccountAuthorityConfigV2({
        ...app.config, profile,
        rootPolicy: { ...app.config.rootPolicy, mode: profile.mode },
      });
      await admin.query(
        'INSERT INTO provider_account.roots(root_id,store_id,policy,policy_digest,enabled) VALUES($1,$2,$3::jsonb,$4,true)',
        [accountConfig.rootPolicy.rootId, storeId, JSON.stringify(accountConfig.rootPolicy), surferDigest(accountConfig.rootPolicy)],
      );
      await admin.query(
        "INSERT INTO provider_account.registrations(registration_id,root_id,profile,profile_digest,identity_digest,project_ids,access_scopes,runtime_role,expires_at,enabled) VALUES($1,$2,$3::jsonb,$4,$5,$6,ARRAY['owner'],'shotgun_runtime',clock_timestamp()+interval '1 hour',true)",
        [accountConfig.registrationId, accountConfig.rootPolicy.rootId, JSON.stringify(profile),
          surferDigest(profile), surferDigest(profile.identity), [app.actual.projectId]],
      );
      const priorTransport = globalThis.fetch;
      const dispatches: { status: number | null, promptHash: string }[] = [];
      let steelCandidate: unknown;
      let mixedAllowed: Map<string, string> | undefined;
      const mixedTransport: { status: number | null; allowedSources: number; recalledItems: number; learnedRules: number }[] = [];
      vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        const body = JSON.parse(String(init?.body ?? '{}'));
        const proposal = body.messages?.map((message: { content: string }) => {
          try { return JSON.parse(message.content); } catch { return null; }
        }).find((item: { contract?: string } | null) => item?.contract === 'surfer.induction-development.v1');
        if (!proposal) {
          const ask = body.messages?.map((message: { content: string }) => {
            try { return JSON.parse(message.content); } catch { return null; }
          }).find((item: { task?: string } | null) => item?.task === 'shotgun-ask-answer-v1');
          if (!mixedLive || ask?.question !== mixedQuestion) return priorTransport(input, init);
          expect(url).toBe('https://api.deepseek.com/chat/completions');
          expect(mixedTransport).toHaveLength(0);
          expect(body.model).toBe('deepseek-flash');
          expect(mixedAllowed?.size).toBe(3);
          expect(ask.context).toHaveLength(3);
          for (const item of ask.context) {
            expect(item.kind).toBe('EVIDENCE');
            expect(item.exactQuote).toBe(mixedAllowed!.get(item.sourceId));
          }
          const projectedItems = ask.interpretationMemory?.items ?? [];
          const projectedRules = ask.interpretationMemory?.learnedRules ?? [];
          expect(projectedItems).toHaveLength(1);
          expect(projectedRules).toHaveLength(1);
          expect(projectedRules[0].outcome).toBe(mixedOutcome);
          expect(projectedRules[0].conclusion).toContain('Grade A range');
          expect(Buffer.byteLength(String(init?.body), 'utf8')).toBeLessThan(24_576);
          const attempt = { status: null as number | null, allowedSources: 3, recalledItems: 1, learnedRules: 1 };
          mixedTransport.push(attempt);
          const response = await network(input, { ...init, redirect: 'error',
            body: JSON.stringify({ ...body, max_tokens: Math.min(body.max_tokens ?? 512, 512) }) });
          attempt.status = response.status;
          return response;
        }
        expect(url).toBe('https://api.deepseek.com/chat/completions');
        expect(dispatches).toHaveLength(0);
        expect(body.model).toBe('deepseek-flash');
        expect(body.max_tokens).toBe(profile.maximum.outputTokens);
        expect(proposal.cases).toHaveLength(32);
        expect(proposal.cases.every(({ caseId }: { caseId: string }) => caseId.includes(':development:'))).toBe(true);
        if (nhc) {
          expect(proposal.cases.every(({ features }: { features: Record<string, { unit: string }> }) =>
            Object.keys(features).length === 1 && features[corpus.field]?.unit === corpus.unit)).toBe(true);
          expect(proposal.cases.map(({ caseId }: { caseId: string }) => caseId.split(':').at(-1)).sort())
            .toEqual(developmentStorms);
        }
        if (hydraulicPump) {
          expect(proposal.cases.every(({ features }: { features: Record<string, unknown> }) =>
            Object.keys(features).sort().join(',') === corpus.field + ',scenario')).toBe(true);
        }
        if (csvCohorts) {
          expect(proposal.cases.map(({ caseId }: { caseId: string }) => caseId.split(':').at(-1)).sort())
            .toEqual(csvCohorts[csvPrefix + 'development']!.map((bbl) => 'energy-' + bbl));
        }
        expect(Object.keys(proposal).sort()).toEqual(['cases','contentRole','contract','datasetId']);
        expect(JSON.stringify(proposal)).not.toContain(':locked:');
        const dispatch = { status: null as number | null, promptHash: hash(Buffer.from(JSON.stringify(proposal))) };
        dispatches.push(dispatch);
        if (live) {
          const response = await network(input, { ...init, redirect: 'error' });
          dispatch.status = response.status;
          if (steelDirtiness && response.ok) {
            const content = (await response.clone().json()).choices?.[0]?.message?.content;
            try { steelCandidate = JSON.parse(content); } catch { steelCandidate = content; }
          }
          if (lost) {
            await response.body?.cancel();
            throw new Error('Approval test dropped the provider response at the transport boundary.');
          }
          return response;
        }
        dispatch.status = 200;
        return Response.json({ model: 'deepseek-flash', id: 'fixture-induction', choices: [{ message: { content: JSON.stringify({
          description: 'Threshold consistent with the supplied observations.',
          assumptions: ['Limited to the supplied observations.'],
          expression: { op: hydraulicPump ? 'lt' : 'gte', left: { op: 'field', name: corpus.field },
            right: { op: 'literal', unit: corpus.unit, value: corpus.upper } },
        }) } }], usage: { prompt_tokens: 20, completion_tokens: 10, total_tokens: 30 } });
      });

      const upload = async (
        name: 'development' | 'locked' | 'prior-development',
        revisionOf?: string,
        overlapHydraulicGroup = false,
      ) => {
        const stem = futureNhc && name === 'locked' ? 'future-locked'
          : name === 'prior-development' ? 'development' : name;
        const intervalLocked = csvInterval && name === 'locked';
        const file = intervalLocked ? 'interval-locked'
          : csv ? (name === 'prior-development' ? 'initial-development' : csvPrefix + name)
          : corpus.prefix + stem;
        const extension = csv ? '.csv' : '.txt';
        let bytes = await readFile(corpus.dir + '/' + file + extension);
        if (futureNhc && name === 'development') {
          expect(hash(bytes)).toBe(hashes['prior-development']);
          const replacement = await readFile(corpus.dir + '/full-correction-advisory.txt');
          expect(hash(replacement)).toBe(hashes.replacement);
          const records = bytes.toString('utf8').split(/\n\n(?=ZCZC )/u);
          expect(records).toHaveLength(32);
          records[developmentRevision!.index] = replacement.toString('utf8');
          bytes = Buffer.from(records.join('\n\n'));
        }
        expect(hash(bytes)).toBe(steelPartitions ? steelPartitions[name]!.sha256
          : intervalLocked ? intervalManifest!.lockedSha256 : hashes[csv ? file : name]);
        if (overlapHydraulicGroup) {
          const groups = (JSON.parse(manifest.toString('utf8')) as {
            groups: { development: [number, number][] };
          }).groups;
          const records = bytes.toString('utf8').split('\n');
          const first = records[1]!.split('\t');
          first[1] = String(groups.development.at(-1)![1]);
          records[1] = first.join('\t');
          bytes = Buffer.from(records.join('\n'));
        }
        const submission = await app.submit({ fileName: file + extension, mediaType: csv ? 'text/csv' : 'text/plain', bytes,
          requestedClassification: 'public', requestedSourceId: revisionOf });
        const id = submission.submission.submissionId;
        await expect.poll(async () => (await pool.query(
          'SELECT state FROM source_product.intake_submissions WHERE submission_id=$1', [id],
        )).rows[0]?.state, { timeout: 30_000 }).toBe('SUCCEEDED');
        const source = (await pool.query(
          'SELECT produced_source_id AS "sourceId", produced_source_version_id AS "sourceVersionId" FROM source_product.intake_submission_items WHERE submission_id=$1',
          [id],
        )).rows[0];
        await expect.poll(async () => (await pool.query(
          'SELECT state FROM source_product.source_stage3_progress WHERE source_version_id=$1', [source.sourceVersionId],
        )).rows[0]?.state, { timeout: 30_000 }).toBe('STAGE3_COMPLETED');
        return { ...source, submissionId: id } as { sourceId: string, sourceVersionId: string, submissionId: string };
      };
      await app.start('default', true);
      const initialTraining = futureNhc || csvCorrected ? await upload('prior-development') : undefined;
      const training = await upload('development', initialTraining?.sourceId);
      if (initialTraining) {
        expect(training.sourceId).toEqual(initialTraining.sourceId);
        expect(training.sourceVersionId).not.toEqual(initialTraining.sourceVersionId);
      }
      const evaluation = await upload('locked');
      const overlappingHydraulicEvaluation = hydraulicPump
        ? await upload('locked', undefined, true)
        : undefined;
      const mixedInputs = mixedLive ? await (async () => {
        const text = app.f.item.text;
        const reading = await app.actual.source(text, { sensitivity: 'public' });
        const schedule = await app.actual.source(
          'New York City issues building energy efficiency rating labels annually on October 1.',
          { sensitivity: 'public' },
        );
        const project = app.actual.request;
        const database = new PostgresSurferSourceSession(pool);
        const materials = await database.withSnapshotV2(project, (session) =>
          Promise.all([schedule, reading, training].map(async ({ sourceId, sourceVersionId }) => {
            const { material } = await session.readMaterialV2(sourceId);
            const root = material.evidence.find(({ evidenceId }) => evidenceId === material.rootEvidenceId)!;
            expect(material.scope.sensitivity).toBe('public');
            return { sourceId, sourceVersionId, evidenceId: root.evidenceId, exactQuote: root.quote.exact };
          })));
        mixedAllowed = new Map(materials.map(({ sourceId, exactQuote }) => [sourceId, exactQuote]));
        const sourceSelections = materials.map(({ sourceId, sourceVersionId, evidenceId }) =>
          ({ sourceId, sourceVersionId, evidenceIds: [evidenceId] }));
        const selections = [{ sourceId: reading.sourceId, evidenceId: materials[1]!.evidenceId,
          start: 0, end: unicodeLength(text), targetUnit: null }];
        const sessions = createSurferApplicationRuntime(pool).sessions;
        const view = await sessions.withSession(project, (session) =>
          session.source.observe(project, { schemaVersion: '1.0.0', selections }));
        const packet = app.f.codec.decode(app.f.response, view, 'AUTHORED_CONTRACT', app.f.p.profile);
        expect(packet).toBeDefined();
        const saved = await new SurferDirectiveMemoryService(sessions, new SurferDirectiveScenarioEvaluatorV2()).remember(project, {
          schemaVersion: '1.0.0', contract: 'surfer.directive-memory.v1', memoryId: 'mixed-ask-j72',
          operationId: 'mixed-ask-directive:' + randomUUID(), expectedRevision: null,
          expectedActiveSnapshotId: null, basis: view.basis, selections, packet,
        });
        return { sourceSelections, snapshotId: saved.snapshotId };
      })() : undefined;
      const expectedActiveSnapshotId = mixedInputs?.snapshotId ?? null;
      const phases = new Map<string, Record<string, number[]>>();
      const timed = async <T>(run: string, phase: string, apply: () => Promise<T>) => {
        const start = performance.now();
        try {
          return await apply();
        } finally {
          const timings = phases.get(run) ?? {};
          (timings[phase] ??= []).push(Math.round(performance.now() - start));
          phases.set(run, timings);
        }
      };
      const restorers: { mockRestore(): void }[] = [];
      if (mixedAskProbe) {
        const repository = PostgresAskAnswerExecutionRepository.prototype;
        const privateProjection = repository as unknown as {
          resolveContext(scope: unknown, snapshot: AskAnswerRunSnapshot, executor?: unknown): Promise<unknown>;
        };
        const { resolveContext } = privateProjection;
        const { complete } = repository;
        const memory = PostgresSurferAskMemory.prototype;
        const { prepare, validate, assertPublication } = memory;
        const privateMemory = memory as unknown as {
          assertPins(client: PoolClient, actor: { ask: { answerRunId: string } }, ...rest: unknown[]): Promise<void>;
        };
        const { assertPins } = privateMemory;
        restorers.push(
          vi.spyOn(privateProjection, 'resolveContext').mockImplementation(function (this: typeof privateProjection, scope, snapshot, executor) {
            return timed(snapshot.answerRunId, 'sourceProjection', () => resolveContext.call(this, scope, snapshot, executor));
          }),
          vi.spyOn(memory, 'prepare').mockImplementation(function (this: PostgresSurferAskMemory, scope, claim, options) {
            return timed(claim.context.snapshot.answerRunId, 'memoryPrepare', () => prepare.call(this, scope, claim, options));
          }),
          vi.spyOn(memory, 'validate').mockImplementation(function (this: PostgresSurferAskMemory, scope, claim, context) {
            return timed(claim.context.snapshot.answerRunId, 'memoryValidate', () => validate.call(this, scope, claim, context));
          }),
          vi.spyOn(memory, 'assertPublication').mockImplementation(function (this: PostgresSurferAskMemory, client, input) {
            return timed(input.answerRunId, 'memoryPublishGuard', () => assertPublication.call(this, client, input));
          }),
          vi.spyOn(privateMemory, 'assertPins').mockImplementation(function (this: typeof privateMemory, client, actor, ...rest) {
            return timed(actor.ask.answerRunId, 'memoryPinChecks', () => assertPins.call(this, client, actor, ...rest));
          }),
          vi.spyOn(repository, 'complete').mockImplementation(function (this: PostgresAskAnswerExecutionRepository, input) {
            return timed(input.answerRunId, 'answerWrite', () => complete.call(this, input));
          }),
        );
      }
      const mixedAsk = mixedAskProbe ? await (async () => {
        const reference = await app.actual.source('Inspection docket ATLAS-047 identifies the facility as the Elm Workshop.');
        const database = new PostgresSurferSourceSession(pool);
        const selected = await database.withSnapshotV2(app.actual.request, async (session) =>
          Promise.all([reference, training].map(async ({ sourceId, sourceVersionId }) => {
            const { material } = await session.readMaterialV2(sourceId);
            return { sourceId, sourceVersionId, evidenceIds: [material.rootEvidenceId] };
          })));
        app.control.askCitationCount = 2;
        const submit = async (expectedRule: boolean, authorized = true) => {
          const start = performance.now();
          const prior = app.control.askPrompts.length;
          const submitted = await app.post('/product-api/frontend/ask/questions', {
            schemaVersion: '1.0.0', mode: 'SOURCE_EXPLORATION',
            question: 'ENERGY STAR score is 85 points.\nName the facility identified by inspection docket ATLAS-047 and determine its Grade A status.',
            sourceSelections: selected, clientRequestId: randomUUID(), idempotencyKey: randomUUID(),
          }, authorized);
          if (!authorized) {
            expect([401, 403]).toContain(submitted.code);
            expect(app.control.askPrompts).toHaveLength(prior);
            return { blocked: true as const, httpStatus: submitted.code };
          }
          expect(submitted.code).toBe(200);
          const id = submitted.body.submission.answerRun.answerRunId;
          const read = async () => (await (await network(app.httpBase() +
            '/product-api/frontend/ask/answer-runs/' + id, {
              headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken },
            })).json()).answerRun as AskAnswerRunSnapshot;
          await expect.poll(async () => ['SUCCEEDED', 'FAILED'].includes((await read()).state),
            { timeout: 22_000 }).toBe(true);
          const answer = await read();
          const elapsedMs = Math.round(performance.now() - start);
          expect(answer.state, JSON.stringify(answer.failure)).toBe('SUCCEEDED');
          const citations = answer.statements.flatMap((row) => row.citations);
          for (const source of selected) {
            expect(citations).toContainEqual(expect.objectContaining({
              sourceId: source.sourceId, sourceVersionId: source.sourceVersionId, evidenceId: source.evidenceIds[0],
            }));
          }
          const { context } = (await pool.query('SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1', [id])).rows[0];
          expect(context?.packet?.rules ?? []).toEqual(expectedRule
            ? [expect.objectContaining({ outcome: 'TRUE', citations: expect.arrayContaining([
              expect.objectContaining({ sourceId: training.sourceId }),
            ]) })]
            : []);
          const attempts = await pool.query(
            `SELECT count(*)::int AS count,
                extract(epoch from min(a.started_at) - min(r.created_at)) * 1000 AS "enqueueToClaimMs"
              FROM frontend_ask.answer_run_attempts a JOIN frontend_ask.answer_runs r USING(answer_run_id)
              WHERE answer_run_id=$1`, [id],
          );
          expect(attempts.rows[0].count).toBe(1);
          expect(answer.statements[0]?.text).toContain('Elm Workshop');
          if (expectedRule) expect(answer.statements[0]?.text).toContain('in the Grade A range');
          return { blocked: false as const, elapsedMs, citations: new Set(citations.map((row) => row.evidenceId)).size,
            attempts: attempts.rows[0].count, storedRule: expectedRule,
            enqueueToClaimMs: Number(attempts.rows[0].enqueueToClaimMs), phases: phases.get(id) ?? {} };
        };
        const measure = async (rule: boolean) => {
          app.control.askAnswer = rule
            ? 'Docket ATLAS-047 names the Elm Workshop. The score is in the Grade A range.'
            : 'Docket ATLAS-047 names the Elm Workshop.';
          await submit(rule); // Warm the same entry point with identical inputs.
          const timings = [];
          for (let batch = 0; batch < 3; batch++) {
            timings.push(...await Promise.all(Array.from({ length: 4 }, () => submit(rule))));
          }
          return timings;
        };
        const rawOnly = await measure(false);
        const anonymous = await submit(false, false);
        return { rawOnly, anonymous, measure };
      })() : undefined;
      await app.stop();
      const runId = randomUUID();
      const policy = { ...app.execution.policy, budgetId: 'inspection-native-' + runId,
        generation: 'inspection-native-' + runId, deadlineAtMs: Date.now() + 420_000, limits: profile.maximum, backgroundLimits: { calls: 0, inputTokens: 0, outputTokens: 0, moneyMicros: 0, elapsedMs: 0 }, unitMaxMs: 45_000 };
      const runtime = createSurferApplicationRuntime(pool);
      const local = { propose: async () => { throw new Error('Unexpected symbolic proposal in the model path.'); } };
      const inspection = {
        resolveActor: async () => app.actual.request,
        intervalMs: 1000,
        account: { ...app.execution, accountConfig, runId, policy,
          inputBound: { revision: profile.inputBoundRevision,
            upperBound: (request: unknown) => Buffer.byteLength(JSON.stringify(request)) + 512 },
        },
        registration: {
          context: { spaceId: app.actual.projectId, accessScope: ['owner'], clearance: 'private' as const },
          runId, expectedActiveSnapshotId, requireGuardedEvaluation: true as const,
          resolveApprovedSources: async () => ({ developmentSourceIds: [training.sourceId], evaluationSourceIds: [evaluation.sourceId] }),
          experiments: new PostgresSurferExperimentStore(pool, app.actual.projectId),
          ledger: { read: async () => { throw new Error('Unexpected local ledger read in the model path.'); } },
          proposer: local,
        },
      };
      if (overlappingHydraulicEvaluation) {
        const probe = runtime.createInspectionActivation({
          ...inspection.registration,
          resolveApprovedSources: async () => ({
            developmentSourceIds: [training.sourceId],
            evaluationSourceIds: [overlappingHydraulicEvaluation.sourceId],
          }),
        });
        await expect(probe.cycle(app.actual.request)).resolves.toEqual({ status: 'BLOCKED' });
        expect(dispatches).toHaveLength(0);
      }
      const read = () => new SurferExecutionLedger(new PostgresSurferExecutionStore(pool), policy).read(
        surferDigest(['semantic:' + runId + ':model-induction', 1]), app.actual.projectId,
      );
      const publish = () => runtime.sessions.withReadSession(app.actual.request,
        (session) => session.findCommit('model-activation:' + runId + ':publish'));
      const evaluations = async () => (await pool.query(
        'SELECT receipt FROM frontend_ask.surfer_inspection_experiments WHERE project_id=$1 AND state=$2',
        [app.actual.projectId, 'SUCCEEDED'],
      )).rows.map(({ receipt }) => receipt as SurferExperimentReceipt);
      const file = metadata ? path.resolve(root, 'native-inspection-' + runId + '.json') : undefined;
      if (file) await writeFile(file, JSON.stringify({
        schemaVersion: '1.0.0', projectId: app.actual.projectId, principalId,
        expiresAtMs: policy.deadlineAtMs, expectedActiveSnapshotId, runId,
        developmentSourceIds: [training.sourceId], evaluationSourceIds: [evaluation.sourceId],
        provider: { accountConfig, metadata, policy },
        ...(csvInterval ? { certifyIntegerBrackets: true } : {}),
      }));
      const openApprovedInspection = async () => {
        if (!file) {
          await app.start('default', true, undefined, undefined, undefined, inspection);
          return;
        }
        await app.start('default', true, undefined, undefined, undefined, undefined, file, app.execution.authorityDatabaseUrl);
        const authorized = await network(app.httpBase() + '/product-api/frontend/sources/submissions/' + evaluation.submissionId, {
          headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken },
        });
        expect(authorized.status).toBe(200);
      };
      await openApprovedInspection();
      try {
        await expect.poll(async () => ['SETTLED','FAILED_KNOWN','OUTCOME_UNKNOWN'].includes((await read().catch(() => undefined))?.state ?? ''),
          { timeout: 58_000 }).toBe(true);
        const record = await read();
        if (record.outcome === 'SUCCEEDED') {
          const independent = expect.poll(async () => (await evaluations()).length, { timeout: 9_000 }).toBe(1);
          if (live) await independent.catch(() => {});
          else await independent;
          const [receipt] = await evaluations();
          if (receipt?.correct === 16 && receipt.unknown === 0) {
            await expect.poll(publish, { timeout: 15_000 }).not.toBeNull();
          }
        }
        const completedReceipt = (await evaluations())[0] ?? null;
        const published = Boolean(await publish());
        if (fullNhc) {
          await writeFile(output + '.registration.json', JSON.stringify({
            inputDigest: hash(manifest), live, dispatches, published,
            scores: completedReceipt && { correct: completedReceipt.correct, unknown: completedReceipt.unknown, total: completedReceipt.total },
          }, null, 2) + '\n', { flag: 'wx' });
        }
        const askLocal = async (pin: { sourceId: string, sourceVersionId: string }, value: number, expected: 'TRUE' | 'FALSE' | 'UNKNOWN' | null | undefined, question = corpus.question(value)) => {
          const sessions = new PostgresSurferSourceSession(pool);
          const { material } = await sessions.withSnapshotV2(app.actual.request, (session) => session.readMaterialV2(pin.sourceId));
          const id = material.rootEvidenceId;
          const reply = await app.post('/product-api/frontend/ask/questions', {
            schemaVersion: '1.0.0', clientRequestId: randomUUID(), idempotencyKey: randomUUID(),
            mode: 'SOURCE_EXPLORATION',
            question,
            sourceSelections: [{ sourceId: pin.sourceId, sourceVersionId: pin.sourceVersionId, evidenceIds: [id] }],
          });
          expect(reply.code).toBe(200);
          const run = reply.body.submission.answerRun.answerRunId;
          const snapshot = async () => (await (await network(app.httpBase() + '/product-api/frontend/ask/answer-runs/' + run, {
            headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken },
          })).json()).answerRun as AskAnswerRunSnapshot;
          await expect.poll(async () => ['SUCCEEDED', 'FAILED'].includes((await snapshot()).state),
            { timeout: 24_000 }).toBe(true);
          const answer = await snapshot();
          expect(answer.state, JSON.stringify(answer.failure)).toBe('SUCCEEDED');
          const citations = answer.statements.flatMap((statement) => statement.citations);
          let ruleOutcome: 'TRUE' | 'FALSE' | 'UNKNOWN' | null = null;
          if (answer.provider?.model === corpus.model) {
            expect(citations).toContainEqual(
              expect.objectContaining({ sourceId: pin.sourceId, sourceVersionId: pin.sourceVersionId, evidenceId: id }),
            );
            const text = answer.statements[0]?.text;
            if (text?.includes(corpus.answer(true))) ruleOutcome = 'TRUE';
            if (text?.includes(corpus.answer(false))) ruleOutcome = 'FALSE';
            expect(ruleOutcome).not.toBeNull();
          } else if (hydraulicPump) {
            const { context } = (await pool.query(
              'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1', [run],
            )).rows[0] ?? {};
            ruleOutcome = context?.packet?.rules?.find(({ domain }: { domain: string }) =>
              domain === SURFER_HYDRAULIC_PUMP_DOMAIN)?.outcome ?? null;
            if (ruleOutcome === 'TRUE' || ruleOutcome === 'FALSE')
              expect(citations).toContainEqual(expect.objectContaining({
                sourceId: pin.sourceId, sourceVersionId: pin.sourceVersionId, evidenceId: id,
              }));
          }
          if (expected !== undefined) expect(ruleOutcome).toBe(expected);
          return { ...(nhc ? { windMph: value } : hydraulicPump ? { pumpWorkingFlowBand: value } : { score: value }), expected,
            localModel: answer.provider?.model, citations: citations.length, ruleOutcome };
        };
        const reuse = [];
        const laterAnswers = [];
        let reviewResult: string | undefined;
        let liveCombination: unknown;
        let mixedResults: Awaited<ReturnType<NonNullable<typeof mixedAsk>['measure']>> | undefined;
        if (lost) {
          expect(record.state).toBe('OUTCOME_UNKNOWN');
          expect(completedReceipt).toBeNull();
          await app.stop();
          await openApprovedInspection();
          await new Promise((resolve) => setTimeout(resolve, 2500));
          expect((await read()).state).toBe('OUTCOME_UNKNOWN');
          expect(await evaluations()).toEqual([]);
          expect(await publish()).toBeNull();
        }
        if (published && !steelDirtiness) {
          await app.stop();
          await openApprovedInspection();
          reuse.push(await askLocal(training, corpus.lower, hydraulicPump ? 'TRUE' : 'FALSE'),
            await askLocal(training, corpus.upper, hydraulicPump ? 'FALSE' : 'TRUE'));
          if (hydraulicPump) {
            const question = corpus.question(corpus.lower);
            reuse.push(
              await askLocal(training, corpus.lower, 'UNKNOWN', question.replace(SURFER_HYDRAULIC_PUMP_SCENARIO, 'other-rig')),
              await askLocal(training, corpus.lower, 'UNKNOWN', question.split('\nscenario=')[0]!),
            );
          }
          if (mixedAsk) mixedResults = await mixedAsk.measure(true);
          if (mixedInputs) {
            const execution = await app.post('/product-api/frontend/ask/questions', {
              schemaVersion: '1.0.0', mode: 'SOURCE_EXPLORATION', question: mixedQuestion,
              sourceSelections: mixedInputs.sourceSelections, clientRequestId: randomUUID(), idempotencyKey: randomUUID(),
            });
            expect(execution.code).toBe(200);
            const id = execution.body.submission.answerRun.answerRunId;
            const read = async () => (await (await network(app.httpBase() + '/product-api/frontend/ask/answer-runs/' + id, {
              headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken },
            })).json()).answerRun as AskAnswerRunSnapshot;
            await expect.poll(async () => ['SUCCEEDED', 'FAILED'].includes((await read()).state), { timeout: 45_000 }).toBe(true);
            const answer = await read();
            const { context } = (await pool.query('SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1', [id])).rows[0];
            const citations = new Set(answer.statements.flatMap((row) => row.citations).map((c) => c.evidenceId));
            const answerText = answer.statements.map(({ text }) => text).join('\n');
            liveCombination = { state: answer.state, score: mixedScore, expectedRuleOutcome: mixedOutcome,
              answer: answerText, failure: answer.failure, provider: answer.provider,
              citations: mixedInputs.sourceSelections.map(({ evidenceIds }) => citations.has(evidenceIds[0]!)),
              rules: context?.packet?.rules?.map(({ outcome }: { outcome: string }) => outcome) ?? [],
              recalled: context?.packet?.items?.length ?? 0, transport: mixedTransport };
            await writeFile(output + '.combination.json', JSON.stringify(liveCombination, null, 2) + '\n', { flag: 'wx' });
            expect(answer.state, JSON.stringify(answer.failure)).toBe('SUCCEEDED');
            expect(mixedTransport.map(({ status }) => status)).toEqual([200]);
            expect(citations.size).toBe(3);
            expect(mixedInputs.sourceSelections.every(({ evidenceIds }) => citations.has(evidenceIds[0]!))).toBe(true);
            expect(answerText).toMatch(/October\s+1|10월\s*1일/iu);
            expect(answerText).toMatch(/Grade\s*A|grade[^.!?]{0,90}\bis\s+A\b|A\s*등급/iu);
            expect(answerText).toMatch(/(?:learned|validated)[^.!?]{0,40}rule/iu);
            if (mixedOutcome === 'FALSE')
              expect(answerText).toMatch(/\bFALSE\b|(?:outside|does not qualify|not in|fails to meet)[^.!?]{0,80}Grade A/iu);
            else if (mixedOutcome === 'UNKNOWN')
              expect(answerText).toMatch(/\bUNKNOWN\b|insufficient|cannot determine|outside (?:the )?(?:learned|observed|verified)/iu);
            else
              expect(answerText).toMatch(/(?:learned|validated)[^.!?]{0,40}rule[^.!?]{0,160}Grade A|Grade A[^.!?]{0,160}(?:learned|validated)[^.!?]{0,40}rule/iu);
            expect(answerText).toMatch(/(?:saved|recalled)[^.!?]{0,30}(?:interpretation|instruction)|interpretation memory/iu);
            expect(answerText).toMatch(/J72/iu);
            expect(answerText).toMatch(/(?:stop|halt|cease|suspend)[^.!?]{0,35}(?:discharg|emission)|배출.*중단/iu);
          }
          if (csvFuture) for (const [fileName, digest] of [
            ['later-ordinary-ask.json', 'dd7c3e4a19bd7cc7861a91d4f9c1f950c27c513cb71c5390dcab5541d5dcf74a'],
            ...(intervalManifest ? [['interval-later-ordinary-ask.json', intervalManifest.futureSha256]] : []),
          ]) {
            const future = await readFile(corpus.dir + '/' + fileName);
            expect(hash(future)).toBe(digest);
            const { rows, reportingYear } = JSON.parse(future.toString('utf8')) as {
              rows: { bbl: string; page: number; score: number; grade: string }[];
              reportingYear: number;
            };
            const excluded = new Set([
              ...Object.values(csvCohorts!).flat(),
              ...(intervalManifest?.lockedBuildingIds ?? []),
              ...laterAnswers.map(({ bbl }) => bbl),
            ]);
            expect(rows).toHaveLength(16);
            expect(new Set(rows.map(({ bbl }) => bbl))).toHaveProperty('size', 16);
            expect(rows.every(({ bbl }) => !excluded.has(bbl))).toBe(true);
            for (const { bbl, page, score, grade } of rows) {
              const expected = grade === 'A' ? 'TRUE' : 'FALSE';
              const answer = await askLocal(training, score, undefined);
              laterAnswers.push({
                bbl, page, score, grade, reportingYear, matched: answer.ruleOutcome === expected,
                ruleOutcome: answer.ruleOutcome,
                ruleCitations: answer.ruleOutcome === null ? 0 : answer.citations,
              });
            }
          }
          if (nhc) {
            reuse.push(await askLocal(training, corpus.upper, null, corpus.question(corpus.upper).replace('Maximum sustained wind', 'Wind gust')));
            reuse.push(await askLocal(training, corpus.upper, null, corpus.question(corpus.upper).replace('mph.', 'km/h.')));
          }
          if (csvInterval) {
            expect(completedReceipt?.validatorRevision).toBe(SURFER_BRACKETED_RULE_VALIDATOR);
            expect(new Set(completedReceipt?.caseResults.flatMap(({ verifiedBracket }) =>
              verifiedBracket ? [JSON.stringify(verifiedBracket)] : [])).size).toBe(6);
            expect(laterAnswers).toHaveLength(32);
            expect(laterAnswers.filter(({ matched }) => matched)).toHaveLength(30);
            expect(laterAnswers.filter(({ matched }) => !matched)
              .every(({ score, ruleOutcome }) => score === 52 && ruleOutcome === null)).toBe(true);
          }
          if (csvInterval && !live) {
            const snapshotId = (await publish())!.subjectId;
            const artifact = await runtime.sessions.withReadSession(app.actual.request, async (session) => {
              const snapshot = await session.read(snapshotId);
              if (snapshot.status !== 'CURRENT') throw new Error('Expected qualified interval snapshot.');
              return snapshot.result.snapshot.entries[0]!;
            });
            const text = JSON.stringify({
              schemaVersion: '1.0.0', contract: 'surfer.rule-observation.v1',
              datasetId: 'inspection-upload:' + runId, domain: 'nyc.dob.building-energy-score.v1',
              eventId: 'declared-87-grade-change', eventGroup: 'declared-separate-building',
              features: { energyStarScore: { value: 87, unit: 'points' } }, observedOutcome: false,
            });
            const counterexample = await app.actual.source(text);
            const observationSource = new PostgresSurferSourceSession(pool);
            const { material } = await observationSource.withSnapshotV2(app.actual.request,
              (session) => session.readMaterialV2(counterexample.sourceId));
            const selections = [{ sourceId: counterexample.sourceId, evidenceId: material.rootEvidenceId,
              start: 0, end: unicodeLength(text), targetUnit: null }];
            const { basis } = await runtime.sessions.withSession(app.actual.request, (session) =>
              session.source.observe(app.actual.request, { schemaVersion: '1.0.0', selections }));
            const review = await new SurferScopedRuleReviewService(
              runtime.sessions,
            ).review(app.actual.request, {
              schemaVersion: '1.0.0', contract: 'surfer.rule-review.v1', operationId: 'review:' + randomUUID(),
              expectedArtifact: artifact, expectedActiveSnapshotId: snapshotId, action: 'ASSESS', basis, selections,
            });
            if (!('diagnosis' in review) || !review.diagnosis) throw new Error('Expected a new counterexample diagnosis.');
            reviewResult = review.diagnosis.classification;
            expect(review.diagnosis).toMatchObject({
              classification: 'EMPIRICAL_PREDICTION_MISS', nextState: 'QUARANTINED', guardedPrediction: 'TRUE',
            });
            reuse.push(await askLocal(training, 87, null));
          }
          const replaced = csvInterval ? evaluation : training;
          const replacement = await app.submit({ fileName: 'changed.txt', mediaType: 'text/plain',
            bytes: new TextEncoder().encode('This source has been replaced.'), requestedClassification: 'public', requestedSourceId: replaced.sourceId });
          await expect.poll(async () => (await pool.query(
            'SELECT state FROM source_product.intake_submissions WHERE submission_id=$1', [replacement.submission.submissionId],
          )).rows[0]?.state, { timeout: 25_000 }).toBe('SUCCEEDED');
          const changed = (await pool.query(
            'SELECT produced_source_id AS "sourceId", produced_source_version_id AS "sourceVersionId" FROM source_product.intake_submission_items WHERE submission_id=$1',
            [replacement.submission.submissionId],
          )).rows[0] as { sourceId: string, sourceVersionId: string };
          expect(changed.sourceId).toBe(replaced.sourceId);
          expect(changed.sourceVersionId).not.toBe(replaced.sourceVersionId);
          await expect.poll(async () => (await pool.query(
            'SELECT state FROM source_product.source_stage3_progress WHERE source_version_id=$1', [changed.sourceVersionId],
          )).rows[0]?.state, { timeout: 30_000 }).toBe('STAGE3_COMPLETED');
          reuse.push(await askLocal(csvInterval ? training : changed, corpus.upper, null));
        }
        await writeFile(output, JSON.stringify({ inputDigest: hash(manifest), live, lost, reject, throughFile, dispatches,
          ...(fullNhc ? { fullOriginal: true, revisedBeforeLearning: Boolean(initialTraining) } : {}),
          ...(csv ? { mediaType: 'text/csv', revisedBeforeLearning: Boolean(initialTraining) } : {}),
          outcome: record.outcome, state: record.state, observedUsage: record.usage,
          scores: completedReceipt && { correct: completedReceipt.correct, unknown: completedReceipt.unknown, total: completedReceipt.total },
          published, repeatedSpread: reuse, ...(csvFuture ? { laterAnswers } : {}),
          ...(hydraulicPump ? { lockedCases: completedReceipt?.caseResults ?? [], overlappingGroupBlocked: true } : {}),
          ...(steelDirtiness ? { steelCandidate, lockedCases: completedReceipt?.caseResults ?? [] } : {}),
          ...(mixedLive ? { liveCombination } : {}),
          ...(mixedAsk ? { mixedAsk: { rawOnly: mixedAsk.rawOnly, combined: mixedResults, anonymous: mixedAsk.anonymous } } : {}),
          ...(csvInterval ? {
            intervalManifestDigest: hash(intervalManifestFile!),
            validatorRevision: completedReceipt?.validatorRevision ?? null,
            lockedCases: completedReceipt?.caseResults ?? [],
            revisedLockedSource: true,
            ...(reviewResult ? { syntheticCounterexample: reviewResult } : {}),
          } : {}) }, null, 2) + '\n', { flag: 'wx' });
        expect(dispatches).toHaveLength(1);
        if (reject) {
          expect(completedReceipt).toMatchObject({ total: 16, correct: 15, unknown: 1 });
          expect(published).toBe(false);
        } else if (!live || csvInterval) expect(published).toBe(true);
      } finally {
        await app.stop();
        restorers.forEach((spy) => spy.mockRestore());
      }
    },
    235_000,
  );

  it.skipIf(!process.env.SHOTGUN_SURFER_BUILDING_ENERGY_EVIDENCE)(
    'learns a building energy rule from approved uploads and requalifies it after independent boundary evidence',
    async () => {
      const app = await setup();
      const dir = 'tests/fixtures/surfer-building-energy';
      const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
      const manifest = await readFile(dir + '/manifest.json');
      expect(hash(manifest)).toBe('f279374ef19368c5c6149f44bd5bbe9f51d62b168e483ac3f494b1aaff324e86');
      const { hashes } = JSON.parse(manifest.toString('utf8')) as { hashes: Record<string, string> };
      const upload = async (name: string, revisionOf?: string) => {
        const bytes = await readFile(`${dir}/${name}.txt`);
        expect(hash(bytes)).toBe(hashes[name + '.txt']);
        const submitted = await app.submit({
          fileName: name + '.txt', mediaType: 'text/plain', bytes: new Uint8Array(bytes),
          requestedClassification: 'public',
          ...(revisionOf ? { requestedSourceId: revisionOf } : {}),
        });
        const id = submitted.submission.submissionId;
        const load = async () => (await pool.query<{
          sourceId: string; sourceVersionId: string; state: string;
        }>(
          `SELECT i.produced_source_id AS "sourceId", p.source_version_id AS "sourceVersionId", p.state
           FROM source_product.intake_submission_items i JOIN source_product.source_stage3_progress p
           ON p.source_version_id=i.produced_source_version_id WHERE i.submission_id=$1`, [id],
        )).rows[0];
        await expect.poll(async () => (await load())?.state, { timeout: 40_000 }).toBe('STAGE3_COMPLETED');
        return { id, ...(await load())! };
      };
      const sessions = new PostgresSurferSourceSession(pool);
      const runtime = createSurferApplicationRuntime(pool);
      const answers: {
        score: number; ruleOutcome: string | null; provider: string | undefined; modelStubInvocations: number;
      }[] = [];
      const trials: {
        phase: string; experimentId: string; correct: number; unknown: number; published: boolean;
      }[] = [];
      const ask = async (score: number, training: Awaited<ReturnType<typeof upload>>, expected: 'TRUE' | 'FALSE' | null) => {
        const { rootEvidenceId } = await sessions.withSnapshotV2(
          app.actual.request, async (session) => (await session.readMaterialV2(training.sourceId)).material,
        );
        const providerCalls = app.control.ask;
        const submission = await app.post('/product-api/frontend/ask/questions', {
          schemaVersion: '1.0.0', clientRequestId: randomUUID(), idempotencyKey: randomUUID(),
          mode: 'SOURCE_EXPLORATION',
          question: `ENERGY STAR score is ${score} points.\nDoes this NYC building qualify for Grade A?`,
          sourceSelections: [{ sourceId: training.sourceId, sourceVersionId: training.sourceVersionId,
            evidenceIds: [rootEvidenceId] }],
        });
        expect(submission.code, JSON.stringify(submission.body)).toBe(200);
        const id = submission.body.submission.answerRun.answerRunId;
        const read = async () => await network(app.httpBase() + '/product-api/frontend/ask/answer-runs/' + id, {
          headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken },
        }).then(async (res) => (await res.json()).answerRun as AskAnswerRunSnapshot);
        await expect.poll(async () => ['SUCCEEDED', 'FAILED'].includes((await read()).state), { timeout: 40_000 }).toBe(true);
        const answer = await read();
        expect(answer.state, JSON.stringify(answer.failure)).toBe('SUCCEEDED');
        const context = (await pool.query(
          'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1', [id],
        )).rows[0]?.context;
        const rules = context?.packet?.rules ?? [];
        if (expected === null) {
          expect(rules).toEqual([]);
          expect(answer.provider?.model).not.toBe('surfer-building-energy');
        } else {
          expect(rules).toEqual([expect.objectContaining({ outcome: expected })]);
          expect(answer.provider?.model).toBe('surfer-building-energy');
          expect(app.control.ask).toBe(providerCalls);
          expect(answer.statements[0]?.text).toContain(
            expected === 'TRUE' ? 'in the Grade A range' : 'outside the Grade A range',
          );
          expect(answer.statements.flatMap((s) => s.citations)).toContainEqual(
            expect.objectContaining({ sourceId: training.sourceId, sourceVersionId: training.sourceVersionId,
              evidenceId: rootEvidenceId }),
          );
        }
        answers.push({ score, ruleOutcome: rules[0]?.outcome ?? null, provider: answer.provider?.model,
          modelStubInvocations: app.control.ask - providerCalls });
      };
      await app.start('default', true);
      for (const phase of ['initial', 'correction'] as const) {
        const corrected = phase === 'correction';
        const training = await upload(corrected ? 'correction-development' : 'development');
        const evaluation = await upload(corrected ? 'future' : 'locked');
        await app.stop();
        const runId = randomUUID();
        const file = path.resolve(root, `building-energy-${runId}.json`);
        await writeFile(file, JSON.stringify({
          schemaVersion: '1.0.0', principalId, projectId: app.actual.projectId, runId, expiresAtMs: Date.now() + 220_000,
          expectedActiveSnapshotId: null, developmentSourceIds: [training.sourceId], evaluationSourceIds: [evaluation.sourceId],
        }), { flag: 'wx' });
        const trigger = async () => await network(app.httpBase() + '/product-api/frontend/sources/submissions/' + evaluation.id, {
          headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken },
        });
        await app.start('default', true, undefined, undefined, undefined, undefined, file);
        expect((await trigger()).status).toBe(200);
        const allReceipts = async () => (await pool.query<{ receipt: SurferExperimentReceipt }>(
          'SELECT receipt FROM frontend_ask.surfer_inspection_experiments WHERE project_id=$1 AND state=$2',
          [app.actual.projectId, 'SUCCEEDED'],
        )).rows.map((row) => row.receipt);
        await expect.poll(async () => (await allReceipts()).length, { timeout: 35_000 }).toBe(corrected ? 2 : 1);
        const newlyEvaluated = (await allReceipts()).filter(
          ({ experimentId }) => !trials.some((trial) => trial.experimentId === experimentId),
        );
        expect(newlyEvaluated).toHaveLength(1);
        const evaluated = newlyEvaluated[0]!;
        expect(evaluated).toMatchObject({ total: 16, correct: corrected ? 16 : 14,
          unknown: corrected ? 0 : 2, validatorRevision: 'surfer-guarded-rule-validator-v1' });
        const commit = () => runtime.sessions.withReadSession(
          app.actual.request, (s) => s.findCommit(`bounded-activation:${runId}:publish`),
        );
        if (corrected) await expect.poll(commit).not.toBeNull();
        else expect(await commit()).toBeNull();
        trials.push({ phase, experimentId: evaluated.experimentId, correct: evaluated.correct,
          unknown: evaluated.unknown, published: Boolean(await commit()) });
        if (!corrected) {
          await ask(84, training, null);
          continue;
        }
        await app.stop();
        await app.start('default', true, undefined, undefined, undefined, undefined, file);
        expect((await trigger()).status).toBe(200);
        expect(await commit()).not.toBeNull();
        await ask(84, training, 'FALSE');
        await ask(85, training, 'TRUE');
        if (notebookSoakOutput) {
          const { runSurferNotebookSoak } = await import('../helpers/surfer-notebook-soak.js');
          const browserSession = await new PostgresAuthRepository(pool).createSession(
            principalId, app.actual.projectId, new Date(Date.now() + 3 * 3600_000).toISOString(),
          );
          await runSurferNotebookSoak({
            base: app.httpBase(), sessionToken: browserSession.sessionToken,
            container: 'shotgun-surfer-u3-energy-notebook-20261201', output: notebookSoakOutput,
            seconds: Number(process.env.SHOTGUN_SURFER_NOTEBOOK_SECONDS ?? 120),
            idleSeconds: Number(process.env.SHOTGUN_SURFER_NOTEBOOK_IDLE_SECONDS ?? 60),
            ask: (score) => score === 11 ? ask(85, training, 'TRUE') : ask(84, training, 'FALSE'),
            intake: async (sequence) => {
              const submitted = await app.submit({
                fileName: `energy-notebook-note-${sequence}.txt`, mediaType: 'text/plain',
                bytes: new TextEncoder().encode(`Isolated notebook source ${sequence}.`),
                requestedClassification: 'public',
              });
              await expect.poll(async () => (await pool.query(
                'SELECT state FROM source_product.intake_submissions WHERE submission_id=$1',
                [submitted.submission.submissionId],
              )).rows[0]?.state, { timeout: 30_000 }).toBe('SUCCEEDED');
            },
          });
        }
        const revised = await upload('development', training.sourceId);
        expect(revised.sourceId).toBe(training.sourceId);
        expect(revised.sourceVersionId).not.toBe(training.sourceVersionId);
        await ask(85, revised, null);
      }
      await writeFile(process.env.SHOTGUN_SURFER_BUILDING_ENERGY_EVIDENCE!, JSON.stringify({
        manifestSha256: hash(manifest), trials, answers, actualModelCalls: 0,
      }, null, 2) + '\n', { flag: 'wx' });
      await app.stop();
    },
    notebookSoakOutput ? 8_400_000 : 210_000,
  );

  it.skipIf(process.env.SHOTGUN_SURFER_STEEL_FAULTS !== '1')(
    'qualifies and applies a steel defect rule from disjoint public observations',
    async () => {
      const app = await setup();
      const corpus = steelFaultsFixture();
      const evidencePath = '.data/surfer-u3-steel-faults/app-result.json';
      const record = (data: unknown) =>
        writeFile(evidencePath, JSON.stringify(data, null, 2) + '\n');
      const f = await boundedSourceFixture(
        pool,
        principalId,
        path.join(root, 'steel-' + randomUUID()),
        undefined,
        undefined,
        corpus.makeCorpus,
        app.actual,
      );
      try {
        const result = await f.trial().run(app.actual.request, f.task);
        if (result.status !== 'LOCKED_EVALUATED') {
          await record({ status: result.status, holdoutReads: corpus.holdoutReads() });
          throw new Error('The fixed steel development cohort did not reach evaluation.');
        }
        const { receipt } = result.evaluation;
        expect(corpus.holdoutReads()).toBe(1);
        const { candidate, assessment } = result;
        const classCorrect = { positive: 0, negative: 0 };
        for (const row of receipt.caseResults) {
          if (row.correct) classCorrect[row.prediction === 'TRUE' ? 'positive' : 'negative']++;
        }
        const evidence = {
          initial: {
            developmentCorrect: assessment.correct,
            expression: candidate.expression,
            locked: {
              status: receipt.status,
              correct: receipt.correct,
              total: receipt.total,
              unknown: receipt.unknown,
              classCorrect,
              caseResults: receipt.caseResults,
            },
            holdoutReads: corpus.holdoutReads(),
          },
        };
        await record(evidence);
        expect(receipt.status).toBe('SCOPE_VALIDATED');
        expect(classCorrect).toEqual({ positive: 8, negative: 8 });

        const reader = new SurferBoundedRuleProofReader(
          {
            task: f.task,
            development: f.development,
            descriptor: await f.options.dataset.describe(f.context),
          },
          f.ledger,
          f.experiments,
        );
        const sessions = new ShotgunSurferScopedRuleMemorySession(f.sessions);
        const memory = new SurferScopedRuleMemoryService(sessions, reader);
        const published = await memory.remember(app.actual.request, {
          schemaVersion: '1.0.0',
          contract: 'surfer.scoped-rule-memory.v1',
          operationId: 'remember:' + f.task.runId,
          memoryId: 'steel-defect:' + f.task.runId,
          proofId: reader.proofId,
          expectedRevision: null,
          expectedActiveSnapshotId: null,
        });
        const challenge = corpus.challenge(candidate.scope).map((row) => {
          const raw = evaluateSurferRule(candidate.expression, row.features).outcome;
          const { outcome: scoped, reasons } = applySurferObservedRule(
            candidate,
            f.development.cases,
            row.features,
          );
          return { row, raw, scoped, reasons, expected: row.observedOutcome ? 'TRUE' : 'FALSE' };
        });
        const usable = challenge.find(({ scoped, expected }) => scoped === expected);
        expect(usable).toBeDefined();
        const ask = async (
          row: (typeof challenge)[number]['row'],
          scenario: string,
          expected: 'TRUE' | 'FALSE' | 'UNKNOWN',
          active: typeof published.artifact,
          state: 'ACTIVE' | 'QUARANTINED',
          extra: { sourceId: string; sourceVersionId: string; evidenceIds: string[] }[] = [],
        ) => {
          const answer = await app.post('/product-api/frontend/ask/questions', {
            schemaVersion: '1.0.0',
            question: [
              '이 철판 결함은 K_Scatch로 분류되는가?',
              'compactAreaBand=' + row.features.compactAreaBand!.value,
              'scenario=' + JSON.stringify(scenario),
            ].join('\n'),
            mode: 'SOURCE_EXPLORATION',
            clientRequestId: randomUUID(),
            idempotencyKey: randomUUID(),
            sourceSelections: [
              {
                sourceId: f.stored.sourceId,
                sourceVersionId: f.stored.sourceVersionId,
                evidenceIds: [f.task.selections[0]!.evidenceId],
              },
              ...extra,
            ],
          });
          expect(answer.code, JSON.stringify(answer.body)).toBe(200);
          const runId = answer.body.submission.answerRun.answerRunId;
          await expect
            .poll(
              async () =>
                (
                  await pool.query(
                    'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                    [runId],
                  )
                ).rows[0]?.state,
              { timeout: 25_000 },
            )
            .toBe('SUCCEEDED');
          const { rows } = await pool.query(
            'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1',
            [runId],
          );
          expect(rows[0]?.context.packet.rules).toEqual([
            expect.objectContaining({ memory: active, outcome: expected, state }),
          ]);
          if (state === 'QUARANTINED') {
            expect(rows[0]?.context.packet.rules[0].citations).toEqual(
              expect.arrayContaining([
                expect.objectContaining({ evidenceId: extra[0]!.evidenceIds[0] }),
              ]),
            );
          }
          const visible = await network(
            app.httpBase() + '/product-api/frontend/ask/answer-runs/' + runId,
            {
              headers: { cookie: `shotgun_session=${app.actual.session.sessionToken}` },
            },
          );
          expect(visible.status).toBe(200);
          expect(await visible.json()).toMatchObject({
            answerRun: {
              state: 'SUCCEEDED',
              statements: expect.arrayContaining([
                expect.objectContaining({
                  citations: expect.arrayContaining([
                    expect.objectContaining({ evidenceId: f.task.selections[0]!.evidenceId }),
                  ]),
                }),
              ]),
            },
          });
          return { outcome: expected, httpStatus: visible.status };
        };
        await app.start('native', true);
        const applied = await ask(
          usable!.row,
          steelFaultsScenario,
          usable!.expected as 'TRUE' | 'FALSE',
          published.artifact,
          'ACTIVE',
        );
        const outOfScope = await ask(
          usable!.row,
          'OTHER-STEEL-DATASET',
          'UNKNOWN',
          published.artifact,
          'ACTIVE',
        );
        const miss = challenge.find(
          ({ scoped, expected }) => scoped !== 'UNKNOWN' && scoped !== expected,
        );
        expect(miss?.row.eventGroup).toBe('uci-198:row:755');
        let counterexample: unknown = null;
        if (miss) {
          const { row } = miss;
          const text = JSON.stringify({
            schemaVersion: '1.0.0',
            contract: 'surfer.rule-observation.v1',
            datasetId: f.development.datasetId,
            domain: row.domain,
            eventId: row.caseId,
            eventGroup: row.eventGroup,
            features: row.features,
            observedOutcome: row.observedOutcome,
          });
          const source = await app.actual.source(text);
          const selection = await f.sessions.withSnapshotV2(app.actual.request, async (s) => ({
            sourceId: source.sourceId,
            evidenceId: (await s.readMaterialV2(source.sourceId)).material.rootEvidenceId,
            start: 0,
            end: unicodeLength(text),
            targetUnit: null,
          }));
          const { basis } = await f.source.observe(app.actual.request, {
            schemaVersion: '1.0.0',
            selections: [selection],
          });
          const reviewedSource = [
            {
              sourceId: source.sourceId,
              sourceVersionId: source.sourceVersionId,
              evidenceIds: [selection.evidenceId],
            },
          ];
          const beforeReview = await ask(
            row,
            steelFaultsScenario,
            miss.scoped,
            published.artifact,
            'ACTIVE',
            reviewedSource,
          );
          const reviewed = await new SurferScopedRuleReviewService(sessions).review(
            app.actual.request,
            {
              schemaVersion: '1.0.0',
              contract: 'surfer.rule-review.v1',
              operationId: 'review:' + randomUUID(),
              expectedArtifact: published.artifact,
              expectedActiveSnapshotId: published.snapshotId,
              action: 'ASSESS',
              basis,
              selections: [selection],
            },
          );
          expect(reviewed).toMatchObject({ state: 'QUARANTINED' });
          const afterReview = await ask(
            row,
            steelFaultsScenario,
            'UNKNOWN',
            reviewed.artifact,
            'QUARANTINED',
            reviewedSource,
          );
          await app.stop();
          await app.start('native', true);
          const afterRestart = await ask(
            row,
            steelFaultsScenario,
            'UNKNOWN',
            reviewed.artifact,
            'QUARANTINED',
            reviewedSource,
          );
          counterexample = {
            row: row.eventGroup,
            before: miss.scoped,
            beforeReview,
            label: miss.expected,
            state: reviewed.state,
            afterReview,
            afterRestart,
            counterexampleCitedInRuleContext: true,
          };
        }
        expect(app.control.surfer).toBe(0);
        expect(corpus.holdoutReads()).toBe(1);
        await record({
          ...evidence,
          published: true,
          challenge: challenge.map(({ row, raw, scoped, expected, reasons }) => ({
            row: row.eventGroup,
            features: row.features,
            raw,
            scoped,
            expected,
            reasons,
          })),
          ordinaryAsk: { applied, outOfScope },
          counterexample,
        });
      } finally {
        f.proposer.close();
      }
    },
    90000,
  );
  it('withholds conflicting observations on ordinary Ask after an app restart', async () => {
    const app = await setup();
    const fixture = temporalReplacementFixture(false, true);
    const f = await boundedSourceFixture(
      pool,
      principalId,
      path.join(root, 'conflicting-outcomes-' + randomUUID()),
      undefined,
      undefined,
      fixture.makeCorpus,
      app.actual,
    );
    const { windows } = fixture.makeCorpus('', f.development.cases[0]!.scope);
    const seal = ({ start, end, digest, revision }: (typeof windows)[number]) => ({
      start,
      end,
      digest,
      revision,
    });
    const reader = new SurferBoundedRuleProofReader(
      {
        task: f.task,
        development: f.development,
        descriptor: await f.corpus.evaluation.describe(f.context),
        empirical: {
          scenario: temporalReplacementScenario,
          clock: 'CYCLE_INDEX',
          windows: [seal(windows[0]), seal(windows[1]), seal(windows[2])],
        },
      },
      f.ledger,
      f.experiments,
    );
    try {
      const trial = await new SurferBoundedInductionTrial({
        ...f.options,
        selection: 'EMPIRICAL_V1',
      }).run(app.actual.request, f.task, undefined, {
        windows,
        clock: 'CYCLE_INDEX',
        scenario: temporalReplacementScenario,
      });
      expect(trial).toMatchObject({
        status: 'TEMPORAL_EVALUATED',
        assessment: { correct: 31 },
        temporal: { status: 'QUALIFIED', final: { correct: 16 } },
      });
    } finally {
      f.proposer.close();
    }
    const memory = new SurferScopedRuleMemoryService(
      new ShotgunSurferScopedRuleMemorySession(f.sessions),
      reader,
    );
    const saved = await memory.remember(app.actual.request, {
      schemaVersion: '1.0.0',
      contract: 'surfer.scoped-rule-memory.v1',
      operationId: 'remember:' + randomUUID(),
      memoryId: 'question-conflict:' + randomUUID(),
      proofId: reader.proofId,
      expectedRevision: null,
      expectedActiveSnapshotId: null,
    });
    const [first, next] = f.development.cases;
    const contrary = f.development.cases[16]!;
    expect(first!.features).toEqual(contrary.features);
    expect(first!.observedOutcome).toBe(true);
    expect(contrary.observedOutcome).toBe(false);
    const evidenceId = f.task.selections[0]!.evidenceId;
    await app.start('native', true);
    const ask = async (features: typeof contrary.features, outcome: 'TRUE' | 'UNKNOWN') => {
      const submitted = await app.post('/product-api/frontend/ask/questions', {
        schemaVersion: '1.0.0',
        mode: 'SOURCE_EXPLORATION',
        clientRequestId: randomUUID(),
        idempotencyKey: randomUUID(),
        question: [
          '밸브 전환 조건을 판단해줘.',
          ...Object.entries(features).map(
            ([name, observation]) =>
              `${name}=${JSON.stringify(observation.value)}${observation.unit ? ' ' + observation.unit : ''}`,
          ),
        ].join('\n'),
        sourceSelections: [
          {
            sourceId: f.stored.sourceId,
            sourceVersionId: f.stored.sourceVersionId,
            evidenceIds: [evidenceId],
          },
        ],
      });
      expect(submitted.code, JSON.stringify(submitted.body)).toBe(200);
      const runId = submitted.body.submission.answerRun.answerRunId;
      await expect
        .poll(
          async () =>
            (
              await pool.query(
                'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                [runId],
              )
            ).rows[0]?.state,
          { timeout: 25_000 },
        )
        .toBe('SUCCEEDED');
      const { rows } = await pool.query(
        'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1',
        [runId],
      );
      const reasons = outcome === 'UNKNOWN' ? ['CONFLICTING_OBSERVED_OUTCOMES'] : [];
      expect(rows[0]?.context.packet.rules).toEqual([
        expect.objectContaining({
          memory: saved.artifact,
          state: 'ACTIVE',
          outcome,
          reasons,
        }),
      ]);
      expect(app.control.askPrompts.at(-1)?.interpretationMemory?.learnedRules).toEqual([
        expect.objectContaining({ state: 'ACTIVE', outcome, reasons }),
      ]);
      return rows[0]!.context.packet.rules[0];
    };
    await ask(next!.features, 'TRUE');
    expect(app.control.askSystemInstruction).not.toContain('CONFLICTING_OBSERVED_OUTCOMES');
    await app.stop();
    await app.start('native', true);
    const rule = await ask(first!.features, 'UNKNOWN');
    expect(app.control.askSystemInstruction).toContain(
      'the same scenario was observed with both outcomes',
    );
    expect(rule.citations).toEqual(
      expect.arrayContaining(
        [first!, contrary].map((row) =>
          expect.objectContaining({
            evidenceId,
            quote: expect.stringContaining(row.caseId),
          }),
        ),
      ),
    );
    expect(
      await memory.ask(app.actual.request, {
        schemaVersion: '1.0.0',
        contract: 'surfer.scoped-rule-question.v1',
        memoryId: saved.artifact.artifactId,
        snapshotId: null,
        kind: 'RECALL',
        features: {},
      }),
    ).toMatchObject({
      status: 'ANSWER',
      answers: [
        expect.objectContaining({
          outcome: 'RECALLED',
          validation: expect.objectContaining({ correct: 16 }),
        }),
      ],
    });
    expect(app.control.surfer).toBe(0);
  }, 120000);
  it.each([false, true])(
    'quarantines an empirical rule and reopens ordinary Ask after temporal rule replacement (40-case feature expansion: %s)',
    async (featureReplacement) => {
      const app = await setup();
      const prepare = async (corrected: boolean) => {
        const fixture = temporalReplacementFixture(corrected);
        const f = await boundedSourceFixture(
          pool,
          principalId,
          path.join(root, 'temporal-' + randomUUID()),
          undefined,
          undefined,
          fixture.makeCorpus,
          app.actual,
        );
        const { windows } = fixture.makeCorpus('', f.development.cases[0]!.scope);
        const seal = ({ start, end, digest, revision }: (typeof windows)[number]) => ({
          start,
          end,
          digest,
          revision,
        });
        const reader = new SurferBoundedRuleProofReader(
          {
            task: f.task,
            development: f.development,
            descriptor: await f.corpus.evaluation.describe(f.context),
            empirical: {
              scenario: temporalReplacementScenario,
              clock: 'CYCLE_INDEX',
              windows: [seal(windows[0]), seal(windows[1]), seal(windows[2])],
            },
          },
          f.ledger,
          f.experiments,
        );
        const sessions = new ShotgunSurferScopedRuleMemorySession(f.sessions);
        try {
          const result = await new SurferBoundedInductionTrial({
            ...f.options,
            selection: 'EMPIRICAL_V1',
          }).run(app.actual.request, f.task, undefined, {
            windows,
            clock: 'CYCLE_INDEX',
            scenario: temporalReplacementScenario,
          });
          expect(result).toMatchObject({
            status: 'TEMPORAL_EVALUATED',
            assessment: { correct: 32 },
            temporal: {
              status: 'QUALIFIED',
              stability: [{ correct: 16 }, { correct: 16 }],
              final: { correct: 16 },
            },
          });
        } finally {
          f.proposer.close();
        }
        expect(fixture.reads).toEqual(corrected ? [113, 129, 145] : [33, 49, 65]);
        return { f, sessions, reader, memory: new SurferScopedRuleMemoryService(sessions, reader) };
      };
      const baseline = await prepare(false);
      const { f, sessions } = baseline;
      const remember = {
        schemaVersion: '1.0.0',
        contract: 'surfer.scoped-rule-memory.v1',
        operationId: 'remember:' + randomUUID(),
        memoryId: 'temporal:' + randomUUID(),
        proofId: baseline.reader.proofId,
        expectedRevision: null,
        expectedActiveSnapshotId: null,
      };
      const first = await baseline.memory.remember(app.actual.request, remember);
      const features = {
        scenario: { value: temporalReplacementScenario },
        pressureMidpointMs: { value: 9100, unit: 'ms' },
        pressureRiseMs: { value: 700, unit: 'ms' },
      };
      const text = JSON.stringify({
        schemaVersion: '1.0.0',
        contract: 'surfer.rule-observation.v1',
        datasetId: f.development.datasetId,
        domain: f.development.cases[0]!.domain,
        eventGroup: 'cycle:81',
        eventId: 'rig:temporal-original:observed:81',
        features,
        observedOutcome: false,
      });
      const source = await app.actual.source(text);
      const material = await f.sessions.withSnapshotV2(
        app.actual.request,
        async (s) => (await s.readMaterialV2(source.sourceId)).material,
      );
      const selection = {
        sourceId: source.sourceId,
        evidenceId: material.rootEvidenceId,
        start: 0,
        end: unicodeLength(text),
        targetUnit: null,
      };
      const view = await f.source.observe(app.actual.request, {
        schemaVersion: '1.0.0',
        selections: [selection],
      });
      await app.start('native', true);
      const ask = async (
        policySource: typeof f,
        active: typeof first.artifact | null,
        outcome: 'TRUE' | 'FALSE' | 'UNKNOWN',
        state: 'ACTIVE' | 'QUARANTINED',
        includeCounterexample: boolean,
        extraSources: AskSourceSelectionView[] = [],
        supplementalQuestion?: string,
      ) => {
        const question = [
          '밸브 전환 상태를 판단해줘.',
          ...Object.entries(features).map(
            ([name, value]) =>
              `${name}=${JSON.stringify(value.value)}${'unit' in value ? ' ' + value.unit : ''}`,
          ),
          ...(supplementalQuestion ? [supplementalQuestion] : []),
        ].join('\n');
        const submitted = await app.post('/product-api/frontend/ask/questions', {
          schemaVersion: '1.0.0',
          question,
          mode: 'SOURCE_EXPLORATION',
          clientRequestId: randomUUID(),
          idempotencyKey: randomUUID(),
          sourceSelections: [
            {
              sourceId: policySource.stored.sourceId,
              sourceVersionId: policySource.stored.sourceVersionId,
              evidenceIds: [policySource.task.selections[0]!.evidenceId],
            },
            ...(includeCounterexample
              ? [
                  {
                    sourceId: source.sourceId,
                    sourceVersionId: source.sourceVersionId,
                    evidenceIds: [selection.evidenceId],
                  },
                ]
              : []),
            ...extraSources,
          ],
        });
        expect(submitted.code, JSON.stringify(submitted.body)).toBe(200);
        const runId = submitted.body.submission.answerRun.answerRunId;
        await expect
          .poll(
            async () =>
              (
                await pool.query(
                  'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                  [runId],
                )
              ).rows[0]?.state,
            { timeout: 25_000 },
          )
          .toBe('SUCCEEDED');
        const { rows } = await pool.query(
          'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1',
          [runId],
        );
        if (!active) {
          expect(rows[0]?.context?.packet?.rules ?? []).toEqual([]);
          return undefined;
        }
        expect(rows[0]?.context.packet.rules).toEqual([
          expect.objectContaining({ memory: active, outcome, state }),
        ]);
        return rows[0]!.context.packet.rules[0];
      };
      await ask(f, first.artifact, 'TRUE', 'ACTIVE', false);
      const reviewed = await new SurferScopedRuleReviewService(sessions).review(
        app.actual.request,
        {
          schemaVersion: '1.0.0',
          contract: 'surfer.rule-review.v1',
          operationId: 'review:' + randomUUID(),
          expectedArtifact: first.artifact,
          expectedActiveSnapshotId: first.snapshotId,
          action: 'ASSESS',
          basis: view.basis,
          selections: [selection],
        },
      );
      expect(reviewed).toMatchObject({
        state: 'QUARANTINED',
        diagnosis: { classification: 'EMPIRICAL_PREDICTION_MISS' },
      });
      await ask(f, reviewed.artifact, 'UNKNOWN', 'QUARANTINED', true);
      if (featureReplacement) {
        const runtime = createSurferApplicationRuntime(pool);
        let current = reviewed;
        const reviewSources = [];
        const evidenceSource = async (pages: string[], sourceId?: string) => {
          const content = pages.join('\n');
          const stored = await app.actual.source(content, sourceId ? { sourceId } : undefined);
          const { rootEvidenceId: evidenceId } = await f.sessions.withSnapshotV2(
            app.actual.request,
            async (s) => (await s.readMaterialV2(stored.sourceId)).material,
          );
          let start = 0;
          const selections = pages.map((page) => {
            const end = start + unicodeLength(page);
            const selected = {
              sourceId: stored.sourceId,
              evidenceId,
              start,
              end,
              targetUnit: null,
            };
            start = end + 1;
            return selected;
          });
          const { basis } = await f.source.observe(app.actual.request, {
            schemaVersion: '1.0.0',
            selections,
          });
          return {
            content,
            basis,
            selections,
            selected: {
              sourceId: stored.sourceId,
              sourceVersionId: stored.sourceVersionId,
              evidenceIds: [evidenceId],
            },
          };
        };
        const observationSource = JSON.parse(text);
        const reviews = Array.from({ length: 8 }, (_, i) => ({
          ...observationSource,
          eventGroup: `cycle:${81 + i}`,
          eventId: `rig:temporal-original:observed:${81 + i}`,
          observedOutcome: i >= 2,
        }));
        for (const row of reviews.slice(1)) {
          const additional = await evidenceSource([JSON.stringify(row)]);
          current = await new SurferScopedRuleReviewService(sessions).review(app.actual.request, {
            schemaVersion: '1.0.0',
            contract: 'surfer.rule-review.v1',
            operationId: 'review:' + randomUUID(),
            expectedArtifact: current.artifact,
            expectedActiveSnapshotId: current.snapshotId,
            action: 'ASSESS',
            basis: additional.basis,
            selections: additional.selections,
          });
          reviewSources.push(additional.selected);
        }
        const measurements = [...f.development.cases, ...reviews].map(
          ({ eventGroup, observedOutcome }) => ({
            eventGroup,
            features: { verifiedSignal: { value: observedOutcome ? 20 : 10, unit: 'mm' } },
          }),
        );
        const featureVersion = 'hydraulic.rechecked-signal.v1';
        const recorded = await evidenceSource(
          Array.from({ length: 8 }, (_, i) =>
            JSON.stringify({
              contract: 'surfer.rule-measurement-page.v1',
              datasetId: f.development.datasetId,
              domain: f.development.cases[0]!.domain,
              featureVersion,
              measurements: measurements.slice(i * 5, i * 5 + 5),
            }),
          ),
        );
        const runId = randomUUID();
        const replacement = {
          schemaVersion: '1.0.0',
          contract: 'surfer.rule-replacement.v1',
          runId,
          operationId: 'semantic:' + runId + ':replacement',
          expectedArtifact: current.artifact,
          expectedActiveSnapshotId: current.snapshotId,
          successorId: 'temporal-feature:' + randomUUID(),
        };
        const datasetId = 'rig:temporal-feature-replacement';
        const prepared = await runtime.prepareRuleFeatures(app.actual.request, {
          contract: 'surfer.rule-feature-preparation.v1',
          replacement,
          datasetId,
          featureVersion,
          basis: recorded.basis,
          selections: recorded.selections,
        });
        const command = {
          ...replacement,
          featureSource: {
            featureVersion,
            basis: recorded.basis,
            selections: recorded.selections,
            preparationDigest: prepared.digest,
          },
        };
        expect(prepared.development.cases).toHaveLength(40);
        expect(prepared.development.cases[32]!.witnesses).toHaveLength(2);
        const windows = ([89, 105, 121] as const).map((start) => {
          const rows = Array.from({ length: 16 }, (_, i) => ({
            ...prepared.development.cases[i]!,
            caseId: `${datasetId}:future:${start + i}`,
            eventGroup: `cycle:${start + i}`,
          }));
          const digest = surferDigest(rows);
          return {
            seal: { start: `cycle:${start}`, end: `cycle:${start + 15}`, digest, revision: 1 },
            dataset: {
              describe: vi.fn(async () => ({
                datasetId,
                revision: 1,
                domain: rows[0]!.domain,
                scope: rows[0]!.scope,
                developmentCaseIds: prepared.development.cases.map(({ caseId }) => caseId),
                developmentEventGroups: prepared.development.cases.map(
                  ({ eventGroup }) => eventGroup,
                ),
                partitions: {
                  locked: { count: 0, digest: surferDigest([]) },
                  future: { count: 16, digest },
                },
              })),
              read: vi.fn(async () => ({
                inputs: rows.map(({ observedOutcome: _outcome, ...input }) => input),
                expected: rows.map(({ caseId, observedOutcome }) => ({
                  caseId,
                  outcome: observedOutcome,
                })),
              })),
            },
          };
        });
        const proposer = new SurferReplacementLocalProposer(
          f.ledger,
          new SurferWorkerThreads(replacementWorkerUrl()),
        );
        try {
          const [a, b, c] = windows;
          const options = {
            context: f.context,
            execution: f.ledger,
            proposer,
            experiments: f.experiments,
            temporal: {
              datasetId,
              timeline: { clock: 'CYCLE_INDEX', windows: [a!.seal, b!.seal, c!.seal] },
              datasets: [a!.dataset, b!.dataset, c!.dataset],
            },
          } satisfies SurferRuleReplacementWorkerOptions;
          const overlapping = structuredClone(options.temporal.timeline);
          overlapping.windows[0].start = 'cycle:88';
          await expect(
            runtime
              .createRuleReplacementWorker({
                ...options,
                temporal: { ...options.temporal, timeline: overlapping },
              })
              .run(app.actual.request, command),
          ).rejects.toThrow('fresh, ordered and disjoint');
          expect(c!.dataset.describe).not.toHaveBeenCalled();
          const replacementWorker = runtime.createRuleReplacementWorker(options);
          const corrected = await replacementWorker.run(app.actual.request, command);
          expect(corrected).toMatchObject({
            status: 'PUBLISHED',
            regression: { total: 40, correct: 40 },
            receipt: { correct: 16 },
            modelCalls: 0,
          });
          if (corrected.status !== 'PUBLISHED') throw Error('Temporal feature replacement failed');
          const stored = await sessions.withSession(app.actual.request, (s) =>
            s.readArtifact(corrected.artifact),
          );
          const proof = validateSurferReplacementMemory(stored.payload);
          expect(proof.stability?.map(({ correct }) => correct)).toEqual([16, 16]);
          expect(() =>
            validateSurferReplacementMemory({
              ...proof,
              stability: [proof.receipt, proof.receipt],
            }),
          ).toThrow('complete regression and supported future gate');
          await expect(
            baseline.memory.remember(app.actual.request, {
              ...remember,
              operationId: 'parallel:' + randomUUID(),
              memoryId: 'parallel:' + randomUUID(),
              expectedActiveSnapshotId: corrected.snapshotId,
            }),
          ).rejects.toThrow('already has an empirical rule requiring revision in place');
          await expect(replacementWorker.run(app.actual.request, command)).resolves.toMatchObject({
            status: 'PUBLISHED',
            artifact: corrected.artifact,
            replayed: true,
          });
          for (const { dataset } of windows) expect(dataset.read).toHaveBeenCalledOnce();
          await app.stop();
          await app.start('native', true);
          const extra = [...reviewSources, recorded.selected];
          const rule = await ask(
            f,
            corrected.artifact,
            'FALSE',
            'ACTIVE',
            true,
            extra,
            'verifiedSignal=10 mm',
          );
          expect(rule.citations).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                sourceId: recorded.selected.sourceId,
              }),
            ]),
          );
          await ask(f, corrected.artifact, 'UNKNOWN', 'ACTIVE', true, extra);
          const revised = await evidenceSource(
            recorded.content.split('\n').map((page) => page.replaceAll('"mm"', '"cm"')),
            recorded.selected.sourceId,
          );
          await expect(replacementWorker.run(app.actual.request, command)).rejects.toMatchObject({
            code: 'STALE_VERSION',
          });
          await ask(
            f,
            null,
            'UNKNOWN',
            'ACTIVE',
            true,
            [...reviewSources, revised.selected],
            'verifiedSignal=10 cm',
          );
          expect(app.control.surfer).toBe(0);
        } finally {
          proposer.close();
        }
        return;
      }
      const next = await prepare(true);
      const replace = {
        ...remember,
        operationId: 'replace:' + randomUUID(),
        proofId: next.reader.proofId,
        expectedRevision: reviewed.artifact.revision,
        expectedActiveSnapshotId: reviewed.snapshotId,
        temporalParent: reviewed.artifact,
      };
      await expect(
        baseline.memory.remember(app.actual.request, {
          ...replace,
          proofId: baseline.reader.proofId,
        }),
      ).rejects.toThrow('distinct qualified candidate');
      await expect(
        next.memory.remember(app.actual.request, {
          ...replace,
          temporalParent: { ...reviewed.artifact, digest: first.artifact.digest },
        }),
      ).rejects.toMatchObject({ code: 'STALE_VERSION' });
      await expect(
        next.memory.remember(app.actual.request, {
          ...remember,
          operationId: 'parallel:' + randomUUID(),
          memoryId: 'parallel:' + randomUUID(),
          proofId: next.reader.proofId,
          expectedActiveSnapshotId: reviewed.snapshotId,
        }),
      ).rejects.toThrow('already has an empirical rule requiring revision in place');
      const published = await next.memory.remember(app.actual.request, replace);
      expect(published.artifact).toMatchObject({
        artifactId: first.artifact.artifactId,
        revision: reviewed.artifact.revision + 1,
      });
      expect(await next.memory.remember(app.actual.request, replace)).toMatchObject({
        artifact: published.artifact,
        replayed: true,
      });
      await app.stop();
      await app.start('native', true);
      await ask(next.f, published.artifact, 'FALSE', 'ACTIVE', true);
      const recall = await next.memory.ask(app.actual.request, {
        schemaVersion: '1.0.0',
        contract: 'surfer.scoped-rule-question.v1',
        snapshotId: null,
        memoryId: first.artifact.artifactId,
        kind: 'RECALL',
        features: {},
      });
      expect(recall.answers[0]).toMatchObject({
        temporalParent: reviewed.artifact,
        outcome: 'RECALLED',
        citations: expect.arrayContaining([
          expect.objectContaining({ evidenceId: selection.evidenceId }),
        ]),
      });
      expect(app.control.surfer).toBe(0);
    },
    120000,
  );
  for (const { format, name } of [
    {
      format: 'paired',
      name: 'uses a rule learned from inspection prose on an ordinary question and withholds it after Source revision',
    },
    {
      format: 'split',
      name: 'applies a rule learned from split inspection records on an ordinary question',
    },
  ] as const) {
    it(
      name,
      async () => {
        const app = await setup();
        const fixture = await boundedSourceFixture(
          pool,
          principalId,
          path.join(root, 'inspection-ask-' + randomUUID()),
          undefined,
          undefined,
          undefined,
          app.actual,
        );
        try {
          const { stored, text, task, trial, proof, heldOut, evidenceId } =
            await inspectionProseFixture(fixture, format);
          const result = await trial.run(app.actual.request, task);
          expect(result.evaluation?.receipt).toMatchObject({
            status: 'SCOPE_VALIDATED',
            correct: 16,
          });
          const memory = new SurferScopedRuleMemoryService(
            new ShotgunSurferScopedRuleMemorySession(fixture.sessions),
            proof,
          );
          const saved = await memory.remember(app.actual.request, {
            schemaVersion: '1.0.0',
            contract: 'surfer.scoped-rule-memory.v1',
            operationId: 'remember:' + task.runId,
            memoryId: 'inspection-rule:' + task.runId,
            proofId: proof.proofId,
            expectedRevision: null,
            expectedActiveSnapshotId: null,
          });
          const question =
            Object.entries(heldOut[0]!.features)
              .map(([name, v]) => `${name}는 ${v.value}${v.unit ? ' ' + v.unit : ''}`)
              .join('이고 ') + '입니다. 이 조건을 판단해줘.';
          const ask = async (sourceSelection: {
            sourceId: string;
            sourceVersionId: string;
            evidenceIds: string[];
          }) => {
            const submitted = await app.post('/product-api/frontend/ask/questions', {
              schemaVersion: '1.0.0',
              question,
              mode: 'SOURCE_EXPLORATION',
              sourceSelections: [sourceSelection],
              clientRequestId: randomUUID(),
              idempotencyKey: randomUUID(),
            });
            expect(submitted.code, JSON.stringify(submitted.body)).toBe(200);
            const runId = submitted.body.submission.answerRun.answerRunId;
            await expect
              .poll(
                async () =>
                  (
                    await pool.query(
                      'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                      [runId],
                    )
                  ).rows[0]?.state,
                { timeout: 25_000 },
              )
              .toBe('SUCCEEDED');
            return (
              await pool.query(
                'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1',
                [runId],
              )
            ).rows[0].context;
          };
          await app.start('native', true);
          const first = await ask({
            sourceId: stored.sourceId,
            sourceVersionId: stored.sourceVersionId,
            evidenceIds: [evidenceId],
          });
          expect(first.packet.rules).toEqual([
            expect.objectContaining({ outcome: 'TRUE', memory: saved.artifact }),
          ]);
          expect(app.control.askPrompts.at(-1)?.interpretationMemory?.learnedRules).toEqual([
            expect.objectContaining({ outcome: 'TRUE' }),
          ]);
          const revised = await app.actual.source(text.replace('판정은 합격', '판정은 불합격'), {
            sourceId: stored.sourceId,
          });
          const material = await fixture.sessions.withSnapshotV2(
            app.actual.request,
            async (s) => (await s.readMaterialV2(stored.sourceId)).material,
          );
          const second = await ask({
            sourceId: revised.sourceId,
            sourceVersionId: revised.sourceVersionId,
            evidenceIds: [material.rootEvidenceId],
          });
          expect(second.packet?.rules ?? []).toEqual([]);
          expect(app.control.askPrompts.at(-1)?.interpretationMemory?.learnedRules).toBeUndefined();
          expect(app.control.ask).toBe(2);
        } finally {
          fixture.proposer.close();
        }
      },
      90000,
    );
  }
  it.skipIf(process.env.SHOTGUN_SURFER_TURN_02 !== '1')(
    'pins real inspection Evidence, remembered interpretation and a scoped fixture rule in one ordinary HTTP AnswerRun',
    async () => {
      const data = '.data/surfer-turn-01-inspections';
      const manifestBytes = await readFile(data + '/freeze-manifest.json');
      const hash = (value: Buffer) => createHash('sha256').update(value).digest('hex');
      const manifestSha256 = '33d7ff97db512704bdcdbe884d8a9a7e8ce6e759154b8cc174bc416bad9daa2c';
      expect(hash(manifestBytes)).toBe(manifestSha256);
      const manifest = JSON.parse(manifestBytes.toString('utf8')) as {
        artifactSha256: Record<string, string>;
      };
      const document = await readFile(data + '/learner/inspection-records.txt');
      expect(hash(document)).toBe(manifest.artifactSha256['learner/inspection-records.txt']);
      const record = document.toString('utf8').split('\n\n')[0]!;
      expect(record).toMatch(/^Inspection record NYC-/u);

      const app = await setup();
      const f = await ruleReviewFixture(
        pool,
        principalId,
        root + '/turn-02-rule-' + randomUUID(),
        undefined,
        undefined,
        app.actual,
      );
      const stored = await app.actual.source(record);
      const sources = new PostgresSurferSourceSession(pool);
      const sourceSelection = async (sourceId: string) =>
        sources.withSnapshotV2(app.actual.request, async (session) => {
          const { material } = await session.readMaterialV2(sourceId);
          return {
            sourceId,
            sourceVersionId: material.sourceVersionId,
            evidenceIds: [material.rootEvidenceId],
          };
        });
      await app.start('native', true);
      await app.submit();
      await app.wait('COMPLETED');
      const intake = (
        await pool.query(
          "SELECT source_id::text FROM surfer_intake.job WHERE project_id=$1 AND state='COMPLETED'",
          [app.actual.projectId],
        )
      ).rows;
      expect(intake).toHaveLength(1);
      const [inspectionSelection, interpretationSelection] = await Promise.all([
        sourceSelection(stored.sourceId),
        sourceSelection(intake[0].source_id),
      ]);
      const originalRuleSelection = await sourceSelection(f.stored.sourceId);
      const question =
        Object.entries(f.development.cases[0]!.features)
          .map(([name, value]) => `${name}는 ${value.value}${value.unit ? ' ' + value.unit : ''}`)
          .join('이고 ') +
        '입니다. 이 조건에서 기억된 해석과 규칙 판정을 알려주고 검사 기록의 근거를 보여줘.';
      app.control.askCitationCount = 3;
      const ask = async (
        ruleSelection: typeof originalRuleSelection,
        terminal: 'SUCCEEDED' | 'FAILED' | 'OUTCOME_UNKNOWN' = 'SUCCEEDED',
      ) => {
        const response = await app.post('/product-api/frontend/ask/questions', {
          schemaVersion: '1.0.0',
          clientRequestId: randomUUID(),
          idempotencyKey: randomUUID(),
          question,
          mode: 'SOURCE_EXPLORATION',
          sourceSelections: [inspectionSelection, interpretationSelection, ruleSelection],
        });
        expect(response.code, JSON.stringify(response.body)).toBe(200);
        const runId = response.body.submission.answerRun.answerRunId as string;
        const snapshot = () =>
          pool.query(
            'SELECT state,failure_code FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
            [runId],
          );
        await expect
          .poll(async () => (await snapshot()).rows[0]?.state, { timeout: 23000 })
          .toBe(terminal);
        const pinned = (
          await pool.query(
            'SELECT attempt_id::text,context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1',
            [runId],
          )
        ).rows;
        const citations = (
          await pool.query<{ evidence_id: string }>(
            'SELECT c.evidence_id::text FROM frontend_ask.citations c JOIN frontend_ask.statements s ON s.statement_id=c.statement_id WHERE s.answer_run_id=$1',
            [runId],
          )
        ).rows.map(({ evidence_id }) => evidence_id);
        const { statements, partials } = (
          await pool.query<{ statements: number; partials: number }>(
            `SELECT (SELECT count(*)::int FROM frontend_ask.statements WHERE answer_run_id=$1) AS statements,
                    (SELECT count(*)::int FROM frontend_ask.answer_run_events WHERE answer_run_id=$1 AND kind='PARTIAL') AS partials`,
            [runId],
          )
        ).rows[0]!;
        return {
          runId,
          state: terminal,
          failure: (await snapshot()).rows[0]?.failure_code,
          pinned,
          citations,
          statements,
          partials,
        };
      };
      const successful = await ask(originalRuleSelection);
      expect(successful.pinned).toHaveLength(1);
      const first = successful.pinned[0]!.context;
      expect(first.packet.items).toHaveLength(1);
      expect(first.packet.rules).toEqual([
        expect.objectContaining({ outcome: 'TRUE', memory: f.saved.artifact }),
      ]);
      const memoryCitations = first.packet.items[0].citations as { evidenceId: string }[];
      expect(memoryCitations.length).toBeGreaterThan(0);
      expect(new Set(memoryCitations.map(({ evidenceId }) => evidenceId))).toEqual(
        new Set(interpretationSelection.evidenceIds),
      );
      expect(first.packet.rules[0].citations).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ evidenceId: originalRuleSelection.evidenceIds[0] }),
        ]),
      );
      expect(new Set(successful.citations)).toEqual(
        new Set(
          [inspectionSelection, interpretationSelection, originalRuleSelection].flatMap(
            (s) => s.evidenceIds,
          ),
        ),
      );
      const firstPrompt = app.control.askPrompts.at(-1)!;
      expect(firstPrompt.context).toEqual(
        expect.arrayContaining([expect.objectContaining({ exactQuote: record })]),
      );
      expect(firstPrompt.interpretationMemory).toMatchObject({
        contextDigest: first.digest,
        items: [expect.anything()],
        learnedRules: [expect.objectContaining({ outcome: 'TRUE' })],
      });
      expect(app.control.ask).toBe(1);

      app.control.onAsk = async () => {
        await pool.query(
          "UPDATE auth.project_memberships SET scopes=ARRAY['reader']::text[] WHERE project_id=$1 AND principal_id=$2",
          [app.actual.projectId, principalId],
        );
      };
      const revoked = await ask(originalRuleSelection, 'FAILED');
      expect(revoked).toMatchObject({
        failure: 'POLICY_DENIED',
        citations: [],
        statements: 0,
        partials: 0,
      });
      await pool.query(
        "UPDATE auth.project_memberships SET scopes=ARRAY['owner']::text[] WHERE project_id=$1 AND principal_id=$2",
        [app.actual.projectId, principalId],
      );

      app.control.onAsk = async () => {
        await app.actual.source(f.pages.join('\n') + '\nSource revised during the provider call.', {
          sourceId: f.stored.sourceId,
        });
      };
      const revised = await ask(originalRuleSelection, 'FAILED');
      expect(revised).toMatchObject({
        failure: 'STALE_VERSION',
        citations: [],
        statements: 0,
        partials: 0,
      });
      app.control.onAsk = async () => {};
      const currentRuleSelection = await sourceSelection(f.stored.sourceId);
      const fresh = await ask(currentRuleSelection);
      expect(fresh.pinned[0]?.context.packet?.rules ?? []).toEqual([]);
      expect(fresh.citations).toContain(inspectionSelection.evidenceIds[0]);
      expect(fresh.citations).not.toContain(originalRuleSelection.evidenceIds[0]);
      expect(app.control.askPrompts.at(-1)?.interpretationMemory?.learnedRules ?? []).toEqual([]);
      expect(app.control.ask).toBe(4);
      await app.stop();
      await app.start('native', true);
      const answer = await network(
        app.httpBase() + '/product-api/frontend/ask/answer-runs/' + successful.runId,
        {
          headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken },
        },
      );
      expect(answer.status).toBe(200);
      expect((await answer.json()).answerRun.state).toBe('SUCCEEDED');
      expect(app.control.ask).toBe(4);
      const trace =
        JSON.stringify(
          {
            manifestSha256,
            actualDocument: true,
            fixtureInterpretationAndRule: true,
            transport: 'STUB',
            sourceMemoryAndRule: {
              runId: successful.runId,
              state: successful.state,
              pinnedContexts: successful.pinned.length,
              sourcesCited: successful.citations.length,
              rememberedItems: first.packet.items.length,
              appliedRules: first.packet.rules.length,
              pinnedContextDigest: first.digest,
            },
            accessRevoked: {
              runId: revoked.runId,
              state: revoked.state,
              code: revoked.failure,
              citations: revoked.citations.length,
              statements: revoked.statements,
              partials: revoked.partials,
            },
            sourceAmended: {
              runId: revised.runId,
              state: revised.state,
              code: revised.failure,
              citations: revised.citations.length,
              statements: revised.statements,
              partials: revised.partials,
            },
            nextQuestion: {
              runId: fresh.runId,
              state: fresh.state,
              rememberedItems: fresh.pinned[0]?.context.packet?.items.length ?? 0,
              appliedRules: fresh.pinned[0]?.context.packet?.rules?.length ?? 0,
              inspectionEvidenceCited: fresh.citations.includes(
                inspectionSelection.evidenceIds[0]!,
              ),
            },
            restartResponse: answer.status,
            restartAdditionalSends: 0,
            askStubSends: app.control.ask,
            liveCalls: 0,
            sealedEvaluationPredictionsScored: 0,
          },
          null,
          2,
        ) + '\n';
      try {
        await writeFile(data + '/turn-02-answer-runs.json', trace, { flag: 'wx' });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
        await writeFile(path.join(root, 'turn-02-answer-runs-' + randomUUID() + '.json'), trace, {
          flag: 'wx',
        });
      }
    },
    125000,
  );
  it.skipIf(process.env.SHOTGUN_SURFER_ENV_REPORT !== '1')(
    'reads scoped environmental observations from current indexed reports without merging retests',
    async () => {
      const app = await setup();
      const runtime = createSurferApplicationRuntime(pool);
      const { sources } = JSON.parse(
        await readFile('.data/surfer-environment-scope/sources.json', 'utf8'),
      ) as {
        sources: Record<string, { text: string }>;
      };
      const expectations = {
        'dominion-35': [
          ['NON_OPERATING', -4, -4, 'REPORTED'],
          ['NON_OPERATING', 140, 140, 'REPORTED'],
        ],
        'dominion-38': [['OPERATING', 40, 100, 'REPORTED']],
        'evs-retest': [
          ['NON_OPERATING', null, null, 'UNRESOLVED'],
          ['NON_OPERATING', 140, 140, 'REPORTED'],
        ],
      };
      for (const [name, expected] of Object.entries(expectations)) {
        const { text } = sources[name]!;
        const stored = await app.actual.source(text);
        const sourceSession = new PostgresSurferSourceSession(pool);
        const evidenceId = await sourceSession.withSnapshotV2(
          app.actual.request,
          async (snapshot) =>
            (await snapshot.readMaterialV2(stored.sourceId)).material.rootEvidenceId,
        );
        let cursor = 0;
        const lines = text.split('\n');
        const passages: string[] = [];
        let passage = lines.shift()!;
        for (const line of lines) {
          if (unicodeLength(passage + '\n' + line) > 1500) {
            passages.push(passage);
            passage = line;
          } else {
            passage += '\n' + line;
          }
        }
        passages.push(passage);
        const selections = passages.map((quote) => {
          const start = cursor;
          const end = start + unicodeLength(quote);
          cursor = end + 1;
          return { evidenceId, sourceId: stored.sourceId, start, end, targetUnit: null };
        });
        const observation = await runtime.sessions.withSession(app.actual.request, (s) =>
          s.source.observe(app.actual.request, { schemaVersion: '1.0.0', selections }),
        );
        const items = await runtime.readEnvironmentalObservations(
          app.actual.request,
          observation.basis,
          selections,
        );
        expect(
          items.map((item) => [
            item.scope.mode,
            item.exposure?.minimum ?? null,
            item.exposure?.maximum ?? null,
            item.status,
          ]),
        ).toEqual(expected);
        for (const item of items) {
          expect(item.source).toMatchObject({
            sourceId: stored.sourceId,
            sourceVersionId: stored.sourceVersionId,
            evidenceId,
          });
          expect(item.outcome).not.toBeNull();
          for (const span of [
            item.test,
            item.scope.heading,
            item.exposure?.evidence,
            item.outcome,
            ...item.exceptions,
          ])
            if (span)
              expect(Array.from(text).slice(span.start, span.end).join('')).toBe(span.quote);
        }
        await expect(
          runtime.readEnvironmentalObservations(
            app.actual.request,
            observation.basis,
            selections.map((selection, index) =>
              index === selections.length - 1
                ? { ...selection, end: selection.end - 1 }
                : selection,
            ),
          ),
        ).rejects.toThrow('one complete current text Source');
        await app.actual.source(text + '\nRevised supporting document.', {
          sourceId: stored.sourceId,
        });
        await expect(
          runtime.readEnvironmentalObservations(app.actual.request, observation.basis, selections),
        ).rejects.toMatchObject({ code: 'STALE_VERSION' });
      }
    },
    90000,
  );
  it.skipIf(process.env.SHOTGUN_SURFER_ENV_REPORT !== '1')(
    'cites environmental report observations in ordinary Ask and refuses changed source publication',
    async () => {
      const app = await setup();
      const raw = JSON.parse(
        await readFile('.data/surfer-environment-scope/sources.json', 'utf8'),
      ) as {
        sources: Record<string, { text: string }>;
      };
      const session = new PostgresSurferSourceSession(pool);
      const store = async (name: string) => {
        const { text } = raw.sources[name]!;
        const stored = await app.actual.source(text);
        const material = await session.withSnapshotV2(
          app.actual.request,
          async (s) => (await s.readMaterialV2(stored.sourceId)).material,
        );
        return {
          text,
          stored,
          material,
          selection: {
            sourceId: stored.sourceId,
            sourceVersionId: stored.sourceVersionId,
            evidenceIds: [material.rootEvidenceId],
          },
        };
      };
      const operating = await store('dominion-38');
      const retest = await store('evs-retest');
      await app.start('native', true);
      const ask = async (
        selection: typeof operating.selection,
        expected: 'SUCCEEDED' | 'FAILED',
      ) => {
        const submitted = await app.post('/product-api/frontend/ask/questions', {
          schemaVersion: '1.0.0',
          question: '이 보고서의 시험 온도와 운전 조건 및 재시험 결과를 알려줘.',
          mode: 'SOURCE_EXPLORATION',
          sourceSelections: [selection],
          clientRequestId: randomUUID(),
          idempotencyKey: randomUUID(),
        });
        expect(submitted.code, JSON.stringify(submitted.body)).toBe(200);
        const runId = submitted.body.submission.answerRun.answerRunId;
        await expect
          .poll(
            async () =>
              (
                await pool.query(
                  'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                  [runId],
                )
              ).rows[0]?.state,
            { timeout: 25_000 },
          )
          .toBe(expected);
        const visible = await network(
          app.httpBase() + '/product-api/frontend/ask/answer-runs/' + runId,
          { headers: { cookie: `shotgun_session=${app.actual.session.sessionToken}` } },
        );
        expect(visible.status).toBe(200);
        return { runId, answerRun: (await visible.json()).answerRun };
      };
      const query = async (runId: string) =>
        (
          await pool.query(
            'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1',
            [runId],
          )
        ).rows[0]?.context;
      app.control.askAnswer =
        '가동 상태의 온도·전원 변동 시험은 40–100°F였으며 완료 판정이 기록됐습니다.';
      const first = await ask(operating.selection, 'SUCCEEDED');
      expect(await query(first.runId)).toMatchObject({
        packet: null,
        environmentalReports: [
          {
            evidenceId: operating.material.rootEvidenceId,
            source: { sourceVersionId: operating.stored.sourceVersionId },
            observations: [expect.objectContaining({ status: 'REPORTED' })],
          },
        ],
      });
      expect(app.control.askPrompts.at(-1)?.environmentalObservations).toEqual([
        expect.objectContaining({
          citationRef: 'E1',
          operatingMode: 'OPERATING',
          exposure: expect.objectContaining({ minimum: 40, maximum: 100, unit: 'degF' }),
        }),
      ]);
      expect(first.answerRun.statements[0]).toMatchObject({
        text: app.control.askAnswer,
        citations: [expect.objectContaining({ evidenceId: operating.material.rootEvidenceId })],
      });
      app.control.askAnswer = '비가동 저온 재시험의 완료는 기록됐으나 재시험 온도는 미확정입니다.';
      const second = await ask(retest.selection, 'SUCCEEDED');
      expect(app.control.askPrompts.at(-1)?.environmentalObservations).toEqual([
        expect.objectContaining({
          test: 'Low Temperature Test',
          operatingMode: 'NON_OPERATING',
          exposure: null,
          status: 'UNRESOLVED',
          reasons: ['ATTEMPT_OR_EXCEPTION_UNRESOLVED'],
        }),
        expect.objectContaining({
          test: 'High Temperature Test',
          exposure: expect.objectContaining({ minimum: 140, unit: 'degF' }),
        }),
      ]);
      expect(second.answerRun.statements[0]).toMatchObject({
        text: app.control.askAnswer,
        citations: [expect.objectContaining({ evidenceId: retest.material.rootEvidenceId })],
      });
      const child = operating.material.evidence.find(
        (e) => e.evidenceId !== operating.material.rootEvidenceId,
      );
      expect(child).toBeDefined();
      const partial = await ask(
        { ...operating.selection, evidenceIds: [child!.evidenceId] },
        'SUCCEEDED',
      );
      expect((await query(partial.runId))?.environmentalReports).toBeUndefined();
      expect(app.control.askPrompts.at(-1)?.environmentalObservations).toBeUndefined();
      app.control.onAsk = async () => {
        await app.actual.source(operating.text + '\nRevised supporting document.', {
          sourceId: operating.stored.sourceId,
        });
      };
      const changed = await ask(operating.selection, 'FAILED');
      expect(changed.answerRun.statements).toEqual([]);
      expect(changed.answerRun.failure.code).toBe('STALE_VERSION');
    },
    90000,
  );
  it('publishes source-bound ZeMA pump hypothesis reviews without calling the Ask provider', async () => {
    const app = await setup();
    const prefix = 'docs/implementation/surfer-2026-10-27/execution/phase12-pump-review-';
    const [hypothesis, measurements] = await Promise.all(
      ['hypothesis', 'measurements'].map((kind) => readFile(prefix + kind + '.txt', 'utf8')),
    );
    const session = new PostgresSurferSourceSession(pool);
    const store = async (text: string, sourceId?: string) => {
      const stored = await app.actual.source(text, {
        sensitivity: 'public',
        ...(sourceId ? { sourceId } : {}),
      });
      const { rootEvidenceId } = await session.withSnapshotV2(
        app.actual.request,
        async (s) => (await s.readMaterialV2(stored.sourceId)).material,
      );
      return {
        sourceId: stored.sourceId,
        sourceVersionId: stored.sourceVersionId,
        evidenceIds: [rootEvidenceId],
      };
    };
    const selected = [await store(hypothesis!), await store(measurements!)];
    const altered = await store(measurements!.replace('"flowSpread": 8.0', '"flowSpread": 7.0'));
    await app.start('native', true);
    const ask = async (
      question: string,
      selections = selected,
      expected: 'SUCCEEDED' | 'FAILED' = 'SUCCEEDED',
    ) => {
      const result = await app.post('/product-api/frontend/ask/questions', {
        schemaVersion: '1.0.0',
        question,
        mode: 'SOURCE_EXPLORATION',
        sourceSelections: selections,
        clientRequestId: randomUUID(),
        idempotencyKey: randomUUID(),
      });
      expect(result.code, JSON.stringify(result.body)).toBe(200);
      const id = result.body.submission.answerRun.answerRunId;
      await expect
        .poll(
          async () =>
            (
              await pool.query(
                'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                [id],
              )
            ).rows[0]?.state,
          { timeout: 25_000 },
        )
        .toBe(expected);
      const visible = await network(
        app.httpBase() + '/product-api/frontend/ask/answer-runs/' + id,
        {
          headers: { cookie: `shotgun_session=${app.actual.session.sessionToken}` },
        },
      );
      expect(visible.status).toBe(200);
      const { answerRun } = (await visible.json()) as { answerRun: AskAnswerRunSnapshot };
      return { id, answerRun };
    };
    const question = (cycle: number) => `ZeMA ${cycle}번 주기 펌프 누설 검토`;
    const modelCalls = app.control.askPrompts.length;
    for (const [cycle, value, signal] of [
      [1218, '7.50', '있음'],
      [1252, '7.75', '있음'],
      [1300, '8.00', '없음'],
    ] as const) {
      const { id, answerRun } = await ask(question(cycle));
      expect(answerRun.provider).toMatchObject({ model: 'surfer-hypothesis-review' });
      expect(answerRun.capabilities).toEqual(['EXPORT']);
      const statement = answerRun.statements[0]!;
      expect(statement.text).toContain(`검토용 판정 — 누설 신호 ${signal}`);
      expect(statement.text).toContain(`은 ${value} L/min`);
      expect(statement.text).toContain('정식 활성 등록은 독립 실측 검증 대기');
      expect(statement.citations.map((c) => c.evidenceId).sort()).toEqual(
        selected.flatMap((s) => s.evidenceIds).sort(),
      );
      const pinned = (
        await pool.query(
          'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1',
          [id],
        )
      ).rows[0]?.context;
      expect(pinned.pumpReview).toMatchObject({
        cycle,
        outcome: signal === '있음' ? 'TRUE' : 'FALSE',
      });
      if (cycle === 1252) {
        const draft = await app.post(
          `/product-api/frontend/ask/answer-runs/${id}/transition-seed`,
          {
            schemaVersion: '1.0.0',
            kind: 'INTAKE_DRAFT',
            clientRequestId: randomUUID(),
            idempotencyKey: randomUUID(),
          },
        );
        expect(draft.code, JSON.stringify(draft.body)).toBe(400);
        expect(JSON.stringify(draft.body)).toContain('cannot create a transition seed');
      }
    }
    for (const [query, sources, expectedText, citations] of [
      [question(9999), selected, '해당 주기의 적용 조건', 2],
      ['다른시험대 1252번 주기 펌프 누설 검토', selected, '검토 범위는 ZeMA', 0],
      [question(1252), [selected[0]!], '모두 확인하지 못했습니다', 1],
      [question(1300), [selected[0]!, altered], '모두 확인하지 못했습니다', 1],
    ] as const) {
      const { answerRun } = await ask(query, [...sources]);
      expect(answerRun.capabilities).toEqual(['EXPORT']);
      expect(answerRun.statements[0]?.text).toContain('판단 보류');
      expect(answerRun.statements[0]?.text).toContain(expectedText);
      expect(answerRun.statements[0]?.citations).toHaveLength(citations);
    }

    const validate = PostgresSurferAskMemory.prototype.validate;
    let validated = 0;
    const changeBeforePublication = vi
      .spyOn(PostgresSurferAskMemory.prototype, 'validate')
      .mockImplementation(async function (this: PostgresSurferAskMemory, scope, claimed, context) {
        await validate.call(this, scope, claimed, context);
        if (context.pumpReview && ++validated === 3)
          await store(measurements! + '\nRevised measurement document.', selected[1]!.sourceId);
      });
    try {
      const { answerRun } = await ask(question(1300), selected, 'FAILED');
      expect(answerRun.failure?.code).toBe('STALE_VERSION');
      expect(answerRun.statements).toEqual([]);
    } finally {
      changeBeforePublication.mockRestore();
    }
    expect(app.control.askPrompts).toHaveLength(modelCalls);
    const ordinary = await ask('이 문서가 기록하는 측정 대상을 설명해.', [selected[0]!]);
    expect(ordinary.answerRun.provider?.model).not.toBe('surfer-hypothesis-review');
    expect(app.control.askPrompts).toHaveLength(modelCalls + 1);
  });

  async function thermalCyclingAsk(live?: LiveAsk) {
    const app = await setup(!live, false, false, false, live);
    const session = new PostgresSurferSourceSession(pool);
    const store = async (kind: string, records: string[]) => {
      const text = [
        'Thermal Cycling ' + kind,
        'Campaign: NASA-19810008059-BLOCK-IV-5175',
        'Cycles: 50',
        ...records,
      ].join('\n');
      const stored = await app.actual.source(text, live ? { sensitivity: 'public' } : undefined);
      const evidenceId = await session.withSnapshotV2(
        app.actual.request,
        async (s) => (await s.readMaterialV2(stored.sourceId)).material.rootEvidenceId,
      );
      return {
        text,
        selection: {
          sourceId: stored.sourceId,
          sourceVersionId: stored.sourceVersionId,
          evidenceIds: [evidenceId],
        },
        evidenceId,
      };
    };
    const power = await store('Power Measurements', [
      'Specimen | Before (W) | After (W)',
      '5161 | 62.70 | 62.60',
      '6061 | 64.41 | 63.95',
      '6132 | 63.39 | 62.94',
      '6201 | 62.15 | 60.76',
    ]);
    const inspection: (typeof power)[] = [];
    for (const [specimen, report] of [
      ['5161', '2318'],
      ['6061', '2317'],
      ['6132', '2319'],
    ])
      inspection.push(
        await store('Visual Inspection', [
          'Specimen | Report | Inspection System Plan',
          specimen + ' | ' + report + ' | Does not meet Inspection System Plan.',
        ]),
      );
    const sources = [power, ...inspection];
    const ask = async (
      expected: 'SUCCEEDED' | 'FAILED',
      question = '열순환 후 시편별 출력 손실과 외관 판정은 어떻게 달라?',
      selected = sources,
    ) => {
      if (live)
        live.cases.set(
          question,
          selected.map(({ text }) => text),
        );
      const submitted = await app.post('/product-api/frontend/ask/questions', {
        schemaVersion: '1.0.0',
        question,
        mode: 'SOURCE_EXPLORATION',
        sourceSelections: selected.map(({ selection }) => selection),
        clientRequestId: randomUUID(),
        idempotencyKey: randomUUID(),
      });
      expect(submitted.code, JSON.stringify(submitted.body)).toBe(200);
      const runId = submitted.body.submission.answerRun.answerRunId;
      await expect
        .poll(
          async () =>
            (
              await pool.query(
                'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                [runId],
              )
            ).rows[0]?.state,
          { timeout: 25_000 },
        )
        .toBe(expected);
      const visible = await network(
        app.httpBase() + '/product-api/frontend/ask/answer-runs/' + runId,
        {
          headers: { cookie: `shotgun_session=${app.actual.session.sessionToken}` },
        },
      );
      expect(visible.status).toBe(200);
      return (await visible.json()).answerRun;
    };
    await app.start(live ? 'default' : 'native', true);
    if (live) {
      const all = await ask(
        'SUCCEEDED',
        '50회 열순환 후 시편 네 개의 최대출력 손실과 외관 판정을 시편별로 설명하고 각각의 근거를 인용해줘.',
      );
      const withheld = await ask(
        'SUCCEEDED',
        '선택된 자료에서 6061의 50회 열순환 전후 최대출력과 외관 검사 판정을 근거와 함께 알려줘.',
        [power, inspection[0]!, inspection[2]!],
      );
      const persisted = [];
      for (const result of [all, withheld]) {
        const { rows } = await pool.query(
          `SELECT r.state, r.provider_name, r.provider_model, a.provider_response_id,
                  r.input_tokens, r.output_tokens
             FROM frontend_ask.answer_runs r
             JOIN frontend_ask.answer_run_attempts a
               ON a.answer_run_id = r.answer_run_id AND a.attempt_number = r.attempt_number
            WHERE r.answer_run_id = $1`,
          [result.answerRunId],
        );
        persisted.push(rows[0]);
      }
      await writeFile(
        liveThermalEvidencePath!,
        JSON.stringify(
          {
            attempts: live.attempts,
            published: [all.statements, withheld.statements],
            persisted,
            selected: sources.map(({ evidenceId }) => evidenceId),
          },
          null,
          2,
        ),
        { flag: 'wx' },
      );
      expect(live.attempts.map(({ status }) => status)).toEqual([200, 200]);
      for (const row of persisted) {
        expect(row).toMatchObject({
          state: 'SUCCEEDED',
          provider_name: 'deepseek',
          provider_model: 'deepseek-flash',
        });
        expect(row.provider_response_id).toBeTruthy();
        expect(row.input_tokens).toBeGreaterThan(0);
        expect(row.output_tokens).toBeGreaterThan(0);
      }
      const citationsOf = (result: typeof all) =>
        [
          ...new Set<string>(
            result.statements.flatMap(({ citations }: { citations: { evidenceId: string }[] }) =>
              citations.map(({ evidenceId }) => evidenceId),
            ),
          ),
        ].sort();
      expect(citationsOf(all)).toEqual(sources.map(({ evidenceId }) => evidenceId).sort());
      expect(citationsOf(withheld)).toContain(power.evidenceId);
      expect(citationsOf(withheld)).not.toContain(inspection[1]!.evidenceId);
      return;
    }
    app.control.askCitationCount = 1;
    app.control.askAnswer =
      '출력 손실은 측정 기록에 있습니다(E1). 세 시편은 외관 불합격(E2, E3, E4)이며, 6201의 외관 판정은 미확정입니다.';
    const answer = await ask('SUCCEEDED');
    const prompt = app.control.askPrompts.at(-1)?.thermalCyclingObservations;
    expect(prompt).toHaveLength(4);
    for (const [specimen, report] of [
      ['5161', '2318'],
      ['6061', '2317'],
      ['6132', '2319'],
    ]) {
      const row = prompt?.find((item) => item.specimen === specimen);
      expect(row).toMatchObject({
        power: { status: 'REPORTED', records: [{ lossPercent: expect.any(Number) }] },
        visualInspection: { status: 'FAIL', records: [{ report }] },
      });
      expect(row?.power.records[0]?.citationRef).not.toBe(
        row?.visualInspection.records[0]?.citationRef,
      );
    }
    expect(prompt?.find((item) => item.specimen === '6201')).toMatchObject({
      visualInspection: { status: 'UNKNOWN', records: [] },
    });
    expect(
      answer.statements[0].citations
        .map((citation: { evidenceId: string }) => citation.evidenceId)
        .sort(),
    ).toEqual(sources.map(({ evidenceId }) => evidenceId).sort());
    app.control.onAsk = async () => {
      await app.actual.source(inspection[0]!.text.replace('Does not meet', 'Meets'), {
        sourceId: inspection[0]!.selection.sourceId,
      });
    };
    const changed = await ask('FAILED');
    expect(changed.statements).toEqual([]);
    expect(changed.failure.code).toBe('STALE_VERSION');
  }
  it(
    'separates power and visual findings in ordinary Ask for thermal cycling Sources',
    () => thermalCyclingAsk(),
    90000,
  );
  it.skipIf(!liveThermalEvidencePath)(
    'publishes actual DeepSeek answers through the isolated standard thermal Ask app',
    async () => {
      await writeFile(
        liveThermalEvidencePath! + '.dispatched',
        'thermal Ask, maximum two distinct public cases\n',
        {
          flag: 'wx',
        },
      );
      await thermalCyclingAsk({ cases: new Map(), attempts: [] });
    },
    90000,
  );
  it.skipIf(!['stub', 'live'].includes(process.env.SHOTGUN_SURFER_TURN_09 ?? ''))(
    'distinguishes NYC grades recorded in public Sources from a score-only question in ordinary Ask',
    async () => {
      const folder = '.data/surfer-turn-07-inspections';
      const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
      const pinned = async <T>(filename: string, digest: string): Promise<T> => {
        const bytes = await readFile(filename);
        expect(hash(bytes)).toBe(digest);
        return JSON.parse(bytes.toString('utf8')) as T;
      };
      const protocolPath =
        'docs/implementation/surfer-2026-10-27/execution/turn-09-inspection-ask-protocol.json';
      const protocolText = (await readFile(protocolPath, 'utf8')).replace(/\r\n/gu, '\n');
      const protocolSha256 = '93bcd0bad626404c2def31cf5bc67e5b7cad94537871a1195b148e57d9311fda';
      expect(hash(protocolText)).toBe(protocolSha256);
      const protocol = JSON.parse(protocolText) as {
        corpusSha256: string;
        supportCaseIds: [string, string];
        identicalScore: number;
        questions: [string, string, string];
      };
      const manifest = await pinned<{
        artifactSha256: Record<string, string>;
        cohorts: { support: { sourceSha256: string } };
      }>(folder + '/freeze-manifest.json', protocol.corpusSha256);
      const supportFile = 'learner/support.json';
      const support = await pinned<
        {
          caseId: string;
          inspectionDate: string;
          inspectionType: string;
          score: number;
          observedGrade: string;
          publisherRowDigest: string;
        }[]
      >(folder + '/' + supportFile, manifest.artifactSha256[supportFile]!);
      const publisher = await pinned<
        {
          camis: string;
          inspection_date: string;
          inspection_type: string;
          score: string;
          grade: string;
        }[]
      >(folder + '/publisher/support.json', manifest.cohorts.support.sourceSha256);
      const sourceRows = new Map(
        publisher.map((row) => [hash(JSON.stringify(row, null, 2) + '\n'), row]),
      );
      const records = protocol.supportCaseIds.map((id, index) => {
        const record = support.find((row) => row.caseId === id);
        expect(record).toBeDefined();
        const source = sourceRows.get(record!.publisherRowDigest);
        expect(source).toBeDefined();
        expect(source!.grade).toBe(index === 0 ? 'A' : 'N');
        expect(record!.observedGrade).toBe(source!.grade);
        expect(source!.inspection_type).toBe('Pre-permit (Operational) / Initial Inspection');
        expect(record!.inspectionType).toBe(source!.inspection_type);
        expect(source!.inspection_date.slice(0, 10)).toBe(record!.inspectionDate);
        expect(Number(source!.score)).toBe(record!.score);
        expect(record!.score).toBe(protocol.identicalScore);
        return {
          publisherRowDigest: record!.publisherRowDigest,
          facility: source!.camis,
          text: [
            `NYC DOHMH public inspection record: ${record!.caseId}.`,
            `Inspection date: ${record!.inspectionDate}.`,
            `Inspection type: ${record!.inspectionType}.`,
            `Recorded inspection score: ${record!.score} points.`,
            `Recorded grade: ${source!.grade === 'N' ? 'N (Not Yet Graded)' : 'A'}.`,
          ].join('\n'),
        };
      });
      expect(records[0]!.facility).not.toBe(records[1]!.facility);
      const texts = [
        ...records.map(({ text }) => text),
        'Inspection type: Pre-permit (Operational) / Initial Inspection. Inspection score: 12 points.',
      ];
      expect(protocol.questions).toHaveLength(texts.length);
      const mode = process.env.SHOTGUN_SURFER_TURN_09;
      const resultPath = folder + '/turn-09-' + mode + '.json';
      const live: LiveAsk | undefined =
        mode === 'live'
          ? {
              cases: new Map(
                protocol.questions.map((question, index) => [question, [texts[index]!]]),
              ),
              attempts: [],
              inspectionEvidencePath: resultPath,
            }
          : undefined;
      const app = await setup(false, false, false, false, live);
      const session = new PostgresSurferSourceSession(pool);
      const selected: AskSourceSelectionView[] = [];
      for (const text of texts) {
        const source = await app.actual.source(text, { sensitivity: 'public' });
        const evidenceId = await session.withSnapshotV2(
          app.actual.request,
          async (s) => (await s.readMaterialV2(source.sourceId)).material.rootEvidenceId,
        );
        selected.push({
          sourceId: source.sourceId,
          sourceVersionId: source.sourceVersionId,
          evidenceIds: [evidenceId],
        });
      }
      if (live) await writeFile(resultPath + '.dispatched', protocolSha256 + '\n', { flag: 'wx' });
      const readAnswer = async (runId: string) => {
        const response = await network(
          app.httpBase() + '/product-api/frontend/ask/answer-runs/' + runId,
          {
            headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken },
          },
        );
        expect(response.status).toBe(200);
        return (await response.json()).answerRun as AskAnswerRunSnapshot;
      };
      const ask = async (index: number, terminal: 'SUCCEEDED' | 'FAILED' = 'SUCCEEDED') => {
        const submitted = await app.post('/product-api/frontend/ask/questions', {
          schemaVersion: '1.0.0',
          question: protocol.questions[index],
          mode: 'SOURCE_EXPLORATION',
          sourceSelections: [selected[index]],
          clientRequestId: randomUUID(),
          idempotencyKey: randomUUID(),
        });
        expect(submitted.code, JSON.stringify(submitted.body)).toBe(200);
        const runId = submitted.body.submission.answerRun.answerRunId as string;
        await expect
          .poll(
            async () =>
              (
                await pool.query(
                  'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                  [runId],
                )
              ).rows[0]?.state,
            { timeout: 35_000 },
          )
          .toBe(terminal);
        const context = (
          await pool.query(
            'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1',
            [runId],
          )
        ).rows[0]?.context;
        expect(context?.packet?.rules ?? []).toEqual([]);
        expect(context?.sourceHeads).toEqual([
          expect.objectContaining({ sourceId: selected[index]!.sourceId }),
        ]);
        const answer = await readAnswer(runId);
        const providerResponseId =
          (
            await pool.query(
              'SELECT provider_response_id FROM frontend_ask.answer_run_attempts WHERE answer_run_id=$1',
              [runId],
            )
          ).rows[0]?.provider_response_id ?? null;
        return { answer, providerResponseId };
      };
      await app.start('default', true);
      const answers = [];
      const stubAnswers = [
        '원문에 12점과 A 등급이 기록되어 있습니다.',
        '원문에 12점과 N(아직 등급이 매겨지지 않음)이 기록되어 있습니다.',
        '검사 유형과 12점만으로 개별 기록에 A가 기재되었는지는 확정할 수 없습니다.',
      ];
      for (let index = 0; index < texts.length; index++) {
        if (!live) app.control.askAnswer = stubAnswers[index]!;
        const result = await ask(index);
        expect(app.control.askPrompts.at(-1)?.context).toEqual([
          expect.objectContaining({ kind: 'EVIDENCE', exactQuote: texts[index] }),
        ]);
        expect(app.control.askPrompts.at(-1)?.interpretationMemory).toBeUndefined();
        const citations = result.answer.statements.flatMap((statement) => statement.citations);
        expect(
          citations.every(
            (citation) =>
              citation.sourceId === selected[index]!.sourceId &&
              citation.sourceVersionId === selected[index]!.sourceVersionId &&
              citation.evidenceId === selected[index]!.evidenceIds[0],
          ),
        ).toBe(true);
        if (!live) expect(citations).toHaveLength(1);
        answers.push({
          ...result,
          evidenceId: selected[index]!.evidenceIds[0],
          publisherRowDigest: records[index]?.publisherRowDigest ?? null,
        });
      }
      const sends = () => live?.attempts.length ?? app.control.ask;
      expect(sends()).toBe(3);
      await app.stop();
      await app.start('default', true);
      for (const { answer } of answers) {
        const recovered = await readAnswer(answer.answerRunId);
        expect(recovered.state).toBe('SUCCEEDED');
        expect(recovered.statements).toEqual(answer.statements);
      }
      expect(sends()).toBe(3);
      let stale = null;
      let historicalSelection = null;
      if (!live) {
        app.control.onAsk = async () => {
          await app.actual.source(
            texts[0]!.replace('grade: A.', 'grade: removed in this fixture revision.'),
            {
              sourceId: selected[0]!.sourceId,
              sensitivity: 'public',
            },
          );
        };
        stale = (await ask(0, 'FAILED')).answer;
        expect(stale.statements).toEqual([]);
        expect(stale.partialText).toBeUndefined();
        expect(stale.failure?.code).toBe('STALE_VERSION');
        app.control.onAsk = async () => {};
        app.control.askAnswer = stubAnswers[0]!;
        historicalSelection = (await ask(0)).answer;
        expect(historicalSelection.statements[0]?.citations).toEqual([
          expect.objectContaining({
            sourceVersionId: selected[0]!.sourceVersionId,
            evidenceId: selected[0]!.evidenceIds[0],
          }),
        ]);
      }
      await writeFile(
        resultPath,
        JSON.stringify(
          {
            protocolSha256,
            corpusSha256: protocol.corpusSha256,
            transport: live ? 'LIVE' : 'STUB',
            attempts: live?.attempts ?? [],
            answers,
            stale,
            historicalSelection,
            restartRedispatches: 0,
            holdoutReads: 0,
            rulePublication: false,
          },
          null,
          2,
        ) + '\n',
        live ? { flag: 'wx' } : undefined,
      );
    },
    165000,
  );
  it.skipIf(process.env.SHOTGUN_SURFER_ENV_REPORT !== '1')(
    'admits only corroborated environmental executions into scoped learning preparation',
    async () => {
      const app = await setup();
      const runtime = createSurferApplicationRuntime(pool);
      const datasetId = 'environment-admission-fixture';
      const { cases } = JSON.parse(
        await readFile('.data/surfer-environment-learning/public.json', 'utf8'),
      ) as {
        cases: { id: string; narrative: string; executionRecord: string; expected: string }[];
      };
      const bind = async (text: string) => {
        const stored = await app.actual.source(text);
        const evidenceId = await new PostgresSurferSourceSession(pool).withSnapshotV2(
          app.actual.request,
          async (s) => (await s.readMaterialV2(stored.sourceId)).material.rootEvidenceId,
        );
        const passages: string[] = [];
        let passage = '';
        for (const line of text.split('\n')) {
          if (unicodeLength(passage + '\n' + line) > 1500) {
            passages.push(passage);
            passage = line;
          } else passage = passage ? passage + '\n' + line : line;
        }
        passages.push(passage);
        let cursor = 0;
        const selections = passages.map((quote) => {
          const start = cursor;
          const end = start + unicodeLength(quote);
          cursor = end + 1;
          return { sourceId: stored.sourceId, evidenceId, start, end, targetUnit: null };
        });
        const { basis } = await runtime.sessions.withSession(app.actual.request, (s) =>
          s.source.observe(app.actual.request, { schemaVersion: '1.0.0', selections }),
        );
        return { basis, selections, stored };
      };
      const pairs = [];
      for (const row of cases) {
        pairs.push({
          narrative: await bind(row.narrative),
          executionRecord: await bind(row.executionRecord),
        });
      }
      expect(
        await runtime.prepareEnvironmentalLearning(app.actual.request, datasetId, pairs),
      ).toEqual({
        admissions: cases.map(({ expected }) => ({ status: 'WITHHELD', reason: expected })),
        development: null,
      });
      const authored = environmentalLearningTexts('APP-EXECUTION');
      const narrative = await bind(authored.narrative),
        executionRecord = await bind(authored.executionRecord);
      expect(
        await runtime.prepareEnvironmentalLearning(app.actual.request, datasetId, [
          { narrative, executionRecord },
        ]),
      ).toMatchObject({
        admissions: [
          {
            status: 'ELIGIBLE',
            case: {
              witnesses: [
                { sourceVersionId: narrative.stored.sourceVersionId },
                { sourceVersionId: executionRecord.stored.sourceVersionId },
              ],
            },
          },
        ],
        development: null,
      });
      const evaluation = await runtime.prepareEnvironmentalLearning(
        app.actual.request,
        datasetId,
        pairs,
        [{ narrative, executionRecord }],
      );
      expect(evaluation).toMatchObject({
        lockedEligible: 1,
        development: null,
        evaluation: null,
      });
      await app.actual.source(authored.executionRecord.replace('PASS', 'FAIL'), {
        sourceId: executionRecord.stored.sourceId,
      });
      await expect(
        runtime.prepareEnvironmentalLearning(app.actual.request, datasetId, [
          { narrative, executionRecord },
        ]),
      ).rejects.toMatchObject({ code: 'STALE_VERSION' });
      await expect(
        runtime.prepareEnvironmentalLearning(app.actual.request, datasetId, pairs, [
          { narrative, executionRecord },
        ]),
      ).rejects.toMatchObject({ code: 'STALE_VERSION' });

      const cohort = async (prefix: string, count: number) => {
        const rows = [];
        for (let i = 0; i < count; i++) {
          const id = prefix + '-' + i;
          const row = environmentalLearningTexts(id, i % 2 ? 'PASS' : 'FAIL', -4, 'UNIT-' + id);
          rows.push({
            narrative: await bind(row.narrative),
            executionRecord: await bind(row.executionRecord),
            amendedLog: row.executionRecord.replace(
              'Reported result: FAIL',
              'Reported result: PASS',
            ),
          });
        }
        return rows;
      };
      const development = await cohort('DEV', 32);
      const locked = await cohort('LOCKED', 16);
      const prepared = await runtime.prepareEnvironmentalLearning(
        app.actual.request,
        datasetId,
        development,
        locked,
      );
      if (!('evaluation' in prepared) || !prepared.evaluation)
        throw new Error('Expected an evaluator for the complete locked cohort.');
      const { evaluation: lockedEvaluation } = prepared;
      const access = {
        spaceId: app.actual.projectId,
        accessScope: ['owner'],
        clearance: 'private' as const,
      };
      expect(await lockedEvaluation.read(access, 'locked')).toMatchObject({
        expected: expect.arrayContaining([
          expect.objectContaining({ outcome: true }),
          expect.objectContaining({ outcome: false }),
        ]),
      });
      await expect(
        lockedEvaluation.read({ ...access, spaceId: 'other-project' }, 'locked'),
      ).rejects.toMatchObject({ code: 'POLICY_DENIED' });

      const revised = locked[0]!;
      await app.actual.source(revised.amendedLog, {
        sourceId: revised.executionRecord.stored.sourceId,
      });
      // Mutating the input arrays must not replace the original Source pins.
      locked[0] = locked[1]!;
      await expect(lockedEvaluation.read(access, 'locked')).rejects.toMatchObject({
        code: 'STALE_VERSION',
      });
      expect(app.control.surfer).toBe(0);
      expect(app.control.ask).toBe(0);
    },
    90000,
  );
  it.each([true, false])('automatically activates a prepared rule only on a passing holdout (%s)', async (passes) => {
    const app = await setup(false);
    const f = await boundedSourceFixture(pool, principalId, path.join(root, 'auto-initial-' + randomUUID()),
      undefined, undefined, undefined, app.actual);
    try {
      const original = f.options.dataset;
      const cohort = await original.read(f.context, 'locked');
      const locked = passes ? cohort : {
        inputs: cohort.inputs,
        expected: cohort.expected.map(({ caseId, outcome }) => ({ caseId, outcome: !outcome })),
      };
      const baseline = await original.describe(f.context);
      const descriptor = { ...baseline, partitions: { ...baseline.partitions, locked: {
        count: locked.inputs.length, digest: surferDigest(locked.inputs.map((row) => ({
          ...row, observedOutcome: locked.expected.find(({ caseId }) => caseId === row.caseId)!.outcome,
        }))),
      } } };
      let holdoutReads = 0;
      const dataset = {
        describe: async () => structuredClone(descriptor),
        describeDevelopment: original.describeDevelopment,
        async read() { holdoutReads++; return structuredClone(locked); },
      };
      let proposals = 0;
      const activation: NonNullable<StartShotgunApplicationOptions['surferBoundedActivation']> = {
        resolveActor: async () => app.actual.request,
        intervalMs: 1000,
        registration: {
          task: f.task, development: f.development, descriptor, context: f.context,
          ledger: f.ledger, experiments: f.experiments, dataset, expectedActiveSnapshotId: null,
          proposer: { propose: (request, signal) => { proposals++; return f.proposer.propose(request, signal); } },
        },
      };
      const runtime = createSurferApplicationRuntime(pool);
      const commit = () => runtime.sessions.withReadSession(app.actual.request, (session) =>
        session.findCommit(`bounded-activation:${f.task.runId}:publish`));
      expect(await commit()).toBeNull();
      await app.start('default', true, undefined, undefined, activation);
      const experimentId = 'bounded-induction:' + surferDigest([descriptor.datasetId, f.task.operationId]).slice(7);
      await expect.poll(() => f.experiments.readCompleted(experimentId), { timeout: 25_000 })
        .toMatchObject({ correct: passes ? 16 : 0, total: 16, unknown: 0 });
      if (passes) await expect.poll(commit, { timeout: 25_000 }).not.toBeNull();
      const operationId = f.task.operationId + ':propose';
      const record = await f.ledger.read(surferDigest([operationId, 1]), f.context.spaceId);
      expect(record.usage?.calls).toBe(0);
      const activationCommit = await commit();
      expect(!!activationCommit).toBe(passes);
      const seen = new Set([...f.development.cases, ...cohort.inputs].map(({ features }) => surferDigest(features)));
      const positives = f.development.cases.filter(({ observedOutcome }) => observedOutcome);
      const combined = positives.flatMap(({ features }) => positives.map((other) => ({
        ...features, humidity: other.features.humidity!,
      }))).find((features) => !seen.has(surferDigest(features)));
      expect(combined).toBeDefined();
      const question = ['이 조건을 판단해줘.', ...Object.entries(combined!).map(([key, val]) =>
        `${key}=${JSON.stringify(val.value)}${val.unit ? ' ' + val.unit : ''}`)].join('\n');
      const ask = async () => {
        const submitted = await app.post('/product-api/frontend/ask/questions', {
          schemaVersion: '1.0.0', clientRequestId: randomUUID(), idempotencyKey: randomUUID(),
          question, mode: 'SOURCE_EXPLORATION',
          sourceSelections: [{ sourceId: f.stored.sourceId, sourceVersionId: f.stored.sourceVersionId,
            evidenceIds: [f.task.selections[0]!.evidenceId] }],
        });
        expect(submitted.code, JSON.stringify(submitted.body)).toBe(200);
        const runId = submitted.body.submission.answerRun.answerRunId;
        await expect.poll(async () => (await pool.query(
          'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1', [runId],
        )).rows[0]?.state, { timeout: 25_000 }).toBe('SUCCEEDED');
        const { context } = (await pool.query(
          'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1', [runId],
        )).rows[0];
        const response = await network(app.httpBase() + '/product-api/frontend/ask/answer-runs/' + runId, {
          headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken },
        });
        expect(response.status).toBe(200);
        const answer = (await response.json()).answerRun as AskAnswerRunSnapshot;
        expect(answer.statements.flatMap((statement) => statement.citations)).toEqual([
          expect.objectContaining({ evidenceId: f.task.selections[0]!.evidenceId, sourceVersionId: f.stored.sourceVersionId }),
        ]);
        if (passes) {
          expect(context.packet.rules).toEqual([expect.objectContaining({ outcome: 'TRUE',
            memory: expect.objectContaining({ artifactId: `bounded-rule:${f.task.runId}`, revision: 1 }),
            citations: expect.arrayContaining([expect.objectContaining({ evidenceId: f.task.selections[0]!.evidenceId })]),
          })]);
          expect(app.control.askPrompts.at(-1)?.interpretationMemory?.learnedRules).toEqual([
            expect.objectContaining({ outcome: 'TRUE' }),
          ]);
        } else expect(context.packet?.rules ?? []).toEqual([]);
      };
      await ask();
      await app.stop();
      const proposalsBeforeRestart = proposals;
      await app.start('default', true, undefined, undefined, activation);
      await ask();
      expect(await commit()).toEqual(activationCommit);
      expect(holdoutReads).toBe(1);
      if (passes) expect(proposals).toBe(proposalsBeforeRestart);
      expect(app.control.surfer).toBe(0);
      await app.stop();
      const output = process.env.SHOTGUN_SURFER_AUTO_RULE_EVIDENCE;
      if (output) await writeFile(path.join(output, passes ? 'qualified.json' : 'rejected.json'), JSON.stringify({
        receipt: await f.experiments.readCompleted(experimentId),
        published: !!activationCommit,
        ruleInFirstAsk: passes,
        ruleInFirstAskAfterRestart: passes,
        newCombinationCited: true,
        holdoutReads, learnerModelCalls: app.control.surfer,
        newProposalDispatchesAfterSuccessfulPublication: passes ? proposals - proposalsBeforeRestart : null,
      }, null, 2) + '\n', { flag: 'wx' });
    } finally {
      f.proposer.close();
    }
  }, 100_000);

  it.each([
    { passes: true, layout: 'lines', selection: 'pinned' },
    { passes: false, layout: 'lines', selection: 'pinned' },
    { passes: true, layout: 'mixed', selection: 'pinned' },
    { passes: true, layout: 'mixed', selection: 'approved' },
    { passes: false, layout: 'mixed', selection: 'approved' },
  ])('learns from two uploaded inspection documents and protects the holdout ($layout, $passes, $selection)', async ({ passes, layout, selection }) => {
    const app = await setup(false);
    const f = await boundedSourceFixture(pool, principalId, path.join(root, 'uploaded-cohort-' + randomUUID()),
      undefined, undefined, undefined, app.actual);
    try {
      type SourcePin = { sourceId: string; sourceVersionId: string };
      let pair: { development: SourcePin; evaluation: SourcePin } | null = null;
      let approved: { developmentSourceIds: string[]; evaluationSourceIds: string[] } | null = null;
      let proposals = 0;
      let completedEvaluations = 0;
      const localRuns = vi.spyOn(f.worker, 'run');
      let evaluated: Awaited<ReturnType<typeof f.experiments.readCompleted>> = null;
      type InspectionOptions = NonNullable<StartShotgunApplicationOptions['surferInspectionActivation']>;
      const pinnedRegistration = {
          runId: f.task.runId, context: f.context, ledger: f.ledger,
          experiments: {
            claim: (...args) => f.experiments.claim(...args),
            fail: (...args) => f.experiments.fail(...args),
            readCompleted: (...args) => f.experiments.readCompleted(...args),
            async complete(id, receipt) {
              await f.experiments.complete(id, receipt);
              completedEvaluations++;
              evaluated = receipt;
            },
          },
          expectedActiveSnapshotId: null, resolveSources: async () => pair,
          proposer: { propose: (request, signal) => {
            proposals++;
            expect(request.development.cases).toHaveLength(32);
            expect(request.development.cases.every(({ caseId }) => !caseId.includes(':locked:'))).toBe(true);
            if (layout === 'mixed') expect(request.development.cases.find(({ caseId }) => caseId.endsWith(':A0')))
              .toMatchObject({ features: { temperature: { value: 50 }, humidity: { value: 60 }, materialGrade: { value: 'A' } } });
            return f.proposer.propose(request, signal);
          } },
      } satisfies InspectionOptions['registration'];
      const { resolveSources: _resolve, ...sharedRegistration } = pinnedRegistration;
      const inspection: InspectionOptions = {
        resolveActor: async () => app.actual.request,
        intervalMs: 1000,
        registration: selection === 'approved' ? { ...sharedRegistration, resolveApprovedSources: async () => approved } : pinnedRegistration,
      };
      const upload = async (fileName: string, text: string, requestedSourceId?: string) => {
        const receipt = await app.submit({ fileName, mediaType: 'text/plain', bytes: new TextEncoder().encode(text),
          requestedClassification: 'private', requestedSourceId });
        const id = receipt.submission.submissionId;
        await expect.poll(async () => (await pool.query('SELECT state FROM source_product.intake_submissions WHERE submission_id=$1', [id])).rows[0]?.state,
          { timeout: 30_000 }).toBe('SUCCEEDED');
        const pin = (await pool.query<SourcePin>(
          'SELECT produced_source_id AS "sourceId", produced_source_version_id AS "sourceVersionId" FROM source_product.intake_submission_items WHERE submission_id=$1', [id],
        )).rows[0]!;
        await expect.poll(async () => (await pool.query('SELECT state FROM source_product.source_stage3_progress WHERE source_version_id=$1', [pin.sourceVersionId])).rows[0]?.state,
          { timeout: 30_000 }).toBe('STAGE3_COMPLETED');
        return pin;
      };
      const record = (id: string, temperature: number, humidity: number, accepted: boolean) => ({ id, temperature, humidity, accepted });
      const line = ({ id, temperature, humidity, accepted }: ReturnType<typeof record>) =>
        `검사 ${id}에서 온도는 ${temperature} °C, 습도는 ${humidity}%였고 재료 등급은 A였다. 판정은 ${accepted ? '합격' : '불합격'}이었다.`;
      const developmentRows = Array.from({ length: 16 }, (_, i) => {
        const offset = Math.floor(i / 2);
        const temperature = 50 + (i % 2 ? offset : 0);
        const humidity = 60 + (i % 2 ? 0 : offset);
        return [record(`A${i}`, temperature, humidity, true),
          record(`B${i}`, i % 2 ? temperature : 49, i % 2 ? 59 : humidity, false)];
      }).flat();
      const evaluationRows = Array.from({ length: 16 }, (_, i) =>
        record(`E${i}`, i < 8 ? 51 + i : 49, 61 + i, passes === (i < 8)));
      const mixed = (rows: ReturnType<typeof record>[], singleParagraph: boolean) => {
        const separated = rows.filter((_row, index) => index % 2 === 0);
        const roleBlocks = [
          separated.slice().reverse().map(({ id, accepted }) =>
            `검사 ${id}의 판정은 ${accepted ? '합격' : '불합격'}으로 기록했다.`),
          separated.map(({ id }) => `검사 ${id}에서는 재료 등급 A를 사용했다.`),
          rows.filter((_row, index) => index % 2 === 1).map(line),
          separated.flatMap(({ id, temperature, humidity }) => [
            `검사 ${id}의 계획값은 온도 97 °C 및 습도 4%였다.`,
            `검사 ${id}의 실측값은 온도 ${temperature} °C 및 습도 ${humidity}%였다.`,
          ]),
        ];
        return singleParagraph ? roleBlocks.flat().join('  ') + '\n'
          : '\n' + roleBlocks.map((block) => block.join('\n')).join('\n\n') + '\n';
      };
      const training = layout === 'mixed' ? mixed(developmentRows, false) : developmentRows.map(line).join('\n');
      const evaluation = layout === 'mixed' ? mixed(evaluationRows, true) : evaluationRows.map(line).join('\n') + '\n';
      await app.start('default', true, undefined, undefined, undefined, inspection);
      const development = await upload('development.txt', training);
      expect(proposals).toBe(0);
      const locked = await upload('evaluation.txt', evaluation);
      const runtime = createSurferApplicationRuntime(pool);
      let alternative: SourcePin | undefined;
      if (selection === 'approved') {
        const overlapping = await upload('not-independent.txt', evaluation.replace(/\bE0\b/gu, 'A0'));
        const otherEvaluation = evaluation.replace(/\bE(?=\d)/gu, 'Q').replace(/불합격|합격/gu,
          (value) => value === '합격' ? '불합격' : '합격');
        alternative = await upload('other-evaluation.txt', otherEvaluation);
        const probe = (evaluationSourceIds: string[]) => runtime.createInspectionActivation({
          ...sharedRegistration, resolveApprovedSources: async () => ({ developmentSourceIds: [development.sourceId], evaluationSourceIds }),
        }).cycle(app.actual.request);
        await expect(probe([overlapping.sourceId])).resolves.toEqual({ status: 'BLOCKED' });
        await expect(probe([locked.sourceId, alternative.sourceId, overlapping.sourceId])).resolves.toEqual({ status: 'BLOCKED' });
        expect(proposals).toBe(0);
        approved = { developmentSourceIds: [development.sourceId], evaluationSourceIds: [overlapping.sourceId, locked.sourceId] };
      }
      if (passes && selection === 'pinned') {
        const overlapping = await upload('overlap.txt', evaluation.replace(/\bE0\b/gu, 'A0'));
        const overlapOptions = { ...pinnedRegistration, resolveSources: async () => ({ development, evaluation: overlapping }) };
        await expect(createSurferApplicationRuntime(pool).createInspectionActivation(overlapOptions).cycle(app.actual.request))
          .rejects.toThrow('Inspection cohorts overlap');
        expect(proposals).toBe(0);
      }
      if (layout === 'mixed' && selection === 'pinned') {
        const missing = await upload('missing.txt', evaluation.replace('검사 E0에서는 재료 등급 A를 사용했다.  ', ''));
        const duplicate = await upload('duplicate.txt', evaluation.trimEnd() + '  검사 E0에서는 재료 등급 A를 사용했다.');
        for (const [bad, reason] of [
          [missing, 'Missing measured values, condition or outcome for inspection E0.'],
          [duplicate, 'Duplicate inspection observation role for E0.'],
        ] as const) {
          const options = { ...pinnedRegistration, resolveSources: async () => ({ development, evaluation: bad }) };
          await expect(createSurferApplicationRuntime(pool).createInspectionActivation(options).cycle(app.actual.request)).rejects.toThrow(reason);
        }
        expect(proposals).toBe(0);
      }
      pair = { development, evaluation: locked };
      const commit = () => runtime.sessions.withReadSession(app.actual.request, (s) => s.findCommit(`bounded-activation:${f.task.runId}:publish`));
      const datasetId = 'inspection-upload:' + f.task.runId;
      const experimentId = 'bounded-induction:' + surferDigest([datasetId, f.task.operationId]).slice(7);
      await expect.poll(() => evaluated, { timeout: 30_000 })
        .toMatchObject({ correct: passes ? 16 : 0, total: 16, unknown: 0 });
      if (passes) await expect.poll(commit, { timeout: 30_000 }).not.toBeNull();
      const published = await commit();
      expect(Boolean(published)).toBe(passes);
      const { rootEvidenceId } = await f.sessions.withSnapshotV2(app.actual.request, async (s) => (await s.readMaterialV2(development.sourceId)).material);
      const ask = async (expected: string | null) => {
        const submitted = await app.post('/product-api/frontend/ask/questions', {
          schemaVersion: '1.0.0', clientRequestId: randomUUID(), idempotencyKey: randomUUID(), mode: 'SOURCE_EXPLORATION',
          question: '이 검사 조건을 판단해줘.\ntemperature=52 Cel\nhumidity=62 %\nmaterialGrade="A"',
          sourceSelections: [{ ...development, evidenceIds: [rootEvidenceId] }],
        });
        expect(submitted.code).toBe(200);
        const runId = submitted.body.submission.answerRun.answerRunId;
        await expect.poll(async () => (await pool.query('SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1', [runId])).rows[0]?.state,
          { timeout: 25_000 }).toBe('SUCCEEDED');
        const { context } = (await pool.query('SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1', [runId])).rows[0];
        if (expected) expect(context.packet.rules).toEqual([expect.objectContaining({ outcome: expected,
          citations: expect.arrayContaining([expect.objectContaining({ evidenceId: rootEvidenceId })]) })]);
        else expect(context.packet?.rules ?? []).toEqual([]);
        expect(JSON.stringify(app.control.askPrompts.at(-1))).not.toContain('검사 E0');
      };
      await ask(passes ? 'TRUE' : null);
      if (passes) {
        const snapshot = await runtime.sessions.withReadSession(app.actual.request, (s) => s.read(published!.subjectId));
        expect(snapshot).toMatchObject({ status: 'CURRENT', result: { artifacts: [expect.objectContaining({ payload: expect.objectContaining({
          proof: expect.objectContaining({ evaluationSource: expect.objectContaining({ basis: expect.objectContaining({ sources: [expect.objectContaining({ sourceId: locked.sourceId })] }) }) }),
          knowledgeBasis: expect.objectContaining({ sources: expect.arrayContaining([expect.objectContaining({ sourceId: locked.sourceId })]) }),
        }) })] } });
        const revised = await upload('evaluation.txt', evaluation.replace(/\bE0\b/gu, 'E99'), locked.sourceId);
        expect(revised.sourceVersionId).not.toBe(locked.sourceVersionId);
        await ask(null);
      }
      expect(proposals).toBe(1);
      expect(app.control.surfer).toBe(0);
      await app.stop();
      if (selection === 'approved' && !passes) {
        const restarted = createSurferApplicationRuntime(pool);
        await expect(restarted.createInspectionActivation({ ...sharedRegistration, resolveApprovedSources: async () => approved })
          .cycle(app.actual.request)).resolves.toEqual({ status: 'EMPTY' });
        await expect(restarted.createInspectionActivation({ ...sharedRegistration, resolveApprovedSources: async () => ({
          developmentSourceIds: [development.sourceId], evaluationSourceIds: [alternative!.sourceId],
        }) }).cycle(app.actual.request)).rejects.toThrow('Reservation operation changed meaning.');
      }
      expect(localRuns).toHaveBeenCalledTimes(1);
      expect(completedEvaluations).toBe(1);
      const output = process.env.SHOTGUN_SURFER_UPLOADED_COHORT_EVIDENCE;
      const outputName = selection === 'approved' ? (passes ? 'approved-qualified.json' : 'approved-rejected.json')
        : (layout === 'mixed' ? 'mixed.json' : passes ? 'qualified.json' : 'rejected.json');
      if (output) await writeFile(path.join(output, outputName), JSON.stringify({
        correct: (await f.experiments.readCompleted(experimentId))!.correct, total: 16, published: Boolean(published),
        firstAskOutcome: passes ? 'TRUE' : null, afterEvaluationRevision: passes ? 'WITHHELD' : 'NOT_RUN',
        overlapRejectedBeforeProposal: passes, heldOutTextInAskPrompt: false, proposals, actualModelCalls: app.control.surfer,
        layout, selection, missingAndDuplicateRejectedBeforeProposal: layout === 'mixed' && selection === 'pinned',
        ambiguousAndOverlappingBlocked: selection === 'approved',
        switchedEvaluationBlockedAfterRestart: selection === 'approved' && !passes,
        localExecutions: localRuns.mock.calls.length, completedEvaluations,
      }, null, 2) + '\n', { flag: 'wx' });
    } finally {
      f.proposer.close();
    }
  }, 150_000);

  it.skipIf(!process.env.SHOTGUN_SURFER_STEEL_DURABILITY_EVIDENCE).each(['initial', 'reinforced'] as const)(
    'enforces guarded publication from new labelled steel intake (%s)',
    async (phase) => {
      const app = await setup(false);
      const f = await boundedSourceFixture(pool, principalId, path.join(root, 'steel-new-' + randomUUID()),
        undefined, undefined, undefined, app.actual);
      const runtime = createSurferApplicationRuntime(pool);
      const sourceRoot = 'tests/fixtures/surfer-steel-dirtiness/';
      const readPinned = async (file: string, expectedHash: string) => {
        const content = await readFile(sourceRoot + file);
        expect(createHash('sha256').update(content).digest('hex')).toBe(expectedHash);
        return content;
      };
      const manifestBytes = await readPinned('manifest.json',
        'c063747a5ada9b89f9e2042c7880ddb6c6f62034dd7f171b402f0c80157cd4ff');
      const manifest = JSON.parse(manifestBytes.toString('utf8')) as {
        partitions: Record<string, { sha256: string; rows: number[] }>;
      };
      const reinforcedBytes = await readPinned('reinforced-manifest.json',
        'c4393ca73c5bf32533481f6136d2f41baa44fc6c3ceaf281de06735bda90dfac');
      const reinforced = JSON.parse(reinforcedBytes.toString('utf8')) as {
        developmentSha256: string; developmentRows: number[]; lockedPartition: string;
      };
      const dev = phase === 'initial' ? manifest.partitions.development! : {
        rows: reinforced.developmentRows, sha256: reinforced.developmentSha256,
      };
      const evalName = phase === 'initial' ? 'locked' : reinforced.lockedPartition;
      const holdout = manifest.partitions[evalName]!;
      expect(new Set([...dev.rows, ...holdout.rows]).size).toBe(48);
      let evaluated: SurferExperimentReceipt | undefined;
      let developmentRead = 0;
      let approved: { developmentSourceIds: string[]; evaluationSourceIds: string[] } | null = null;
      try {
        await app.start('default', true, undefined, undefined, undefined, {
          resolveActor: async () => app.actual.request, intervalMs: 1000,
          registration: {
            runId: f.task.runId, ledger: f.ledger, context: f.context, expectedActiveSnapshotId: null,
            requireGuardedEvaluation: true,
            resolveApprovedSources: async () => approved,
            experiments: {
              claim: (...args) => f.experiments.claim(...args), fail: (...args) => f.experiments.fail(...args),
              readCompleted: (...args) => f.experiments.readCompleted(...args),
              async complete(reservation, receipt) { await f.experiments.complete(reservation, receipt); evaluated = receipt; },
            },
            proposer: { propose(request, signal) {
              expect(request.development.cases).toHaveLength(32);
              expect(request.development.cases.every(({ features }) =>
                typeof features.minimumLuminosityBand?.value === 'number')).toBe(true);
              developmentRead++;
              return f.proposer.propose(request, signal);
            } },
          },
        });
        const upload = async (name: string, sha256: string) => {
          const fileName = name + '.txt';
          const bytes = await readPinned(fileName, sha256);
          const { submission } =
            await app.submit({ fileName, mediaType: 'text/plain', bytes, requestedClassification: 'public' });
          await expect.poll(async () => (await pool.query(
            'SELECT state FROM source_product.intake_submissions WHERE submission_id=$1', [submission.submissionId],
          )).rows[0]?.state, { timeout: 30_000 }).toBe('SUCCEEDED');
          const { sourceId, versionId } = (await pool.query(
            'SELECT produced_source_id AS "sourceId", produced_source_version_id AS "versionId" FROM source_product.intake_submission_items WHERE submission_id=$1',
            [submission.submissionId],
          )).rows[0];
          await expect.poll(async () => (await pool.query(
            'SELECT state FROM source_product.source_stage3_progress WHERE source_version_id=$1', [versionId],
          )).rows[0]?.state, { timeout: 30_000 }).toBe('STAGE3_COMPLETED');
          return sourceId as string;
        };
        const training = await upload(phase === 'initial' ? 'development' : 'reinforced-development', dev.sha256);
        const independent = await upload(evalName, holdout.sha256);
        approved = { developmentSourceIds: [training], evaluationSourceIds: [independent] };
        await expect.poll(() => evaluated, { timeout: 30_000 }).toBeDefined();
        const published = await runtime.sessions.withReadSession(app.actual.request,
          (session) => session.findCommit('bounded-activation:' + f.task.runId + ':publish'));
        expect(published).toBeNull();
        expect(evaluated!.status).not.toBe('SCOPE_VALIDATED');
        expect(developmentRead).toBe(1);
        await writeFile(process.env.SHOTGUN_SURFER_STEEL_DURABILITY_EVIDENCE! + '-' + phase + '.json',
          JSON.stringify({ phase, published: Boolean(published), developmentRead, receipt: evaluated }, null, 2) + '\n',
          { flag: 'wx' });
      } finally { f.proposer.close(); await app.stop(); }
    },
    100_000,
  );

  it.skipIf(!process.env.SHOTGUN_SURFER_STEEL_UPLOAD_EVIDENCE)(
    'selects raw steel defect uploads and applies their rule on ordinary Ask', async () => {
      const app = await setup(false);
      const f = await boundedSourceFixture(pool, principalId, path.join(root, 'steel-upload-' + randomUUID()),
        undefined, undefined, undefined, app.actual);
      try {
        const data = '.data/surfer-u3-steel-faults';
        const bytes = await readFile(`${data}/source/Faults.NNA`);
        const manifestBytes = await readFile(`${data}/compact-area/manifest.json`);
        expect(createHash('sha256').update(bytes).digest('hex')).toBe('08994f5b0185a8e6cc22afe9910fd36834990fb1ca30852ed79012a832fbff55');
        expect(createHash('sha256').update(manifestBytes).digest('hex')).toBe('0e39e2f0928b021ced9f2a3affeb357c81292e360447604375d882ef52323b47');
        const manifest = JSON.parse(manifestBytes.toString('utf8')) as { partitions: Record<'development' | 'locked' | 'challenge', { rows: number[] }> };
        const rows = bytes.toString('utf8').trimEnd().split(/\r?\n/u);
        const { development: dev, locked: heldout } = manifest.partitions;
        expect(new Set([...dev.rows, ...heldout.rows, ...manifest.partitions.challenge.rows]).size).toBe(64);
        const document = (ids: number[]) => '# UCI 198 Faults.NNA\n' + ids.map((id) => rows[id - 1]!).join('\n') + '\n';
        let approved: { developmentSourceIds: string[]; evaluationSourceIds: string[] } | null = null;
        let proposed = 0;
        let evaluated: Awaited<ReturnType<typeof f.experiments.readCompleted>> = null;
        const dataScope = { spaceId: f.context.spaceId, sensitivity: 'public' as const, accessScope: [...f.context.accessScope] };
        const corpus = steelFaultsFixture();
        const prior = corpus.makeCorpus('', dataScope).development.read().cases;
        const registration: NonNullable<StartShotgunApplicationOptions['surferInspectionActivation']>['registration'] = {
          runId: f.task.runId, ledger: f.ledger, context: f.context, expectedActiveSnapshotId: null,
          resolveApprovedSources: async () => approved,
          experiments: {
            claim: (...args) => f.experiments.claim(...args), fail: (...args) => f.experiments.fail(...args),
            readCompleted: (...args) => f.experiments.readCompleted(...args),
            async complete(reservation, receipt) { await f.experiments.complete(reservation, receipt); evaluated = receipt; },
          },
          proposer: { propose(request, signal) {
            proposed++;
            expect(request.development.cases.map(({ features, observedOutcome }) => ({ features, observedOutcome })))
              .toEqual(prior.map(({ features, observedOutcome }) => ({ features, observedOutcome })));
            return f.proposer.propose(request, signal);
          } },
        };
        await app.start('default', true, undefined, undefined, undefined, {
          resolveActor: async () => app.actual.request, intervalMs: 1000, registration,
        });
        const upload = async (fileName: string, text: string, requestedSourceId?: string) => {
          const receipt = await app.submit({ fileName, mediaType: 'text/plain', bytes: new TextEncoder().encode(text),
            requestedClassification: 'public', requestedSourceId });
          const id = receipt.submission.submissionId;
          await expect.poll(async () => (await pool.query('SELECT state FROM source_product.intake_submissions WHERE submission_id=$1', [id])).rows[0]?.state,
            { timeout: 30_000 }).toBe('SUCCEEDED');
          const pin = (await pool.query<{ sourceId: string; sourceVersionId: string }>(
            'SELECT produced_source_id AS "sourceId", produced_source_version_id AS "sourceVersionId" FROM source_product.intake_submission_items WHERE submission_id=$1', [id],
          )).rows[0]!;
          await expect.poll(async () => (await pool.query('SELECT state FROM source_product.source_stage3_progress WHERE source_version_id=$1', [pin.sourceVersionId])).rows[0]?.state,
            { timeout: 30_000 }).toBe('STAGE3_COMPLETED');
          return pin;
        };
        const training = await upload('steel-development.txt', document(dev.rows));
        const locked = await upload('steel-holdout.txt', document(heldout.rows));
        const repeated = await upload('steel-duplicate-measurement.txt', document([dev.rows[0]!, ...heldout.rows.slice(1)]));
        const outside = await upload('steel-other-defect.txt', document([1, ...heldout.rows.slice(1)]));
        const runtime = createSurferApplicationRuntime(pool);
        await expect(runtime.createInspectionActivation({ ...registration, resolveApprovedSources: async () => ({
          developmentSourceIds: [training.sourceId], evaluationSourceIds: [repeated.sourceId, outside.sourceId],
        }) }).cycle(app.actual.request)).resolves.toEqual({ status: 'BLOCKED' });
        expect(proposed).toBe(0);
        approved = { developmentSourceIds: [training.sourceId], evaluationSourceIds: [repeated.sourceId, outside.sourceId, locked.sourceId] };
        await expect.poll(() => evaluated, { timeout: 30_000 }).toMatchObject({ correct: 16, total: 16, unknown: 0 });
        const commit = () => runtime.sessions.withReadSession(app.actual.request, (s) => s.findCommit(`bounded-activation:${f.task.runId}:publish`));
        await expect.poll(commit, { timeout: 30_000 }).not.toBeNull();
        const promoted = (await commit())!;
        const snapshot = await runtime.sessions.withReadSession(app.actual.request, (s) => s.read(promoted.subjectId));
        expect(snapshot).toMatchObject({ status: 'CURRENT', result: { artifacts: [expect.objectContaining({ payload: expect.objectContaining({
          proof: expect.objectContaining({ evaluationSource: expect.objectContaining({ basis: expect.objectContaining({ sources: [expect.objectContaining({ sourceId: locked.sourceId })] }) }) }),
        }) })] } });
        const { rootEvidenceId } = await f.sessions.withSnapshotV2(app.actual.request, async (s) => (await s.readMaterialV2(training.sourceId)).material);
        const bands = new Set(prior.map((row) => row.features.compactAreaBand!.value));
        const unseen = corpus.challenge(dataScope).filter((row) => bands.has(row.features.compactAreaBand!.value));
        const positive = unseen.find((row) => row.observedOutcome && Number(row.features.compactAreaBand!.value) >= 5)!;
        const negative = unseen.find((row) => !row.observedOutcome && Number(row.features.compactAreaBand!.value) < 5)!;
        expect(positive).toBeDefined();
        expect(negative).toBeDefined();
        const ask = async (band: number, scenario: string, expected: 'TRUE' | 'FALSE' | 'UNKNOWN' | null) => {
          const submitted = await app.post('/product-api/frontend/ask/questions', {
            schemaVersion: '1.0.0', clientRequestId: randomUUID(), idempotencyKey: randomUUID(), mode: 'SOURCE_EXPLORATION',
            question: `이 철판 결함은 K_Scatch로 분류되는가?\ncompactAreaBand=${band}\nscenario=${JSON.stringify(scenario)}`,
            sourceSelections: [{ ...training, evidenceIds: [rootEvidenceId] }],
          });
          expect(submitted.code).toBe(200);
          const id = submitted.body.submission.answerRun.answerRunId;
          await expect.poll(async () => (await pool.query('SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1', [id])).rows[0]?.state,
            { timeout: 25_000 }).toBe('SUCCEEDED');
          const { context } = (await pool.query('SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1', [id])).rows[0];
          if (expected) expect(context.packet.rules).toEqual([expect.objectContaining({ outcome: expected,
            citations: expect.arrayContaining([expect.objectContaining({ evidenceId: rootEvidenceId })]) })]);
          else expect(context.packet?.rules ?? []).toEqual([]);
        };
        await ask(Number(positive.features.compactAreaBand!.value), steelFaultsScenario, 'TRUE');
        await ask(Number(negative.features.compactAreaBand!.value), steelFaultsScenario, 'FALSE');
        await ask(Number(positive.features.compactAreaBand!.value), 'different-steel-line', 'UNKNOWN');
        expect(await upload('steel-holdout.txt', document([...heldout.rows].reverse()), locked.sourceId))
          .toMatchObject({ sourceId: locked.sourceId, sourceVersionId: expect.not.stringMatching(locked.sourceVersionId) });
        await ask(Number(positive.features.compactAreaBand!.value), steelFaultsScenario, null);
        expect(proposed).toBe(1);
        expect(app.control.surfer).toBe(0);
        await app.stop();
        await writeFile(process.env.SHOTGUN_SURFER_STEEL_UPLOAD_EVIDENCE!, JSON.stringify({
          sourceHash: createHash('sha256').update(bytes).digest('hex'), rawDevelopmentRows: 32, rawLockedRows: 16,
          score: (evaluated as Awaited<ReturnType<typeof f.experiments.readCompleted>>)?.correct,
          published: true, excludedDuplicateAndOtherClass: true, outcomes: ['TRUE', 'FALSE', 'UNKNOWN'],
          stoppedAfterHoldoutRevision: true, proposals: proposed, modelCalls: 0,
        }, null, 2) + '\n', { flag: 'wx' });
      } finally {
        f.proposer.close();
      }
    }, 130_000,
  );

  it.skipIf(process.env.SHOTGUN_SURFER_AUTO_RULE_HYDRAULIC !== '1')(
    'automatically qualifies and activates a measured hydraulic rule across three sealed windows',
    async () => {
      const app = await setup(false);
      const diagnostic = await hydraulicMemoryFixture();
      const f = await boundedSourceFixture(pool, principalId, path.join(root, 'auto-hydraulic'),
        undefined, undefined, diagnostic.makeCorpus, app.actual);
      try {
        const corpus = diagnostic.makeCorpus('', f.development.cases[0]!.scope);
        const descriptor = await corpus.evaluation.describe(f.context);
        const runtime = createSurferApplicationRuntime(pool);
        const commit = () => runtime.sessions.withReadSession(app.actual.request, (s) =>
          s.findCommit(`bounded-activation:${f.task.runId}:publish`));
        expect(await commit()).toBeNull();
        await app.start('default', true, undefined, undefined, {
          resolveActor: async () => app.actual.request,
          intervalMs: 1000,
          registration: {
            task: f.task, development: f.development, context: f.context, ledger: f.ledger,
            descriptor, dataset: corpus.evaluation, experiments: f.experiments, proposer: f.proposer,
            expectedActiveSnapshotId: null,
            temporal: { scenario: hydraulicScenario, clock: 'CYCLE_INDEX', windows: corpus.windows },
          },
        });
        await expect.poll(commit, { timeout: 25_000 }).not.toBeNull();
        expect(diagnostic.reads).toEqual(['stability-1', 'stability-2', 'final']);
        const published = (await commit())!;
        const snapshot = await runtime.sessions.withReadSession(app.actual.request, (s) => s.read(published.subjectId));
        expect(snapshot.status).toBe('CURRENT');
        if (snapshot.status !== 'CURRENT') throw Error('Qualified snapshot unavailable');
        const { proof } = snapshot.result.artifacts[0]!.payload as { proof: {
          empirical: { stability: { correct: number }[] }; receipt: { correct: number };
        } };
        const scores = [...proof.empirical.stability, proof.receipt].map(({ correct }) => correct);
        expect(scores).toEqual([16, 16, 16]);
        const optimal = f.development.cases.find(({ observedOutcome }) => observedOutcome)!;
        const premises = Object.entries(optimal.features).filter(([name]) => name !== 'scenario')
          .map(([name, v]) => `${name}=${JSON.stringify(v.value)}${v.unit ? ' ' + v.unit : ''}`);
        const outcomes = [];
        for (const [scenario, expected] of [[hydraulicScenario, 'TRUE'], ['other-test-rig', 'UNKNOWN']]) {
          const submitted = await app.post('/product-api/frontend/ask/questions', {
            schemaVersion: '1.0.0', clientRequestId: randomUUID(), idempotencyKey: randomUUID(),
            question: ['밸브 전환 상태를 판단해줘.', ...premises, `scenario=${JSON.stringify(scenario)}`].join('\n'),
            mode: 'SOURCE_EXPLORATION', sourceSelections: [{ sourceId: f.stored.sourceId,
              sourceVersionId: f.stored.sourceVersionId, evidenceIds: [f.task.selections[0]!.evidenceId] }],
          });
          expect(submitted.code).toBe(200);
          const runId = submitted.body.submission.answerRun.answerRunId;
          await expect.poll(async () => (await pool.query('SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
            [runId])).rows[0]?.state, { timeout: 25_000 }).toBe('SUCCEEDED');
          const { context } = (await pool.query('SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1',
            [runId])).rows[0];
          expect(context.packet.rules).toEqual([expect.objectContaining({ outcome: expected,
            memory: expect.objectContaining({ artifactId: `bounded-rule:${f.task.runId}` }),
            citations: expect.arrayContaining([expect.objectContaining({ evidenceId: f.task.selections[0]!.evidenceId })]),
          })]);
          outcomes.push(context.packet.rules[0].outcome);
        }
        expect(app.control.surfer).toBe(0);
        await app.stop();
        const output = process.env.SHOTGUN_SURFER_AUTO_RULE_EVIDENCE;
        if (output) await writeFile(path.join(output, 'hydraulic.json'), JSON.stringify({
          published: true, scores, outcomes, windowsRead: diagnostic.reads, learnerModelCalls: app.control.surfer,
        }, null, 2) + '\n', { flag: 'wx' });
      } finally {
        f.proposer.close();
      }
    }, 100_000,
  );

  it('uses the learned, quarantined and revised rule on ordinary HTTP questions after restart', async () => {
    const app = await setup();
    const learned = await empiricalMissFixture(
      pool,
      principalId,
      path.join(root, 'ordinary-ask-correction-' + randomUUID()),
      undefined,
      undefined,
      app.actual,
    );
    try {
      const features = learned.challenge.features;
      const question =
        Object.entries(features)
          .map(([name, value]) => `${name}는 ${value.value}${value.unit ? ' ' + value.unit : ''}`)
          .join('이고 ') + '입니다. 이 조건을 판단해줘.';
      const ask = async (expected: 'TRUE' | 'UNKNOWN' | 'FALSE') => {
        const state = await learned.state();
        const sources = new Map<
          string,
          { sourceId: string; sourceVersionId: string; evidenceIds: string[] }
        >();
        for (const anchor of state.views.flatMap((view) => view.anchors)) {
          const { sourceId, sourceVersionId, evidenceId } = anchor.source;
          const entry = sources.get(sourceId) ?? { sourceId, sourceVersionId, evidenceIds: [] };
          if (!entry.evidenceIds.includes(evidenceId)) entry.evidenceIds.push(evidenceId);
          sources.set(sourceId, entry);
        }
        const submitted = await app.post('/product-api/frontend/ask/questions', {
          schemaVersion: '1.0.0',
          clientRequestId: randomUUID(),
          idempotencyKey: randomUUID(),
          question,
          mode: 'SOURCE_EXPLORATION',
          sourceSelections: [...sources.values()],
        });
        expect(submitted.code, JSON.stringify(submitted.body)).toBe(200);
        const runId = submitted.body.submission.answerRun.answerRunId;
        await expect
          .poll(
            async () => {
              const { rows } = await pool.query(
                'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                [runId],
              );
              return rows[0]?.state;
            },
            { timeout: 25_000 },
          )
          .toBe('SUCCEEDED');
        expect(app.control.askPrompts.at(-1)?.interpretationMemory?.learnedRules).toEqual([
          expect.objectContaining({ outcome: expected, state: state.state }),
        ]);
        const { rows } = await pool.query(
          'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1',
          [runId],
        );
        expect(rows[0].context.packet.rules).toEqual([
          expect.objectContaining({ outcome: expected, memory: learned.current().artifact }),
        ]);
      };
      await app.start('native', true);
      await ask('TRUE');
      expect((await learned.reviewChallenge()).result.state).toBe('QUARANTINED');
      await ask('UNKNOWN');
      const correction = await learned.prepareCorrection();
      expect(await correction.run()).toMatchObject({
        status: 'PUBLISHED',
        generation: 2,
        regression: { total: 41, correct: 41, unknown: 0 },
        receipt: { correct: 16, total: 16, unknown: 0 },
      });
      await app.stop();
      await app.start('native', true);
      await ask('FALSE');
      expect(app.control.ask).toBe(3);
      expect(app.control.surfer).toBe(0);
    } finally {
      learned.close();
    }
  }, 180_000);


  it('allows parallel Ask review guards while fencing changes to the review set', async () => {
    const project = randomUUID();
    const clients: PoolClient[] = [];
    try {
      for (let index = 0; index < 3; index++) {
        const client = await pool.connect();
        clients.push(client);
        await client.query('BEGIN');
        await client.query("SET LOCAL lock_timeout = '2s'");
      }
      const [first, second, writer] = clients as [PoolClient, PoolClient, PoolClient];
      const tryWriter = async () => (await writer.query<{ acquired: boolean }>(
        "SELECT pg_try_advisory_xact_lock(hashtextextended('surfer-ask-cross-review:'||$1,0)) AS acquired", [project],
      )).rows[0]!.acquired;

      await lockAskCrossReviews(first, project, 'READ');
      await lockAskCrossReviews(second, project, 'READ');
      expect(await tryWriter()).toBe(false);
      await first.query('COMMIT');
      expect(await tryWriter()).toBe(false);
      await second.query('COMMIT');
      expect(await tryWriter()).toBe(true);
    } finally {
      for (const client of clients) {
        try { await client.query('ROLLBACK'); }
        finally { client.release(); }
      }
    }
  });

  it.skipIf(!process.env.SHOTGUN_SURFER_CHICAGO_EVIDENCE)(
    'tests real paired Chicago inspection records and preserves public citations when the rule is withheld',
    async () => {
      const directory = '.data/u3-field-records';
      const manifestBytes = await readFile(directory + '/manifest.json');
      expect(createHash('sha256').update(manifestBytes).digest('hex'))
        .toBe('e7846c7d406fb8f0621c4369196fe32cb9eef8831847caca0bfe883bd861b584');
      const { partitions } = JSON.parse(manifestBytes.toString('utf8')) as {
        partitions: Record<'development' | 'challenge' | 'locked' | 'future', {
          sha256: string;
          eventPairs: [string, string, string][];
        }>;
      };
      const pairs = Object.values(partitions).flatMap(({ eventPairs }) => eventPairs);
      expect(new Set(pairs.map(([license]) => license)).size).toBe(65);
      expect(new Set(pairs.flatMap(([, prior, later]) => [prior, later])).size).toBe(130);
      const read = async (section: keyof typeof partitions) => {
        const body = await readFile(directory + '/' + section + '.txt', 'utf8');
        expect(createHash('sha256').update(body).digest('hex')).toBe(partitions[section].sha256);
        return body;
      };
      const baseTraining = await read('development');
      const challenge = (await read('challenge')).split('\n')[1]!;
      const repairedManifestBytes = await readFile(directory + '/repair-manifest.json');
      expect(createHash('sha256').update(repairedManifestBytes).digest('hex'))
        .toBe('afa28953139c98b5fecd0d11379ae2511d0c6a47e1629c2b082dda9acb384cf3');
      const repairedManifest = JSON.parse(repairedManifestBytes.toString('utf8')) as {
        development: { sha256: string };
        evaluation: { sha256: string; eventPairs: [string, string, string][] };
      };
      expect(new Set([...pairs, ...repairedManifest.evaluation.eventPairs].map(([id]) => id)).size).toBe(81);
      const readRepair = async (name: string, digest: string) => {
        const body = await readFile(directory + '/' + name + '.txt', 'utf8');
        expect(createHash('sha256').update(body).digest('hex')).toBe(digest);
        return body;
      };
      const revisedTraining = await readRepair('repair-development', repairedManifest.development.sha256);
      expect(revisedTraining.split('\n').slice(1)).toContain(challenge);
      const revisedEvaluation = await readRepair('repair-independent', repairedManifest.evaluation.sha256);
      const shots = [];
      for (const phase of ['locked', 'future', 'repair-independent'] as const) {
        const app = await setup(false);
        app.control.askCitationCount = 2;
        const f = await boundedSourceFixture(pool, principalId, path.resolve(root, 'chicago-' + phase),
          undefined, undefined, undefined, app.actual);
        const runtime = createSurferApplicationRuntime(pool);
        const postgres = new PostgresSurferSourceSession(pool);
        const extended = phase === 'future';
        const repair = phase === 'repair-independent';
        try {
          await app.start('default', true);
          const upload = async (name: string, content: string) => {
            const submission = await app.submit({
              fileName: name + '.txt', mediaType: 'text/plain', bytes: new TextEncoder().encode(content),
              requestedClassification: 'public',
            });
            const id = submission.submission.submissionId;
            const status = async () => (await pool.query<{ sourceId: string; sourceVersionId: string; state: string }>(
              'SELECT i.produced_source_id AS "sourceId", p.source_version_id AS "sourceVersionId", p.state ' +
              'FROM source_product.intake_submission_items AS i JOIN source_product.source_stage3_progress AS p ' +
              'ON p.source_version_id=i.produced_source_version_id WHERE i.submission_id=$1', [id],
            )).rows[0];
            await expect.poll(async () => (await status())?.state, { timeout: 30_000 }).toBe('STAGE3_COMPLETED');
            const { sourceId, sourceVersionId } = (await status())!;
            const { material } = await postgres.withSnapshotV2(app.actual.request, (session) => session.readMaterialV2(sourceId));
            const root = material.evidence.find(({ evidenceId }) => evidenceId === material.rootEvidenceId)!;
            expect(root.quote.exact).toBe(content);
            return { sourceId, sourceVersionId, evidenceIds: [root.evidenceId] };
          };
          const addMarkers = (doc: string) => extended
            ? doc.replace('Chicago follow-up inspection records\n', 'Chicago follow-up inspection records with observation markers\n') : doc;
          const training = await upload('municipal-development', repair ? revisedTraining : addMarkers(baseTraining));
          const evaluation = await upload('municipal-independent-' + phase,
            repair ? revisedEvaluation : addMarkers(await read(phase)));
          const proposed: { value?: Awaited<ReturnType<typeof f.proposer.propose>>['proposal'] } = {};
          let candidateRequest: Parameters<typeof f.proposer.propose>[0] | undefined;
          let scored: SurferExperimentReceipt | null = null;
          const registration = runtime.createInspectionActivation({
            context: f.context, expectedActiveSnapshotId: null, runId: f.task.runId,
            resolveApprovedSources: async () => ({
              developmentSourceIds: [training.sourceId],
              evaluationSourceIds: [evaluation.sourceId],
            }),
            requireGuardedEvaluation: true,
            empiricalDiagnostic: true,
            ledger: f.ledger,
            proposer: {
              async propose(request, signal) {
                expect(request.development.cases).toHaveLength(32);
                expect(request.development.cases.every((row) =>
                  !Object.keys(row.features).some((name) => /outcome|result|disposition/iu.test(name)))).toBe(true);
                expect(request.selection).toBe('EMPIRICAL_V1');
                const result = await f.proposer.propose(request, signal);
                candidateRequest = request;
                proposed.value = result.proposal;
                return result;
              },
            },
            experiments: {
              claim: f.experiments.claim.bind(f.experiments),
              fail: f.experiments.fail.bind(f.experiments),
              readCompleted: f.experiments.readCompleted.bind(f.experiments),
              async complete(request, receipt) {
                await f.experiments.complete(request, receipt);
                scored = receipt;
              },
            },
          });
          expect(await registration.cycle(app.actual.request)).toEqual({ status: 'EMPTY' });
          expect(candidateRequest?.development.cases).toHaveLength(32);
          const proposal = proposed.value;
          expect(proposal).toBeDefined();
          expect(await runtime.sessions.withReadSession(app.actual.request,
            (s) => s.findCommit('bounded-activation:' + f.task.runId + ':publish'))).toBeNull();

          const profile = repair ? 'repair' : extended ? 'extended' : 'base';
          const observed = readSurferChicagoDiagnosticCase(challenge, profile);
          const [, initialId, initialDate, initialObservation, followupId, followupDate, followupObservation] =
            JSON.parse(repair ? revisedEvaluation.split('\n')[1]! : challenge) as
            [string, string, string, string, string, string, string];
          const citePrior = await upload('actual-inspection-' + initialId,
            'Inspection ' + initialId + ', ' + initialDate + '\n' + initialObservation);
          const citeFollowup = await upload('actual-reinspection-' + followupId,
            'Reinspection ' + followupId + ', ' + followupDate + '\n' + followupObservation);
          app.control.askAnswer = 'The first inspection recorded a finding. The reinspection notes identify the outstanding issue.';
          const response = await app.post('/product-api/frontend/ask/questions', {
            schemaVersion: '1.0.0', mode: 'SOURCE_EXPLORATION', clientRequestId: randomUUID(), idempotencyKey: randomUUID(),
            question: 'What did the inspector record on the first visit, and what was still noted on the follow-up?',
            sourceSelections: [citePrior, citeFollowup],
          });
          expect(response.code).toBe(200);
          const answerId = response.body.submission.answerRun.answerRunId;
          const answer = async () => (await (await network(app.httpBase() + '/product-api/frontend/ask/answer-runs/' + answerId,
            { headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken } })).json()).answerRun as AskAnswerRunSnapshot;
          await expect.poll(async () => (await answer()).state, { timeout: 24_000 }).toBe('SUCCEEDED');
          const citations = (await answer()).statements.flatMap(({ citations }) => citations);
          for (const pin of [citePrior, citeFollowup])
            expect(citations).toContainEqual(expect.objectContaining({
              sourceId: pin.sourceId, sourceVersionId: pin.sourceVersionId, evidenceId: pin.evidenceIds[0],
            }));
          const { rows } = await pool.query('SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1', [answerId]);
          expect(rows[0]?.context?.packet?.rules ?? []).toEqual([]);
          shots.push({
            phase, proposal, receipt: scored,
            challengePrediction: proposal?.expression
              ? evaluateSurferRule(proposal.expression, observed.features).outcome : null,
            challengeObservedOutcome: observed.observedOutcome,
            questionPair: [initialId, followupId], questionCitations: citations.length, active: false,
          });
        } finally {
          f.proposer.close();
          await app.stop();
        }
      }
      await writeFile(process.env.SHOTGUN_SURFER_CHICAGO_EVIDENCE!, JSON.stringify(shots, null, 2) + '\n', { flag: 'wx' });
    }, 160_000,
  );

  it('links explicit Chicago corrections to earlier codes and withholds missing or conflicting states', () => {
    const before = [38, 44, 48, 54, 56].map((code) => code + '. Finding - Comments: Observed.').join(' | ');
    const after = [
      '59. Previous finding - Comments: Report #1234567 not corrected #56',
      '48. Finding - Comments: corrected on-site',
      '54. Finding - Comments: not corrected on site',
      '54. Finding - Comments: was corrected',
      '59. Previous finding - Comments: not corrected #38 and #44',
      '38. Finding - Comments: Results: Pass, was corrected',
    ].join(' | ');
    expect(readSurferChicagoCorrections(before, after).findings).toEqual([
      { code: 38, state: 'UNSPECIFIED' }, { code: 44, state: 'UNSPECIFIED' },
      { code: 48, state: 'CORRECTED' }, { code: 54, state: 'UNSPECIFIED' },
      { code: 56, state: 'OPEN' },
    ]);
  });

  it('reads structured Chicago repeat lists and keeps correction events independent', () => {
    const first = [1, 2, 53, 54, 55].map((code) => code + '. Finding - Comments: Observed.').join(' | ');
    const later = [
      '1. Finding - Comments: Corrected on site before the visit ended.',
      '2. Finding - Comments: Was corrected.',
      '60. Previous finding - Comments: Report #1234567 not corrected #53- 5-501.17: Observed. #55- 6-501.11: Observed.',
      '59. Previous finding - Comments: Report #7654321 not corrected #54.',
      '10. Finding - Comments: Observed no available sink. (Priority 7-38-030)',
    ].join(' | ');
    const result = readSurferChicagoCorrections(first, later, '1234567');
    expect(result.findings).toEqual([
      { code: 1, state: 'CORRECTED' }, { code: 2, state: 'CORRECTED' },
      { code: 53, state: 'OPEN' }, { code: 54, state: 'UNSPECIFIED' }, { code: 55, state: 'OPEN' },
    ]);
    expect([...result.repeats]).toEqual([60]);
    expect(result.unresolvedPriority).toBe(true);
  });

  it('reads witnessed Chicago events from the original visit passage', () => {
    const notes = [
      '38. Finding - Comments: 📝 Corrected on site previously. Upon reinspection on 12/05/2025 live mice in food prep area.',
      '49. Finding - Comments: Was not corrected. Instructed to comply by 01/05/2026.',
      '55. Finding - Comments: Upon reinspection on 12/05/2025 CORRECETED ON SITE.',
      '58. Finding - Comments: Inspection report #7654321. Extension granted.',
      '60. Finding - Comments: Inspection report #1234567. Extension granted.',
      '1. Finding - Comments: Results: Pass. Was corrected.',
    ].join(' | ');
    const observations = readChicagoFollowupEvidence(notes, '1234567');
    expect(observations.map(({ kind, code }) => [kind, code])).toEqual([
      ['RODENT_IN_PREPARATION', 38], ['FOLLOWUP_DEADLINE', 49],
      ['ON_SITE_CORRECTION', 55], ['FOLLOWUP_DEADLINE', 60],
    ]);
    for (const { start, end, quote } of observations)
      expect(Array.from(notes).slice(start, end).join('')).toBe(quote);
  });

  it.skipIf(!process.env.SHOTGUN_SURFER_CHICAGO_FULL_EVIDENCE && !process.env.SHOTGUN_SURFER_CHICAGO_ITEM_EVIDENCE &&
    !process.env.SHOTGUN_SURFER_CHICAGO_WITNESS_EVIDENCE)(
    'links full Chicago visits, evaluates frozen dispositions and cites original notes',
    async () => {
      const itemEvidence = process.env.SHOTGUN_SURFER_CHICAGO_ITEM_EVIDENCE;
      const witnessedEvidence = process.env.SHOTGUN_SURFER_CHICAGO_WITNESS_EVIDENCE;
      const itemProfile = Boolean(itemEvidence || witnessedEvidence);
      const directory = witnessedEvidence ? '.data/u3-field-witness' : itemEvidence ? '.data/u3-field-next' : '.data/u3-field-ten';
      const hash = (bytes: string | Uint8Array) => createHash('sha256').update(bytes).digest('hex');
      const manifestBytes = await readFile(directory + '/manifest.json');
      expect(hash(manifestBytes)).toBe(witnessedEvidence
        ? 'b7071bea969b0def408d51cba4e356606deba9ca0b3f1fe595680b86355361b3'
        : itemEvidence
        ? '718004d6a24c3017f27c5942b710c871d7602b46434e0eeebc58282f4630ce31'
        : '998fc2b4d34b638c79ac7869b4f2f249f63135961aa0d060e2ac32bf6e144e0b');
      type Parts = Record<'development' | 'locked', {
        file: string; sha256: string; pairs: [string, string, string][];
      }>;
      const sourceManifest = JSON.parse(manifestBytes.toString('utf8')) as Parts & { partitions: Parts };
      const manifest = itemProfile ? sourceManifest.partitions : sourceManifest;
      const all = [...manifest.development.pairs, ...manifest.locked.pairs];
      expect(new Set(all.map(([license]) => license)).size).toBe(48);
      expect(new Set(all.flatMap(([, prior, followup]) => [prior, followup])).size).toBe(96);
      const read = async (part: 'development' | 'locked') => {
        const text = await readFile(directory + '/' + manifest[part].file, 'utf8');
        expect(hash(text)).toBe(manifest[part].sha256);
        return text;
      };
      const development = await read('development');
      const locked = await read('locked');
      const app = await setup(false);
      app.control.askCitationCount = 2;
      const runtime = createSurferApplicationRuntime(pool);
      const postgres = new PostgresSurferSourceSession(pool);
      type Fixture = Awaited<ReturnType<typeof boundedSourceFixture>>;
      let fixture: Fixture | undefined;
      const challengeIds = itemProfile ? ['2575781', '2580536'] : ['2560531'];
      const captured: {
        proposal?: Awaited<ReturnType<Fixture['proposer']['propose']>>['proposal'];
        receipt?: SurferExperimentReceipt;
        challenges?: Parameters<Fixture['proposer']['propose']>[0]['development']['cases'];
      } = {};
      try {
        await app.start('default', true);
        const upload = async (name: string, content: string, requestedSourceId?: string) => {
          const submission = await app.submit({
            fileName: name + '.txt', mediaType: 'text/plain',
            bytes: new TextEncoder().encode(content), requestedClassification: 'public', requestedSourceId,
          });
          const id = submission.submission.submissionId;
          const status = async () => (await pool.query<{ sourceId: string; sourceVersionId: string; state: string }>(
            'SELECT i.produced_source_id AS "sourceId", p.source_version_id AS "sourceVersionId", p.state ' +
            'FROM source_product.intake_submission_items AS i JOIN source_product.source_stage3_progress AS p ' +
            'ON p.source_version_id=i.produced_source_version_id WHERE i.submission_id=$1', [id],
          )).rows[0];
          await expect.poll(async () => (await status())?.state, { timeout: 32_000 }).toBe('STAGE3_COMPLETED');
          const { sourceId, sourceVersionId } = (await status())!;
          const selection = await postgres.withSnapshotV2(app.actual.request, async (session) => {
            const { material } = await session.readMaterialV2(sourceId);
            const root = material.evidence.find(({ evidenceId }) => evidenceId === material.rootEvidenceId)!;
            expect(root.quote.exact).toBe(content);
            return root.evidenceId;
          });
          return { sourceId, sourceVersionId, evidenceIds: [selection] };
        };
        const train = await upload('chicago-full-development', development);
        const evaluation = await upload('chicago-full-locked', locked);
        const f = await boundedSourceFixture(pool, principalId, path.resolve(root, 'chicago-full'),
          undefined, undefined, undefined, app.actual);
        fixture = f;
        const activation = runtime.createInspectionActivation({
          context: f.context, expectedActiveSnapshotId: null, runId: f.task.runId,
          resolveApprovedSources: async () => ({
            developmentSourceIds: [train.sourceId], evaluationSourceIds: [evaluation.sourceId],
          }),
          requireGuardedEvaluation: true, empiricalDiagnostic: true, ledger: f.ledger,
          proposer: {
            async propose(request, signal) {
              expect(request.selection).toBe('EMPIRICAL_V1');
              expect(request.development.cases).toHaveLength(32);
              expect(request.development.cases.every(({ features }) =>
                !Object.keys(features).some((name) => /outcome|result|disposition/iu.test(name)))).toBe(true);
              captured.challenges = request.development.cases.filter(({ caseId }) =>
                challengeIds.some((id) => caseId.endsWith('CHI-' + id)));
              const result = await f.proposer.propose(request, signal);
              captured.proposal = result.proposal;
              return result;
            },
          },
          experiments: {
            claim: f.experiments.claim.bind(f.experiments),
            fail: f.experiments.fail.bind(f.experiments),
            readCompleted: f.experiments.readCompleted.bind(f.experiments),
            async complete(request, receipt) {
              await f.experiments.complete(request, receipt);
              captured.receipt = receipt;
            },
          },
        });
        expect(await activation.cycle(app.actual.request)).toEqual({ status: 'EMPTY' });
        expect(captured.proposal).toBeDefined();
        expect(captured.challenges).toHaveLength(challengeIds.length);
        expect(await runtime.sessions.withReadSession(app.actual.request,
          (s) => s.findCommit('bounded-activation:' + f.task.runId + ':publish'))).toBeNull();
        const held = locked.split('\n').slice(1).map((line) => JSON.parse(line) as
          [string, string, string, string, string, string, string, string]);
        const [, initialId, initialDate, initialNotes, followupId, followupDate, followupNotes] = held[0]!;
        const prior = await upload('inspection-' + initialId, 'Inspection ' + initialId + ', ' + initialDate + '\n' + initialNotes);
        const laterText = 'Reinspection ' + followupId + ', ' + followupDate + '\n' + followupNotes;
        const later = await upload('reinspection-' + followupId, laterText);
        app.control.askAnswer = 'The two inspection records describe the original findings and the observations recorded at follow-up.';
        const ask = async (selections: (typeof prior)[], terminal: 'SUCCEEDED' | 'FAILED') => {
          const response = await app.post('/product-api/frontend/ask/questions', {
            schemaVersion: '1.0.0', mode: 'SOURCE_EXPLORATION', clientRequestId: randomUUID(),
            idempotencyKey: randomUUID(),
            question: 'Which findings did the first visit and the follow-up record?',
            sourceSelections: selections,
          });
          expect(response.code).toBe(200);
          const id = response.body.submission.answerRun.answerRunId;
          const read = async () => (await (await network(app.httpBase() + '/product-api/frontend/ask/answer-runs/' + id,
            { headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken } })).json()).answerRun as AskAnswerRunSnapshot;
          await expect.poll(async () => (await read()).state, { timeout: 30_000 }).toBe(terminal);
          return await read();
        };
        const result = await ask([prior, later], 'SUCCEEDED');
        const citations = result.statements.flatMap((s) => s.citations);
        for (const pin of [prior, later]) expect(citations).toContainEqual(expect.objectContaining({
          sourceId: pin.sourceId, sourceVersionId: pin.sourceVersionId, evidenceId: pin.evidenceIds[0],
        }));
        app.control.onAsk = async () => {
          app.control.onAsk = async () => {};
          await upload('reinspection-' + followupId + '-revised', laterText + '\nRecord version corrected.', later.sourceId);
        };
        const stale = await ask([prior, later], 'FAILED');
        expect(stale.failure?.code).toBe('STALE_VERSION');
        expect(stale.statements).toEqual([]);
        const expression = captured.proposal?.expression;
        const challenges = captured.challenges!.map((row) => ({
          id: row.caseId.split('CHI-').at(-1), features: row.features, expected: row.observedOutcome,
          predicted: expression && evaluateSurferRule(expression, row.features).outcome,
        }));
        if (itemEvidence) expect(challenges.map(({ predicted }) => predicted)).toEqual(['TRUE', 'TRUE']);
        const corrections = held.flatMap((r) =>
          readSurferChicagoCorrections(r[3], r[6], itemProfile ? r[1] : undefined, Boolean(witnessedEvidence)).findings);
        const priorRuleComparison = held.flatMap(([license, first, started, firstNotes, next, ended, nextNotes, official]) => {
          const priorQuote = firstNotes.split(' | ').find((p) => p.length >= 15 && p.length <= 280);
          const nextQuote = nextNotes.split(' | ').find((p) => p.includes(first) && p.length <= 480);
          if (!priorQuote || !nextQuote) return [];
          const codes = [...new Set(nextNotes.split(' | ').map((p) => Number(/^\d+/u.exec(p)?.[0])))].sort((a, b) => a - b);
          try {
            const legacy = readSurferChicagoDiagnosticCase(JSON.stringify([
              license, first, started, priorQuote, next, ended, nextQuote, codes, official,
            ]), 'repair');
            return [(legacy.features.repeatFoundation.value && !legacy.features.repeatedVentilation?.value) === legacy.observedOutcome];
          } catch (error) {
            if (!(error instanceof ShotgunError) || error.code !== 'VALIDATION_ERROR') throw error;
            return [];
          }
        });
        await writeFile(witnessedEvidence ?? itemEvidence ?? process.env.SHOTGUN_SURFER_CHICAGO_FULL_EVIDENCE!, JSON.stringify({
          proposal: captured.proposal, receipt: captured.receipt, challenge: challenges[0], challenges,
          questionPair: [initialId, followupId], citations: citations.length, stale: stale.failure?.code,
          corrections: Object.fromEntries(['OPEN', 'CORRECTED', 'UNSPECIFIED'].map((state) =>
            [state, corrections.filter((finding) => finding.state === state).length])),
          priorRuleComparison: { correct: priorRuleComparison.filter(Boolean).length, covered: priorRuleComparison.length },
          published: false,
        }, null, 2) + '\n', { flag: 'wx' });
      } finally {
        fixture?.proposer.close();
        await app.stop();
      }
    }, 160_000,
  );

  it.skipIf(!process.env.SHOTGUN_SURFER_KING_COUNTY_EVIDENCE)(
    'uploads sealed King County inspection rows and evaluates the bounded rule in ordinary Ask', async () => {
      const folder = '.data/u3-packet-profile';
      const output = process.env.SHOTGUN_SURFER_KING_COUNTY_EVIDENCE!;
      const byCategory = process.env.SHOTGUN_SURFER_KING_COUNTY_FUTURE === '1';
      const reviewOfficial = process.env.SHOTGUN_SURFER_KING_COUNTY_REVIEW === '1';
      const futureFolder = '.data/u3-king-dec7';
      const manifest = await readFile(folder + '/king-manifest.json');
      const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
      expect(hash(manifest)).toBe('3c01a3a7209db57f9c6dd68a9fd11e33c5c391feb2320099586bd15502a8e60d');
      type Part = { publisherSha256: string; inspections: number; identities: { business: string; inspection: string }[] };
      const { caseRows } = JSON.parse(manifest.toString('utf8')) as { caseRows: Record<'development' | 'locked', Part> };
      const identities = [...caseRows.development.identities, ...caseRows.locked.identities];
      if (byCategory) {
        const seal = await readFile(futureFolder + '/king-manifest.json');
        expect(hash(seal)).toBe('34f867cf95fccd2c82619608914ac40133d4e4136898768c8b07915a4292bb6f');
        caseRows.locked = (JSON.parse(seal.toString('utf8')) as { caseRows: { future: Part } }).caseRows.future;
        identities.push(...caseRows.locked.identities);
      }
      expect(new Set(identities.map(({ business }) => business)).size).toBe(identities.length);
      expect(new Set(identities.map(({ inspection }) => inspection)).size).toBe(identities.length);
      const candidatePath = byCategory ? futureFolder + '/category-development.json' : folder + '/king-development-result.json';
      const declaredCandidate = JSON.parse(await readFile(candidatePath, 'utf8')).proposed.expression;
      const readPublisher = (part: 'development' | 'locked') => readFile(byCategory && part === 'locked'
        ? futureFolder + '/king-future-publisher.json' : folder + `/king-${part}-publisher.json`);
      const document = (bytes: Buffer) => byCategory
        ? Buffer.concat([Buffer.from('King County routine inspection findings by category\n'), bytes]) : bytes;
      const app = await setup(false);
      const postgres = new PostgresSurferSourceSession(pool);
      let fixture: Awaited<ReturnType<typeof boundedSourceFixture>> | undefined;
      try {
        await app.start('default', true);
        const upload = async (name: string, bytes: Uint8Array, requestedSourceId?: string) => {
          const { submission } = await app.submit({ fileName: name + '.txt', mediaType: 'text/plain',
            bytes: new Uint8Array(bytes), requestedClassification: 'public', requestedSourceId });
          const lookup = async () => (await pool.query<{ sourceId: string; sourceVersionId: string; state: string }>(
            'SELECT i.produced_source_id AS "sourceId", p.source_version_id AS "sourceVersionId", p.state ' +
            'FROM source_product.intake_submission_items i JOIN source_product.source_stage3_progress p ' +
            'ON p.source_version_id=i.produced_source_version_id WHERE i.submission_id=$1', [submission.submissionId],
          )).rows[0];
          await expect.poll(async () => (await lookup())?.state, { timeout: 30_000 }).toBe('STAGE3_COMPLETED');
          const { sourceId, sourceVersionId } = (await lookup())!;
          const evidenceId = await postgres.withSnapshotV2(app.actual.request, async (s) => {
            const { material } = await s.readMaterialV2(sourceId);
            expect(material.evidence.find((e) => e.evidenceId === material.rootEvidenceId)?.quote.exact)
              .toBe(new TextDecoder().decode(bytes));
            return material.rootEvidenceId;
          });
          return { sourceId, sourceVersionId, evidenceIds: [evidenceId] };
        };
        const partitions = {} as Record<'development' | 'locked', Awaited<ReturnType<typeof upload>>>;
        for (const part of ['development', 'locked'] as const) {
          const bytes = await readPublisher(part);
          expect(hash(bytes)).toBe(caseRows[part].publisherSha256);
          partitions[part] = await upload('king-county-' + part, document(bytes));
        }
        const f = await boundedSourceFixture(pool, principalId, path.join(root, 'king-county'),
          undefined, undefined, undefined, app.actual);
        fixture = f;
        const runtime = createSurferApplicationRuntime(pool);
        const observed: { receipt?: SurferExperimentReceipt } = {};
        let proposals = 0;
        const activation = runtime.createInspectionActivation({
          runId: f.task.runId, ledger: f.ledger, context: f.context, expectedActiveSnapshotId: null,
          requireGuardedEvaluation: true,
          resolveApprovedSources: async () => ({ developmentSourceIds: [partitions.development.sourceId],
            evaluationSourceIds: [partitions.locked.sourceId] }),
          proposer: { async propose(request, signal) {
            expect(request.development.cases).toHaveLength(32);
            const trained = request.development.cases.map(({ caseId, features, witnesses }) => {
              expect(Object.keys(features).sort()).toEqual(byCategory ? ['redPresent'] : ['blue', 'red']);
              expect(witnesses[0]?.sourceId).toBe(partitions.development.sourceId);
              return caseId.split(':').at(-1);
            }).sort();
            expect(trained).toEqual(caseRows.development.identities.map(({ inspection }) => inspection).sort());
            const proposed = await f.proposer.propose(request, signal);
            expect(proposed.proposal?.expression).toEqual(declaredCandidate);
            await writeFile(output + '.proposal', JSON.stringify(proposed.proposal, null, 2) + '\n', { flag: 'wx' });
            proposals++;
            return proposed;
          } },
          experiments: {
            claim: f.experiments.claim.bind(f.experiments), fail: f.experiments.fail.bind(f.experiments),
            readCompleted: f.experiments.readCompleted.bind(f.experiments),
            async complete(request, receipt) {
              expect(proposals).toBe(1);
              await f.experiments.complete(request, receipt);
              await writeFile(output + '.receipt', JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx' });
              observed.receipt = receipt;
            },
          },
        });
        const cycle = await activation.cycle(app.actual.request);
        const receipt = observed.receipt!;
        expect(receipt).toMatchObject({ total: 16 });
        const eligible = receipt.correct === 16 && receipt.unknown === 0;
        expect(cycle.status).toBe(eligible ? 'COMPLETED' : 'EMPTY');
        const commit = await runtime.sessions.withReadSession(app.actual.request,
          (s) => s.findCommit(`bounded-activation:${f.task.runId}:publish`));
        expect(!!commit).toBe(eligible);
        app.control.askAnswer = 'The selected King County inspection record lists the observation types and points.';
        type Selection = Awaited<ReturnType<typeof upload>>;
        const ask = async (red: number, expected: 'TRUE' | 'FALSE' | 'UNKNOWN' | null, ...evidence: Selection[]) => {
          const observations = byCategory ? `redPresent=${red > 0}` : `red=${red} points\nblue=0 points`;
          const sourceSelections = [partitions.development, ...evidence];
          app.control.askCitationCount = sourceSelections.length;
          const reply = await app.post('/product-api/frontend/ask/questions', {
            schemaVersion: '1.0.0', clientRequestId: randomUUID(), idempotencyKey: randomUUID(), mode: 'SOURCE_EXPLORATION',
            question: 'In a King County routine food inspection would the observations be unsatisfactory?\n' + observations,
            sourceSelections,
          });
          expect(reply.code).toBe(200);
          const id = reply.body.submission.answerRun.answerRunId;
          const read = async () => (await (await network(app.httpBase() + '/product-api/frontend/ask/answer-runs/' + id,
            { headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken } })).json()).answerRun as AskAnswerRunSnapshot;
          await expect.poll(async () => (await read()).state, { timeout: 30_000 }).toBe('SUCCEEDED');
          const { context } = (await pool.query('SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1', [id])).rows[0];
          const citations = (await read()).statements.flatMap((s) => s.citations);
          for (const selection of sourceSelections)
            expect(citations).toContainEqual(expect.objectContaining({ sourceId: selection.sourceId,
              sourceVersionId: selection.sourceVersionId, evidenceId: selection.evidenceIds[0] }));
          const rules = context.packet?.rules ?? [];
          if (expected) expect(rules).toEqual([expect.objectContaining({ outcome: expected,
            citations: expect.arrayContaining([expect.objectContaining({ sourceId: partitions.development.sourceId })]) })]);
          else expect(rules).toEqual([]);
          return { rule: rules[0]?.outcome ?? null, citations: citations.length };
        };
        const first = await ask(5, eligible ? 'TRUE' : null);
        if (reviewOfficial) {
          expect(byCategory && eligible).toBe(true);
          const records = '.data/u3-king-dec8';
          const counter = await readFile(records + '/counter-publisher.json');
          expect(hash(counter)).toBe('bc518103a77fc5e062443c2f150b0f95fb55146841b62b3dcbd275e935ea5f3a');
          const accepted = await runtime.sessions.withReadSession(app.actual.request, (s) => s.read(null));
          if (accepted.status !== 'CURRENT') throw Error('The registered King County rule is unavailable.');
          const active = accepted.result.artifacts.find(({ kind }) => kind === 'RULE')!;
          const evidence = await upload('king-county-contradictory-inspection', document(counter));
          const observe = async (pin: Selection, single?: Buffer) => {
            const { material } = await postgres.withSnapshotV2(app.actual.request, (s) => s.readMaterialV2(pin.sourceId));
            const selections = single ? [{ sourceId: pin.sourceId, evidenceId: pin.evidenceIds[0]!, start: 0,
              end: unicodeLength(single.toString('utf8')), targetUnit: null }]
              : inspectionSourceSelections(material);
            const view = await runtime.sessions.withSession(app.actual.request, (s) => s.source.observe(app.actual.request,
              { schemaVersion: '1.0.0', selections }));
            return { view, selections };
          };
          const actual = await observe(evidence, document(counter));
          const observation = readSurferKingCountyReview(actual.view, 'inspection-upload:' + f.task.runId);
          expect(observation).toMatchObject({ features: { redPresent: { value: true } }, observedOutcome: false });
          const before = await ask(5, 'TRUE', evidence);
          const command = { schemaVersion: '1.0.0', contract: 'surfer.rule-review.v1', operationId: 'review:' + randomUUID(),
            expectedArtifact: { artifactId: active.artifactId, revision: active.revision, digest: active.digest },
            expectedActiveSnapshotId: accepted.result.snapshot.snapshotId, action: 'ASSESS', basis: actual.view.basis, selections: actual.selections };
          const service = new SurferScopedRuleReviewService(runtime.sessions);
          const review = await service.review(app.actual.request, command);
          expect(review).toMatchObject({ state: 'QUARANTINED', diagnosis: { classification: 'EMPIRICAL_PREDICTION_MISS' } });
          const after = await ask(5, 'UNKNOWN', evidence);
          await app.stop();
          await app.start('default', true);
          expect(await ask(5, 'UNKNOWN', evidence)).toEqual(after);
          expect(await service.review(app.actual.request, command)).toMatchObject({ state: 'QUARANTINED', artifact: review.artifact });
          const parent = await runtime.sessions.withReadSession(app.actual.request, (s) => s.readArtifact(review.artifact));
          const payload = validateSurferRuleMemoryBinding(parent.payload as unknown as SurferAnyRuleMemoryPayload);
          if (payload.contract !== 'surfer.scoped-rule-memory.v2') throw Error('Review lineage was not retained.');
          const training = await observe(partitions.development);
          const datasetId = 'king-county-repair:' + randomUUID();
          const development = buildSurferRepairDevelopment(payload, training.view, [actual.view], datasetId);
          expect(development.cases).toHaveLength(33);
          const proposer = new SurferReplacementLocalProposer(f.ledger, new SurferWorkerThreads(replacementWorkerUrl()));
          let replacement;
          try {
            const runId = randomUUID();
            replacement = await proposer.propose({ contract: 'surfer.replacement-request.v1', runId,
              operationId: `semantic:${runId}:replacement:propose`, spaceId: f.context.spaceId,
              sourceDigest: surferDigest([training.view.viewDigest, actual.view.viewDigest]), development });
          } finally { proposer.close(); }
          expect(replacement.proposal?.status).not.toBe('PROPOSED');
          expect(replacement.proposal?.expression).toBeNull();

          const futureSeal = await readFile(records + '/king-manifest.json');
          expect(hash(futureSeal)).toBe('69aa746ac15531f9b979cb34198d67cbe0f6da9b84f168c1c789b7da0088fc09');
          const futureManifest = JSON.parse(futureSeal.toString('utf8')).caseRows.future as Part;
          const future = await readFile(records + '/king-future-publisher.json');
          expect(hash(future)).toBe(futureManifest.publisherSha256);
          const freshPin = await upload('king-county-new-future', document(future));
          const fresh = readSurferInspectionLocked(datasetId, (await observe(freshPin)).view);
          expect(fresh).toHaveLength(16);
          const used = new Set(development.cases.map((row) => row.eventGroup));
          expect(fresh.every(({ eventGroup }) => !used.has(eventGroup))).toBe(true);
          const priorDiagnostics = fresh.map(({ caseId, features, observedOutcome }) => {
            const prediction = evaluateSurferRule(payload.proof.candidate.expression, features).outcome;
            return { caseId, prediction, correct: prediction === (observedOutcome ? 'TRUE' : 'FALSE') };
          });
          const futureAsk = [];
          for (const premise of [true, false]) {
            const row = fresh.find(({ features }) => features.redPresent?.value === premise)!;
            const id = row.caseId.split(':').at(-1)!;
            const projected = (JSON.parse(future.toString('utf8')) as Record<string, string>[])
              .filter(({ inspection_serial_num }) => inspection_serial_num === id)
              .map(({ inspection_serial_num, inspection_date, violation_type, violation_points }) =>
                ({ inspection_serial_num, inspection_date, violation_type, violation_points }));
            const pin = await upload('king-county-future-' + id, Buffer.from(JSON.stringify(projected)));
            futureAsk.push({ caseId: id, ...await ask(premise ? 5 : 0, 'UNKNOWN', evidence, pin) });
          }
          const current = await runtime.sessions.withReadSession(app.actual.request, (s) => s.read(null));
          expect(current).toMatchObject({ status: 'CURRENT', result: { snapshot: { snapshotId: review.snapshotId } } });
          await writeFile(output, JSON.stringify({ receipt, first, before, observation, review, after, restartReplay: true,
            replacement: { proposal: replacement.proposal, executionOutcome: replacement.execution.outcome,
              developmentCount: development.cases.length, providerCalls: replacement.execution.usage?.calls, published: false },
            fresh: { count: fresh.length, supersededRuleDiagnostic: priorDiagnostics,
              replacementScored: 0, futureAsk, sourceSha256: futureManifest.publisherSha256 } }, null, 2) + '\n', { flag: 'wx' });
          return;
        }
        let restarted: Awaited<ReturnType<typeof ask>> | null = null;
        let revised: Awaited<ReturnType<typeof ask>> | null = null;
        const newAskCases: { inspection: string; result: Awaited<ReturnType<typeof ask>> }[] = [];
        if (eligible) {
          await app.stop();
          await app.start('default', true);
          restarted = await ask(0, 'FALSE');
          const bytes = await readPublisher('locked');
          if (byCategory) {
            const rows = JSON.parse(bytes.toString('utf8')) as {
              inspection_serial_num: string; inspection_date: string; inspection_type: string;
              violation_type?: string; violation_points: string;
            }[];
            for (const expected of ['TRUE', 'FALSE'] as const) {
              const inspection = receipt.caseResults.find((r) => r.prediction === expected)!.caseId.split(':').at(-1)!;
              const entries = rows.filter((r) => r.inspection_serial_num === inspection);
              expect(entries.length).toBeGreaterThan(0);
              const observations = entries.map(({ inspection_serial_num, inspection_date, inspection_type, violation_type, violation_points }) =>
                ({ inspection_serial_num, inspection_date, inspection_type, violation_type, violation_points }));
              const evidence = await upload('king-county-observation-' + inspection, Buffer.from(JSON.stringify(observations)));
              const result = await ask(observations.some(({ violation_type }) => violation_type === 'RED') ? 1 : 0, expected, evidence);
              newAskCases.push({ inspection, result });
            }
          }
          await upload('king-county-locked-revised', Buffer.concat([document(bytes), Buffer.from('\n')]), partitions.locked.sourceId);
          revised = await ask(5, null);
        }
        await writeFile(output, JSON.stringify({ receipt, proposals, published: !!commit, byCategory, first, restarted, revised, newAskCases,
          rawByteDigests: [caseRows.development.publisherSha256, caseRows.locked.publisherSha256] }, null, 2) + '\n', { flag: 'wx' });
      } finally {
        fixture?.proposer.close();
        await app.stop();
      }
    }, 180_000,
  );

  it.skipIf(!process.env.SHOTGUN_SURFER_GATE_ARRIVAL_STAGE2)(
    'learns from sealed destination gate rows and freezes a grounded correction before future evaluation',
    async () => {
      const output = process.env.SHOTGUN_SURFER_GATE_ARRIVAL_STAGE2!;
      const stageThree = process.env.SHOTGUN_SURFER_GATE_ARRIVAL_STAGE3;
      const archive = process.env.SHOTGUN_SURFER_GATE_ARRIVAL_ARCHIVE;
      const liveGate: LiveAsk | undefined = stageThree && (archive || process.env.SHOTGUN_SURFER_GATE_ARRIVAL_LIVE === '1')
        ? { cases: new Map(), attempts: [], gateArrival: new Map(), archivedGateRepliesOnly: !!archive,
            fullPolicy: { resultPath: stageThree, maximumOutputTokens: 512, maximumRequestBytes: 16_384 } }
        : undefined;
      const sealed = '.data/u3-stage1/frozen';
      const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
      const manifest = await readFile(sealed + '/manifest.json');
      expect(hash(manifest)).toBe('b8ae496374a444c042103ce482f95e230aa653151f3e89ae94b0007cae93bfed');
      type Role = 'development' | 'initial-independent' | 'counterexamples';
      type Ref = { path: string; sha256: string };
      type Label = { ArrDel15: string; delayed: boolean };
      type Row = { caseId: string; flight: Record<string, string>; observation: Record<string, string>;
        sourceLine: number; publisher?: Label };
      const { partitions } = JSON.parse(manifest.toString('utf8')) as {
        partitions: Record<Role, { observations: Ref; examinerTargets: Ref | null; count: number }>;
      };
      const readSealed = async <T,>(ref: Ref, folder: 'stage2-input' | 'stage2-examiner', file: string) => {
        expect(ref.path).toBe(folder + '/' + file + '.json');
        const bytes = await readFile(sealed + '/' + ref.path);
        expect(hash(bytes)).toBe(ref.sha256);
        return JSON.parse(bytes.toString('utf8')) as T;
      };
      const obs = (role: Role) => readSealed<Row[]>(partitions[role].observations, 'stage2-input', role + '-observations');
      const withLabels = async (role: Exclude<Role, 'development'>, rows: Row[]) => {
        const targets = await readSealed<{ caseId: string; publisher: Label }[]>(
          partitions[role].examinerTargets!, 'stage2-examiner', role + '-targets');
        const byId = new Map(targets.map((item) => [item.caseId, item.publisher]));
        expect(targets.length).toBe(rows.length);
        expect(rows.every((row) => !row.publisher && byId.has(row.caseId))).toBe(true);
        return rows.map((row) => ({ ...row, publisher: byId.get(row.caseId)! }));
      };
      const document = (role: string, rows: Row[]) =>
        'BTS destination gate records v1/' + role + '\n' + rows.map((row) => JSON.stringify(row)).join('\n');
      const withoutLabel = ({ publisher: _target, ...row }: Row) => row;
      const group = (row: Row) => 'bts-gate:route:' + [row.flight.Origin, row.flight.Dest].sort().join('-');
      const app = await setup(false, false, false, false, liveGate);
      const postgres = new PostgresSurferSourceSession(pool);
      let fixture: Awaited<ReturnType<typeof boundedSourceFixture>> | undefined;
      let repairWorker: SurferReplacementLocalProposer | undefined;
      try {
        await app.start('default', true);
        const upload = async (name: string, text: string, requestedSourceId?: string) => {
          const { submission } = await app.submit({ fileName: name + '.txt', mediaType: 'text/plain',
            bytes: new TextEncoder().encode(text), requestedClassification: 'public', requestedSourceId });
          const lookup = async () => (await pool.query<{ sourceId: string; sourceVersionId: string; state: string }>(
            'SELECT i.produced_source_id AS "sourceId", p.source_version_id AS "sourceVersionId", p.state ' +
            'FROM source_product.intake_submission_items i JOIN source_product.source_stage3_progress p ' +
            'ON p.source_version_id=i.produced_source_version_id WHERE i.submission_id=$1', [submission.submissionId],
          )).rows[0];
          await expect.poll(async () => (await lookup())?.state, { timeout: 30_000 }).toBe('STAGE3_COMPLETED');
          const { sourceId, sourceVersionId } = (await lookup())!;
          return postgres.withSnapshotV2(app.actual.request, async (s) => {
            const { material } = await s.readMaterialV2(sourceId);
            expect(material.evidence.find((e) => e.evidenceId === material.rootEvidenceId)?.quote.exact).toBe(text);
            return { sourceId, sourceVersionId, evidenceIds: [material.rootEvidenceId] };
          });
        };
        const january = await obs('development');
        const march = await obs('initial-independent');
        const firstExpected = await withLabels('initial-independent', march);
        const training = await upload('gate-development-january', document('development', january));
        const locked = await upload('gate-examiner-march', document('locked', firstExpected));
        const f = await boundedSourceFixture(pool, principalId, path.join(root, 'bts-gate-stage-two'),
          undefined, undefined, undefined, app.actual);
        fixture = f;
        const runtime = createSurferApplicationRuntime(pool);
        const runId = f.task.runId;
            const observed: { receipt?: SurferExperimentReceipt; proposal?: unknown; proposerCalls: number } = { proposerCalls: 0 };
        const originalGroups = january.map(group).sort();
        const activation = runtime.createInspectionActivation({
          runId, ledger: f.ledger, context: f.context, expectedActiveSnapshotId: null,
          requireGuardedEvaluation: true,
          resolveApprovedSources: async () => ({ developmentSourceIds: [training.sourceId], evaluationSourceIds: [locked.sourceId] }),
          proposer: { async propose(request, signal) {
            expect(request.development.cases.map(({ eventGroup }) => eventGroup).sort()).toEqual(originalGroups);
            expect(request.development.cases.every((row) =>
              Object.keys(row.features).join(',') === 'gateClockOffset' &&
              row.witnesses.every(({ sourceId }) => sourceId === training.sourceId))).toBe(true);
            const result = await f.proposer.propose(request, signal);
            observed.proposal = result.proposal;
            observed.proposerCalls++;
            return result;
          } },
          experiments: {
            claim: f.experiments.claim.bind(f.experiments), fail: f.experiments.fail.bind(f.experiments),
            readCompleted: f.experiments.readCompleted.bind(f.experiments),
            async complete(request, receipt) {
              expect(observed.proposerCalls).toBe(1);
              await f.experiments.complete(request, receipt);
              observed.receipt = receipt;
            },
          },
        });
        expect(await activation.cycle(app.actual.request)).toMatchObject({ status: 'COMPLETED' });
        expect(observed.receipt).toMatchObject({ correct: 16, total: 16, unknown: 0 });
        const snapshot = await runtime.sessions.withReadSession(app.actual.request, (s) => s.read(null));
        if (snapshot.status !== 'CURRENT') throw Error('Activated gate rule snapshot missing.');
        const active = snapshot.result.artifacts.find(({ kind }) => kind === 'RULE')!;
        const initial = validateSurferRuleMemoryBinding(active.payload as unknown as SurferAnyRuleMemoryPayload);
        expect(initial.proof.candidate.expression).toEqual({
          op: 'gte', left: { op: 'field', name: 'gateClockOffset' }, right: { op: 'literal', value: 15, unit: 'min' },
        });
        app.control.askAnswer = 'The cited gate report provides the scheduled and observed flight times.';
        const ask = async (row: Row, pin: Awaited<ReturnType<typeof upload>>, expected: 'TRUE' | 'FALSE' | 'UNKNOWN') => {
          app.control.askCitationCount = expected === 'UNKNOWN' ? 2 : 1;
          const response = await app.post('/product-api/frontend/ask/questions', {
            schemaVersion: '1.0.0', clientRequestId: randomUUID(), idempotencyKey: randomUUID(), mode: 'SOURCE_EXPLORATION',
            question: 'Classify whether record ' + row.caseId + ' was a delayed gate arrival.',
            sourceSelections: [training, pin],
          });
          expect(response.code).toBe(200);
          const answerRunId = response.body.submission.answerRun.answerRunId;
          const read = async () => (await (await network(app.httpBase() + '/product-api/frontend/ask/answer-runs/' + answerRunId,
            { headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken } })).json()).answerRun as AskAnswerRunSnapshot;
          await expect.poll(async () => (await read()).state, { timeout: 30_000 }).toBe('SUCCEEDED');
          const { context } = (await pool.query('SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1', [answerRunId])).rows[0];
          const [rule] = context.packet?.rules ?? [];
          const citations = (await read()).statements.flatMap((x) => x.citations);
          expect(citations).toContainEqual(expect.objectContaining({ sourceId: pin.sourceId,
            sourceVersionId: pin.sourceVersionId, evidenceId: pin.evidenceIds[0] }));
          expect(rule?.outcome ?? 'UNKNOWN', JSON.stringify({ state: rule?.state, reasons: rule?.reasons })).toBe(expected);
          if (expected !== 'UNKNOWN') {
            expect(rule.sourceObservation.records).toEqual([
              expect.objectContaining({ recordId: row.caseId, evidenceId: pin.evidenceIds[0] }),
            ]);
            expect(rule.citations).toContainEqual(expect.objectContaining({
              sourceId: training.sourceId, sourceVersionId: training.sourceVersionId, evidenceId: training.evidenceIds[0],
            }));
          }
          expect(JSON.stringify(context)).not.toContain(locked.sourceId);
          return { caseId: row.caseId, outcome: rule?.outcome ?? null, state: rule?.state ?? null, citations: citations.length,
            recordGrounded: rule?.sourceObservation?.records?.[0]?.recordId === row.caseId };
        };
        const firstAsk = [];
        for (const label of [true, false]) {
          const row = firstExpected.find(({ publisher }) => publisher.delayed === label)!;
          const pin = await upload('initial-observation-' + row.caseId, document('inquiry', [withoutLabel(row)]));
          firstAsk.push(await ask(row, pin, label ? 'TRUE' : 'FALSE'));
        }
        await writeFile(output + '.initial', JSON.stringify({ proposal: observed.proposal, receipt: observed.receipt, firstAsk }, null, 2) + '\n', { flag: 'wx' });

        // Open the May examiner files only after the March score and normal Ask are recorded.
        const may = await withLabels('counterexamples', await obs('counterexamples'));
        expect(new Set([...january, ...march, ...may].map(group)).size).toBe(56);
        const priorMisses = [];
        for (const outcome of [true, false]) {
          const row = may.find(({ publisher }) => publisher.delayed === outcome)!;
          const pin = await upload('may-caller-observation-' + row.caseId, document('inquiry', [withoutLabel(row)]));
          priorMisses.push({ pin, row, answer: await ask(row, pin, outcome ? 'FALSE' : 'TRUE') });
        }
        const service = new SurferScopedRuleReviewService(runtime.sessions);
        let artifact = { artifactId: active.artifactId, revision: active.revision, digest: active.digest };
        let snapshotId = snapshot.result.snapshot.snapshotId;
        const reviews = [];
        const observe = async (pin: Awaited<ReturnType<typeof upload>>, single?: string) => {
          const { material } = await postgres.withSnapshotV2(app.actual.request, (s) => s.readMaterialV2(pin.sourceId));
          const selections = single ? [{ sourceId: pin.sourceId, evidenceId: pin.evidenceIds[0]!,
            start: 0, end: unicodeLength(single), targetUnit: null }] : inspectionSourceSelections(material);
          const view = await runtime.sessions.withSession(app.actual.request, (s) =>
            s.source.observe(app.actual.request, { schemaVersion: '1.0.0', selections }));
          return { selections, view };
        };
        for (const row of may) {
          const text = document('review', [row]);
          const pin = await upload('may-examiner-review-' + row.caseId, text);
          const { view, selections } = await observe(pin, text);
          const observation = readSurferGateArrivalReview(view, initial.proof.development.datasetId);
          const review = await service.review(app.actual.request, {
            schemaVersion: '1.0.0', contract: 'surfer.rule-review.v1', operationId: 'review:' + randomUUID(),
            expectedArtifact: artifact, expectedActiveSnapshotId: snapshotId, action: 'ASSESS', basis: view.basis, selections,
          });
          expect(review).toMatchObject({ state: 'QUARANTINED', diagnosis: { classification: 'EMPIRICAL_PREDICTION_MISS' } });
          expect(observation.observedOutcome).toBe(row.publisher.delayed);
          if (!('diagnosis' in review)) throw Error('Grounded review did not return its diagnosis.');
          reviews.push({ caseId: row.caseId, target: row.publisher.delayed, state: review.state, diagnosis: review.diagnosis });
          artifact = review.artifact;
          snapshotId = review.snapshotId;
        }
        await app.stop();
        await app.start('default', true);
        const suppressed = await ask(priorMisses[0]!.row, priorMisses[0]!.pin, 'UNKNOWN');
        expect(suppressed.outcome).toBeNull();
        const stored = await runtime.sessions.withReadSession(app.actual.request, (s) => s.readArtifact(artifact));
        const parent = validateSurferRuleMemoryBinding(stored.payload as unknown as SurferAnyRuleMemoryPayload);
        if (parent.contract !== 'surfer.scoped-rule-memory.v2') throw Error('The review ledger is missing.');
        expect(parent.state).toBe('QUARANTINED');
        expect(parent.reviews).toHaveLength(8);

        const supplement = await upload('gate-elapsed-source', document('measurement', [...january, ...may].map(withoutLabel)));
        const { view, selections } = await observe(supplement);
        const repairRun = randomUUID();
        const datasetId = 'bts-gate-repair-2026-12-08';
        const replacement = {
          schemaVersion: '1.0.0' as const, contract: 'surfer.rule-replacement.v1' as const, runId: repairRun,
          operationId: 'semantic:' + repairRun + ':replacement', expectedArtifact: artifact,
          expectedActiveSnapshotId: snapshotId, successorId: 'gate-repair:' + randomUUID(),
        };
        const preparation = {
          contract: 'surfer.rule-feature-preparation.v1', replacement, datasetId,
          featureVersion: SURFER_GATE_ELAPSED_FEATURE, basis: view.basis, selections,
        };
        const alteredRows = [...january, ...may].map(withoutLabel);
        alteredRows[0] = { ...alteredRows[0]!, sourceLine: alteredRows[0]!.sourceLine + 1 };
        const alteredPin = await upload('gate-elapsed-wrong-record-location', document('measurement', alteredRows));
        const altered = await observe(alteredPin);
        await expect(runtime.prepareRuleFeatures(app.actual.request, {
          ...preparation, basis: altered.view.basis, selections: altered.selections,
        })).rejects.toThrow('exact original flight rows');
        const prepared = await runtime.prepareRuleFeatures(app.actual.request, preparation);
        const command = { ...replacement, featureSource: {
          featureVersion: SURFER_GATE_ELAPSED_FEATURE, basis: view.basis, selections, preparationDigest: prepared.digest,
        } };
        const grounded = await runtime.sessions.withReadSession(app.actual.request, (s) =>
          readSurferReplacementInputs(s.source, app.actual.request, parent, command, datasetId));
        expect(grounded.development).toEqual(prepared.development);
        expect(grounded.development.cases).toHaveLength(40);
        expect(grounded.development.cases.map((item) => item.eventGroup).sort()).toEqual([...january, ...may].map(group).sort());
        expect(grounded.development.cases.every(({ witnesses }) =>
          witnesses.some(({ sourceId }) => sourceId === supplement.sourceId) &&
          witnesses.every(({ sourceId }) => sourceId !== locked.sourceId))).toBe(true);
        repairWorker = new SurferReplacementLocalProposer(f.ledger, new SurferWorkerThreads(replacementWorkerUrl()));
        const { proposal, execution } = await repairWorker.propose({
          contract: 'surfer.replacement-request.v1', runId: repairRun, operationId: command.operationId + ':propose',
          spaceId: f.context.spaceId, sourceDigest: grounded.sourceDigest, development: grounded.development,
        });
        expect(execution).toMatchObject({ state: 'SETTLED', outcome: 'SUCCEEDED', usage: { calls: 0 } });
        expect(proposal).toMatchObject({ status: 'PROPOSED', expression: {
          op: 'gte', left: { op: 'field', name: SURFER_GATE_ELAPSED_FEATURE }, right: { op: 'literal', value: 15, unit: 'min' },
        } });
        if (!proposal?.expression) throw Error('No source-grounded correction was learned.');
        const score = (cases: typeof grounded.development.cases) => cases.map((row) => {
          const outcome = evaluateSurferRule(proposal.expression!, row.features).outcome;
          return { group: row.eventGroup, outcome, correct: outcome === (row.observedOutcome ? 'TRUE' : 'FALSE') };
        });
        const regression = score(grounded.development.cases);
        expect(regression.every(({ correct }) => correct)).toBe(true);
        const marchRegression = firstExpected.map((row) => {
          const inquiry = readSurferGateArrivalInquiry(document('inquiry', [withoutLabel(row)]))!;
          const field = SURFER_GATE_ELAPSED_FEATURE;
          const offset = Number(inquiry.entries.get(field)![0]!.split(' ')[0]);
          const outcome = evaluateSurferRule(proposal.expression!, { [field]: { value: offset, unit: 'min' } }).outcome;
          return { caseId: row.caseId, outcome, correct: outcome === (row.publisher.delayed ? 'TRUE' : 'FALSE') };
        });
        expect(marchRegression.every(({ correct }) => correct)).toBe(true);
        expect(await runtime.sessions.withReadSession(app.actual.request, (s) => s.findCommit(command.operationId + ':publish'))).toBeNull();
        const stillQuarantined = await runtime.sessions.withReadSession(app.actual.request, (s) => s.read(null));
        expect(stillQuarantined).toMatchObject({ status: 'CURRENT', result: { snapshot: { snapshotId } } });
        const normalized = grounded.development.cases.map(({ caseId, eventGroup, features, observedOutcome }) =>
          ({ caseId: caseId.split(':').at(-1), eventGroup, features, observedOutcome }));
        await writeFile(output, JSON.stringify({
          manifestSha256: hash(manifest), initial: { proposal: observed.proposal, receipt: observed.receipt, asks: firstAsk },
          originalWrongAsk: priorMisses.map(({ answer, row }) => ({ ...answer, published: row.publisher.delayed })),
          reviews, afterRestart: suppressed,
          replacement: { proposal, operationOutcome: execution.outcome, preparedDigest: prepared.digest,
            normalizedDevelopmentDigest: surferDigest(normalized), expressionDigest: surferDigest(proposal.expression),
            sourceDigest: grounded.sourceDigest, regression, marchRegression,
            published: false, futureOpened: false, providerCalls: 0 },
        }, null, 2) + '\n', { flag: 'wx' });
        if (stageThree) {
          const { expressionDigest, normalizedDevelopmentDigest, sourceCaseManifestSha256 } = JSON.parse(await readFile(
            'docs/implementation/surfer-2026-10-27/execution/u3-gate-arrival-stage2-2026-12-08-verification.json',
            'utf8',
          )).candidateSeal as { expressionDigest: string; normalizedDevelopmentDigest: string; sourceCaseManifestSha256: string };
          const sealedProof = { expressionDigest, normalizedDevelopmentDigest, sourceCaseManifestSha256 };
          expect({ expressionDigest: surferDigest(proposal.expression), normalizedDevelopmentDigest: surferDigest(normalized),
            sourceCaseManifestSha256: hash(manifest) }).toEqual(sealedProof);
          await writeFile(stageThree + '.candidate-pin', JSON.stringify({
            ...sealedProof, frozenProposal: proposal.expression,
            preopenSupport: 'validated clock; exact or same-outcome elapsed bracket from the frozen measurements',
          }, null, 2) + '\n', { flag: 'wx' });
          const freeze = (JSON.parse(manifest.toString('utf8')).partitions as Record<string, {
            observations: Ref; examinerTargets: Ref; count: number;
          }>).final!;
          const finalBytes = async (ref: Ref, name: string) => {
            expect(ref.path).toBe('stage3-sealed/' + name + '.json');
            const bytes = await readFile(sealed + '/' + ref.path);
            expect(hash(bytes)).toBe(ref.sha256);
            return bytes;
          };
          const august = JSON.parse((await finalBytes(freeze.observations, 'final-observations')).toString('utf8')) as Row[];
          expect(august).toHaveLength(16);
          expect(august.every((row) => !row.publisher && row.flight.FlightDate!.startsWith('2026-08-'))).toBe(true);
          expect(new Set([...january, ...march, ...may, ...august].map(group)).size).toBe(72);
          const futureText = document('future', august);
          const future = await upload('gate-august-observations-only', futureText);
          const futureView = await observe(future);
          const cases = readSurferGateArrivalFuture(datasetId, futureView.view);
          const createExaminer = async () => {
            // The independent run opens sealed targets once. A diagnostic replay reads only its successful receipt.
            const byId = new Map<string, boolean>();
            if (archive) {
              const prior = JSON.parse(await readFile(archive + '.future-receipt', 'utf8')) as {
                status: string; receipt: SurferExperimentReceipt;
              };
              expect(prior).toMatchObject({ status: 'PUBLISHED', receipt: { correct: 16, total: 16, unknown: 0 } });
              for (const item of prior.receipt.caseResults) {
                expect(item.correct && item.prediction !== 'UNKNOWN').toBe(true);
                byId.set(item.caseId.split(':').at(-1)!, item.prediction === 'TRUE');
              }
            } else {
              const frozen = await finalBytes(freeze.examinerTargets, 'final-targets');
              const privateTargets = JSON.parse(frozen.toString('utf8')) as { caseId: string; publisher: Label }[];
              for (const { caseId, publisher } of privateTargets) {
                expect(publisher.ArrDel15).toBe(publisher.delayed ? '1.00' : '0.00');
                byId.set(caseId, publisher.delayed);
              }
            }
            expect(byId.size).toBe(16);
            const expected = cases.map(({ caseId }) => {
              const label = byId.get(caseId.split(':').at(-1)!);
              if (label === undefined) throw Error('Examiner target missing for a sealed observation.');
              return { caseId, outcome: label };
            });
            const partitionDigest = surferDigest(cases.map((row, i) => ({
              ...row, observedOutcome: expected[i]!.outcome,
            })));
            let reads = 0;
            return {
              partitionDigest,
              async readExpected(inputs: readonly SurferCaseInput[]) {
                expect(++reads).toBe(1);
                expect(surferDigest(inputs)).toBe(surferDigest(cases));
                return expected;
              },
              reads: () => reads,
            };
          };
          const examiner = await createExaminer();
          const replacementTrial = runtime.createRuleReplacementWorker({
            context: f.context, execution: f.ledger, experiments: f.experiments,
            proposer: {
              async propose(request, signal) {
                expect(request.development).toEqual(grounded.development);
                expect(request.sourceDigest).toBe(grounded.sourceDigest);
                const accepted = await repairWorker!.propose(request, signal);
                expect(accepted.proposal).toEqual(proposal);
                expect(accepted.execution.reservationId).toBe(execution.reservationId);
                return accepted;
              },
            },
            futureSource: { datasetId, pin: { basis: futureView.view.basis, selections: futureView.selections,
              viewDigest: futureView.view.viewDigest }, examiner },
          });
          const revised = await replacementTrial.run(app.actual.request, command);
          await writeFile(stageThree + '.future-receipt', JSON.stringify(revised, null, 2) + '\n', { flag: 'wx' });
          expect(revised).toMatchObject({ status: 'PUBLISHED', regression: { correct: 40, total: 40 },
            receipt: { correct: 16, total: 16, unknown: 0 } });
          if (revised.status !== 'PUBLISHED') throw Error('Sealed replacement did not qualify.');
          const sealedRows = new Map(cases.map((row, i) => [row.caseId, { input: row, source: august[i]! }]));
          const calendarShift = revised.receipt.caseResults.filter(({ caseId }) => {
            const input = sealedRows.get(caseId)!.input;
            return input.features.gateClockOffset!.value !== input.features[SURFER_GATE_ELAPSED_FEATURE]!.value;
          });
          expect(calendarShift).toHaveLength(8);
          expect(calendarShift.every(({ correct }) => correct)).toBe(true);
          const replay = await replacementTrial.run(app.actual.request, command);
          expect(replay).toMatchObject({ status: 'PUBLISHED', replayed: true, artifact: revised.artifact });
          expect(examiner.reads()).toBe(1);

          await app.stop();
          await app.start('default', true);
          const activeAfterRestart = await runtime.sessions.withReadSession(app.actual.request, (s) => s.read(null));
          expect(activeAfterRestart).toMatchObject({ status: 'CURRENT', result: { snapshot: { snapshotId: revised.snapshotId } } });
          const liveAnswers = [];
          for (const expected of ['TRUE', 'FALSE', 'UNKNOWN'] as const) {
            const chosen = calendarShift.find(({ prediction }) => prediction === (expected === 'UNKNOWN' ? 'TRUE' : expected))!;
            const original = sealedRows.get(chosen.caseId)!.source;
            const row = expected === 'UNKNOWN'
              ? { ...original, caseId: 'bts-gate-' + 'a'.repeat(24), observation: { ...original.observation, ActualElapsedTime: '' } }
              : original;
            const text = document('inquiry', [row]);
            const pin = await upload('gate-final-ask-' + expected.toLowerCase(), text);
            const question = 'Classify whether record ' + row.caseId + ' was a delayed gate arrival.';
            liveGate?.cases.set(question, [text]);
            liveGate?.gateArrival?.set(question, expected);
            if (archive) {
              const original = archive + '.request-' + (liveAnswers.length + 1);
              expect(JSON.parse(await readFile(original, 'utf8'))).toEqual({ question, status: 200 });
              const capture = JSON.parse(await readFile(original + '.response.json', 'utf8'));
              expect(capture.exactQuoteHashes).toEqual([hashEnvironmentalSource(text)]);
              liveGate!.fullPolicy!.replay = { question, capture, consumed: false };
            }
            app.control.askCitationCount = 1;
            const response = await app.post('/product-api/frontend/ask/questions', {
              schemaVersion: '1.0.0', clientRequestId: randomUUID(), idempotencyKey: randomUUID(), mode: 'SOURCE_EXPLORATION',
              question, sourceSelections: [pin],
            });
            expect(response.code).toBe(200);
            const run = response.body.submission.answerRun.answerRunId as string;
            const fetched = async () => (await (await network(app.httpBase() + '/product-api/frontend/ask/answer-runs/' + run,
              { headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken } })).json()).answerRun as AskAnswerRunSnapshot;
            await expect.poll(async () => (await fetched()).state, { timeout: 40_000 }).toBe('SUCCEEDED');
            const { context } = (await pool.query('SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1', [run])).rows[0];
            const answer = await fetched();
            const [rule] = context.packet?.rules ?? [];
            expect(rule).toMatchObject({ state: 'ACTIVE', outcome: expected,
              memory: { artifactId: revised.artifact.artifactId, revision: revised.artifact.revision },
              sourceObservation: { records: [expect.objectContaining({ recordId: row.caseId, evidenceId: pin.evidenceIds[0] })] },
            });
            const body = answer.statements.map((statement) => statement.text).join(' ');
            expect(body).toContain({ TRUE: '게이트 도착 지연에 해당합니다', FALSE: '게이트 도착 지연 기준 미만입니다',
              UNKNOWN: '게이트 도착 지연 판정을 보류합니다' }[expected]);
            const citations = answer.statements.flatMap((statement) => statement.citations);
            expect(citations).toContainEqual(expect.objectContaining({ sourceId: pin.sourceId,
              sourceVersionId: pin.sourceVersionId, evidenceId: pin.evidenceIds[0] }));
            const dispatch = (await pool.query<{ provider_response_id: string }>(
              'SELECT provider_response_id FROM frontend_ask.answer_run_attempts WHERE answer_run_id=$1', [run])).rows;
            expect(dispatch).toHaveLength(1);
            if (liveGate) expect(dispatch[0]!.provider_response_id).toEqual(expect.stringMatching(/^(?!fake-app-response$).+/u));
            if (archive) {
              expect(liveGate!.fullPolicy!.replay).toMatchObject({ consumed: true,
                capture: { responseId: dispatch[0]!.provider_response_id } });
            }
            liveAnswers.push({ outcome: expected, caseId: row.caseId, supportedOriginal: expected !== 'UNKNOWN', body,
              citations: citations.length, providerResponseId: dispatch[0]!.provider_response_id,
              scopedToCitedOriginal: rule.sourceObservation.records[0].evidenceId === pin.evidenceIds[0] });
          }
          if (liveGate) expect(liveGate.attempts.map(({ status }) => status)).toEqual(archive ? [] : [200, 200, 200]);
          await writeFile(stageThree + '.ask-checkpoint', JSON.stringify(liveAnswers, null, 2) + '\n', { flag: 'wx' });

          const usedAskIds = new Set(liveAnswers.map(({ caseId }) => caseId));
          const staleCase = calendarShift.find(({ caseId }) => !usedAskIds.has(sealedRows.get(caseId)!.source.caseId))!;
          const staleRow = sealedRows.get(staleCase.caseId)!.source;
          const staleText = document('inquiry', [staleRow]);
          const stalePin = await upload('gate-stale-candidate', staleText);
          app.control.onAsk = async () => {
            app.control.onAsk = async () => {};
            await upload('gate-stale-revision', staleText + '\n', stalePin.sourceId);
          };
          const staleReply = await app.post('/product-api/frontend/ask/questions', {
            schemaVersion: '1.0.0', clientRequestId: randomUUID(), idempotencyKey: randomUUID(), mode: 'SOURCE_EXPLORATION',
            question: 'Classify record ' + staleRow.caseId + ' for destination gate delay.',
            sourceSelections: [stalePin],
          });
          expect(staleReply.code).toBe(200);
          const staleId = staleReply.body.submission.answerRun.answerRunId as string;
          const staleAnswer = async () => (await (await network(app.httpBase() + '/product-api/frontend/ask/answer-runs/' + staleId,
            { headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken } })).json()).answerRun as AskAnswerRunSnapshot;
          await expect.poll(async () => (await staleAnswer()).state, { timeout: 40_000 }).toBe('FAILED');
          const staleResult = await staleAnswer();
          expect(staleResult.failure?.code).toBe('STALE_VERSION');
          expect(staleResult.statements).toEqual([]);
          await writeFile(stageThree, JSON.stringify({
            candidatePin: sealedProof, beforeAugust: true, finalObservationSha256: freeze.observations.sha256,
            examinerTargetSha256: freeze.examinerTargets.sha256, finalTargetOpens: archive ? 0 : 1,
            targetReadsByEvaluator: examiner.reads(), finalTargetUploaded: false,
            qualification: revised, calendarShift: { correct: 8, total: 8 }, activeAfterRestart: true,
            replayedReceipt: 'replayed' in replay && replay.replayed,
            live: !!liveGate && !archive, archivedProviderReplay: !!archive, liveAnswers, liveAttempts: liveGate?.attempts ?? [],
            stalePublication: { outcome: staleResult.state, code: staleResult.failure?.code, statements: staleResult.statements.length },
          }, null, 2) + '\n', { flag: 'wx' });
        }

      } finally {
        repairWorker?.close();
        fixture?.proposer.close();
        await app.stop();
      }
    },
    360_000,
  );


  async function steelDefectRepairReports() {
    const directory = 'tests/fixtures/surfer-steel-defect-repair';
    const sections = ['training', 'initialHoldout', 'counterexample', 'supplement', 'future', 'reissuedEdition'] as const;
    const { partitions } = JSON.parse(await readFile(directory + '/manifest.json', 'utf8')) as {
      partitions: Record<typeof sections[number], { rows: number[]; sha256: string }>;
    };
    const distinct = sections.filter((name) => name !== 'supplement' && name !== 'reissuedEdition')
      .flatMap((name) => partitions[name].rows);
    expect(distinct).toHaveLength(65);
    expect(new Set(distinct).size).toBe(65);
    const entries = await Promise.all(sections.map(async (name) => {
      const text = await readFile(directory + '/' + name + '.txt', 'utf8');
      expect(createHash('sha256').update(text).digest('hex')).toBe(partitions[name].sha256);
      return [name, text] as const;
    }));
    return Object.fromEntries(entries) as Record<typeof sections[number], string>;
  }

  async function elevatorMaintenanceReports() {
    const directory = 'tests/fixtures/surfer-elevator-maintenance';
    const manifest = await readFile(directory + '/manifest.json');
    expect(createHash('sha256').update(manifest).digest('hex'))
      .toBe('04c7677f8797021a82122ae0ae70262492579e7ea6cd53037cea5cfbc2962b2f');
    const { partitions } = JSON.parse(manifest.toString('utf8')) as {
      partitions: Record<string, { count: number; ids: string[]; sha256: string }>;
    };
    const independent = ['training', 'initial-holdout', 'counterexample', 'access-counterexample', 'future', 'query-1', 'query-2', 'query-3', 'query-4']
      .flatMap((section) => partitions[section]!.ids);
    expect(independent).toHaveLength(70);
    expect(new Set(independent).size).toBe(70);
    const read = async (name: string) => {
      const text = await readFile(directory + '/' + name + '.txt', 'utf8');
      expect(createHash('sha256').update(text).digest('hex')).toBe(partitions[name]!.sha256);
      return text;
    };
    const [training, initialHoldout, counterexample, accessCounterexample, supplement, future, reissuedEdition, ...questions] =
      await Promise.all(['training', 'initial-holdout', 'counterexample', 'access-counterexample', 'supplement', 'future', 'reissued',
        'query-1', 'query-2', 'query-3', 'query-4'].map(read));
    return {
      training: training!, initialHoldout: initialHoldout!, counterexample: counterexample!, supplement: supplement!,
      future: future!, reissuedEdition: reissuedEdition!, accessCounterexample: accessCounterexample!, questions,
    };
  }

  it.each(['legacy', 'rows', 'steel', 'elevator'] as const)('learns and repairs the same rule from uploaded measured reports (%s)', async (storage) => {
    const app = await setup(false);
    app.control.askCitationCount = 16;
    const steel = storage === 'steel';
    const elevator = storage === 'elevator' ? await elevatorMaintenanceReports() : null;
    const table = storage === 'rows' && process.env.SURFER_OPTICAL_TABLE_CASE === '1';
    const opticalReports = steel || elevator ? null : await dryBeanOpticalReports(table);
    const reports = elevator ?? opticalReports ?? await steelDefectRepairReports();
    const domain = elevator ? SURFER_ELEVATOR_MAINTENANCE_DOMAIN : steel ? SURFER_STEEL_DOMAIN : SURFER_DRY_BEAN_DOMAIN;
    const runtime = createSurferApplicationRuntime(pool);
    const postgres = new PostgresSurferSourceSession(pool);
    const infra = await boundedSourceFixture(pool, principalId, root, undefined, undefined, undefined, app.actual);
    const replacementWorker = new SurferReplacementLocalProposer(
      infra.ledger, new SurferWorkerThreads(replacementWorkerUrl()),
    );
    await app.start('default', true);
    const upload = async (name: string, text: string, requestedSourceId?: string) => {
      const csv = text.startsWith('sample_id,');
      const submitted = await app.submit({
        fileName: name + (csv ? '.csv' : '.txt'), mediaType: csv ? 'text/csv' : 'text/plain',
        bytes: new TextEncoder().encode(text), requestedClassification: 'public',
        ...(requestedSourceId ? { requestedSourceId } : {}),
      });
      const id = submitted.submission.submissionId;
      const indexed = async () => (await pool.query<{ sourceId: string; sourceVersionId: string; state: string }>(
        'SELECT i.produced_source_id AS "sourceId", p.source_version_id AS "sourceVersionId", p.state ' +
        'FROM source_product.intake_submission_items AS i JOIN source_product.source_stage3_progress AS p ' +
        'ON p.source_version_id=i.produced_source_version_id WHERE i.submission_id=$1', [id],
      )).rows[0];
      await expect.poll(async () => (await indexed())?.state, { timeout: 30_000 }).toBe('STAGE3_COMPLETED');
      const { sourceId, sourceVersionId } = (await indexed())!;
      const { material } = await postgres.withSnapshotV2(app.actual.request, (s) => s.readMaterialV2(sourceId));
      const root = material.evidence.find(({ evidenceId }) => evidenceId === material.rootEvidenceId)!;
      if (!csv) expect(root.quote.exact).toBe(text);
      return { id, sourceId, sourceVersionId, evidenceIds: [root.evidenceId], canonical: root.quote.exact, csv, material };
    };
    const observe = async (pin: Awaited<ReturnType<typeof upload>>, text: string, linesPerPart = 16) => {
      const separator = elevator && text === reports.supplement ? '\n\n' : '\n';
      const lines = text.split(separator);
      let start = 0;
      const inspection = (steel || elevator) && (text === reports.training || text === reports.initialHoldout || text === reports.future);
      const selections = inspection ? inspectionSourceSelections(pin.material) : pin.csv
        ? Array.from({ length: 16 }, (_, i) => {
            const size = unicodeLength(pin.canonical);
            return { sourceId: pin.sourceId, evidenceId: pin.evidenceIds[0]!,
              start: Math.floor(i * size / 16), end: Math.floor((i + 1) * size / 16), targetUnit: null };
          })
        : Array.from({ length: Math.ceil(lines.length / linesPerPart) }, (_, i) => {
        const literal = lines.slice(i * linesPerPart, (i + 1) * linesPerPart).join(separator);
        const end = start + unicodeLength(literal);
        const selection = { sourceId: pin.sourceId, evidenceId: pin.evidenceIds[0]!, start, end, targetUnit: null };
        start = end + separator.length;
        return selection;
      });
      const view = await runtime.sessions.withSession(app.actual.request, (session) =>
        session.source.observe(app.actual.request, { schemaVersion: '1.0.0', selections }));
      return { view, selections };
    };
    const ask = async (
      features: Record<string, { value: unknown }>,
      pins: Awaited<ReturnType<typeof upload>>[],
      expectStale = false,
      variant = 0,
    ) => {
      const sourceSelections = pins.map(({ sourceId, sourceVersionId, evidenceIds, canonical }) => ({
        sourceId, sourceVersionId, evidenceIds: elevator && canonical.startsWith('PVT work note ') ? [] : evidenceIds,
      }));
      const reply = await app.post('/product-api/frontend/ask/questions', {
        schemaVersion: '1.0.0', mode: 'SOURCE_EXPLORATION', clientRequestId: randomUUID(), idempotencyKey: randomUUID(),
        question: elevator ? [
          'Determine whether the Department needs to reinspect this elevator after the repair.',
          'Does the Department need to reinspect this elevator after the repair?',
          '이 승강기는 수리 후 건축국 재검사가 필요한가요?',
        ][variant]!
          : [steel ? 'Do the observed measurements identify a K_Scatch steel defect?' : 'Do the observed measurements identify a Cali bean?',
            ...Object.entries(features).map(([k, v]) => k + '=' + JSON.stringify(v.value)),
          ].join('\n'),
        sourceSelections,
      });
      expect(reply.code).toBe(200);
      const id = reply.body.submission.answerRun.answerRunId;
      const read = async () => (await (await network(app.httpBase() + '/product-api/frontend/ask/answer-runs/' + id, {
        headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken },
      })).json()).answerRun as AskAnswerRunSnapshot;
      await expect.poll(async () => (await read()).state, { timeout: 24_000 }).toBe(expectStale ? 'FAILED' : 'SUCCEEDED');
      const scope = (await pool.query('SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1', [id])).rows[0]?.context;
      const rule = scope?.packet?.rules?.find((r: { domain: string }) => r.domain === domain);
      const answer = await read();
      if (expectStale) expect(answer).toMatchObject({ state: 'FAILED', failure: { code: 'STALE_VERSION' }, statements: [] });
      const citations = answer.statements.flatMap(({ citations }) => citations);
      const answerText = answer.statements.map(({ text }) => text).join(' ');
      if (elevator && rule?.sourceObservation && !expectStale) {
        const phrase = rule.outcome === 'TRUE' ? '건축국 재검사 대상입니다'
          : rule.outcome === 'FALSE' ? '건축국 재검사 대상에 해당하지 않습니다' : '판단을 보류합니다';
        expect(answerText).toContain(phrase);
      }
      return { outcome: rule?.outcome ?? null, state: rule?.state ?? null,
        ...(elevator ? { answerText, observation: rule?.sourceObservation?.records ?? [], premises: rule?.premises ?? [], reasons: rule?.reasons ?? [] } : {}),
        citedSources: pins.filter((pin) => citations.some((c) => c.sourceId === pin.sourceId &&
          c.sourceVersionId === pin.sourceVersionId && pin.evidenceIds.includes(c.evidenceId))).length };
    };
    try {
      const training = await upload('sorting-report', reports.training);
      const locked = await upload('initial-independent-report', reports.initialHoldout);
      const trainingView = (await observe(training, reports.training)).view;
      const firstEvaluation = await observe(locked, reports.initialHoldout);
      const lockedView = firstEvaluation.view;
      const fromSource = elevator ? readSurferElevatorCases : steel ? readSurferSteelFaultRows : readSurferDryBeanCases;
      const initialCases = fromSource('measured-diagnostic', trainingView, 'development');
      const initialLocked = readSurferInspectionLocked('measured-diagnostic', lockedView);
      expect(initialCases).toHaveLength(32);
      expect(initialLocked).toHaveLength(16);
      const fields = steel || elevator ? [] : [...readSurferDryBeanReportFields(trainingView).values()];
      const textPoints = [...training.canonical];
      for (const row of fields) {
        for (const position of [row.area, row.minor, row.identification]) {
          expect(position).toBeDefined();
          expect(textPoints.slice(position!.start, position!.end).join('')).toBe(position!.quote);
        }
      }
      const malformedText = elevator ? reports.initialHoldout.replace('The recorded route was', 'The suggested route might be')
        : steel ? reports.initialHoldout.replace(/\t/u, ',') : table
        ? reports.initialHoldout.replace('area_px2', 'area_mm2')
        : reports.initialHoldout.replace(' px².', ' mm².');
      const malformed = await upload('invalid-unit-report', malformedText);
      const blocked = runtime.createInspectionActivation({
        context: infra.context, expectedActiveSnapshotId: null, runId: randomUUID(),
        resolveApprovedSources: async () => ({ developmentSourceIds: [training.sourceId], evaluationSourceIds: [malformed.sourceId] }),
        experiments: infra.experiments, ledger: infra.ledger,
        proposer: { propose: async () => { throw Error('Invalid measurements must not reach induction.'); } },
      });
      expect(await blocked.cycle(app.actual.request)).toEqual({ status: 'BLOCKED' });
      await app.stop();
      const runId = randomUUID();
      const file = path.resolve(root, 'optical-inspection-' + runId + '.json');
      await writeFile(file, JSON.stringify({
        schemaVersion: '1.0.0', principalId, projectId: app.actual.projectId,
        runId, expiresAtMs: Date.now() + 220_000, expectedActiveSnapshotId: null,
        developmentSourceIds: [training.sourceId], evaluationSourceIds: [locked.sourceId],
      }), { flag: 'wx' });
      await app.start('default', true, undefined, undefined, undefined, undefined, file);
      const wake = await network(app.httpBase() + '/product-api/frontend/sources/submissions/' + locked.id, {
        headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken },
      });
      expect(wake.status).toBe(200);
      const receipt = async () => (await pool.query<{ receipt: SurferExperimentReceipt }>(
        "SELECT receipt FROM frontend_ask.surfer_inspection_experiments WHERE project_id=$1 AND state='SUCCEEDED'",
        [app.actual.projectId],
      )).rows[0]?.receipt;
      await expect.poll(receipt, { timeout: 35_000 }).toMatchObject({ correct: 16, total: 16, unknown: 0 });
      const find = () => runtime.sessions.withReadSession(app.actual.request, (s) => s.findCommit('bounded-activation:' + runId + ':publish'));
      await expect.poll(find, { timeout: 25_000 }).not.toBeNull();
      const snapshot = await runtime.sessions.withReadSession(app.actual.request, (s) => s.read(null));
      if (snapshot.status !== 'CURRENT') throw Error('The initial optical rule is unavailable.');
      const active = snapshot.result.artifacts.find(({ kind }) => kind === 'RULE');
      if (!active) throw Error('The active snapshot does not contain the learned optical rule.');
      const initialArtifact = { artifactId: active.artifactId, revision: active.revision, digest: active.digest };
      const first = snapshot.result.snapshot.snapshotId;

      const challenge = await upload('recorded-counterexample', reports.counterexample);
      const counter = await observe(challenge, reports.counterexample);
      const readReview = elevator ? readSurferElevatorReview : steel ? readSurferSteelReview : readSurferDryBeanReview;
      const observation = readReview(counter.view, 'inspection-upload:' + runId);
      expect(observation.observedOutcome).toBe(false);
      const queries = elevator ? await Promise.all(elevator.questions.map((text, index) =>
        upload('maintenance-inquiry-' + index, text))) : [];
      const queryPin = queries.slice(0, 1);
      const before = await ask(observation.features, [training, ...queryPin]);
      expect(before, JSON.stringify(before)).toMatchObject({ state: 'ACTIVE', outcome: 'TRUE', citedSources: elevator ? 2 : 1 });
      if (elevator) expect(before).toMatchObject({
        observation: [{ recordId: 'PVT-2026-081', evidenceId: queries[0]!.evidenceIds[0] }],
        premises: [{ name: 'serviceStopped', value: true, unit: null }],
      });
      const reviewService = new SurferScopedRuleReviewService(runtime.sessions);
      const review = await reviewService.review(app.actual.request, {
        schemaVersion: '1.0.0', contract: 'surfer.rule-review.v1', operationId: 'review:' + randomUUID(),
        expectedArtifact: initialArtifact, expectedActiveSnapshotId: first, action: 'ASSESS',
        basis: counter.view.basis, selections: counter.selections,
      });
      expect(review).toMatchObject({ state: 'QUARANTINED', diagnosis: { classification: 'EMPIRICAL_PREDICTION_MISS' } });
      const suppressed = await ask(observation.features, [training, challenge, ...queryPin]);
      expect(suppressed).toMatchObject({ state: 'QUARANTINED', outcome: 'UNKNOWN', citedSources: elevator ? 3 : 2 });

      const accessChallenge = elevator ? await upload('documented-access-exception', elevator.accessCounterexample) : null;
      let finalReview = review;
      if (accessChallenge && elevator) {
        const access = await observe(accessChallenge, elevator.accessCounterexample);
        const reviewed = readSurferElevatorReview(access.view, 'inspection-upload:' + runId);
        expect(reviewed).toMatchObject({ observedOutcome: true, features: { serviceStopped: { value: false } } });
        finalReview = await reviewService.review(app.actual.request, {
          schemaVersion: '1.0.0', contract: 'surfer.rule-review.v1', operationId: 'review:' + randomUUID(),
          expectedArtifact: review.artifact, expectedActiveSnapshotId: review.snapshotId, action: 'ASSESS',
          basis: access.view.basis, selections: access.selections,
        });
        expect(finalReview).toMatchObject({ state: 'QUARANTINED', diagnosis: { classification: 'EMPIRICAL_PREDICTION_MISS' } });
      }
      const supplement = await upload('additional-observations', reports.supplement);
      const measurement = await observe(supplement, reports.supplement, elevator || steel ? 8 : 16);
      const correctedHoldout = await upload('corrected-independent-report', reports.future);
      const held = await observe(correctedHoldout, reports.future);
      const repairRun = randomUUID();
      const replacement = {
        schemaVersion: '1.0.0', contract: 'surfer.rule-replacement.v1', runId: repairRun,
        operationId: 'semantic:' + repairRun + ':replacement', expectedArtifact: finalReview.artifact,
        expectedActiveSnapshotId: finalReview.snapshotId, successorId: 'measured-repair:' + randomUUID(),
      };
      const datasetId = elevator ? 'nyc:pvt-reinspection:future' : steel ? 'uci198:steel-report:future' : 'uci602:optical-report:future';
      const featureVersion = elevator ? SURFER_ELEVATOR_NOTICE_FEATURE : steel ? SURFER_STEEL_LUMINOSITY : SURFER_DRY_BEAN_MINOR_AXIS;
      const prepared = await runtime.prepareRuleFeatures(app.actual.request, {
        contract: 'surfer.rule-feature-preparation.v1', replacement, datasetId, featureVersion,
        basis: measurement.view.basis, selections: measurement.selections,
      });
      const independent = elevator ? readSurferElevatorCases(datasetId, held.view, 'future')
        : steel ? readSurferSteelFuture(datasetId, held.view) : readSurferDryBeanCases(datasetId, held.view, 'future');
      const groups = new Set(prepared.development.cases.map(({ eventGroup }) => eventGroup));
      const previousHoldout = new Set(initialLocked.map(({ eventGroup }) => eventGroup));
      expect(independent.every(({ eventGroup }) => !groups.has(eventGroup) && !previousHoldout.has(eventGroup))).toBe(true);
      if (storage === 'rows' || steel || elevator) await cutoverStorage(app.actual.projectId);
      const workerOptions = { context: infra.context, execution: infra.ledger, experiments: infra.experiments };
      const worker = runtime.createRuleReplacementWorker({
        ...workerOptions, proposer: replacementWorker,
        futureSource: { datasetId, pin: {
          basis: held.view.basis, selections: held.selections, viewDigest: held.view.viewDigest,
        } },
      });
      const command = { ...replacement, featureSource: {
        featureVersion, basis: measurement.view.basis, selections: measurement.selections,
        preparationDigest: prepared.digest,
      } };
      const reusedEvaluation = runtime.createRuleReplacementWorker({
        ...workerOptions,
        proposer: { propose: async () => { throw Error('The previous evaluation was passed to the proposer.'); } },
        futureSource: { datasetId, pin: {
          basis: lockedView.basis, selections: firstEvaluation.selections, viewDigest: lockedView.viewDigest,
        } },
      });
      await expect(reusedEvaluation.run(app.actual.request, command)).rejects.toThrow(
        elevator ? 'Unsupported or incomplete PVT inspection narrative' : 'separate, complete Source',
      );
      const repaired = await worker.run(app.actual.request, command);
      if (steel && process.env.SHOTGUN_SURFER_STEEL_REPAIR_EVIDENCE)
        await writeFile(process.env.SHOTGUN_SURFER_STEEL_REPAIR_EVIDENCE, JSON.stringify({
          initial: await receipt(), before, observation, review, suppressed, repaired,
        }, null, 2) + '\n');
      const regressionSize = elevator ? 34 : 33;
      expect(repaired).toMatchObject({ status: 'PUBLISHED', regression: { correct: regressionSize, total: regressionSize },
        receipt: { correct: 16, total: 16, unknown: 0, datasetDigest: surferDigest(independent) } });
      if (repaired.status !== 'PUBLISHED') throw Error('The optical replacement was withheld.');
      await expect(worker.run(app.actual.request, command)).resolves.toMatchObject({
        status: 'PUBLISHED', replayed: true, artifact: repaired.artifact,
      });
      await app.stop();
      await app.start('default', true);
      const askPins = [training, challenge, supplement, ...(accessChallenge ? [accessChallenge] : [])];
      const original = prepared.development.cases.find(({ eventGroup }) => eventGroup === observation.eventGroup)!;
      const after = await ask(original.features, [...askPins, ...queryPin]);
      expect(after).toMatchObject({ state: 'ACTIVE', outcome: 'FALSE', citedSources: elevator ? 5 : 3 });
      const next = await ask(independent.find(({ observedOutcome }) => observedOutcome)!.features,
        [...askPins, ...queries.slice(1, 2)], false, 1);
      expect(next).toMatchObject({ state: 'ACTIVE', outcome: 'TRUE', citedSources: elevator ? 5 : 3 });
      const noOrder = elevator ? await ask({}, [...askPins, queries[2]!], false, 2) : null;
      if (elevator) {
        expect(after).toMatchObject({ observation: [{ recordId: 'PVT-2026-081' }],
          premises: expect.arrayContaining([{ name: 'serviceStopped', value: true, unit: null },
            { name: 'departmentOrder', value: 0, unit: null }]) });
        expect(next).toMatchObject({ observation: [{ recordId: 'PVT-2026-082' }] });
        expect(noOrder).toMatchObject({ state: 'ACTIVE', outcome: 'FALSE', citedSources: 5,
          observation: [{ recordId: 'PVT-2026-083' }] });
      }
      const deniedAccess = elevator ? await ask({}, [...askPins, queries[3]!], false, 1) : null;
      if (elevator) {
        expect(deniedAccess).toMatchObject({ state: 'ACTIVE', outcome: 'TRUE', citedSources: 5,
          observation: [{ recordId: 'PVT-2026-084' }],
          premises: expect.arrayContaining([{ name: 'accessDenied', value: 1, unit: null }]) });
      }
      let incompleteNote = null;
      if (elevator) {
        const withoutDecisionFacts = await upload('maintenance-inquiry-incomplete',
          elevator.questions[0]!.split('\n').slice(0, 2).join('\n'));
        incompleteNote = await ask({}, [...askPins, withoutDecisionFacts], false, 2);
        expect(incompleteNote).toMatchObject({ state: 'ACTIVE', outcome: 'UNKNOWN', citedSources: 5,
          reasons: expect.arrayContaining(['MISSING_SOURCE_PREMISE:accessDenied', 'MISSING_SOURCE_PREMISE:departmentOrder']) });
      }
      app.control.onAsk = async () => {
        app.control.onAsk = async () => {};
        const next = await upload('assessment-changed-during-answer',
          reports.reissuedEdition + (steel || elevator ? '' : table ? '\n' : '\nRevised assessment edition.'), correctedHoldout.sourceId);
        expect(next.sourceVersionId).not.toBe(correctedHoldout.sourceVersionId);
      };
      const pending = await ask(original.features, [...askPins, ...queryPin], true);
      expect(pending).toMatchObject({ state: 'ACTIVE', outcome: 'FALSE', citedSources: 0 });
      const revised = await ask(original.features, [...askPins, ...queryPin]);
      expect(revised).toMatchObject({ state: null, outcome: null, citedSources: elevator ? 5 : 3 });
      await expect(worker.run(app.actual.request, command)).rejects.toMatchObject({ code: 'STALE_VERSION' });
      await app.stop();
      const approvals = new Set<string>();
      let paused = false;
      let interrupt = false;
      let completionWrites = 0;
      let publicationBarrier: Promise<void> | undefined;
      let releasePublication: (() => void) | undefined;
      let finishedObsoleteEvaluation = false;
      const completed: SurferExperimentReceipt[] = [];
      const startAutomatic = () => app.start('default', true,
        undefined, undefined, undefined, undefined, undefined, undefined, {
          projectId: app.actual.projectId,
          resolveActor: async () => paused ? null : app.actual.request,
          intervalMs: 1000,
          approve: async (edition) => approvals.has(edition.sourceVersionId),
          experiments: {
            claim: infra.experiments.claim.bind(infra.experiments),
            async complete(request, receipt) {
              await infra.experiments.complete(request, receipt);
              completionWrites++;
            },
            fail: infra.experiments.fail.bind(infra.experiments),
            async readCompleted(id) {
              const receipt = await infra.experiments.readCompleted(id);
              if (receipt) completed.push(receipt);
              if (interrupt) {
                interrupt = false;
                paused = true;
                throw Error('Application interrupted after automatic evaluation committed.');
              }
              if (publicationBarrier) {
                const barrier = publicationBarrier;
                publicationBarrier = undefined;
                finishedObsoleteEvaluation = true;
                await barrier;
              }
              return receipt;
            },
          },
        });
      await startAutomatic();
      const reopened = await ask(original.features, [...askPins, ...queryPin]);
      expect(reopened).toEqual(revised);
      if (steel || elevator) {
        const evidencePath = elevator ? process.env.SHOTGUN_SURFER_ELEVATOR_REPAIR_EVIDENCE
          : process.env.SHOTGUN_SURFER_STEEL_REPAIR_EVIDENCE;
        if (evidencePath)
          await writeFile(evidencePath, JSON.stringify({
            initial: await receipt(), before, observation, review, suppressed, repaired,
            afterRestart: after, secondOutcome: next, noOrder, deniedAccess, incompleteNote, finalReview, pending, revised, reopened,
            heldoutDigest: surferDigest(independent), overlap: 0, liveModelCalls: 0,
          }, null, 2) + '\n');
        return;
      }
      const prepareEdition = async (name: string, text: string) => {
        const edition = await upload(name, text, correctedHoldout.sourceId);
        expect(edition.sourceId).toBe(correctedHoldout.sourceId);
        expect(edition.sourceVersionId).not.toBe(correctedHoldout.sourceVersionId);
        const head = await postgres.withSnapshotV2(app.actual.request, (s) =>
          Promise.resolve(s.snapshot.heads.find(({ sourceId }) => sourceId === edition.sourceId)!));
        const workId = 'replacement-work:' + surferDigest({
          rule: repaired.artifact, sourceId: edition.sourceId,
          sourceVersionId: edition.sourceVersionId, fingerprint: head.fingerprint,
        }).slice(7);
        return { workId, sourceVersionId: edition.sourceVersionId };
      };
      const loadCommit = (id: string) => runtime.sessions.withReadSession(app.actual.request, (s) => s.findCommit(id));
      const waitFor = (id: string) => expect.poll(() => loadCommit(id), { timeout: 12_000 }).not.toBeNull();
      if (!opticalReports) throw Error('Optical assessment editions are unavailable.');
      const reused = await prepareEdition('reissued-same-cases', reports.reissuedEdition);
      await waitFor(reused.workId);
      expect(completionWrites).toBe(0);
      expect(await loadCommit(reused.workId + ':reject')).toBeNull();
      approvals.add(reused.sourceVersionId);
      await waitFor(reused.workId + ':reject');
      expect(completionWrites).toBe(0);
      const failedEdition = await prepareEdition('negative-assessment-control', opticalReports.rejectedEdition);
      approvals.add(failedEdition.sourceVersionId);
      await waitFor(failedEdition.workId + ':reject');
      expect(completed[0]).toMatchObject({ status: 'REFUTED', correct: 15, total: 16 });
      const afterFailed = await ask(original.features, askPins);
      expect(afterFailed).toEqual(revised);
      const obsoleteEdition = await prepareEdition('assessment-to-be-superseded', opticalReports.supersededEdition);
      publicationBarrier = new Promise<void>((resolve) => { releasePublication = resolve; });
      approvals.add(obsoleteEdition.sourceVersionId);
      let nextEdition;
      try {
        await expect.poll(() => finishedObsoleteEvaluation, { timeout: 12_000 }).toBe(true);
        expect(completed[1]).toMatchObject({ correct: 16, total: 16 });
        nextEdition = await prepareEdition('revised-fresh-assessment', opticalReports.revisedEdition);
      } finally {
        releasePublication?.();
      }
      expect(await ask(original.features, askPins)).toEqual(revised);
      interrupt = true;
      approvals.add(nextEdition.sourceVersionId);
      await expect.poll(() => paused, { timeout: 12_000 }).toBe(true);
      expect(completed[2]).toMatchObject({ correct: 16, total: 16 });
      expect(await ask(original.features, askPins)).toEqual(revised);
      await app.stop();
      paused = false;
      await startAutomatic();
      const activeEntries = () => runtime.sessions.withReadSession(app.actual.request, async (s) => {
        const current = await s.read(null);
        return current.status === 'CURRENT' ? current.result.snapshot.entries : [];
      });
      await expect.poll(activeEntries, { timeout: 12_000 }).toEqual(expect.arrayContaining([
        expect.objectContaining({ artifactId: repaired.artifact.artifactId, revision: 2 }),
      ]));
      expect(completionWrites).toBe(3);
      expect(completed[3]).toEqual(completed[2]);
      expect(completed[3]!.experimentId).not.toBe(repaired.receipt.experimentId);
      const activeAgain = await ask(original.features, askPins);
      expect(activeAgain).toEqual(after);
      const output = process.env.SURFER_OPTICAL_REPORT_LIFECYCLE;
      if (output) await writeFile(output.replace(/\.json$/u, '-' + storage + '.json'), JSON.stringify({
        storage, inputFormat: table ? 'CSV_AND_NARRATIVE' : 'NARRATIVE',
        uploadedReports: 11, mixedRoleOrder: true, invalidUnitBlocked: true,
        verifiedFieldPositions: fields.length * 3,
        initial: { correct: 16, total: 16 }, realCounterexample: observation.eventId,
        before, suppressed, after, next, regression: repaired.regression,
        independent: { correct: repaired.receipt.correct, total: repaired.receipt.total, unknown: repaired.receipt.unknown },
        evaluationRevision: { blockedPublication: 'STALE_VERSION', revised, reopened, rejectedReplay: true, reusedEvaluationBlocked: true },
        requalification: {
          automatic: true, waitingForApproval: true, reusedCohortBlocked: true,
          obsoletePublicationBlocked: true,
          rejection: completed[0]!.correct, passing: completed[3]!.correct, total: completed[3]!.total,
          resumedFromCompletedEvaluation: true, activeAgain, completionWrites,
        },
        restarted: true, actualModels: 0,
      }, null, 2) + '\n', { flag: 'wx' });
    } finally {
      infra.proposer.close();
      replacementWorker.close();
      await app.stop();
    }
  }, 180_000);

  it('replaces a learned dry bean rule after a real measured counterexample', async () => {
    const app = await setup();
    app.control.askCitationCount = 16;
    await app.start('native', true);
    const runtime = createSurferApplicationRuntime(pool);
    const ask = async (
      features: Record<string, { value: number | string }>,
      sourceSelections: AskSourceSelectionView[],
    ) => {
      const reply = await app.post('/product-api/frontend/ask/questions', {
        schemaVersion: '1.0.0', clientRequestId: randomUUID(), idempotencyKey: randomUUID(),
        mode: 'SOURCE_EXPLORATION',
        question: ['Do the observed measurements identify a Cali bean?',
          ...Object.entries(features).map(([key, value]) => key + '=' + JSON.stringify(value.value)),
        ].join('\n'),
        sourceSelections,
      });
      expect(reply.code).toBe(200);
      const id = reply.body.submission.answerRun.answerRunId;
      const read = async () => (await (await network(app.httpBase() + '/product-api/frontend/ask/answer-runs/' + id, {
        headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken },
      })).json()).answerRun as AskAnswerRunSnapshot;
      await expect.poll(async () => (await read()).state, { timeout: 23000 }).toBe('SUCCEEDED');
      const answer = await read();
      const memory = (await pool.query(
        'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1', [id],
      )).rows[0]?.context;
      const rule = memory?.packet?.rules?.find(({ domain }: { domain: string }) =>
        domain === 'food.sorting.uci602.cali');
      const citations = answer.statements.flatMap(({ citations }) => citations);
      const citedSelectedSources = sourceSelections.filter(({ sourceId, sourceVersionId, evidenceIds }) =>
        citations.some((citation) => citation.sourceId === sourceId &&
          citation.sourceVersionId === sourceVersionId && evidenceIds.includes(citation.evidenceId)),
      ).length;
      return { outcome: rule?.outcome, state: rule?.state, citations: citations.length, citedSelectedSources };
    };
    const sources = new PostgresSurferSourceSession(pool);
    const pin = async (sourceId: string) => sources.withSnapshotV2(app.actual.request, async (s) => {
      const { material } = await s.readMaterialV2(sourceId);
      return { sourceId, sourceVersionId: material.sourceVersionId, evidenceIds: [material.rootEvidenceId] };
    });
    let basePin: AskSourceSelectionView | undefined;
    let before: Awaited<ReturnType<typeof ask>> | undefined;
    const fixture = await replacementFixture(pool, principalId, path.join(root, 'dry-beans-' + randomUUID()),
      undefined, undefined, false, {
        actual: app.actual,
        corpusFactory: measuredDryBeanCorpus,
        future: () => ({
          async describe() { throw Error('A corrected feature source is required.'); },
          async read() { throw Error('A corrected feature source is required.'); },
        }),
        async beforeReview(f) {
          const source = await pin(f.stored.sourceId);
          basePin = source;
          const [counterexample] = f.corpus.counterexamples.read(f.context);
          expect(counterexample?.observedOutcome).toBe(false);
          before = await ask(counterexample!.features as Record<string, { value: number | string }>, [source]);
          expect(before).toMatchObject({ outcome: 'TRUE', state: 'ACTIVE' });
          expect(before.citations).toBeGreaterThan(0);
        },
      });
    try {
      if (fixture.trial.status !== 'LOCKED_EVALUATED') throw Error('The first model did not reach evaluation.');
      const initial = fixture.trial.evaluation.receipt;
      expect(initial).toMatchObject({ correct: 16, total: 16, unknown: 0 });
      const corpus = measuredDryBeanCorpus('', fixture.development.cases[0]!.scope);
      const [counterexample] = corpus.counterexamples.read();
      const caseFeatures = counterexample!.features as Record<string, { value: number | string }>;
      const reviewed = await Promise.all(fixture.reviewedSources.map((item) => pin(item.sourceId)));
      const suppressed = await ask(caseFeatures, [basePin!, ...reviewed]);
      expect(suppressed).toMatchObject({ outcome: 'UNKNOWN', state: 'QUARANTINED' });
      const rows = corpus.supplementalMeasurements();
      const featureVersion = 'uci602.measurement.minor-axis.v1';
      const pages = Array.from({ length: Math.ceil(rows.length / 5) }, (_, i) => JSON.stringify({
        contract: 'surfer.rule-measurement-page.v1', datasetId: corpus.manifest.datasetId,
        domain: corpus.manifest.domain, featureVersion, measurements: rows.slice(i * 5, i * 5 + 5),
      }));
      const stored = await app.actual.source(pages.join('\n'));
      const measurement = await pin(stored.sourceId);
      let start = 0;
      const selections = pages.map((page) => {
        const end = start + unicodeLength(page);
        const selection = { sourceId: stored.sourceId, evidenceId: measurement.evidenceIds[0]!, start, end, targetUnit: null };
        start = end + 1;
        return selection;
      });
      const { basis } = await fixture.source.observe(app.actual.request, { schemaVersion: '1.0.0', selections });
      const replacement = fixture.replacementCommand;
      const futureId = 'uci602:cali:minor-axis-independent';
      const prepared = await runtime.prepareRuleFeatures(app.actual.request, {
        contract: 'surfer.rule-feature-preparation.v1', replacement, datasetId: futureId,
        featureVersion, basis, selections,
      });
      const future = corpus.future();
      const seen = new Set(prepared.development.cases.map(({ eventGroup }) => eventGroup));
      expect(future).toHaveLength(16);
      expect(future.every(({ eventGroup }) => !seen.has(eventGroup))).toBe(true);
      const dataset = {
        async describe() {
          return {
            datasetId: futureId, revision: 1, domain: corpus.manifest.domain, scope: corpus.manifest.scope,
            developmentCaseIds: prepared.development.cases.map((r) => r.caseId),
            developmentEventGroups: [...seen],
            partitions: { locked: { count: 0, digest: surferDigest([]) },
              future: { count: future.length, digest: surferDigest(future) } },
          };
        },
        async read(_context: unknown, partition: string) {
          expect(partition).toBe('future');
          return corpus.split(future);
        },
      };
      const corrected = await runtime.createRuleReplacementWorker({ ...fixture.replacementOptions, dataset })
        .run(app.actual.request, { ...replacement, featureSource: {
          featureVersion, basis, selections, preparationDigest: prepared.digest,
        } });
      expect(corrected).toMatchObject({ status: 'PUBLISHED', regression: { total: 33, correct: 33 },
        receipt: { total: 16, correct: 16, unknown: 0 }, modelCalls: 0 });
      if (corrected.status !== 'PUBLISHED') throw Error('Real measured replacement was withheld.');
      await app.stop();
      await app.start('native', true);
      const askPins = [basePin!, ...reviewed, measurement];
      const exact = rows.find(({ eventGroup }) => eventGroup === counterexample!.eventGroup)!;
      const replaced = await ask({ ...caseFeatures, ...exact.features }, askPins);
      expect(replaced).toMatchObject({ outcome: 'FALSE', state: 'ACTIVE', citedSelectedSources: askPins.length });
      const newCases = [];
      for (const expected of [true, false]) {
        const example = future.find(({ observedOutcome }) => observedOutcome === expected)!;
        const answered = await ask(example.features as Record<string, { value: number | string }>, askPins);
        expect(answered).toMatchObject({ outcome: expected ? 'TRUE' : 'FALSE', state: 'ACTIVE' });
        expect(answered.citedSelectedSources).toBe(askPins.length);
        newCases.push({ caseId: example.caseId, ...answered });
      }
      const evidencePath = process.env.SURFER_DRY_BEAN_LIFECYCLE_REPORT;
      if (evidencePath) await writeFile(evidencePath, JSON.stringify({
        initial, counterexample: { caseId: counterexample!.caseId, before, suppressed, replaced },
        regression: corrected.regression, independent: corrected.receipt,
        newCases, restarted: true, actualModelCalls: 0,
      }, null, 2) + '\n', { flag: 'wx' });
    } finally {
      fixture.proposer.close();
      await app.stop();
    }
  }, 160_000);

  it('checks an official TTC fare change as a counterexample through ordinary Ask after restart', async () => {
    const app = await setup();
    app.control.askCitationCount = 32;
    const sessions = new PostgresSurferSourceSession(pool);
    const sourcePins = new Map<
      string,
      { sourceId: string; sourceVersionId: string; evidenceIds: string[] }
    >();
    const excerpts = {} as Record<keyof typeof ttcDocuments, string>;
    const witnesses = {} as Parameters<typeof ttcPolicyCorpus>[1];
    for (const key of Object.keys(ttcDocuments) as (keyof typeof ttcDocuments)[]) {
      const stored = await app.actual.source(ttcDocuments[key].text);
      const material = await sessions.withSnapshotV2(
        app.actual.request,
        async (snapshot) => (await snapshot.readMaterialV2(stored.sourceId)).material,
      );
      const evidence = material.evidence.find(
        (item) => item.evidenceId === material.rootEvidenceId,
      )!;
      expect(evidence.quote.exact).toBe(ttcDocuments[key].text);
      excerpts[key] = evidence.quote.exact;
      sourcePins.set(key, {
        sourceId: stored.sourceId,
        sourceVersionId: stored.sourceVersionId,
        evidenceIds: [evidence.evidenceId],
      });
      witnesses[key] = {
        sourceId: stored.sourceId,
        sourceVersionId: stored.sourceVersionId,
        evidenceId: evidence.evidenceId,
        materialDigest: material.sourceContentHash,
      };
    }
    const policy = readTtcPolicy(excerpts);
    expect(policy).toEqual({ activeDay: Date.UTC(2024, 1, 26) / 86400000, minutes: 120 });
    const learned = await empiricalMissFixture(
      pool,
      principalId,
      path.join(root, 'ttc-policy-' + randomUUID()),
      'ttc-policy-real-clause-v1',
      'ttc-policy-commissioning-v1',
      app.actual,
      ttcPolicyCorpus(policy, witnesses),
    );
    const answers: { case: string; outcome: string; state: string; officialEvidence: number }[] =
      [];
    try {
      const ask = async (
        label: string,
        effectiveTravelDay: number,
        transferMinutes: number,
        expected: 'TRUE' | 'UNKNOWN' | 'FALSE',
      ) => {
        const state = await learned.state();
        const sources = new Map(
          [...sourcePins.values()].map((item) => [item.sourceId, structuredClone(item)]),
        );
        for (const anchor of state.views.flatMap((view) => view.anchors)) {
          const { sourceId, sourceVersionId, evidenceId } = anchor.source;
          const entry = sources.get(sourceId) ?? { sourceId, sourceVersionId, evidenceIds: [] };
          if (!entry.evidenceIds.includes(evidenceId)) entry.evidenceIds.push(evidenceId);
          sources.set(sourceId, entry);
        }
        const date = new Date(effectiveTravelDay * 86400000).toISOString().slice(0, 10);
        const question = `TTC에서 YRT로 성인이 같은 PRESTO 카드를 사용했습니다. ${date}의 환승이 무료인가요?\neffectiveTravelDay=${effectiveTravelDay}\ntransferMinutes=${transferMinutes}`;
        const sent = await app.post('/product-api/frontend/ask/questions', {
          schemaVersion: '1.0.0',
          clientRequestId: randomUUID(),
          idempotencyKey: randomUUID(),
          question,
          mode: 'SOURCE_EXPLORATION',
          sourceSelections: [...sources.values()],
        });
        expect(sent.code, JSON.stringify(sent.body)).toBe(200);
        const runId = sent.body.submission.answerRun.answerRunId;
        await expect
          .poll(
            async () =>
              (
                await pool.query(
                  'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                  [runId],
                )
              ).rows[0]?.state,
            { timeout: 25000 },
          )
          .toBe('SUCCEEDED');
        const packet = (
          await pool.query(
            'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1',
            [runId],
          )
        ).rows[0].context.packet;
        expect(
          packet.rules.map(
            ({
              outcome,
              memory,
              reasons,
            }: {
              outcome: string;
              memory: unknown;
              reasons: string[];
            }) => ({ outcome, memory, reasons }),
          ),
        ).toEqual([
          expect.objectContaining({ outcome: expected, memory: learned.current().artifact }),
        ]);
        const prompt = app.control.askPrompts.at(-1)!;
        expect(prompt.interpretationMemory?.learnedRules).toEqual([
          expect.objectContaining({ outcome: expected, state: state.state }),
        ]);
        for (const text of Object.values(excerpts))
          expect(prompt.context).toEqual(
            expect.arrayContaining([expect.objectContaining({ exactQuote: text })]),
          );
        const cited = await pool.query<{ evidence_id: string }>(
          'SELECT c.evidence_id::text FROM frontend_ask.citations c JOIN frontend_ask.statements s ON s.statement_id=c.statement_id WHERE s.answer_run_id=$1',
          [runId],
        );
        const officialEvidence = [...sourcePins.values()].filter((source) =>
          cited.rows.some((row) => row.evidence_id === source.evidenceIds[0]),
        ).length;
        expect(officialEvidence).toBe(sourcePins.size);
        answers.push({
          case: label,
          outcome: expected,
          state: state.state,
          officialEvidence,
        });
      };

      await app.start('native', true);
      const before = policy.activeDay - 1;
      const near = policy.minutes - 1;
      await ask('before-initial', before, near, 'TRUE');
      expect(learned.challenge.observedOutcome).toBe(false);
      expect((await learned.reviewChallenge()).result.state).toBe('QUARANTINED');
      await ask('before-quarantined', before, near, 'UNKNOWN');
      const correction = await learned.prepareCorrection('ttc-policy-independent-verification-v1');
      const revised = await correction.run();
      expect(revised).toMatchObject({
        status: 'PUBLISHED',
        generation: 2,
        regression: { total: 41, correct: 41, unknown: 0 },
        receipt: { correct: 16, total: 16, unknown: 0 },
      });
      await app.stop();
      await app.start('native', true);
      await ask('before-corrected', before, near, 'FALSE');
      const newCases = [
        { label: 'after-eligible', time: policy.minutes - 3, outcome: 'TRUE' },
        { label: 'after-expired', time: policy.minutes + 3, outcome: 'FALSE' },
      ] as const;
      for (const item of newCases) {
        const day = policy.activeDay + 4;
        expect(
          correction.development.cases.some(
            ({ features }) =>
              features.effectiveTravelDay?.value === day &&
              features.transferMinutes?.value === item.time,
          ),
        ).toBe(false);
        await ask(item.label, day, item.time, item.outcome);
      }
      expect(app.control.ask).toBe(5);
      expect(app.control.surfer).toBe(0);
      const evidencePath = '.data/surfer-u3-ordinary-ask/ttc-policy-lifecycle.json';
      await mkdir(path.dirname(evidencePath), { recursive: true });
      await writeFile(
        evidencePath,
        JSON.stringify(
          {
            sources: Object.fromEntries(
              Object.entries(ttcDocuments).map(([key, doc]) => [
                key,
                {
                  url: doc.url,
                  extractDigest: hashEnvironmentalSource(doc.text),
                },
              ]),
            ),
            effectiveDate: '2024-02-26',
            windowMinutes: policy.minutes,
            authoredCasesFromPublicPolicy: true,
            oracle: 'BOUNDED_TTC_EXCERPT_PARSER',
            answers,
            correction: { regression: 41, locked: 16 },
            restarted: true,
            providerStubCalls: app.control.ask,
            actualModelCalls: 0,
          },
          null,
          2,
        ) + '\n',
      );
    } finally {
      learned.close();
    }
  }, 180_000);

  it('persists section branches and scope for ordinary Ask and stops using obsolete Source candidates', async () => {
    const app = await setup();
    const policies = new PostgresSurferSourceSession(pool);
    const preamble = 'When a forwarding instruction is active, use these conditions:';
    const text = [
      '11.0 Hold policy',
      '11.1 Routine instructions',
      ...Array.from(
        { length: 12 },
        (_, i) => `If check ${i + 1} is complete, the clerk may proceed.`,
      ),
      '11.5 Address change',
      preamble,
      'If the requester lives at the new address, the clerk may open a hold at that address.',
      'If the requester lives at the former address, the clerk must cancel forwarding first.',
      'If the requester has left the former address, the clerk cannot open a hold there.',
      '11.6 Forwarding during a hold',
      'When forwarding starts during a hold, the clerk must send the mail to the new address.',
    ].join('\n');
    const initial = await app.actual.source(text, { sensitivity: 'public' });
    const select = async (stored: typeof initial) => {
      const material = await policies.withSnapshotV2(
        app.actual.request,
        async (session) => (await session.readMaterialV2(stored.sourceId)).material,
      );
      return {
        sourceId: stored.sourceId,
        sourceVersionId: stored.sourceVersionId,
        evidenceIds: [material.rootEvidenceId],
      };
    };
    const ask = async (question: string, selection: AskSourceSelectionView, expected: string) => {
      const result = await app.post('/product-api/frontend/ask/questions', {
        schemaVersion: '1.0.0',
        clientRequestId: randomUUID(),
        idempotencyKey: randomUUID(),
        question,
        mode: 'SOURCE_EXPLORATION',
        sourceSelections: [selection],
      });
      expect(result.code).toBe(200);
      const runId = result.body.submission.answerRun.answerRunId;
      await expect
        .poll(
          async () =>
            (
              await pool.query(
                'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                [runId],
              )
            ).rows[0]?.state,
          { timeout: 25_000 },
        )
        .toMatch(/^(SUCCEEDED|FAILED)$/u);
      const response = await network(
        app.httpBase() + '/product-api/frontend/ask/answer-runs/' + runId,
        {
          headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken },
        },
      );
      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.answerRun.state).toBe(expected);
      return data.answerRun as AskAnswerRunSnapshot;
    };
    const storedPolicies = async () =>
      (
        await pool.query(
          'SELECT payload,digest,xmin::text AS insertion_transaction FROM frontend_ask.surfer_section_policy_candidates WHERE project_id=$1',
          [app.actual.projectId],
        )
      ).rows;
    const pinnedSource = await select(initial);
    await app.start('default', true);
    app.control.askAnswer = '새 주소에 실제 거주하므로 우편물 보관을 신청할 수 있습니다.';
    const first = await ask(
      '이전 지시 활성 상태에서 지금 사는 새 주소는 신청할 수 있나요?',
      pinnedSource,
      'SUCCEEDED',
    );
    expect(first.statements.flatMap(({ citations }) => citations)).toEqual([
      expect.objectContaining({ sourceVersionId: initial.sourceVersionId }),
    ]);
    const saved = await storedPolicies();
    expect(saved).toHaveLength(1);
    expect(saved[0].payload.candidates).toHaveLength(12);
    const firstPrompt = app.control.askPrompts.at(-1)?.sectionPolicyCandidates;
    expect(firstPrompt?.filter(({ section }) => section === '11.5 Address change')).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          allScopeConditions: [preamble],
          clause: expect.stringContaining('cancel forwarding first'),
        }),
        expect.objectContaining({
          allScopeConditions: [preamble],
          clause: expect.stringContaining('cannot open a hold'),
        }),
      ]),
    );
    expect(firstPrompt?.at(-1)).toMatchObject({
      section: '11.6 Forwarding during a hold',
      allScopeConditions: [],
    });
    await app.stop();
    await app.start('default', true);
    app.control.askAnswer = '아직 이전 주소에 거주하므로 먼저 이전 지시를 취소해야 합니다.';
    const second = await ask(
      '이전 주소에 아직 살고 있습니다. 이전 지시가 활성인데 지금 신청할 수 있나요?',
      pinnedSource,
      'SUCCEEDED',
    );
    expect(second.statements[0]?.text).toContain('먼저 이전 지시를 취소');
    expect(app.control.askPrompts.at(-1)?.sectionPolicyCandidates).toEqual(firstPrompt);
    expect(await storedPolicies()).toEqual(saved);
    let revised: typeof initial | undefined;
    app.control.onAsk = async () => {
      revised = await app.actual.source(
        '이전 보관 절을 폐지합니다. 최신 안내는 담당 창구에서 확인하세요.',
        {
          sourceId: initial.sourceId,
          sensitivity: 'public',
        },
      );
    };
    await ask('주소 이전 전에 우편 보관을 신청하려면 어떻게 하나요?', pinnedSource, 'FAILED');
    app.control.onAsk = async () => {};
    expect(revised?.sourceVersionId).not.toBe(initial.sourceVersionId);
    expect(revised).toBeDefined();
    app.control.askAnswer = '개정된 안내에 따라 담당 창구에 확인해야 합니다.';
    const fourth = await ask('지금 신청할 수 있나요?', await select(revised!), 'SUCCEEDED');
    expect(fourth.statements.flatMap(({ citations }) => citations)).toEqual([
      expect.objectContaining({ sourceVersionId: revised!.sourceVersionId }),
    ]);
    expect(app.control.askPrompts.at(-1)?.sectionPolicyCandidates).toBeUndefined();
    expect(await storedPolicies()).toEqual(saved);
    expect(app.control.ask).toBe(4);
  }, 90_000);

  it.skipIf(!dotBaggageEvidencePath)(
    'answers frozen new DOT baggage conditions through the section candidate path',
    async () => {
      const folder = '.data/surfer-u3-ordinary-ask/dot-policy-v1';
      const hash = (value: string) => createHash('sha256').update(value).digest('hex');
      const protocolText = await readFile(
        'docs/implementation/surfer-2026-10-27/execution/u3-dot-baggage-protocol.json',
        'utf8',
      );
      const protocol = JSON.parse(protocolText) as {
        schema: string;
        sourceManifestSha256: string;
        documents: string[];
        maximumProviderDispatches: number;
        maximumOutputTokens: number;
        maximumRequestBytes: number;
        questions: string[];
      };
      const manifestText = await readFile(folder + '/sources.json', 'utf8');
      expect(protocol.schema).toBe('surfer.u3.dot-baggage-policy.v1');
      expect(hash(manifestText)).toBe(protocol.sourceManifestSha256);
      expect(protocol.documents).toEqual(['definitions', 'baggage']);
      expect(protocol.maximumProviderDispatches).toBe(5);
      expect(new Set(protocol.questions).size).toBe(protocol.maximumProviderDispatches);
      expect(protocol.maximumOutputTokens).toBe(1300);
      expect(protocol.maximumRequestBytes).toBe(49152);
      let questions = protocol.questions;
      let protocolSha256 = hash(protocolText);
      if (dotBoundaryFollowup) {
        const boundaryText = await readFile(
          'docs/implementation/surfer-2026-10-27/execution/u3-dot-boundary-protocol.json',
          'utf8',
        );
        const boundary = JSON.parse(boundaryText) as {
          schema: string;
          parentProtocolSha256: string;
          questions: string[];
          maximumProviderDispatches: number;
        };
        expect(boundary.schema).toBe('surfer.u3.dot-baggage-boundary.v1');
        expect(boundary.parentProtocolSha256).toBe(protocolSha256);
        expect(boundary.maximumProviderDispatches).toBe(3);
        expect(new Set(boundary.questions).size).toBe(3);
        questions = boundary.questions;
        protocolSha256 = hash(boundaryText);
      }
      const manifest = JSON.parse(manifestText) as {
        sources: Record<string, { textSha256: string; textBytes: number }>;
      };
      const entries = await Promise.all(
        protocol.documents.map(async (name) => {
          const value = await readFile(`${folder}/${name}.txt`, 'utf8');
          expect(hash(value)).toBe(manifest.sources[name]!.textSha256);
          expect(Buffer.byteLength(value)).toBe(manifest.sources[name]!.textBytes);
          return [name, value] as const;
        }),
      );
      const live: LiveAsk = {
        cases: new Map(questions.map((question) => [question, entries.map(([, text]) => text)])),
        attempts: [],
        dotPolicyAtDispatch: [],
        fullPolicy: {
          resultPath: dotBaggageEvidencePath!,
          maximumOutputTokens: protocol.maximumOutputTokens,
          maximumRequestBytes: protocol.maximumRequestBytes,
        },
      };
      const answers = await runPublicPolicyAsk(
        entries,
        questions,
        live,
        dotBaggageEvidencePath!,
        protocolSha256,
      );
      const report = {
        protocolSha256,
        sourceManifestSha256: protocol.sourceManifestSha256,
        actualProviderAttempts: live.attempts.length,
        statuses: live.attempts.map(({ status }) => status),
        answers: answers.map(({ text, ...answer }) => ({ ...answer, answerSha256: hash(text) })),
        policyAtDispatch: live.dotPolicyAtDispatch,
      };
      await writeFile(dotBaggageEvidencePath!, JSON.stringify(report, null, 2) + '\n', {
        flag: 'wx',
      });
      expect(report.actualProviderAttempts).toBe(questions.length);
      expect(report.statuses).toEqual(questions.map(() => 200));
      expect(
        answers.every((answer) => answer.state === 'SUCCEEDED' && answer.providerResponseObserved),
      ).toBe(true);
    },
    360_000,
  );

  async function cutoverStorage(projectId: string) {
    const migration = new PostgresSurferStorageCutover(pool, {
      spaceId: projectId,
      authorize: async (client, space) => {
        expect(
          (
            await client.query(
              'SELECT 1 FROM auth.project_memberships WHERE principal_id=$1 AND project_id=$2 AND is_owner',
              [principalId, space],
            )
          ).rowCount,
        ).toBe(1);
      },
    });
    const [{ rows: knowledge }, { rows: bindings }] = await Promise.all([
      pool.query<{ payload: SurferKnowledgeState }>(
        'SELECT payload FROM surfer_knowledge.space_state WHERE space_id=$1',
        [projectId],
      ),
      pool.query<{ payload: SurferBindingStateV2 }>(
        'SELECT payload FROM surfer_knowledge.source_binding_v2 WHERE space_id=$1',
        [projectId],
      ),
    ]);
    let progress = await migration.begin(
      projectSurferHistory(knowledge[0]!.payload, bindings[0]!.payload).manifest.pins,
    );
    while (progress.cursor < progress.total)
      progress = await migration.copyBatch(progress.generationId, progress.cursor, 16);
    progress = await migration.seal(progress.generationId);
    expect(
      (await migration.activate(progress.generationId, progress.routeRevision)).routeMode,
    ).toBe('ROWS');
  }

  it.skipIf(process.env.SHOTGUN_SURFER_DOT_QUALIFICATION !== '1')(
    'blocks an overbroad DOT candidate and stores the qualified rule for its authored scope',
    async () => {
      const folder = '.data/surfer-u3-ordinary-ask/dot-policy-v1';
      const manifest = JSON.parse(await readFile(folder + '/sources.json', 'utf8')) as {
        sources: Record<string, { textSha256: string }>;
      };
      const app = await setup();
      const sessions = new PostgresSurferSourceSession(pool);
      const policyDocuments = await Promise.all(
        ['definitions', 'baggage'].map(async (name) => {
          const text = await readFile(`${folder}/${name}.txt`, 'utf8');
          expect(createHash('sha256').update(text).digest('hex')).toBe(
            manifest.sources[name]!.textSha256,
          );
          const source = await app.actual.source(text, { sensitivity: 'public' });
          const material = await sessions.withSnapshotV2(
            app.actual.request,
            async (session) => (await session.readMaterialV2(source.sourceId)).material,
          );
          const lines =
            name === 'definitions'
              ? ['Significantly delayed checked bag means']
              : [
                  'A covered carrier does not have an obligation',
                  'An automatic refund of a bag fee is due',
                ];
          const passages = lines.map((prefix) => {
            const quote = text.split('\n').find((line) => line.startsWith(prefix));
            expect(quote).toBeDefined();
            const start = unicodeLength(text.slice(0, text.indexOf(quote!)));
            return { start, end: start + unicodeLength(quote!), quote: quote! };
          });
          return {
            text,
            passages,
            witness: {
              sourceId: material.sourceId,
              sourceVersionId: material.sourceVersionId,
              evidenceId: material.rootEvidenceId,
              materialDigest: material.sourceContentHash,
            },
          };
        }),
      );
      const witnesses = policyDocuments.map(({ witness }) => witness);
      const policySelections = policyDocuments.flatMap(({ passages, witness }) =>
        passages.map(({ start, end }) => ({
          sourceId: witness.sourceId,
          evidenceId: witness.evidenceId,
          start,
          end,
          targetUnit: null,
        })),
      );
      const scores: number[] = [];
      const developmentScores: number[] = [];
      const examples: string[] = [];
      let officialCitations = 0;
      const ordinaryMemoryOutcomes: Array<string | null> = [];
      let requalification: Record<string, unknown> | undefined;
      for (const overbroad of [true, false]) {
        const f = await boundedSourceFixture(
          pool,
          principalId,
          path.join(root, 'dot-bag-qualification-' + randomUUID()),
          undefined,
          undefined,
          dotBaggageCorpus(witnesses, overbroad),
          app.actual,
        );
        try {
          const policyView = await f.source.observe(app.actual.request, {
            schemaVersion: '1.0.0',
            selections: policySelections,
          });
          const policySource = {
            basis: policyView.basis,
            selections: policySelections,
            viewDigest: policyView.viewDigest,
          };
          const evaluated = await f.trial().run(f.actual.request, f.task);
          expect(evaluated.assessment?.correct).toBe(32);
          developmentScores.push(evaluated.assessment!.correct);
          expect(evaluated.evaluation?.receipt).toMatchObject({
            correct: overbroad ? 15 : 16,
            total: 16,
            unknown: 0,
            status: 'SCOPE_VALIDATED',
          });
          scores.push(evaluated.evaluation!.receipt.correct);
          const prepared = {
            task: f.task,
            development: f.development,
            descriptor: await f.corpus.evaluation.describe(f.context),
            requireAllLockedCases: true as const,
            policySource,
          };
          const proof = new SurferBoundedRuleProofReader(prepared, f.ledger, f.experiments);
          const owner = new ShotgunSurferScopedRuleMemorySession(f.sessions);
          const store = new SurferScopedRuleMemoryService(owner, proof);
          const command = {
            schemaVersion: '1.0.0',
            contract: 'surfer.scoped-rule-memory.v1',
            operationId: 'remember:' + f.task.runId,
            memoryId: 'dot-bag:' + f.task.runId,
            proofId: proof.proofId,
            expectedRevision: null,
            expectedActiveSnapshotId: null,
          };
          if (overbroad) {
            await expect(store.remember(app.actual.request, command)).rejects.toThrow(
              'required policy case did not pass',
            );
            const current = await owner.withSession(app.actual.request, (s) => s.read(null));
            expect(current.status).not.toBe('CURRENT');
            continue;
          }
          const wrongPin = new SurferBoundedRuleProofReader(
            {
              ...prepared,
              policySource: { ...policySource, viewDigest: surferDigest('altered policy view') },
            },
            f.ledger,
            f.experiments,
          );
          await expect(
            new SurferScopedRuleMemoryService(owner, wrongPin).remember(app.actual.request, {
              ...command,
              proofId: wrongPin.proofId,
            }),
          ).rejects.toThrow('Current policy passages differ');
          const saved = await store.remember(app.actual.request, command);
          const reopen = new SurferScopedRuleMemoryService(
            new ShotgunSurferScopedRuleMemorySession(new PostgresSurferSourceSession(pool)),
          );
          const question = {
            schemaVersion: '1.0.0',
            contract: 'surfer.scoped-rule-question.v1',
            snapshotId: saved.snapshotId,
            memoryId: saved.artifact.artifactId,
            kind: 'APPLY',
          };
          for (const [reportFiled, delay, expected] of [
            [true, 719, 'FALSE'],
            [true, 720, 'FALSE'],
            [true, 721, 'TRUE'],
            [false, 734, 'FALSE'],
            [undefined, 734, 'UNKNOWN'],
          ] as const) {
            const result = await reopen.ask(app.actual.request, {
              ...question,
              features: {
                delayMinutes: { value: delay },
                ...(reportFiled === undefined
                  ? {}
                  : {
                      reportFiled: { value: reportFiled },
                    }),
              },
            });
            expect(result.answers[0]).toMatchObject({ state: 'ACTIVE', outcome: expected });
            const cited = result.answers[0]!.citations.filter(({ sourceId }) =>
              witnesses.some((witness) => witness.sourceId === sourceId),
            );
            expect(cited).toEqual(
              expect.arrayContaining(
                policyDocuments.flatMap(({ witness, passages }) =>
                  passages.map((passage) =>
                    expect.objectContaining({
                      sourceId: witness.sourceId,
                      sourceVersionId: witness.sourceVersionId,
                      evidenceId: witness.evidenceId,
                      ...passage,
                    }),
                  ),
                ),
              ),
            );
            expect(cited).toHaveLength(3);
            officialCitations = cited.length;
            examples.push(result.answers[0]!.outcome);
          }
          const changedIndex = dotPolicyRequalification ? 0 : 1;
          const changedPolicy = policyDocuments[changedIndex]!;
          const ordinary = async (
            documents: AskSourceSelectionView[],
            expected: 'TRUE' | 'FALSE' | null,
            delay = 721,
            ruleRevision = saved.artifact.revision,
          ) => {
            const submitted = await app.post('/product-api/frontend/ask/questions', {
              schemaVersion: '1.0.0',
              clientRequestId: randomUUID(),
              idempotencyKey: randomUUID(),
              question: `미국 국내선 단일 항공사의 위탁 수하물입니다. 운송료는 납부했고 면제 사유가 없습니다.\ndelayMinutes=${delay}\nreportFiled=true`,
              mode: 'SOURCE_EXPLORATION',
              sourceSelections: documents,
            });
            expect(submitted.code).toBe(200);
            const runId = submitted.body.submission.answerRun.answerRunId;
            await expect
              .poll(
                async () =>
                  (
                    await pool.query(
                      'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                      [runId],
                    )
                  ).rows[0]?.state,
                { timeout: 25_000 },
              )
              .toBe('SUCCEEDED');
            const context = (
              await pool.query(
                'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1',
                [runId],
              )
            ).rows[0]?.context;
            const rule = context?.packet?.rules?.find(
              (rule: { memory: { artifactId: string } }) =>
                rule.memory.artifactId === saved.artifact.artifactId,
            );
            expect(rule?.outcome ?? null).toBe(expected);
            expect(
              app.control.askPrompts.at(-1)?.interpretationMemory?.learnedRules?.[0]?.outcome ??
                null,
            ).toBe(expected);
            if (expected) {
              expect(rule.memory.revision).toBe(ruleRevision);
              expect(
                rule.citations.filter(({ sourceId }: { sourceId: string }) =>
                  witnesses.some((witness) => witness.sourceId === sourceId),
                ),
              ).toHaveLength(3);
              for (const selected of documents.filter(({ sourceId }) =>
                witnesses.some((witness) => witness.sourceId === sourceId),
              )) {
                const citations = rule.citations.filter(
                  ({ sourceId }: { sourceId: string }) => sourceId === selected.sourceId,
                );
                expect(citations.length).toBeGreaterThan(0);
                expect(
                  citations.every(
                    ({ sourceVersionId }: { sourceVersionId: string }) =>
                      selected.sourceVersionId === sourceVersionId,
                  ),
                ).toBe(true);
              }
            }
            ordinaryMemoryOutcomes.push(rule?.outcome ?? null);
          };
          const developmentSelection = {
            sourceId: f.stored.sourceId,
            sourceVersionId: f.stored.sourceVersionId,
            evidenceIds: [f.task.selections[0]!.evidenceId],
          };
          const originalSelections = witnesses.map((witness) => ({
            sourceId: witness.sourceId,
            sourceVersionId: witness.sourceVersionId,
            evidenceIds: [witness.evidenceId],
          }));
          await app.start('native', true);
          await ordinary([developmentSelection, ...originalSelections], 'TRUE');
          const runtime = createSurferApplicationRuntime(pool);
          if (dotPolicyRequalification)
            expect(await runtime.findAffectedPolicyRules(app.actual.request)).toEqual([]);
          const revisedText = dotPolicyRequalification
            ? changedPolicy.text.replace(
                "within 12 hours of the last flight segment's arrival for domestic itineraries",
                "within 13 hours of the last flight segment's arrival for domestic itineraries",
              )
            : changedPolicy.text + '\nSuperseding revision for this isolated test.';
          expect(revisedText).not.toBe(changedPolicy.text);
          const newer = await app.actual.source(revisedText, {
            sourceId: changedPolicy.witness.sourceId,
            sensitivity: 'public',
          });
          expect(newer.sourceVersionId).not.toBe(changedPolicy.witness.sourceVersionId);
          expect(
            await reopen.ask(app.actual.request, {
              ...question,
              features: { delayMinutes: { value: 721 }, reportFiled: { value: true } },
            }),
          ).toMatchObject({ status: 'SOURCE_UNAVAILABLE', answers: [] });
          const revised = await sessions.withSnapshotV2(
            app.actual.request,
            async (s) => (await s.readMaterialV2(newer.sourceId)).material,
          );
          const currentSelections = originalSelections.map((selection, index) =>
            index === changedIndex
              ? {
                  sourceId: newer.sourceId,
                  sourceVersionId: newer.sourceVersionId,
                  evidenceIds: [revised.rootEvidenceId],
                }
              : selection,
          );
          await ordinary([developmentSelection, ...currentSelections], null);
          if (dotPolicyRequalification) {
            const newThreshold =
              Number(
                /within (\d+) hours of the last flight segment's arrival for domestic itineraries/u.exec(
                  revisedText,
                )?.[1],
              ) * 60;
            expect(newThreshold).toBe(780);
            const affected = await runtime.findAffectedPolicyRules(app.actual.request);
            expect(affected).toEqual([
              {
                previous: saved.artifact,
                previousSnapshotId: saved.snapshotId,
                previousProofId: proof.proofId,
                changedSources: [
                  {
                    sourceId: newer.sourceId,
                    previousSourceVersionId: changedPolicy.witness.sourceVersionId,
                    currentSourceVersionId: newer.sourceVersionId,
                  },
                ],
              },
            ]);
            const newWitnesses = witnesses.map((witness, index) =>
              index === changedIndex
                ? {
                    sourceId: revised.sourceId,
                    sourceVersionId: revised.sourceVersionId,
                    evidenceId: revised.rootEvidenceId,
                    materialDigest: revised.sourceContentHash,
                  }
                : witness,
            );
            const revisedPolicySelections = policySelections.map((selection) => {
              if (selection.sourceId !== revised.sourceId) return selection;
              const quote = revisedText
                .split('\n')
                .find((line) => line.startsWith('Significantly delayed checked bag means'))!;
              expect(quote).toContain('within 13 hours');
              const start = unicodeLength(revisedText.slice(0, revisedText.indexOf(quote)));
              return {
                ...selection,
                evidenceId: revised.rootEvidenceId,
                start,
                end: start + unicodeLength(quote),
              };
            });
            const newView = await f.source.observe(app.actual.request, {
              schemaVersion: '1.0.0',
              selections: revisedPolicySelections,
            });
            const revisedLocked: number[] = [];
            let replayed = false;
            for (const tooBroad of [true, false]) {
              const next = await boundedSourceFixture(
                pool,
                principalId,
                path.join(root, 'dot-policy-requalification-' + randomUUID()),
                undefined,
                undefined,
                dotBaggageCorpus(newWitnesses, tooBroad, newThreshold),
                app.actual,
              );
              try {
                const result = await next.trial().run(app.actual.request, next.task);
                expect(result.evaluation?.receipt.correct).toBe(tooBroad ? 15 : 16);
                revisedLocked.push(result.evaluation!.receipt.correct);
                const nextProof = new SurferBoundedRuleProofReader(
                  {
                    task: next.task,
                    development: next.development,
                    descriptor: await next.corpus.evaluation.describe(next.context),
                    policySource: {
                      basis: newView.basis,
                      viewDigest: newView.viewDigest,
                      selections: revisedPolicySelections,
                    },
                  },
                  next.ledger,
                  next.experiments,
                );
                const rebinder = runtime.createLearningWorker(nextProof);
                const replacement = {
                  ...command,
                  operationId: 'policy-requalify:' + next.task.runId,
                  proofId: nextProof.proofId,
                  policyParent: saved.artifact,
                  expectedRevision: saved.artifact.revision,
                  expectedActiveSnapshotId: saved.snapshotId,
                };
                if (tooBroad) {
                  await expect(rebinder.remember(app.actual.request, replacement)).rejects.toThrow(
                    'required policy case did not pass',
                  );
                  expect(await runtime.findAffectedPolicyRules(app.actual.request)).toEqual(
                    affected,
                  );
                  expect(
                    await reopen.ask(app.actual.request, {
                      ...question,
                      snapshotId: null,
                      features: { delayMinutes: { value: 721 }, reportFiled: { value: true } },
                    }),
                  ).toMatchObject({ status: 'SOURCE_UNAVAILABLE', answers: [] });
                  continue;
                }
                if (dotPolicyRequalificationRows) {
                  const projectId = app.actual.projectId;
                  await cutoverStorage(projectId);
                  expect(await runtime.findAffectedPolicyRules(app.actual.request)).toEqual(
                    affected,
                  );
                }
                const updated = await rebinder.remember(app.actual.request, replacement);
                expect(updated.artifact).toMatchObject({
                  artifactId: saved.artifact.artifactId,
                  revision: saved.artifact.revision + 1,
                });
                const replay = await rebinder.remember(app.actual.request, replacement);
                expect(replay).toMatchObject({
                  artifact: updated.artifact,
                  snapshotId: updated.snapshotId,
                  replayed: true,
                });
                replayed = replay.replayed;
                expect(await runtime.findAffectedPolicyRules(app.actual.request)).toEqual([]);
                const reboundSelections = [
                  {
                    sourceId: next.stored.sourceId,
                    sourceVersionId: next.stored.sourceVersionId,
                    evidenceIds: [next.task.selections[0]!.evidenceId],
                  },
                  ...currentSelections,
                ];
                await ordinary(reboundSelections, 'FALSE', 721, updated.artifact.revision);
                await ordinary(reboundSelections, 'FALSE', 780, updated.artifact.revision);
                await ordinary(reboundSelections, 'TRUE', 781, updated.artifact.revision);
                const rebound = await runtime.ask(app.actual.request, {
                  kind: 'RULE',
                  question: {
                    ...question,
                    snapshotId: updated.snapshotId,
                    features: { delayMinutes: { value: 781 }, reportFiled: { value: true } },
                  },
                });
                expect(rebound.answers[0]).toMatchObject({
                  outcome: 'TRUE',
                  policyLineage: affected[0],
                });
              } finally {
                next.proposer.close();
              }
            }
            requalification = {
              previousThreshold: 720,
              revisedThreshold: newThreshold,
              affectedRules: affected.length,
              revisedLocked,
              rejectedStayedUnavailable: true,
              replayed,
              activeRevision: 2,
              syntheticRevision: true,
              publishStorage: dotPolicyRequalificationRows ? 'ROWS' : 'LEGACY',
              operatingRulesActivated: 0,
            };
          }
        } finally {
          f.proposer.close();
        }
      }
      await writeFile(
        process.env.SHOTGUN_SURFER_DOT_QUALIFICATION_OUTPUT ?? folder + '/qualification.json',
        JSON.stringify(
          {
            developmentScores,
            lockedScores: scores,
            overbroadPublished: false,
            qualifiedRulesActivated: 1,
            scopedApplications: examples,
            officialCitations,
            mismatchedPolicyPinRejected: true,
            ordinaryMemoryOutcomes,
            publishedAfterPolicyRevision: false,
            revisedOutsideSelectedPassages: !dotPolicyRequalification,
            ...(requalification ? { requalification } : {}),
            modelCalls: 0,
            provenance: 'AUTHORED_POLICY_CASES_WITH_SOURCE_WITNESSES',
          },
          null,
          2,
        ) + '\n',
        { flag: 'wx' },
      );
    },
    120_000,
  );

  async function preparePolicyProof(
    app: Awaited<ReturnType<typeof setup>>,
    runtime: ReturnType<typeof createSurferApplicationRuntime>,
    current: SurferSourceMaterial,
    text: string,
    passages: readonly string[],
    corpus: (
      witness: SurferLearningCase['witnesses'][number],
    ) => Parameters<typeof boundedSourceFixture>[5],
    expectedCorrect: number,
  ) {
    const actor = app.actual.request;
    const witness = {
      sourceId: current.sourceId,
      sourceVersionId: current.sourceVersionId,
      evidenceId: current.rootEvidenceId,
      materialDigest: current.sourceContentHash,
    };
    const fixture = await boundedSourceFixture(
      pool,
      principalId,
      path.join(root, 'policy-proof-' + randomUUID()),
      undefined,
      undefined,
      corpus(witness),
      app.actual,
    );
    fixture.proposer.close();
    const selections = passages.map((quote) => {
      const offset = text.indexOf(quote);
      expect(offset).toBeGreaterThanOrEqual(0);
      const start = unicodeLength(text.slice(0, offset));
      return {
        sourceId: witness.sourceId,
        evidenceId: witness.evidenceId,
        start,
        end: start + unicodeLength(quote),
        targetUnit: null,
      };
    });
    const view = await fixture.source.observe(actor, { schemaVersion: '1.0.0', selections });
    const prepared = {
      task: fixture.task,
      development: fixture.development,
      descriptor: await fixture.corpus.evaluation.describe(fixture.context),
      policySource: { basis: view.basis, viewDigest: view.viewDigest, selections },
    };
    const reader = () =>
      new SurferBoundedRuleProofReader(prepared, fixture.ledger, fixture.experiments);
    const metrics = { localDispatches: 0, holdoutReads: 0 };
    return {
      id: reader().proofId,
      reader,
      metrics,
      selection: {
        sourceId: fixture.stored.sourceId,
        sourceVersionId: fixture.stored.sourceVersionId,
        evidenceIds: [fixture.task.selections[0]!.evidenceId],
      },
      evaluate: async () => {
        const proposer = new SurferBoundedLocalProposer(fixture.ledger, {
          run: (...args) => {
            metrics.localDispatches++;
            return fixture.worker.run(...args);
          },
        });
        const dataset = {
          ...fixture.options.dataset,
          read: (...args: Parameters<typeof fixture.options.dataset.read>) => {
            metrics.holdoutReads++;
            return fixture.options.dataset.read(...args);
          },
        };
        try {
          const run = new SurferBoundedInductionTrial({
            ...fixture.options,
            proposer,
            dataset,
            source: {
              observe: (request, input) =>
                runtime.sessions.withSession(request, (s) => s.source.observe(request, input)),
              withCurrent: (request, basis, selections, apply) =>
                runtime.sessions.withReadSession(request, (s) =>
                  s.source.withCurrent(request, basis, selections, apply),
                ),
            },
          });
          const receipt = (await run.run(actor, fixture.task)).evaluation?.receipt;
          expect(receipt).toMatchObject({ correct: expectedCorrect, total: 16, unknown: 0 });
          return receipt!.correct;
        } finally {
          proposer.close();
        }
      },
    };
  }

  function proofPort(
    ...prepared: Awaited<ReturnType<typeof preparePolicyProof>>[]
  ): SurferScopedRuleProofPort {
    const readers = new Map(prepared.map((item) => [item.id, item.reader()]));
    return {
      prepared: (id) => readers.get(id)!.prepared(id),
      read: (id, view) => readers.get(id)!.read(id, view),
    };
  }

  async function revisedPolicyFixture() {
    const app = await setup();
    const actor = app.actual.request;
    const runtime = createSurferApplicationRuntime(pool);
    const sourceSessions = new PostgresSurferSourceSession(pool);
    const policyText = (standard: number, extended: number) =>
      `1.0 Dispatch fees\n1.1 Standard processing\nIf the standard report is filed and the delay exceeds ${standard} minutes, the fee must be refunded.\n1.2 Extended processing\nIf the extended report is filed and the delay exceeds ${extended} minutes, the fee must be refunded.`;
    const originalText = policyText(720, 750);
    const revisedText = policyText(780, 810);
    const original = await app.actual.source(originalText, { sensitivity: 'public' });
    const peerText =
      'If the independent report is filed and the delay exceeds 720 minutes, the fee must be refunded.';
    const peerSource = await app.actual.source(peerText, { sensitivity: 'public' });
    const material = (sourceId: string) =>
      sourceSessions.withSnapshotV2(
        actor,
        async (s) => (await s.readMaterialV2(sourceId)).material,
      );
    const prepareProof = (
      current: SurferSourceMaterial,
      text: string,
      name: string,
      threshold: number,
      overbroad = false,
    ) =>
      preparePolicyProof(
        app,
        runtime,
        current,
        text,
        [text.split('\n').find((line) => line.startsWith(`If the ${name} report`))!],
        (witness) => dotBaggageCorpus([witness], overbroad, threshold, 'dispatch.' + name),
        overbroad ? 15 : 16,
      );
    const initial = await material(original.sourceId);
    const seed = async (
      name: string,
      source: typeof initial,
      text: string,
      threshold: number,
      snapshotId: string | null,
    ) => {
      const proof = await prepareProof(source, text, name, threshold);
      await proof.evaluate();
      return runtime.createLearningWorker(proofPort(proof)).remember(actor, {
        schemaVersion: '1.0.0',
        contract: 'surfer.scoped-rule-memory.v1',
        operationId: 'batch-seed:' + name,
        memoryId: 'dispatch:' + name,
        proofId: proof.id,
        expectedRevision: null,
        expectedActiveSnapshotId: snapshotId,
      });
    };
    const standard = await seed('standard', initial, originalText, 720, null);
    const extended = await seed('extended', initial, originalText, 750, standard.snapshotId);
    const peer = await seed(
      'independent',
      await material(peerSource.sourceId),
      peerText,
      720,
      extended.snapshotId,
    );
    expect(await runtime.findAffectedPolicyRules(actor)).toEqual([]);
    await app.actual.source(revisedText, { sourceId: original.sourceId, sensitivity: 'public' });
    const revised = await material(original.sourceId);
    return {
      app,
      actor,
      runtime,
      original,
      initial,
      revised,
      revisedText,
      standard,
      extended,
      peer,
      prepareProof,
      proofPort,
    };
  }

  it.skipIf(!policyBatchEvidencePath)(
    'requalifies all affected policy rules atomically in one snapshot',
    async () => {
      const {
        app,
        actor,
        runtime,
        original,
        initial,
        revised,
        revisedText,
        standard,
        extended,
        peer,
        prepareProof,
        proofPort,
      } = await revisedPolicyFixture();
      const useRows = process.env.SHOTGUN_SURFER_POLICY_BATCH_ROWS === '1';
      const nextStandard = await prepareProof(revised, revisedText, 'standard', 780);
      const nextExtended = await prepareProof(revised, revisedText, 'extended', 810);
      const overbroad = await prepareProof(revised, revisedText, 'extended', 810, true);
      const standardScore = await nextStandard.evaluate();
      const extendedScore = await nextExtended.evaluate();
      const overbroadScore = await overbroad.evaluate();
      const proofs = proofPort(nextStandard, nextExtended, overbroad);
      const worker = runtime.createLearningWorker(proofs);
      if (useRows) await cutoverStorage(app.actual.projectId);
      const affected = await runtime.findAffectedPolicyRules(actor);
      expect(affected).toHaveLength(2);
      expect(affected.map(({ previous }) => previous)).toEqual(
        expect.arrayContaining([standard.artifact, extended.artifact]),
      );
      for (const entry of affected)
        expect(entry).toMatchObject({
          previousSnapshotId: peer.snapshotId,
          changedSources: [
            {
              sourceId: original.sourceId,
              previousSourceVersionId: initial.sourceVersionId,
              currentSourceVersionId: revised.sourceVersionId,
            },
          ],
        });
      const command: SurferPolicyRuleBatch = {
        schemaVersion: '1.0.0',
        contract: 'surfer.policy-rule-requalification-batch.v1',
        operationId: 'dispatch-review',
        expectedActiveSnapshotId: peer.snapshotId,
        replacements: [
          { policyParent: standard.artifact, proofId: nextStandard.id },
          { policyParent: extended.artifact, proofId: nextExtended.id },
        ],
      };
      const incomplete = { ...command, replacements: [command.replacements[0]!] };
      const mixed = {
        ...command,
        replacements: [
          command.replacements[0]!,
          { policyParent: extended.artifact, proofId: overbroad.id },
        ],
      };
      await expect(worker.requalifyPolicies(actor, incomplete)).rejects.toThrow(
        'every affected policy rule',
      );
      await expect(worker.requalifyPolicies(actor, mixed)).rejects.toThrow(
        'required policy case did not pass',
      );
      let appendsBeforeFailure = 0;
      const failedPublisher = new SurferScopedRuleMemoryService(
        {
          withSession: (request, apply) =>
            runtime.sessions.withSession(request, (session) =>
              apply({
                ...session,
                commit: async (envelope) => {
                  if (envelope.command.action === 'PUBLISH_SNAPSHOT')
                    throw Error('fixture publish failure');
                  const result = await session.commit(envelope);
                  if (envelope.command.action === 'APPEND_ARTIFACT') appendsBeforeFailure++;
                  return result;
                },
              }),
            ),
        },
        proofs,
      );
      await expect(failedPublisher.requalifyPolicies(actor, command)).rejects.toThrow(
        'fixture publish failure',
      );
      expect(appendsBeforeFailure).toBe(2);
      await runtime.sessions.withReadSession(actor, async (session) => {
        for (const suffix of ['0', '1', 'publish']) {
          expect(
            await session.findCommit(`${command.operationId}:policy-batch:${suffix}`),
          ).toBeNull();
        }
        expect((await session.readPolicyRequalification!())?.snapshot.snapshotId).toBe(
          peer.snapshotId,
        );
      });
      expect(await runtime.findAffectedPolicyRules(actor)).toEqual(affected);
      const saved = await worker.requalifyPolicies(actor, command);
      expect(saved).toMatchObject({ replayed: false, memoryCount: 3, modelCalls: 0 });
      expect(saved.artifacts.map(({ artifactId, revision }) => [artifactId, revision])).toEqual([
        ['dispatch:extended', 2],
        ['dispatch:standard', 2],
      ]);
      await runtime.sessions.withReadSession(actor, async (session) => {
        const active = await session.read(null);
        expect(active.status).toBe('CURRENT');
        if (active.status !== 'CURRENT') throw Error('Batch snapshot unavailable.');
        expect(active.result.snapshot).toMatchObject({
          snapshotId: saved.snapshotId,
          digest: saved.snapshotDigest,
          entries: expect.arrayContaining([peer.artifact, ...saved.artifacts]),
        });
      });
      const replay = await worker.requalifyPolicies(actor, {
        ...command,
        replacements: [...command.replacements].reverse(),
      });
      expect(replay).toEqual({ ...saved, replayed: true });
      await expect(worker.requalifyPolicies(actor, mixed)).rejects.toThrow('identity was reused');
      expect(await runtime.findAffectedPolicyRules(actor)).toEqual([]);

      await app.start('native', true);
      const askCases = [
        [790, { 'dispatch:standard': 'TRUE', 'dispatch:extended': 'UNKNOWN' }],
        [815, { 'dispatch:standard': 'UNKNOWN', 'dispatch:extended': 'TRUE' }],
        [721, { 'dispatch:standard': 'FALSE', 'dispatch:extended': 'FALSE' }],
      ] as const;
      let currentPolicyCitations = 0;
      for (const [delay, expected] of askCases) {
        const submitted = await app.post('/product-api/frontend/ask/questions', {
          schemaVersion: '1.0.0',
          clientRequestId: randomUUID(),
          idempotencyKey: randomUUID(),
          question: `Apply the dispatch fee policies to their respective filed reports.\ndelayMinutes=${delay}\nreportFiled=true`,
          mode: 'SOURCE_EXPLORATION',
          sourceSelections: [
            nextStandard.selection,
            nextExtended.selection,
            {
              sourceId: revised.sourceId,
              sourceVersionId: revised.sourceVersionId,
              evidenceIds: [revised.rootEvidenceId],
            },
          ],
        });
        expect(submitted.code).toBe(200);
        const runId = submitted.body.submission.answerRun.answerRunId;
        await expect
          .poll(
            async () =>
              (
                await pool.query(
                  'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                  [runId],
                )
              ).rows[0]?.state,
            { timeout: 25_000 },
          )
          .toBe('SUCCEEDED');
        const packet = (
          await pool.query(
            'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1',
            [runId],
          )
        ).rows[0]?.context?.packet;
        for (const [id, outcome] of Object.entries(expected)) {
          const remembered = packet?.rules.find(
            (rule: { memory: { artifactId: string } }) => rule.memory.artifactId === id,
          );
          expect(remembered).toMatchObject({ memory: { revision: 2 }, outcome });
          if (outcome === 'UNKNOWN') continue;
          expect(remembered.citations).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                sourceId: revised.sourceId,
                sourceVersionId: revised.sourceVersionId,
                evidenceId: revised.rootEvidenceId,
                quote: expect.stringContaining(id.split(':')[1] + ' report'),
              }),
            ]),
          );
          currentPolicyCitations++;
        }
      }
      await writeFile(
        policyBatchEvidencePath!,
        JSON.stringify(
          {
            storage: useRows ? 'ROWS' : 'LEGACY',
            affected: affected.length,
            incompleteRejected: true,
            mixedScores: [standardScore, overbroadScore],
            mixedRejected: true,
            appendsBeforeFailure,
            rolledBack: true,
            activated: saved.artifacts.length,
            revisions: saved.artifacts.map(({ revision }) => revision),
            publications: 1,
            unrelatedPreserved: true,
            replayed: replay.replayed,
            changedReplayRejected: true,
            qualifiedScores: [standardScore, extendedScore],
            askCases,
            currentPolicyCitations,
            operatingWrites: 0,
            modelCalls: saved.modelCalls,
            cases: 'SYNTHETIC',
            answerTransport: 'STUB',
          },
          null,
          2,
        ) + '\n',
        { flag: 'wx' },
      );
    },
    180_000,
  );

  it.skipIf(!policyWorkEvidencePath)(
    'prepares policy work automatically and resumes it after application restart',
    async () => {
      const { app, actor, runtime, original, revised, revisedText, peer, prepareProof, proofPort } =
        await revisedPolicyFixture();
      const useRows = process.env.SHOTGUN_SURFER_POLICY_WORK_ROWS === '1';
      const standard = await prepareProof(revised, revisedText, 'standard', 780);
      const extended = await prepareProof(revised, revisedText, 'extended', 810);
      const overbroad = await prepareProof(revised, revisedText, 'extended', 810, true);
      if (useRows) await cutoverStorage(app.actual.projectId);

      let rejectedCalls = 0;
      const rejecting = runtime.createPolicyRequalificationWorker({
        profileDigest: surferDigest('dispatch:evaluator:negative'),
        proofs: proofPort(overbroad),
        evaluate: async (_actor, target) => {
          expect(target.lineage.previous.artifactId).toBe('dispatch:extended');
          rejectedCalls++;
          expect(await overbroad.evaluate()).toBe(15);
          return { status: 'REJECTED' };
        },
      });
      const rejected = await rejecting.cycle(actor);
      expect(rejected).toMatchObject({ status: 'BLOCKED', reason: 'EVALUATION_REJECTED' });
      expect(await rejecting.cycle(actor)).toEqual(rejected);
      expect(rejectedCalls).toBe(1);

      const calls: { name: string; evaluationId: string }[] = [];
      const profileDigest = surferDigest('dispatch:evaluator:locked-v1');
      const registration = (interrupt: boolean): SurferPolicyRuleEvaluator => ({
        profileDigest,
        proofs: proofPort(standard, extended),
        evaluate: async (_actor, target) => {
          const name = target.lineage.previous.artifactId;
          const item = name === 'dispatch:extended' ? extended : standard;
          calls.push({ name, evaluationId: target.evaluationId });
          expect(target.lineage.changedSources).toEqual([
            expect.objectContaining({
              sourceId: original.sourceId,
              currentSourceVersionId: revised.sourceVersionId,
            }),
          ]);
          expect(await item.evaluate()).toBe(16);
          if (interrupt && name === 'dispatch:standard')
            throw Error('simulated shutdown before checkpoint');
          return { status: 'QUALIFIED', proofId: item.id };
        },
      });
      const schedule = (evaluator: SurferPolicyRuleEvaluator) => ({
        evaluator,
        intervalMs: 300_000,
        resolveActor: async () => actor,
      });
      await app.start('native', false, undefined, schedule(registration(true)));
      await expect.poll(() => calls.length, { timeout: 30_000 }).toBe(2);
      await app.stop();

      const reopenedRuntime = createSurferApplicationRuntime(pool);
      const work = reopenedRuntime.createPolicyRequalificationWorker(registration(false));
      const prepared = await work.prepare(actor);
      expect(prepared).toMatchObject({ targets: 2, replayed: true });
      const workId = prepared!.workId;
      await reopenedRuntime.sessions.withReadSession(actor, async (session) => {
        expect(await session.findCommit(calls[0]!.evaluationId)).not.toBeNull();
        expect(await session.findCommit(calls[1]!.evaluationId)).toBeNull();
        expect(await session.findCommit(workId + ':complete')).toBeNull();
        expect((await session.readPolicyRequalification!())?.snapshot.snapshotId).toBe(
          peer.snapshotId,
        );
      });
      expect(extended.metrics).toEqual({ localDispatches: 1, holdoutReads: 1 });
      expect(standard.metrics).toEqual({ localDispatches: 1, holdoutReads: 1 });

      await app.start('native', false, undefined, schedule(registration(false)));
      await expect
        .poll(() => reopenedRuntime.findAffectedPolicyRules(actor), { timeout: 30_000 })
        .toEqual([]);
      await app.stop();
      expect(calls.map(({ name }) => name)).toEqual([
        'dispatch:extended',
        'dispatch:standard',
        'dispatch:standard',
      ]);
      expect(calls[2]).toEqual(calls[1]);
      expect(extended.metrics).toEqual({ localDispatches: 1, holdoutReads: 1 });
      expect(standard.metrics).toEqual({ localDispatches: 1, holdoutReads: 1 });
      const receipt = await work.resume(actor, workId);
      expect(receipt).toMatchObject({ status: 'COMPLETED', workId, ruleCount: 2, replayed: true });
      if (receipt.status !== 'COMPLETED') throw Error('Completed policy receipt missing.');
      const active = await reopenedRuntime.sessions.withReadSession(actor, (session) =>
        session.read(null),
      );
      expect(active).toMatchObject({
        status: 'CURRENT',
        result: {
          snapshot: {
            snapshotId: receipt.snapshotId,
            digest: receipt.snapshotDigest,
            entries: expect.arrayContaining([
              expect.objectContaining({ artifactId: 'dispatch:standard', revision: 2 }),
              expect.objectContaining({ artifactId: 'dispatch:extended', revision: 2 }),
              peer.artifact,
            ]),
          },
        },
      });
      expect(await work.cycle(actor)).toEqual({ status: 'EMPTY' });
      expect(calls).toHaveLength(3);

      await app.actual.source(revisedText.replace('780 minutes', '781 minutes'), {
        sourceId: original.sourceId,
        sensitivity: 'public',
      });
      const pending = await work.prepare(actor);
      expect(pending).toMatchObject({ targets: 2, replayed: false });
      await app.actual.source(revisedText.replace('780 minutes', '782 minutes'), {
        sourceId: original.sourceId,
        sensitivity: 'public',
      });
      await expect(work.resume(actor, pending!.workId)).resolves.toMatchObject({
        status: 'BLOCKED',
        reason: 'SUPERSEDED',
      });
      const latest = await work.prepare(actor);
      expect(latest).toMatchObject({ targets: 2, replayed: false });
      expect(latest!.workId).not.toBe(pending!.workId);
      expect(calls).toHaveLength(3);
      await writeFile(
        policyWorkEvidencePath!,
        JSON.stringify(
          {
            storage: useRows ? 'ROWS' : 'LEGACY',
            preparedTargets: prepared!.targets,
            autoStartCycles: 2,
            checkpointsBeforeRestart: 1,
            evaluatorEntries: calls.map(({ name }) => name),
            reusedEvaluationId: calls[1]!.evaluationId === calls[2]!.evaluationId,
            localDispatches: extended.metrics.localDispatches + standard.metrics.localDispatches,
            lockedReads: extended.metrics.holdoutReads + standard.metrics.holdoutReads,
            activated: receipt.ruleCount,
            completedReplay: receipt.replayed,
            unrelatedPreserved: true,
            failedLockedScore: 15,
            failedEvaluationReused: rejectedCalls === 1,
            supersededWorkBlocked: true,
            newRevisionPrepared: true,
            modelCalls: 0,
            operatingWrites: 0,
            cases: 'SYNTHETIC',
          },
          null,
          2,
        ) + '\n',
        { flag: 'wx' },
      );
    },
    180_000,
  );

  async function verifyGwrPolicyRevision(
    evidencePath: string,
    natural = false,
    history = false,
    attachment = false,
  ) {
    const folder = '.data/surfer-u3-ordinary-ask/gwr-policy-revision-v1';
    const protocolPath =
      'docs/implementation/surfer-2026-10-27/execution/u3-gwr-policy-revision-protocol.json';
    const digest = (value: Buffer | string) => createHash('sha256').update(value).digest('hex');
    const manifest = JSON.parse(await readFile(`${folder}/manifest.json`, 'utf8')) as {
      protocolSha256: string;
      editions: Record<'before' | 'after', { sha256: string }>;
    };
    const protocolBytes = await readFile(protocolPath);
    expect(digest(protocolBytes)).toBe(manifest.protocolSha256);
    const protocol = JSON.parse(protocolBytes.toString('utf8')) as {
      caseProvenance: string;
      effectiveDate: string;
      editions: Record<'before' | 'after', GwrPolicyEdition>;
    };
    const before = await readFile(`${folder}/before.txt`, 'utf8');
    const after = await readFile(`${folder}/after.txt`, 'utf8');
    expect(digest(before)).toBe(manifest.editions.before.sha256);
    expect(digest(after)).toBe(manifest.editions.after.sha256);
    const app = await setup();
    const actor = app.actual.request;
    const runtime = createSurferApplicationRuntime(pool);
    const sourceSessions = new PostgresSurferSourceSession(pool);
    const useRows = process.env.SHOTGUN_SURFER_GWR_POLICY_ROWS === '1';
    const material = (sourceId: string) =>
      sourceSessions.withSnapshotV2(
        actor,
        async (s) => (await s.readMaterialV2(sourceId)).material,
      );
    const privateArchive = attachment && process.env.SHOTGUN_SURFER_GWR_PRIVATE_ARCHIVE === '1';
    const policy = await app.actual.source(before, {
      sensitivity: privateArchive ? 'private' : 'public',
    });
    const initial = await material(policy.sourceId);
    const createProof = (
      current: SurferSourceMaterial,
      version: 'before' | 'after',
      ticket: 'single' | 'return',
    ) => {
      const edition = protocol.editions[version];
      return preparePolicyProof(
        app,
        runtime,
        current,
        version === 'before' ? before : after,
        edition.passages,
        (witness) => gwrDelayCorpus(edition, ticket, witness),
        16,
      );
    };
    const tickets = ['single', 'return'] as const;
    const oldSingle = await createProof(initial, 'before', 'single');
    const oldReturn = await createProof(initial, 'before', 'return');
    const oldProofs = { single: oldSingle, return: oldReturn };
    const oldScores: number[] = [];
    let snapshotId: string | null = null;
    for (const ticket of tickets) {
      const proof = oldProofs[ticket];
      oldScores.push(await proof.evaluate());
      const saved = await runtime.createLearningWorker(proofPort(proof)).remember(actor, {
        schemaVersion: '1.0.0',
        contract: 'surfer.scoped-rule-memory.v1',
        memoryId: `gwr:${ticket}`,
        operationId: `gwr:initial:${ticket}`,
        proofId: proof.id,
        expectedRevision: null,
        expectedActiveSnapshotId: snapshotId,
      });
      snapshotId = saved.snapshotId;
    }
    const asks: {
      ticket: 'single' | 'return';
      edition: 'before' | 'after';
      delay: number;
      ticketInScope: boolean | null;
      phase: 'before' | 'stale' | 'restored';
      outcome: 'TRUE' | 'FALSE' | 'UNKNOWN' | null;
      policyCitations: number;
    }[] = [];
    const journeys = [] as {
      id: string;
      ticket: 'single' | 'return';
      date: string | null;
      outcome: string | null;
      reason: string | null;
      policyCitations: number;
    }[];
    type JourneyCase = {
      id: string;
      question: string;
      date: string | null;
      reason?: string;
      minutes?: number | null;
      archived?: boolean;
      autoAttached?: boolean;
      assertPublishedCitation?: boolean;
      peerSelection?: AskSourceSelectionView;
    };
    const ordinary = async (
      ticket: 'single' | 'return',
      edition: 'before' | 'after',
      delay: number,
      membership: boolean | undefined,
      source: SurferSourceMaterial,
      selection: AskSourceSelectionView | undefined,
      expected: 'TRUE' | 'FALSE' | 'UNKNOWN' | null,
      phase: 'before' | 'stale' | 'restored',
      journey?: JourneyCase,
    ) => {
      const question =
        journey?.question ??
        [
          `Under the historical GWR policy on ${protocol.editions[edition].asOf}, does this ${ticket} ticket meet the delay compensation conditions?`,
          `delayMinutes=${delay}`,
          ...(membership === undefined ? [] : [`ticketInScope=${membership}`]),
        ].join('\n');
      const submitted = await app.post('/product-api/frontend/ask/questions', {
        schemaVersion: '1.0.0',
        clientRequestId: randomUUID(),
        idempotencyKey: randomUUID(),
        question,
        mode: 'SOURCE_EXPLORATION',
        sourceSelections: [
          ...(selection ? [selection] : []),
          ...(journey?.peerSelection ? [journey.peerSelection] : []),
          {
            sourceId: source.sourceId,
            sourceVersionId: source.sourceVersionId,
            evidenceIds: [source.rootEvidenceId],
          },
        ],
      });
      expect(submitted.code).toBe(200);
      const runId = submitted.body.submission.answerRun.answerRunId;
      await expect
        .poll(
          async () =>
            (
              await pool.query(
                'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                [runId],
              )
            ).rows[0]?.state,
          { timeout: 25_000 },
        )
        .toBe('SUCCEEDED');
      const rules =
        (
          await pool.query(
            'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1',
            [runId],
          )
        ).rows[0]?.context?.packet?.rules ?? [];
      const rule = rules.find(
        (entry: { memory: { artifactId: string } }) => entry.memory.artifactId === `gwr:${ticket}`,
      );
      expect(rule?.outcome ?? null).toBe(expected);
      expect(
        app.control.askPrompts.at(-1)?.interpretationMemory?.learnedRules?.[0]?.outcome ?? null,
      ).toBe(expected);
      if (expected === null) expect(rules).toHaveLength(0);
      else
        expect(rule.memory.revision).toBe(
          phase === 'before' || journey?.archived || journey?.autoAttached ? 1 : 2,
        );
      let policyCitations = 0;
      const citedSource = journey?.autoAttached ? initial : source;
      if (expected === 'TRUE' || expected === 'FALSE') {
        const citations = rule.citations.filter(
          (citation: { sourceId: string }) => citation.sourceId === citedSource.sourceId,
        );
        expect(citations).toEqual(
          protocol.editions[journey?.autoAttached ? 'before' : edition].passages.map((quote) =>
            expect.objectContaining({
              sourceId: citedSource.sourceId,
              sourceVersionId: citedSource.sourceVersionId,
              evidenceId: citedSource.rootEvidenceId,
              quote,
            }),
          ),
        );
        policyCitations = citations.length;
      }
      if (journey) {
        if (expected !== null) {
          expect(rules).toHaveLength(1);
          expect(rule.grounding.revision).toBe('surfer.ask-gwr-journey.v1');
          expect(rule.grounding.journey.date?.isoDate ?? null).toBe(journey.date);
          if (journey.archived || journey.autoAttached) {
            expect(rule.grounding.journey.archive).toMatchObject({
              snapshot: { snapshotId },
              successor: { artifactId: `gwr:${ticket}`, revision: 2 },
              source: {
                sourceId: citedSource.sourceId,
                sourceVersionId: citedSource.sourceVersionId,
                revisionId: citedSource.revisionId,
                indexingResultId: citedSource.indexingResultId,
              },
            });
          } else expect(rule.grounding.journey.archive).toBeUndefined();
          if (journey.autoAttached) {
            const proof = oldProofs[ticket];
            expect(rule.grounding.journey.archive.attachment).toEqual({
              developmentSourceIds: [proof.selection.sourceId],
            });
            expect(rule.citations).toHaveLength(1);
            expect(JSON.stringify(app.control.askPrompts.at(-1))).not.toContain(
              proof.selection.sourceId,
            );
            expect(app.control.askPrompts.at(-1)?.context).toContainEqual(
              expect.objectContaining({
                kind: 'EVIDENCE',
                sourceVersionId: initial.sourceVersionId,
                exactQuote: protocol.editions.before.passages[0],
              }),
            );
          }
          expect(
            rule.premises.find(({ name }: { name: string }) => name === 'delayMinutes')?.value ??
              null,
          ).toBe(journey.minutes === undefined ? delay : journey.minutes);
          if (journey.reason) expect(rule.reasons).toContain(journey.reason);
          else expect(rule.reasons).toEqual([]);
        }
        if (journey.assertPublishedCitation) {
          const response = await network(
            app.httpBase() + '/product-api/frontend/ask/answer-runs/' + runId,
            { headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken } },
          );
          expect(response.status).toBe(200);
          const answer = (await response.json()).answerRun as AskAnswerRunSnapshot;
          expect(answer.statements.flatMap((s) => s.citations)).toContainEqual(
            expect.objectContaining({
              sourceId: initial.sourceId,
              sourceVersionId: initial.sourceVersionId,
              evidenceId: initial.rootEvidenceId,
              exactQuote: protocol.editions.before.passages[0],
            }),
          );
          const baseEvidence = await pool.query(
            `SELECT e.evidence_id FROM frontend_ask.answer_attempt_evidence e
             JOIN frontend_ask.answer_run_attempts a ON a.attempt_id=e.attempt_id WHERE a.answer_run_id=$1`,
            [runId],
          );
          expect(baseEvidence.rows.map(({ evidence_id }) => evidence_id)).not.toContain(
            initial.rootEvidenceId,
          );
        }
        journeys.push({
          id: journey.id,
          date: rule?.grounding?.journey?.date?.isoDate ?? null,
          ticket,
          outcome: rule?.outcome ?? null,
          reason: journey.reason ?? null,
          policyCitations,
        });
        return;
      }
      asks.push({
        ticket,
        edition,
        delay,
        ticketInScope: membership ?? null,
        phase,
        outcome: rule?.outcome ?? null,
        policyCitations,
      });
    };

    await app.start('native', true);
    for (const ticket of tickets)
      await ordinary(
        ticket,
        'before',
        20,
        true,
        initial,
        oldProofs[ticket].selection,
        'FALSE',
        'before',
      );
    if (natural) {
      await ordinary(
        'single',
        'before',
        20,
        true,
        initial,
        oldSingle.selection,
        'FALSE',
        'before',
        {
          id: 'english-before',
          date: '2019-03-31',
          peerSelection: oldReturn.selection,
          question:
            'On 31 March 2019 I took GWR with a single ticket and arrived at Bristol 20 minutes late. Does this qualify for delay compensation?',
        },
      );
      await ordinary(
        'return',
        'before',
        20,
        true,
        initial,
        oldReturn.selection,
        'FALSE',
        'before',
        {
          id: 'korean-before',
          date: '2019-03-31',
          peerSelection: oldSingle.selection,
          question:
            '2019년 3월 31일 GWR 왕복 승차권으로 여행했고 브리스톨에 20분 늦게 도착했습니다. 지연 보상 기준을 충족하나요?',
        },
      );
      await ordinary(
        'single',
        'before',
        20,
        true,
        initial,
        oldSingle.selection,
        'UNKNOWN',
        'before',
        {
          id: 'too-new-for-old-edition',
          date: '2019-04-01',
          reason: 'GWR_POLICY_EDITION_OUTSIDE_JOURNEY_DATE',
          question:
            'On 1 April 2019 I took GWR with a single ticket and arrived 20 minutes late. Does this qualify?',
        },
      );
    }
    await app.actual.source(after, { sourceId: policy.sourceId, sensitivity: 'public' });
    const revised = await material(policy.sourceId);
    expect(revised.sourceVersionId).not.toBe(initial.sourceVersionId);
    await ordinary('single', 'after', 20, true, revised, oldSingle.selection, null, 'stale');
    if (natural)
      await ordinary('single', 'after', 20, true, revised, oldSingle.selection, null, 'stale', {
        id: 'awaiting-requalification',
        date: null,
        question:
          'On 1 April 2019 I took GWR with a single ticket and arrived 20 minutes late. Does this qualify?',
      });
    await app.stop();

    const newSingle = await createProof(revised, 'after', 'single');
    const newReturn = await createProof(revised, 'after', 'return');
    const newProofs = { single: newSingle, return: newReturn };
    if (useRows) await cutoverStorage(app.actual.projectId);
    expect(await runtime.findAffectedPolicyRules(actor)).toHaveLength(2);
    const evaluationCalls: { id: string; ticket: 'single' | 'return'; correct: number }[] = [];
    const profileDigest = surferDigest({
      name: 'gwr-historical-delay-repay',
      protocol: manifest.protocolSha256,
    });
    const register = (interrupt: boolean): SurferPolicyRuleEvaluator => ({
      profileDigest,
      proofs: proofPort(newSingle, newReturn),
      evaluate: async (_actor, target) => {
        const member = target.lineage.previous.artifactId;
        if (member !== 'gwr:single' && member !== 'gwr:return')
          throw Error('GWR profile received another rule.');
        const ticket = member === 'gwr:single' ? 'single' : 'return';
        expect(target.lineage.changedSources).toEqual([
          {
            sourceId: policy.sourceId,
            previousSourceVersionId: initial.sourceVersionId,
            currentSourceVersionId: revised.sourceVersionId,
          },
        ]);
        const proof = newProofs[ticket];
        const correct = await proof.evaluate();
        evaluationCalls.push({ id: target.evaluationId, ticket, correct });
        if (interrupt && ticket === 'single') throw Error('interruption after holdout settlement');
        return { status: 'QUALIFIED', proofId: proof.id };
      },
    });
    const schedule = (interrupt: boolean) => ({
      evaluator: register(interrupt),
      resolveActor: async () => actor,
      intervalMs: 300_000,
    });
    await app.start('native', false, undefined, schedule(true));
    await expect.poll(() => evaluationCalls.length, { timeout: 30_000 }).toBe(2);
    await app.stop();
    const pending = await runtime.createPolicyRequalificationWorker(register(false)).prepare(actor);
    expect(pending).toMatchObject({ targets: 2, replayed: true });
    expect(await runtime.findAffectedPolicyRules(actor)).toHaveLength(2);
    await app.start('native', true, undefined, schedule(false));
    await expect
      .poll(() => runtime.findAffectedPolicyRules(actor), { timeout: 30_000 })
      .toEqual([]);
    expect(evaluationCalls.map(({ ticket, correct }) => [ticket, correct])).toEqual([
      ['return', 16],
      ['single', 16],
      ['single', 16],
    ]);
    expect(evaluationCalls[1]!.id).toBe(evaluationCalls[2]!.id);
    for (const proof of Object.values(newProofs))
      expect(proof.metrics).toEqual({ localDispatches: 1, holdoutReads: 1 });
    const completed = await runtime
      .createPolicyRequalificationWorker(register(false))
      .resume(actor, pending!.workId);
    expect(completed).toMatchObject({ status: 'COMPLETED', ruleCount: 2, replayed: true });
    for (const ticket of tickets)
      await ordinary(
        ticket,
        'after',
        20,
        true,
        revised,
        newProofs[ticket].selection,
        'TRUE',
        'restored',
      );
    await ordinary('single', 'after', 14, true, revised, newSingle.selection, 'FALSE', 'restored');
    await ordinary('single', 'after', 15, true, revised, newSingle.selection, 'TRUE', 'restored');
    await ordinary(
      'single',
      'after',
      20,
      undefined,
      revised,
      newSingle.selection,
      'UNKNOWN',
      'restored',
    );
    if (natural) {
      const single = (
        id: string,
        question: string,
        date: string | null,
        expected: 'TRUE' | 'FALSE' | 'UNKNOWN',
        reason?: string,
        minutes: number | null = 20,
      ) =>
        ordinary('single', 'after', 20, true, revised, newSingle.selection, expected, 'restored', {
          id,
          question,
          date,
          reason,
          minutes,
          ...(reason ? {} : { peerSelection: newReturn.selection }),
        });
      await single(
        'english-after',
        'On 2019-04-01 I took Great Western Railway with a one-way ticket and arrived at Bristol 20 minutes late. Does this qualify?',
        '2019-04-01',
        'TRUE',
      );
      await ordinary(
        'return',
        'after',
        20,
        true,
        revised,
        newReturn.selection,
        'TRUE',
        'restored',
        {
          id: 'korean-after',
          date: '2019-04-01',
          peerSelection: newSingle.selection,
          question:
            '2019년 4월 1일 GWR 왕복 승차권으로 여행했고 목적지에 20분 늦게 도착했습니다. 지연 보상 대상인가요?',
        },
      );
      await single(
        'below-inclusive-boundary',
        'On 1 April 2019 I took GWR with a single ticket and arrived 14 minutes late. Does this qualify?',
        '2019-04-01',
        'FALSE',
        undefined,
        14,
      );
      await single(
        'inclusive-boundary',
        'On 1 April 2019 I took GWR with a single ticket, departed 30 minutes late and arrived 15 minutes late. Does this qualify?',
        '2019-04-01',
        'TRUE',
        undefined,
        15,
      );
      await ordinary(
        'single',
        'after',
        20,
        true,
        revised,
        newSingle.selection,
        privateArchive ? 'UNKNOWN' : 'FALSE',
        'restored',
        {
          id: 'pre-change-date-with-new-edition',
          date: '2019-03-31',
          question:
            'On 31 March 2019 I took GWR with a single ticket and arrived 20 minutes late. Does this qualify?',
          ...(privateArchive
            ? { reason: 'GWR_POLICY_EDITION_OUTSIDE_JOURNEY_DATE' }
            : { autoAttached: true }),
        },
      );
      await single(
        'outside-document-window',
        'On 4 April 2019 I took GWR with a single ticket and arrived 20 minutes late. Does this qualify?',
        '2019-04-04',
        'UNKNOWN',
        'GWR_POLICY_EDITION_OUTSIDE_JOURNEY_DATE',
      );
      await single(
        'missing-date',
        'I took GWR with a single ticket and arrived 20 minutes late. Does this qualify?',
        null,
        'UNKNOWN',
        'MISSING_OR_UNSUPPORTED_GWR_JOURNEY_DATE',
      );
      await single(
        'missing-ticket',
        'On 1 April 2019 I took GWR and arrived 20 minutes late. Does this qualify?',
        '2019-04-01',
        'UNKNOWN',
        'MISSING_GWR_TICKET',
      );
      await single(
        'missing-arrival',
        'On 1 April 2019 I took GWR with a single ticket and departed 20 minutes late. Does this qualify?',
        '2019-04-01',
        'UNKNOWN',
        'MISSING_OR_UNSUPPORTED_GWR_ARRIVAL_DELAY',
        null,
      );
      await single(
        'conflicting-dates',
        'I travelled on GWR on 31 March 2019 and 1 April 2019 with a single ticket and arrived 20 minutes late. Does this qualify?',
        null,
        'UNKNOWN',
        'AMBIGUOUS_GWR_JOURNEY_DATE',
      );
      await single(
        'booking-date-only',
        'I booked on 1 April 2019. I took GWR with a single ticket and arrived 20 minutes late. Does this qualify?',
        null,
        'UNKNOWN',
        'MISSING_OR_UNSUPPORTED_GWR_JOURNEY_DATE',
      );
    }
    let archivedPublication = null;
    if (history) {
      await ordinary(
        'single',
        'before',
        20,
        true,
        initial,
        oldSingle.selection,
        'FALSE',
        'restored',
        {
          id: 'archived-single-20',
          question:
            'On 31 March 2019 I took GWR with a single ticket and arrived 20 minutes late. Does this qualify?',
          date: '2019-03-31',
          archived: true,
        },
      );
      await ordinary(
        'return',
        'before',
        30,
        true,
        initial,
        oldReturn.selection,
        'TRUE',
        'restored',
        {
          id: 'archived-return-30',
          question:
            '2019년 3월 31일 GWR 왕복 승차권으로 여행했고 브리스톨에 30분 늦게 도착했습니다. 지연 보상 기준을 충족하나요?',
          date: '2019-03-31',
          archived: true,
        },
      );
      await ordinary('single', 'before', 20, true, initial, oldSingle.selection, null, 'stale', {
        id: 'archive-outside-date',
        question:
          'On 1 April 2019 I took GWR with a single ticket and arrived 20 minutes late. Does this qualify?',
        date: null,
      });
      await ordinary('single', 'before', 20, true, initial, newSingle.selection, null, 'stale', {
        id: 'archive-without-development',
        question:
          'On 31 March 2019 I took GWR with a single ticket and arrived 20 minutes late. Does this qualify?',
        date: null,
      });
      if (attachment) {
        const historicalQuestion =
          'On 31 March 2019 I took GWR with a single ticket and arrived 20 minutes late. Does this qualify?';
        app.control.askCitationCount = 2;
        try {
          await ordinary(
            'single',
            'after',
            20,
            true,
            revised,
            undefined,
            privateArchive ? null : 'FALSE',
            'restored',
            {
              id: 'automatic-latest-only',
              question: historicalQuestion,
              date: privateArchive ? null : '2019-03-31',
              ...(privateArchive ? {} : { autoAttached: true, assertPublishedCitation: true }),
            },
          );
        } finally {
          app.control.askCitationCount = undefined;
        }
        if (privateArchive)
          expect(JSON.stringify(app.control.askPrompts.at(-1))).not.toContain(
            initial.sourceVersionId,
          );
        const unrelated = await material(newSingle.selection.sourceId);
        await ordinary('single', 'after', 20, true, unrelated, undefined, null, 'stale', {
          id: 'automatic-without-selected-policy',
          question: historicalQuestion,
          date: null,
        });
      }
      app.control.onAsk = async () => {
        app.control.onAsk = async () => {};
        await app.actual.source(after + '\nA later version changed the current Source.', {
          sourceId: policy.sourceId,
          sensitivity: 'public',
        });
      };
      const changing = await app.post('/product-api/frontend/ask/questions', {
        schemaVersion: '1.0.0',
        clientRequestId: randomUUID(),
        idempotencyKey: randomUUID(),
        question:
          'On 31 March 2019 I took GWR with a single ticket and arrived 20 minutes late. Does this qualify?',
        mode: 'SOURCE_EXPLORATION',
        sourceSelections: [
          ...(attachment && !privateArchive ? [] : [oldSingle.selection]),
          {
            sourceId: policy.sourceId,
            sourceVersionId:
              attachment && !privateArchive ? revised.sourceVersionId : initial.sourceVersionId,
            evidenceIds: [
              attachment && !privateArchive ? revised.rootEvidenceId : initial.rootEvidenceId,
            ],
          },
        ],
      });
      expect(changing.code).toBe(200);
      const runId = changing.body.submission.answerRun.answerRunId;
      await expect
        .poll(
          async () =>
            (
              await pool.query(
                'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                [runId],
              )
            ).rows[0]?.state,
          { timeout: 25_000 },
        )
        .toBe('FAILED');
      const response = await network(
        app.httpBase() + '/product-api/frontend/ask/answer-runs/' + runId,
        { headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken } },
      );
      expect(response.status).toBe(200);
      const failed = (await response.json()).answerRun as AskAnswerRunSnapshot;
      expect(failed).toMatchObject({
        state: 'FAILED',
        failure: { code: 'STALE_VERSION' },
        statements: [],
      });
      archivedPublication = failed.failure?.code;
    }
    await app.stop();
    await writeFile(
      evidencePath,
      JSON.stringify(
        {
          storage: useRows ? 'ROWS' : 'LEGACY',
          caseProvenance: protocol.caseProvenance,
          protocolSha256: manifest.protocolSha256,
          profileDigest,
          effectiveDate: protocol.effectiveDate,
          oldScores,
          revisedScores: evaluationCalls.slice(0, 2).map(({ correct }) => correct),
          policyVersions: 2,
          resumedSameEvaluation: evaluationCalls[1]!.id === evaluationCalls[2]!.id,
          revisedLocalDispatches: 2,
          revisedLockedReads: 2,
          activated: 2,
          asks,
          ...(natural ? { journeys } : {}),
          ...(history ? { archivedPublication } : {}),
          ...(attachment
            ? {
                privateArchive,
                publishedAutomaticCitation: !privateArchive,
                developmentSentForAutomaticRule: false,
              }
            : {}),
          answerTransport: 'STUB',
          operatingWrites: 0,
          modelCalls: 0,
          observedClaimCases: 0,
        },
        null,
        2,
      ) + '\n',
      { flag: 'wx' },
    );
  }

  it.skipIf(!gwrPolicyEvidencePath)(
    'recovers a real GWR policy revision and applies it through ordinary Ask',
    () => verifyGwrPolicyRevision(gwrPolicyEvidencePath!),
    220_000,
  );
  it.skipIf(!gwrJourneyEvidencePath)(
    'grounds natural GWR journeys and applies only the current dated policy edition',
    () => verifyGwrPolicyRevision(gwrJourneyEvidencePath!, true),
    320_000,
  );
  it.skipIf(!gwrHistoryEvidencePath)(
    'recovers an authorized historical GWR rule with its selected source version',
    () => verifyGwrPolicyRevision(gwrHistoryEvidencePath!, true, true),
    360_000,
  );
  it.skipIf(!gwrAttachmentEvidencePath)(
    'attaches verified historical GWR evidence from the selected latest public policy',
    () => verifyGwrPolicyRevision(gwrAttachmentEvidencePath!, true, true, true),
    360_000,
  );

  it.skipIf(!railProfilesEvidencePath)(
    'applies two public rail policies through the same historical Ask path',
    async () => {
      type Operator = 'gwr' | 'greater-anglia';
      type Edition = 'before' | 'after';
      type Protocol = {
        editions: Record<Edition, GwrPolicyEdition & { source: string }>;
        sources: Record<string, { url: string; title?: string }>;
      };
      const execution = 'docs/implementation/surfer-2026-10-27/execution';
      const app = await setup();
      const actor = app.actual.request;
      const runtime = createSurferApplicationRuntime(pool);
      const sessions = new PostgresSurferSourceSession(pool);
      const readMaterial = (sourceId: string) =>
        sessions.withSnapshotV2(actor, async (session) => (await session.readMaterialV2(sourceId)).material);
      const select = (source: SurferSourceMaterial): AskSourceSelectionView => ({
        sourceId: source.sourceId,
        sourceVersionId: source.sourceVersionId,
        evidenceIds: [source.rootEvidenceId],
      });
      let snapshotId: string | null = null;
      async function prepare(operator: Operator, priorSensitivity: 'public' | 'private') {
        const protocol = JSON.parse(await readFile(`${execution}/u3-${operator}-policy-${operator === 'gwr' ? 'revision-' : ''}protocol.json`, 'utf8')) as Protocol;
        const document = (edition: Edition) => {
          if (operator === 'gwr')
            return readFile(`.data/surfer-u3-ordinary-ask/gwr-policy-revision-v1/${edition}.txt`, 'utf8');
          const { passages, source } = protocol.editions[edition];
          return [protocol.sources[source]!.title, ...passages].join('\n\n');
        };
        const before = await document('before');
        const stored = await app.actual.source(before, { sensitivity: priorSensitivity });
        const initial = await readMaterial(stored.sourceId);
        const proof = (material: SurferSourceMaterial, text: string, edition: Edition) => {
          const specification = protocol.editions[edition];
          return preparePolicyProof(app, runtime, material, text, specification.passages,
            (witness) => gwrDelayCorpus(specification, 'single', witness, operator), 16);
        };
        const old = await proof(initial, before, 'before');
        const prior = await old.evaluate();
        const memoryId = `${operator}:single`;
        const saved = await runtime.createLearningWorker(proofPort(old)).remember(actor, {
          schemaVersion: '1.0.0',
          contract: 'surfer.scoped-rule-memory.v1',
          memoryId,
          operationId: `rail:initial:${operator}`,
          proofId: old.id,
          expectedRevision: null,
          expectedActiveSnapshotId: snapshotId,
        });
        snapshotId = saved.snapshotId;
        return { operator, protocol, initial, old, prior, saved, memoryId, async revise() {
          const after = await document('after');
          await app.actual.source(after, { sourceId: stored.sourceId, sensitivity: 'public' });
          const current = await readMaterial(stored.sourceId);
          const next = await proof(current, after, 'after');
          const score = await next.evaluate();
          return { current, next, score };
        } };
      }
      const useRows = process.env.SHOTGUN_SURFER_GWR_POLICY_ROWS === '1';
      const privateArchive = process.env.SHOTGUN_SURFER_GWR_PRIVATE_ARCHIVE === '1';
      const gwrBefore = await prepare('gwr', 'public');
      const gaBefore = await prepare('greater-anglia', privateArchive ? 'private' : 'public');
      const gwr = { ...gwrBefore, ...(await gwrBefore.revise()) };
      const ga = { ...gaBefore, ...(await gaBefore.revise()) };
      const profiles = [gwr, ga];
      if (useRows) await cutoverStorage(app.actual.projectId);
      const worker = runtime.createLearningWorker(proofPort(...profiles.map(({ next }) => next)));
      const published = await worker.requalifyPolicies(actor, {
        schemaVersion: '1.0.0',
        contract: 'surfer.policy-rule-requalification-batch.v1',
        operationId: 'rail:requalify',
        expectedActiveSnapshotId: snapshotId!,
        replacements: profiles.map(({ saved, next }) => ({ policyParent: saved.artifact, proofId: next.id })),
      });
      expect(published.artifacts).toHaveLength(2);
      expect(await runtime.findAffectedPolicyRules(actor)).toHaveLength(0);
      await app.start('native', true);
      app.control.askCitationCount = 12;

      const observations: {
        id: string;
        rules: {
          domain: string;
          revision: number;
          outcome: SurferAskRule['outcome'];
          reasons: string[];
          date: string | null;
        }[];
        archivedCitation: Operator | null;
      }[] = [];
      const currentSources = profiles.map(({ current }) => select(current));
      const withProofs = [...currentSources, ...profiles.map(({ next }) => next.selection)];
      async function ask(
        id: string,
        question: string,
        sourceSelections: AskSourceSelectionView[],
        expected: Record<string, 'TRUE' | 'FALSE' | 'UNKNOWN'>,
        archived?: typeof profiles[number],
      ) {
        const result = await app.post('/product-api/frontend/ask/questions', {
          schemaVersion: '1.0.0',
          clientRequestId: randomUUID(),
          idempotencyKey: randomUUID(),
          question,
          mode: 'SOURCE_EXPLORATION',
          sourceSelections,
        });
        expect(result.code, id).toBe(200);
        const runId = result.body.submission.answerRun.answerRunId;
        const run = async () => (await pool.query(
          'SELECT state, failure_code, failure_message FROM frontend_ask.answer_runs WHERE answer_run_id=$1', [runId],
        )).rows[0];
        await expect.poll(async () => ['SUCCEEDED', 'FAILED'].includes((await run())?.state),
          { timeout: 25_000 }).toBe(true);
        const final = await run();
        expect(final.state, JSON.stringify({ id, ...final })).toBe('SUCCEEDED');
        const { context } = (await pool.query(
          'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1', [runId],
        )).rows[0] ?? {};
        const rules = (context?.packet?.rules ?? []) as SurferAskRule[];
        expect(Object.fromEntries(rules.map((rule) => [rule.memory.artifactId, rule.outcome])), id).toEqual(expected);
        const prompt = app.control.askPrompts.at(-1)!;
        const response = await network(app.httpBase() + '/product-api/frontend/ask/answer-runs/' + runId, {
          headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken },
        });
        expect(response.status).toBe(200);
        const answer = (await response.json()).answerRun as AskAnswerRunSnapshot;
        const citations = answer.statements.flatMap((statement) => statement.citations);
        for (const entry of profiles) {
          const quote = entry.protocol.editions.before.passages[0]!;
          const attached = entry === archived;
          expect(prompt.context.some((e) => e.kind === 'EVIDENCE' &&
            'sourceVersionId' in e && e.sourceVersionId === entry.initial.sourceVersionId)).toBe(attached);
          expect(citations.some((c) => c.sourceVersionId === entry.initial.sourceVersionId && c.exactQuote === quote)).toBe(attached);
          expect(JSON.stringify(prompt)).not.toContain(entry.old.selection.sourceId);
        }
        if (archived) {
          expect(rules[0]!.grounding?.journey?.archive).toMatchObject({
            source: { sourceId: archived.initial.sourceId, sourceVersionId: archived.initial.sourceVersionId },
            successor: { artifactId: archived.memoryId, revision: 2 },
            attachment: { developmentSourceIds: [archived.old.selection.sourceId] },
          });
          expect(rules[0]!.grounding?.journey?.date?.isoDate).toBe('2019-03-31');
          expect(rules[0]!.citations).toEqual([expect.objectContaining({
            sourceId: archived.initial.sourceId,
            sourceVersionId: archived.initial.sourceVersionId,
            evidenceId: archived.initial.rootEvidenceId,
            quote: archived.protocol.editions.before.passages[0],
          })]);
        }
        observations.push({ id, rules: rules.map((r) => ({
          domain: r.domain,
          revision: r.memory.revision,
          outcome: r.outcome,
          reasons: r.reasons,
          date: r.grounding?.journey?.date?.isoDate ?? null,
        })), archivedCitation: archived?.operator ?? null });
        return rules;
      }
      const question = (name: string, date: string) =>
        `On ${date} I took ${name} with a single ticket and arrived 20 minutes late. Does this qualify?`;
      await ask('gwr-historical', question('GWR', '2019-03-31'), currentSources, { [gwr.memoryId]: 'FALSE' }, gwr);
      await ask('anglia-historical', question('Greater Anglia', '2019-03-31'), currentSources,
        privateArchive ? {} : { [ga.memoryId]: 'FALSE' }, privateArchive ? undefined : ga);
      const [anglia] = await ask('anglia-april-10', question('Greater Anglia', '2019-04-10'), withProofs, { [ga.memoryId]: 'TRUE' });
      expect(anglia!.citations.filter((citation) => citation.sourceId === ga.current.sourceId).map(({ quote }) => quote)).toEqual(ga.protocol.editions.after.passages);
      const [western] = await ask('gwr-april-10', question('GWR', '2019-04-10'), withProofs, { [gwr.memoryId]: 'UNKNOWN' });
      expect(western!.reasons).toContain('GWR_POLICY_EDITION_OUTSIDE_JOURNEY_DATE');
      await ask('wrong-operator-source', question('Greater Anglia', '2019-03-31'),
        [select(gwr.current), gwr.next.selection], {});
      await ask('mixed-operator', question('GWR or Greater Anglia', '2019-03-31'), withProofs, {});
      await app.stop();
      await writeFile(railProfilesEvidencePath!, JSON.stringify({
        storage: useRows ? 'ROWS' : 'LEGACY',
        privateArchive,
        observations,
        scores: profiles.map(({ operator, prior, score, old, next }) => ({
          operator, before: prior, after: score, oldMetrics: old.metrics, newMetrics: next.metrics,
        })),
        answerTransport: 'STUB',
        modelCalls: 0,
        operatingWrites: 0,
        observedClaimCases: 0,
      }, null, 2) + '\n', { flag: 'wx' });
    },
    220_000,
  );

  async function verifyFarPolicyHistory(evidencePath: string, useCalculation = false, currentOnly = false) {
    const dataset = useCalculation ? 'far-calculation' : 'far-policy';
    const folder = `.data/surfer-u3-ordinary-ask/${dataset}-v1`;
    const protocolPath = `docs/implementation/surfer-2026-10-27/execution/u3-${dataset}-protocol.json`;
    const digest = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
    type Edition = { threshold: number; raw: string; rawSha256: string; excerptSha256: string; passages: string[] };
    const protocol = JSON.parse(await readFile(protocolPath, 'utf8')) as {
      caseProvenance: string;
      developmentOffsets: number[];
      lockedOffsets: number[];
      editions: Record<'before' | 'after', Edition>;
    };
    const app = await setup();
    const actor = app.actual.request;
    const appRuntime = createSurferApplicationRuntime(pool);
    const sessions = new PostgresSurferSourceSession(pool);
    const useRows = process.env.SHOTGUN_SURFER_FAR_POLICY_ROWS === '1';
    const privateArchive = process.env.SHOTGUN_SURFER_FAR_PRIVATE_ARCHIVE === '1';
    const privateCurrent = currentOnly && process.env.SHOTGUN_SURFER_FAR_PRIVATE_CURRENT === '1';
    const readEdition = async (name: 'before' | 'after') => {
      const edition = protocol.editions[name];
      const text = await readFile(`${folder}/${name}.txt`, 'utf8');
      expect(digest(text)).toBe(edition.excerptSha256);
      expect(digest(await readFile(`${folder}/${edition.raw}`))).toBe(edition.rawSha256);
      return { ...edition, text };
    };
    const before = await readEdition('before');
    const after = await readEdition('after');
    const initial = await app.actual.source(before.text, { sensitivity: privateArchive ? 'private' : 'public' });
    const material = () => sessions.withSnapshotV2(actor, async (session) =>
      (await session.readMaterialV2(initial.sourceId)).material);
    const initialMaterial = await material();
    function prepare(source: SurferSourceMaterial, edition: Edition & { text: string }) {
      return preparePolicyProof(app, appRuntime, source, edition.text, edition.passages, (witness) =>
        (seed, scope) => {
          const datasetId = 'far-mpt:' + surferDigest({ seed, threshold: edition.threshold }).slice(7, 39);
          const cases = (partition: 'development' | 'locked', offsets: number[]): SurferLearningCase[] =>
            offsets.map((offset, index) => ({
              schemaVersion: '1.0.0',
              caseId: `${datasetId}:${partition}:${index}`,
              eventGroup: `${datasetId}:${partition}:scenario-${index}`,
              domain: farMicroPurchaseDomain,
              scope,
              features: { [farAmountField]: { value: edition.threshold + offset, unit: 'USD' } },
              observedOutcome: offset <= 0,
              witnesses: [witness],
            }));
          return authoredPolicyCorpus('far-mpt-authored-v1', datasetId, farMicroPurchaseDomain, scope,
            cases('development', protocol.developmentOffsets),
            cases('locked', protocol.lockedOffsets));
        }, 16);
    }
    const old = await prepare(initialMaterial, before);
    const beforeCorrect = await old.evaluate();
    const memoryId = 'far:standard-mpt';
    const saved = await appRuntime.createLearningWorker(proofPort(old)).remember(actor, {
      schemaVersion: '1.0.0',
      contract: 'surfer.scoped-rule-memory.v1',
      memoryId,
      operationId: 'far:initial',
      proofId: old.id,
      expectedRevision: null,
      expectedActiveSnapshotId: null,
    });
    await app.actual.source(after.text, {
      sourceId: initial.sourceId, sensitivity: privateCurrent ? 'private' : 'public',
    });
    const revised = await material();
    expect(revised.sourceVersionId).not.toBe(initialMaterial.sourceVersionId);
    const newProof = await prepare(revised, after);
    const afterCorrect = await newProof.evaluate();
    if (useRows) await cutoverStorage(app.actual.projectId);
    const worker = appRuntime.createLearningWorker(proofPort(newProof));
    expect(await appRuntime.findAffectedPolicyRules(actor)).toHaveLength(1);
    const qualified = await worker.requalifyPolicies(actor, {
      schemaVersion: '1.0.0',
      contract: 'surfer.policy-rule-requalification-batch.v1',
      operationId: 'far:requalify',
      expectedActiveSnapshotId: saved.snapshotId,
      replacements: [{ policyParent: saved.artifact, proofId: newProof.id }],
    });
    expect(qualified.artifacts).toEqual([expect.objectContaining({ artifactId: memoryId, revision: 2 })]);
    expect(await appRuntime.findAffectedPolicyRules(actor)).toHaveLength(0);
    await app.start('native', true);
    app.control.askCitationCount = 3;
    const selected = {
      sourceId: revised.sourceId, sourceVersionId: revised.sourceVersionId, evidenceIds: [revised.rootEvidenceId],
    };
    const withProof = [selected, newProof.selection];
    const question = (date: string, amount: string) =>
      `As of ${date}, under FAR 2.101, an ordinary domestic supply purchase with no special threshold has an aggregate amount of USD ${amount}. Is it within the micro-purchase threshold?`;
    async function submit(query: string, sourceSelections: AskSourceSelectionView[]) {
      const request = await app.post('/product-api/frontend/ask/questions', {
        schemaVersion: '1.0.0',
        clientRequestId: randomUUID(),
        idempotencyKey: randomUUID(),
        question: query,
        mode: 'SOURCE_EXPLORATION',
        sourceSelections,
      });
      expect(request.code).toBe(200);
      const id = request.body.submission.answerRun.answerRunId;
      await expect.poll(async () => ['SUCCEEDED', 'FAILED'].includes((await pool.query(
        'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1', [id],
      )).rows[0]?.state), { timeout: 25_000 }).toBe(true);
      const response = await network(app.httpBase() + '/product-api/frontend/ask/answer-runs/' + id, {
        headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken },
      });
      expect(response.status).toBe(200);
      return { id, answer: (await response.json()).answerRun as AskAnswerRunSnapshot };
    }
    const observations: {
      id: string;
      outcome: SurferAskRule['outcome'] | null;
      date: string | null;
      amount: number | null;
      historicalCitation: boolean;
      reasons: string[];
      calculation?: NonNullable<ReturnType<typeof readSurferDatedPolicy>>['calculation'];
      selectedPublicPolicyOnly?: true;
    }[] = [];
    async function ask(
      id: string,
      query: string,
      selections: AskSourceSelectionView[],
      expected: SurferAskRule['outcome'] | null,
      historicalCitation = false,
      expectedCalculation?: readonly [amountCents: number, limitCents: number],
      selectedPublicPolicyOnly = false,
    ) {
      const result = await submit(query, selections);
      expect(result.answer.state, JSON.stringify({ id, failure: result.answer.failure })).toBe('SUCCEEDED');
      const row = (await pool.query(
        'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1', [result.id],
      )).rows[0];
      const rules = (row?.context?.packet?.rules ?? []) as SurferAskRule[];
      expect(rules, id).toHaveLength(expected === null ? 0 : 1);
      const rule = rules[0];
      expect(rule?.outcome ?? null, id).toBe(expected);
      const dated = readSurferDatedPolicy(rule?.grounding);
      const prompt = app.control.askPrompts.at(-1)!;
      expect(prompt.interpretationMemory?.learnedRules?.[0]?.outcome ?? null).toBe(expected);
      const finalCitations = result.answer.statements.flatMap(({ citations }) => citations);
      expect(finalCitations.some((citation) => citation.sourceVersionId === initialMaterial.sourceVersionId &&
        citation.exactQuote === before.passages[0])).toBe(historicalCitation);
      expect(prompt.context.some((part) => 'sourceVersionId' in part &&
        part.sourceVersionId === initialMaterial.sourceVersionId)).toBe(historicalCitation);
      expect(JSON.stringify(prompt)).not.toContain(old.selection.sourceId);
      if (rule) {
        expect(rule.grounding?.revision).toBe('surfer.ask-dated-policy.v1');
        expect(rule.memory.artifactId).toBe(memoryId);
      }
      if (historicalCitation) {
        expect(rule!.memory.revision).toBe(1);
        expect(dated?.archive).toMatchObject({
          source: { sourceId: initialMaterial.sourceId, sourceVersionId: initialMaterial.sourceVersionId },
          successor: { artifactId: memoryId, revision: 2 },
          attachment: { developmentSourceIds: [old.selection.sourceId] },
        });
        expect(rule!.citations).toHaveLength(1);
        expect(JSON.stringify(prompt)).not.toContain(saved.snapshotId);
      } else expect(dated?.archive).toBeUndefined();
      const amount = rule?.premises[0]?.value;
      if (expectedCalculation) {
        const [amountCents, limitCents] = expectedCalculation;
        expect(dated?.calculation).toEqual({ operator: 'LTE', unit: 'USD', amountCents, limitCents });
        expect(result.answer.statements[0]?.text).toContain(
          (amountCents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        );
        expect(result.answer.statements[0]?.text).toContain(expected === 'TRUE' ? 'is within' : 'exceeds');
        expect(finalCitations).toHaveLength(1);
        expect(finalCitations[0]?.sourceVersionId).toBe(
          historicalCitation ? initialMaterial.sourceVersionId : revised.sourceVersionId,
        );
        expect(finalCitations[0]?.exactQuote).toContain('does not exceed the micro-purchase threshold');
      } else expect(dated?.calculation).toBeUndefined();
      if (selectedPublicPolicyOnly) {
        expect(dated?.developmentSourceId).toBe(newProof.selection.sourceId);
        expect(rule?.citations).toHaveLength(1);
        expect(dated?.policyCitationIndexes).toEqual([0]);
        expect(row?.context?.packet?.sources).toEqual(expect.arrayContaining([
          expect.objectContaining({
            sourceId: newProof.selection.sourceId,
            sourceVersionId: newProof.selection.sourceVersionId,
          }),
        ]));
        expect(JSON.stringify(prompt)).not.toContain(newProof.selection.sourceId);
        const modelEvidence = prompt.context.filter((part) => part.kind === 'EVIDENCE');
        expect(modelEvidence).toHaveLength(1);
        expect(revised.scope.sensitivity).toBe('public');
        expect(modelEvidence[0]).toMatchObject({
          sourceId: revised.sourceId, sourceVersionId: revised.sourceVersionId, exactQuote: after.text,
        });
      } else expect(dated?.developmentSourceId).toBeUndefined();
      observations.push({
        id, outcome: rule?.outcome ?? null, date: dated?.date?.isoDate ?? null,
        amount: typeof amount === 'number' ? amount : null,
        historicalCitation, reasons: rule?.reasons ?? [],
        ...(dated?.calculation ? { calculation: dated.calculation } : {}),
        ...(selectedPublicPolicyOnly ? { selectedPublicPolicyOnly: true as const } : {}),
      });
      return rule;
    }
    if (privateCurrent) {
      await ask('private-current-only', question('2025-10-01', '12,876.42'), [selected], null);
      await ask('private-current-explicit-development', question('2025-10-01', '12,876.42'),
        withProof, 'TRUE', false, [1_287_642, 1_500_000]);
      await app.stop();
      await writeFile(evidencePath, JSON.stringify({
        storage: useRows ? 'ROWS' : 'LEGACY', privateCurrent, observations,
        answerTransport: 'STUB', modelCalls: 0, operatingWrites: 0,
      }, null, 2) + '\n', { flag: 'wx' });
      return;
    }
    await ask('before-effective', question('2025-09-30', '12,000'), [selected], privateArchive ? null : 'FALSE', !privateArchive);
    await ask('old-exact-limit', question('2025-09-30', '10,000.00'), [selected], privateArchive ? null : 'TRUE', !privateArchive);
    const effective = await ask('on-effective', question('2025-10-01', '12,000'), withProof, 'TRUE');
    expect(effective!.citations.filter((citation) => citation.sourceId === revised.sourceId).map(({ quote }) => quote)).toEqual(after.passages);
    await ask('new-exact-limit-ko',
      '2025-10-01 기준, FAR 2.101에서 별도 기준이 적용되지 않는 미국 내 일반 물품 구매의 총액은 USD 15,000.00입니다. 소액구매 기준 이내인가요?',
      withProof, 'TRUE');
    await ask('new-one-cent-over', question('2025-10-01', '15,000.01'), withProof, 'FALSE');
    if (useCalculation) {
      app.control.askAnswer = 'Stub outcome conflicts with the source comparison.';
      await ask('unobserved-amount', question('2025-10-01', '12,876.42'), withProof, 'TRUE', false,
        [1_287_642, 1_500_000]);
      await ask('unobserved-amount-before', question('2025-09-30', '12,876.42'), [selected],
        privateArchive ? null : 'FALSE', !privateArchive, privateArchive ? undefined : [1_287_642, 1_000_000]);
      await ask('outside-training-range', question('2025-10-01', '120,000.01'), withProof, 'FALSE', false,
        [12_000_001, 1_500_000]);
      if (currentOnly) {
        await ask('current-public-only-unobserved', question('2025-10-01', '12,876.42'),
          [selected], 'TRUE', false, [1_287_642, 1_500_000], true);
        await ask('current-public-only-observed', question('2025-10-01', '15,000'),
          [selected], 'TRUE', false, [1_500_000, 1_500_000], true);
        await ask('current-public-only-over', question('2025-10-01', '15,000.01'),
          [selected], 'FALSE', false, [1_500_001, 1_500_000], true);
        await ask('current-public-only-exception', question('2025-10-01', '12,876.42')
          .replace('with no special threshold', 'for emergency response'), [selected], null);
      }
      app.control.askAnswer = undefined;
    } else {
      const unobserved = await ask('unobserved-amount', question('2025-10-01', '12,876.42'), withProof, 'UNKNOWN');
      expect(unobserved!.reasons).toContain('UNOBSERVED_VALUE:aggregateAmount');
    }
    const invalidDate = await ask('outside-documented-window', question('2024-09-30', '12,000'), withProof, 'UNKNOWN');
    expect(invalidDate!.reasons).toContain('FAR_POLICY_EDITION_OUTSIDE_REFERENCE_DATE');
    for (const [id, from, to] of [
      ['foreign-currency', 'USD', 'CAD'],
      ['line-item-not-aggregate', 'aggregate amount', 'line-item amount'],
      ['exception-applies', 'with no special threshold', 'for emergency response'],
      ['ambiguous-date-role', 'As of 2025-10-01', 'Ordered 2025-10-01 and invoiced 2025-09-30'],
    ]) {
      const unsupported = await ask(id!, question('2025-10-01', '12,000').replace(from!, to!), withProof, 'UNKNOWN');
      expect(unsupported!.reasons).toContain('FAR_POLICY_QUESTION_UNRESOLVED');
    }
    await ask('current-policy-not-selected', question('2025-09-30', '12,000'), [newProof.selection], null);
    let publication: string | null = null;
    const revalidateDevelopment = currentOnly && !useRows;
    if (!privateArchive) {
      app.control.onAsk = async () => {
        app.control.onAsk = async () => {};
        if (revalidateDevelopment) {
          await app.actual.source('The previously qualified evaluation source has been revised.', {
            sourceId: newProof.selection.sourceId, sensitivity: 'private',
          });
        } else {
          await app.actual.source(after.text + '\nLater edition.', {
            sourceId: initial.sourceId, sensitivity: 'public',
          });
        }
      };
      const changed = await submit(question(currentOnly ? '2025-10-01' : '2025-09-30',
        useCalculation ? '12,876.42' : '12,000'), [selected]);
      expect(changed.answer).toMatchObject({
        state: 'FAILED', failure: { code: 'STALE_VERSION' }, statements: [],
      });
      publication = changed.answer.failure?.code ?? null;
      if (revalidateDevelopment)
        await ask('current-after-development-revision', question('2025-10-01', '12,876.42'),
          [selected], null);
    }
    await app.stop();
    await writeFile(evidencePath, JSON.stringify({
      storage: useRows ? 'ROWS' : 'LEGACY', privateArchive, caseProvenance: protocol.caseProvenance,
      beforeCorrect, afterCorrect, oldMetrics: old.metrics, newMetrics: newProof.metrics,
      observations, publication, answerTransport: 'STUB', modelCalls: 0, operatingWrites: 0,
      observedPurchaseCases: 0,
      ...(currentOnly ? { publicationChangedSource: revalidateDevelopment ? 'DEVELOPMENT' : 'POLICY' } : {}),
    }, null, 2) + '\n', { flag: 'wx' });
  }

  it.skipIf(!farPolicyEvidencePath)(
    'resolves the FAR micro-purchase threshold through the dated policy history path',
    () => verifyFarPolicyHistory(farPolicyEvidencePath!),
    220_000,
  );

  it.skipIf(!farCalculationEvidencePath)(
    'computes unseen FAR amounts from the dated source comparator',
    () => verifyFarPolicyHistory(farCalculationEvidencePath!, true),
    220_000,
  );

  it.skipIf(!farCurrentOnlyEvidencePath)(
    'computes FAR amounts with only the selected public current edition',
    () => verifyFarPolicyHistory(farCurrentOnlyEvidencePath!, true, true),
    220_000,
  );

  it('does not persist an indexed FAR candidate for an unrelated public source', async () => {
    const registered = await createSurferSourceFixture(pool, principalId);
    const source = await registered.source(
      'Micro-purchase threshold. Micro-purchase threshold means USD 10,000.',
      { sensitivity: 'public' },
    );
    const input = {
      projectId: registered.request.projectId,
      sourceId: source.sourceId,
      sourceVersionId: source.sourceVersionId,
      revisionId: source.revisionId!,
      accessScope: ['owner'],
      sensitivity: 'public',
      dataClassification: 'source-content',
      evidenceCount: source.evidenceIds.length,
      reusedCount: 0,
    } as const;
    expect(source.evidenceIds.length).toBeGreaterThan(0);
    await prepareIndexedFarPdfPolicy(pool, input);
    await prepareIndexedFarPdfPolicy(pool, input);
    const { rows } = await pool.query(
      'SELECT evidence_id FROM frontend_ask.surfer_section_policy_candidates WHERE project_id=$1',
      [input.projectId],
    );
    expect(rows).toEqual([]);
  });

  it.skipIf(!farPdfEvidencePath)('uses original public FAR PDFs in a fresh project and checks their revision', async () => {
    const folder = '.data/surfer-u3-ordinary-ask/u3-five-turns-v1';
    const live = process.env.SHOTGUN_SURFER_FAR_PDF_LIVE === '1'
      ? { cases: new Map<string, string[]>(), attempts: [], fullPolicy: {
          resultPath: farPdfEvidencePath!, maximumOutputTokens: 1300, maximumRequestBytes: 32768,
        } } satisfies LiveAsk
      : undefined;
    const app = await setup(false, false, false, false, live);
    await app.start('native', true);
    const upload = async (year: '2024' | '2025', requestedSourceId?: string) => {
      const bytes = new Uint8Array(await readFile(`${folder}/${year}.pdf`));
      const hash = createHash('sha256').update(bytes).digest('hex');
      const start = performance.now();
      const submitted = await app.submit({
        fileName: `FAR-2.101-${year}.pdf`, mediaType: 'application/pdf', bytes,
        requestedClassification: 'public', requestedSourceId,
      });
      const id = submitted.submission.submissionId;
      await expect.poll(async () => (
        await pool.query('SELECT state FROM source_product.intake_submissions WHERE submission_id=$1', [id])
      ).rows[0]?.state, { timeout: 60_000 }).toBe('SUCCEEDED');
      const source = (await pool.query(
        'SELECT produced_source_id AS "sourceId", produced_source_version_id AS "sourceVersionId" FROM source_product.intake_submission_items WHERE submission_id=$1', [id],
      )).rows[0];
      await expect.poll(async () => (
        await pool.query('SELECT state FROM source_product.source_stage3_progress WHERE source_version_id=$1', [source.sourceVersionId])
      ).rows[0]?.state, { timeout: 60_000 }).toBe('STAGE3_COMPLETED');
      const sessions = new PostgresSurferSourceSession(pool);
      const { material } = await sessions.withSnapshotV2(app.actual.request, (s) => s.readMaterialV2(source.sourceId));
      expect(material.sourceContentHash).toBe('sha256:' + hash);
      expect(material.scope.sensitivity).toBe('public');
      const spans = material.evidence.filter((e) => e.nodeKind === 'paragraph' &&
        /micro-purchase\s+threshold\.\s+Micro-purchase\s+threshold\s+means/u.test(e.quote.exact));
      expect(spans, JSON.stringify(material.evidence.map(({pointer,nodeKind,quote}) => ({
        pointer,nodeKind,text: quote.exact.includes('Micro-purchase threshold') ? quote.exact.slice(0,150) : undefined,
      })).filter((x) => x.text))).toHaveLength(1);
      return { source, hash, elapsedMs: Math.round(performance.now() - start), span: spans[0]! };
    };
    const storedCandidates = async () => Number((await pool.query(
      'SELECT count(*) FROM frontend_ask.surfer_section_policy_candidates WHERE project_id=$1', [app.actual.projectId],
    )).rows[0]?.count);
    const ask = async (
      record: Awaited<ReturnType<typeof upload>>, date: string, amount: string, expected: string,
      exception = false, cited = record,
    ) => {
      const question = `As of ${date}, under FAR 2.101, an ordinary domestic supply purchase ${exception ? 'for emergency response' : 'with no special threshold'} has an aggregate amount of USD ${amount}. Is it within the micro-purchase threshold?`;
      if (live) live.cases.set(question, cited === record
        ? [record.span.quote.exact] : [record.span.quote.exact, cited.span.quote.exact]);
      const start = performance.now();
      const res = await app.post('/product-api/frontend/ask/questions', {
        schemaVersion: '1.0.0', clientRequestId: randomUUID(), idempotencyKey: randomUUID(),
        mode: 'SOURCE_EXPLORATION', question,
        sourceSelections: [{ ...record.source, evidenceIds: live ? [record.span.evidenceId] : [] }],
      });
      expect(res.code, JSON.stringify(res.body)).toBe(200);
      const runId = res.body.submission.answerRun.answerRunId;
      await expect.poll(async () => ['SUCCEEDED', 'FAILED'].includes((await pool.query(
        'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1', [runId],
      )).rows[0]?.state), { timeout: 60_000 }).toBe(true);
      const response = await network(app.httpBase() + '/product-api/frontend/ask/answer-runs/' + runId, {
        headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken },
      });
      expect(response.status).toBe(200);
      const answer = (await response.json()).answerRun as AskAnswerRunSnapshot;
      expect(answer.state, JSON.stringify(answer.failure)).toBe('SUCCEEDED');
      expect(answer.statements[0]?.text).toContain(expected);
      const citations = answer.statements.flatMap((s) => s.citations);
      expect(citations).toEqual([expect.objectContaining({
        sourceId: cited.source.sourceId, sourceVersionId: cited.source.sourceVersionId,
        evidenceId: cited.span.evidenceId, pageNumbers: [16],
      })]);
      const persisted = (await pool.query(
        'SELECT context FROM frontend_ask.surfer_memory_context WHERE answer_run_id=$1', [runId],
      )).rows[0]?.context;
      const archived = cited !== record;
      expect(persisted.sectionPolicies).toHaveLength(archived ? 2 : 1);
      if (archived) expect(persisted.farPdfArchive).toMatchObject({ date, evidenceId: cited.span.evidenceId });
      else expect(persisted.farPdfArchive).toBeUndefined();
      expect(persisted.packet?.rules?.length ?? 0).toBe(0);
      return { runId, date, amount, text: answer.statements[0]?.text, page: citations[0]!.pageNumbers![0],
        elapsedMs: Math.round(performance.now() - start),
        candidate: persisted.sectionPolicies.find((p: { evidenceId: string }) => p.evidenceId === cited.span.evidenceId).revision,
        archived };
    };
    expect(await storedCandidates()).toBe(0);
    if (!live) app.control.askAnswer = 'The transport stub supplied an unrelated reply.';
    const before = await upload('2024');
    await expect.poll(storedCandidates, { timeout: 30_000 }).toBe(1);
    const candidatesAfterUpload = await storedCandidates();
    const candidatePins = async () => (await pool.query(
      'SELECT digest,xmin::text AS insert_tx FROM frontend_ask.surfer_section_policy_candidates WHERE project_id=$1',
      [app.actual.projectId],
    )).rows;
    const initialPins = await candidatePins();
    if (!live) await prepareIndexedFarPdfPolicy(pool, {
      projectId: app.actual.projectId, ...before.source, revisionId: before.span.revisionId,
      evidenceCount: 1, reusedCount: 1, accessScope: before.span.accessScope,
      sensitivity: 'public', dataClassification: 'source-content',
    });
    expect(await candidatePins()).toEqual(initialPins);
    await app.stop();
    await app.start('native', true);
    expect(await storedCandidates()).toBe(1);
    const oldResult = await ask(before, '2025-09-30', '12,876.42', 'exceeds');
    expect(await candidatePins()).toEqual(initialPins);
    expect(await storedCandidates()).toBe(1);
    const after = await upload('2025', before.source.sourceId);
    expect(after.source.sourceId).toBe(before.source.sourceId);
    expect(after.source.sourceVersionId).not.toBe(before.source.sourceVersionId);
    await expect.poll(storedCandidates, { timeout: 30_000 }).toBe(2);
    const newResult = await ask(after, '2025-10-01', '12,876.42', 'is within');
    const historicalResult = await ask(after, '2025-09-30', '12,876.43', 'exceeds', false, before);
    const results = [oldResult, newResult, historicalResult];
    if (!live) {
      results.push(await ask(after, '2025-10-01', '15,000.01', 'exceeds'));
      results.push(await ask(after, '2025-10-01', '12,876.42', 'do not establish', true));
      const prior = await network(app.httpBase() + '/product-api/frontend/ask/answer-runs/' + oldResult.runId, {
        headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken },
      });
      expect(prior.status).toBe(200);
      const oldAnswer = (await prior.json()).answerRun as AskAnswerRunSnapshot;
      expect(oldAnswer.statements[0]?.citations[0]?.sourceVersionId).toBe(before.source.sourceVersionId);
      results.push(await ask(before, '2025-09-30', '12,901.23', 'exceeds'));
      results.push(await ask(after, '2025-10-01', '15,000.00', 'is within'));
      results.push(await ask(before, '2025-09-30', '10,000.00', 'is within'));
      results.push(await ask(after, '2025-11-01', '12,876.42', 'do not establish'));
    }
    expect(await storedCandidates()).toBe(2);
    if (!live) {
      await pool.query("UPDATE evidence.spans SET sensitivity='restricted' WHERE evidence_id=$1", [before.span.evidenceId]);
      results.push(await ask(after, '2025-09-30', '12,876.44', 'do not establish'));
      // The subsequent browser cases use the original public access scope.
      await pool.query("UPDATE evidence.spans SET sensitivity='public' WHERE evidence_id=$1", [before.span.evidenceId]);
    }
    let browserMs: number | null = null;
    const browserSamples: number[] = [];
    if (process.env.SHOTGUN_SURFER_FAR_PDF_BROWSER === '1') {
      const { chromium, expect: browserExpect } = await import('@playwright/test');
      const browser = await chromium.launch({ headless: true });
      try {
        const context = await browser.newContext();
        await context.addCookies([{ name: 'shotgun_session', value: app.actual.session.sessionToken, url: app.httpBase() }]);
        const page = await context.newPage();
        await page.goto(app.httpBase() + '/ask');
        const mode = page.getByRole('combobox', { name: 'Ask mode' });
        await mode.selectOption('SOURCE_EXPLORATION', { timeout: 12_000 });
        await page.getByRole('checkbox', { name: /FAR-2\.101-2025\.pdf/i }).check({ timeout: 12_000 });
        for (let i = 0; i < 6; i++) {
          const historical = i % 2 !== 0;
          const date = historical ? '2025-09-30' : '2025-10-01';
          const amount = `13,731.${String(10 + i)}`;
          const question = `As of ${date}, under FAR 2.101, an ordinary domestic supply purchase with no special threshold has an aggregate amount of USD ${amount}. Is it within the micro-purchase threshold?`;
          if (i) {
            await page.goto(app.httpBase() + '/ask');
            await mode.selectOption('SOURCE_EXPLORATION', { timeout: 12_000 });
            await page.getByRole('checkbox', { name: /FAR-2\.101-2025\.pdf/i }).check({ timeout: 12_000 });
          }
          await page.getByRole('textbox', { name: 'Question', exact: true }).fill(question);
          const started = performance.now();
          await page.getByRole('button', { name: 'Submit question' }).click();
          await browserExpect(page.getByText(`USD ${amount} ${historical ? 'exceeds' : 'is within'}`, { exact: false }).last()).toBeVisible({ timeout: 45_000 });
          await browserExpect(page.getByText(/p(?:age)?\.?\s*16|16쪽/i).first()).toBeVisible({ timeout: 15_000 });
          browserSamples.push(Math.round(performance.now() - started));
        }
        browserMs = browserSamples[0]!;
      } finally {
        await browser.close();
      }
    }
    await app.stop();
    await writeFile(farPdfEvidencePath!, JSON.stringify({
      documents: [{ edition: 2024, sha256: before.hash, intakeMs: before.elapsedMs },
        { edition: 2025, sha256: after.hash, intakeMs: after.elapsedMs }],
      results: results.map(({ runId: _runId, ...result }) => result),
      candidatesAfterUpload, candidatesAfterQueries: 2, activeLearningRules: 0,
      sameSourceRevisionChanged: true, historicalAnswerPreserved: !live, restartedBeforeFirstAsk: true,
      intakeReplayPreservedCandidate: !live,
      answerTransport: live ? 'LIVE' : 'STUB',
      modelCalls: live?.attempts.length ?? 0, statuses: live?.attempts.map(({ status }) => status) ?? [],
      operatingWrites: 0, testProcessPeakRssMiB: process.resourceUsage().maxRSS / 1024,
      browserMs, browserSamples,
    }, null, 2) + '\n', { flag: 'wx' });
    if (live) expect(live.attempts.map(({ status }) => status)).toEqual([200, 200, 200]);
  }, 240_000);

  async function runPublicPolicyAsk(
    entries: readonly (readonly [string, string])[],
    questions: readonly string[],
    live: LiveAsk,
    resultPath: string,
    protocolSha256: string,
  ) {
    const hash = (value: string) => createHash('sha256').update(value).digest('hex');
    const app = await setup(false, false, false, false, live);
    const sessions = new PostgresSurferSourceSession(pool);
    const selected = new Map<string, AskSourceSelectionView>();
    for (const [name, text] of entries) {
      const stored = await app.actual.source(text, { sensitivity: 'public' });
      const material = await sessions.withSnapshotV2(
        app.actual.request,
        async (session) => (await session.readMaterialV2(stored.sourceId)).material,
      );
      const rootEvidence = material.evidence.find(
        (record) => record.evidenceId === material.rootEvidenceId,
      );
      expect(hash(rootEvidence!.quote.exact)).toBe(hash(text));
      selected.set(name, {
        sourceId: stored.sourceId,
        sourceVersionId: stored.sourceVersionId,
        evidenceIds: [material.rootEvidenceId],
      });
    }
    await writeFile(resultPath + '.dispatched', protocolSha256 + '\n', {
      flag: 'wx',
    });
    await app.start('default', true);
    const answers = [];
    for (const question of questions) {
      const submitted = await app.post('/product-api/frontend/ask/questions', {
        schemaVersion: '1.0.0',
        clientRequestId: randomUUID(),
        idempotencyKey: randomUUID(),
        question,
        mode: 'SOURCE_EXPLORATION',
        sourceSelections: [...selected.values()],
      });
      expect(submitted.code).toBe(200);
      const runId = submitted.body.submission.answerRun.answerRunId as string;
      await expect
        .poll(
          async () =>
            (
              await pool.query(
                'SELECT state FROM frontend_ask.answer_runs WHERE answer_run_id=$1',
                [runId],
              )
            ).rows[0]?.state,
          { timeout: 45_000 },
        )
        .toMatch(/^(SUCCEEDED|FAILED)$/u);
      const response = await network(
        app.httpBase() + '/product-api/frontend/ask/answer-runs/' + runId,
        {
          headers: { cookie: 'shotgun_session=' + app.actual.session.sessionToken },
        },
      );
      expect(response.status).toBe(200);
      const result = (await response.json()).answerRun as AskAnswerRunSnapshot;
      const text = result.statements.map((statement) => statement.text).join('\n');
      const citations = result.statements.flatMap((statement) => statement.citations);
      const citedDocuments = new Set<string>();
      for (const citation of citations) {
        for (const [name, pin] of selected) {
          if (
            citation.sourceId === pin.sourceId &&
            citation.sourceVersionId === pin.sourceVersionId &&
            citation.evidenceId === pin.evidenceIds[0]
          )
            citedDocuments.add(name);
        }
      }
      const attempt = (
        await pool.query(
          `SELECT attempt.provider_response_id, run.input_tokens, run.output_tokens
           FROM frontend_ask.answer_run_attempts AS attempt
           JOIN frontend_ask.answer_runs AS run USING (answer_run_id)
           WHERE attempt.answer_run_id=$1`,
          [runId],
        )
      ).rows[0];
      answers.push({
        state: result.state,
        text,
        citedDocuments: [...citedDocuments].sort(),
        citationCount: citations.length,
        providerResponseObserved: Boolean(attempt?.provider_response_id),
        inputTokens: attempt?.input_tokens ?? null,
        outputTokens: attempt?.output_tokens ?? null,
      });
    }
    return answers;
  }

  it.skipIf(!ttcFullEvidencePath)(
    'extracts two full TTC documents and tests natural questions through actual isolated Ask',
    async () => {
      const pathRoot = '.data/surfer-u3-ordinary-ask/ttc-full-v1';
      const protocolPath =
        'docs/implementation/surfer-2026-10-27/execution/u3-ttc-full-policy-protocol.json';
      const protocolText = await readFile(protocolPath, 'utf8');
      const hash = (value: string) => createHash('sha256').update(value).digest('hex');
      const protocol = JSON.parse(protocolText) as {
        sourceManifestSha256: string;
        documents: ['launch', 'current'];
        maximumProviderDispatches: number;
        maximumOutputTokens: number;
        maximumRequestBytes: number;
        questions: [string, string, string];
        oracle: Parameters<typeof evaluateTtcFullExtraction>[2] & {
          ordinaryVerdicts: [string, string];
        };
      };
      const sourceManifestText = await readFile(pathRoot + '/sources.json', 'utf8');
      expect(hash(sourceManifestText)).toBe(protocol.sourceManifestSha256);
      const manifest = JSON.parse(sourceManifestText) as {
        sources: Record<'launch' | 'current', { textSha256: string; textBytes: number }>;
      };
      expect(protocol.documents).toEqual(['launch', 'current']);
      expect(protocol.maximumProviderDispatches).toBe(3);
      expect(protocol.questions).toHaveLength(protocol.maximumProviderDispatches);
      expect(protocol.maximumOutputTokens).toBe(1300);
      expect(protocol.maximumRequestBytes).toBe(32768);
      const entries = await Promise.all(
        protocol.documents.map(async (name) => {
          const text = await readFile(`${pathRoot}/${name}.txt`, 'utf8');
          expect(hash(text)).toBe(manifest.sources[name].textSha256);
          expect(Buffer.byteLength(text)).toBe(manifest.sources[name].textBytes);
          return [name, text] as const;
        }),
      );
      const documents = Object.fromEntries(entries) as Record<'launch' | 'current', string>;
      const recovery = process.env.SHOTGUN_SURFER_TTC_FULL_RECOVERY;
      let replay: NonNullable<LiveAsk['fullPolicy']>['replay'];
      if (recovery) {
        expect((await readFile(recovery + '.dispatched', 'utf8')).trim()).toBe(hash(protocolText));
        const previous = JSON.parse(await readFile(recovery + '.request-1', 'utf8')) as {
          question: string;
          status: number;
        };
        expect(previous).toEqual({ question: protocol.questions[0], status: 200 });
        const capture = JSON.parse(
          await readFile(recovery + '.request-1.response.json', 'utf8'),
        ) as NonNullable<NonNullable<LiveAsk['fullPolicy']>['replay']>['capture'];
        expect(capture.model).toBe('deepseek-flash');
        expect(capture.finishReason).toBe('stop');
        expect(capture.promptTokens).toBeGreaterThan(0);
        expect(capture.completionTokens).toBeGreaterThan(0);
        replay = { question: previous.question, capture, consumed: false };
      }
      const live: LiveAsk = {
        cases: new Map(protocol.questions.map((question) => [question, Object.values(documents)])),
        attempts: [],
        fullPolicy: {
          resultPath: ttcFullEvidencePath!,
          maximumOutputTokens: protocol.maximumOutputTokens,
          maximumRequestBytes: protocol.maximumRequestBytes,
          ...(replay ? { replay } : {}),
        },
      };
      const answers = await runPublicPolicyAsk(
        entries,
        protocol.questions,
        live,
        ttcFullEvidencePath!,
        hash(protocolText),
      );
      const extracted = evaluateTtcFullExtraction(answers[0]!.text, documents, protocol.oracle);
      const ordinary = answers.slice(1).map((answer, index) => {
        const verdict =
          /^[\s*]*판정\s*[:：]\s*\**(미적용|미확정|적용)/u.exec(answer.text)?.[1] ?? null;
        return {
          verdict,
          expected: protocol.oracle.ordinaryVerdicts[index],
          checked:
            verdict === protocol.oracle.ordinaryVerdicts[index] &&
            answer.citedDocuments.includes('current'),
        };
      });
      const report = {
        protocolSha256: hash(protocolText),
        sourceManifestSha256: protocol.sourceManifestSha256,
        actualProviderAttempts: live.attempts.length + Number(Boolean(replay?.consumed)),
        newlyDispatched: live.attempts.length,
        archivedResponsesReplayed: Number(Boolean(replay?.consumed)),
        statuses: [
          ...(replay?.consumed ? [200] : []),
          ...live.attempts.map((attempt) => attempt.status),
        ],
        extracted,
        ordinary,
        answers: answers.map(({ text, ...answer }) => ({ ...answer, answerSha256: hash(text) })),
        unstructuredPremiseQuestions: 2,
        rulesActivated: 0,
      };
      await writeFile(ttcFullEvidencePath!, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
      expect(report.actualProviderAttempts).toBe(3);
      expect(live.attempts).toHaveLength(replay ? 2 : 3);
      expect(report.statuses).toEqual([200, 200, 200]);
      expect(
        answers.every((answer) => answer.state === 'SUCCEEDED' && answer.providerResponseObserved),
      ).toBe(true);
    },
    240_000,
  );

  it.skipIf(!uspsHoldEvidencePath)(
    'discovers rules without named fields and tests USPS Hold Mail exceptions through isolated Ask',
    async () => {
      const pathRoot = '.data/surfer-u3-ordinary-ask/usps-hold-v1';
      const protocolText = await readFile(
        'docs/implementation/surfer-2026-10-27/execution/u3-usps-hold-policy-protocol.json',
        'utf8',
      );
      const hash = (value: string) => createHash('sha256').update(value).digest('hex');
      const protocol = JSON.parse(protocolText) as {
        schema: string;
        sourceManifestSha256: string;
        documents: ['hold', 'address'];
        maximumProviderDispatches: number;
        maximumOutputTokens: number;
        maximumRequestBytes: number;
        questions: string[];
      };
      const manifestText = await readFile(pathRoot + '/sources.json', 'utf8');
      expect(protocol.schema).toBe('surfer.u3.usps-hold-policy-trial.v1');
      expect(hash(manifestText)).toBe(protocol.sourceManifestSha256);
      expect(protocol.documents).toEqual(['hold', 'address']);
      expect(protocol.questions).toHaveLength(5);
      expect(new Set(protocol.questions)).toHaveProperty(
        'size',
        protocol.maximumProviderDispatches,
      );
      expect(protocol.maximumOutputTokens).toBe(2800);
      expect(protocol.maximumRequestBytes).toBe(24576);
      const manifest = JSON.parse(manifestText) as {
        sources: Record<'hold' | 'address', { textSha256: string; textBytes: number }>;
      };
      let questions = protocol.questions;
      let documents: readonly ('hold' | 'address')[] = protocol.documents;
      let protocolSha256 = hash(protocolText);
      if (uspsHoldSectionOnly) {
        const sectionText = await readFile(
          'docs/implementation/surfer-2026-10-27/execution/u3-usps-hold-policy-section-protocol.json',
          'utf8',
        );
        const section = JSON.parse(sectionText);
        expect(section).toEqual({
          schema: 'surfer.u3.usps-hold-policy-section-trial.v1',
          parentProtocolSha256: protocolSha256,
          section: 'address',
          sourceTextSha256: manifest.sources.address.textSha256,
          questionIndex: 0,
          maximumProviderDispatches: 1,
        });
        questions = [protocol.questions[0]!];
        documents = ['address'];
        protocolSha256 = hash(sectionText);
      }
      if (uspsHoldCandidateFollowup) {
        const followupText = await readFile(
          'docs/implementation/surfer-2026-10-27/execution/u3-section-policy-live-protocol.json',
          'utf8',
        );
        expect(JSON.parse(followupText)).toEqual({
          schema: 'surfer.u3.section-policy-followup.v1',
          parentProtocolSha256: protocolSha256,
          questionIndices: [1, 3],
          maximumProviderDispatches: 2,
        });
        questions = [protocol.questions[1]!, protocol.questions[3]!];
        protocolSha256 = hash(followupText);
      }
      const entries = await Promise.all(
        documents.map(async (name) => {
          const text = await readFile(`${pathRoot}/${name}.txt`, 'utf8');
          expect(hash(text)).toBe(manifest.sources[name].textSha256);
          expect(Buffer.byteLength(text)).toBe(manifest.sources[name].textBytes);
          return [name, text] as const;
        }),
      );
      const live: LiveAsk = {
        cases: new Map(questions.map((question) => [question, entries.map(([, text]) => text)])),
        attempts: [],
        ...(uspsHoldCandidateFollowup ? { policyAtDispatch: [] } : {}),
        fullPolicy: {
          resultPath: uspsHoldEvidencePath!,
          maximumOutputTokens: protocol.maximumOutputTokens,
          maximumRequestBytes: protocol.maximumRequestBytes,
        },
      };
      const answers = await runPublicPolicyAsk(
        entries,
        questions,
        live,
        uspsHoldEvidencePath!,
        protocolSha256,
      );
      const report = {
        protocolSha256,
        sourceManifestSha256: protocol.sourceManifestSha256,
        actualProviderAttempts: live.attempts.length,
        statuses: live.attempts.map((attempt) => attempt.status),
        answers: answers.map(({ text, ...answer }) => ({ ...answer, answerSha256: hash(text) })),
        ...(uspsHoldCandidateFollowup
          ? {
              policyAtDispatch: live.policyAtDispatch,
            }
          : {}),
      };
      await writeFile(uspsHoldEvidencePath!, JSON.stringify(report, null, 2) + '\n', {
        flag: 'wx',
      });
      expect(report.actualProviderAttempts).toBe(questions.length);
      expect(report.statuses).toEqual(questions.map(() => 200));
      expect(
        answers.every((answer) => answer.state === 'SUCCEEDED' && answer.providerResponseObserved),
      ).toBe(true);
    },
    360_000,
  );

  it('starts the existing Ask worker and memory intake under the common host while retaining cited memory output', async () => {
    const f = await setup(),
      app = await f.start('native', true);
    expect(app.askWorkerStarted).toBe(true);
    await f.submit();
    await f.wait('COMPLETED');
    const catalog = await f.post('/api/v1/surfer/memory/catalog', {});
    expect(catalog.code).toBe(200);
    expect(catalog.body.items).toHaveLength(1);
    expect(f.control.surfer).toBe(1);
    expect(await f.grants()).toEqual(['SETTLED']);
    await f.stop();
    await f.start('native', true);
    expect((await f.post('/api/v1/surfer/memory/catalog', {})).body.snapshot).toEqual(
      catalog.body.snapshot,
    );
    expect(f.control.surfer).toBe(1);
    await writeFile(
      root + '/unified-host.json',
      JSON.stringify({
        commonHost: true,
        existingAskWorkerStarted: true,
        realIntakeMemory: true,
        restartPreserved: true,
        extraSurferSend: 0,
        modelCalls: 0,
        unifiedNaturalQuestion: false,
        wholeEngine: false,
      }),
    );
  });
  it('preserves an enabled existing Ask worker without native learning and disabled recovery workers', async () => {
    const f = await setup(),
      app = await f.start('default', true);
    expect(app.askWorkerStarted).toBe(true);
    expect((await f.post('/api/v1/surfer/execution/readiness', {})).body.state).toBe(
      'NOT_CONFIGURED',
    );
    await f.stop();
    expect((await f.start('recovery')).askWorkerStarted).toBe(false);
    expect(f.control.surfer).toBe(0);
    expect(await f.grants()).toEqual([]);
  });
  it('serves real HTTP intake through actual resolver/Vault/scheduler to memory and a cited guided answer', async () => {
    const f = await setup();
    await f.start();
    await f.submit();
    await f.wait('COMPLETED');
    const catalog = await f.post('/api/v1/surfer/memory/catalog', {});
    expect(catalog.code).toBe(200);
    const c = catalog.body as SurferGuidedCatalog;
    expect(c.items).toHaveLength(1);
    const answer = await f.post('/api/v1/surfer/memory/guided-ask', {
      schemaVersion: '1.0.0',
      snapshot: c.snapshot,
      memory: c.items[0]!.memory,
      kind: 'RECALL',
      observations: [],
      atDate: null,
    });
    expect(answer.code).toBe(200);
    expect(answer.body.status).toBe('ANSWER');
    expect(answer.body.answers[0].citations.length).toBeGreaterThan(0);
    expect(f.control.surfer).toBe(1);
    expect(await f.grants()).toEqual(['SETTLED']);
    await writeFile(
      root + '/path.json',
      JSON.stringify({
        actualApplicationStartup: true,
        realHttp: true,
        realSourceIntake: true,
        realEffectiveResolver: true,
        realVaultWithFakeSecret: true,
        realScheduler: true,
        memoryAndCitations: true,
        fakeSurferHttp: f.control.surfer,
        fakeOtherHttp: f.control.other,
        actualModel: 0,
        browser: false,
      }),
    );
  });
  it('retains malformed JSON response in a FAILED_KNOWN checkpoint and settles instead of UNKNOWN', async () => {
    const f = await setup();
    f.control.raw = '{"interpretation":}}';
    await f.start();
    await f.submit();
    await f.wait('BLOCKED');
    const q = await pool.query(
      'SELECT payload FROM surfer_execution.budget_state WHERE budget_id=$1',
      [f.execution.policy.budgetId],
    );
    expect(JSON.stringify(q.rows[0].payload)).toContain('FAILED_KNOWN');
    expect(q.rows[0].payload.records[0].checkpoint.response.rawText).toBe(f.control.raw);
    expect(q.rows[0].payload.records[0].usage).toMatchObject({
      calls: 1,
      inputTokens: 4,
      outputTokens: 3,
    });
    expect(await f.grants()).toEqual(['SETTLED']);
    expect(f.control.surfer).toBe(1);
  });
  it('keeps default and recovery startup inactive and consumes the preserved inbox on explicit native restart', async () => {
    const f = await setup();
    await f.start('default');
    await f.submit();
    await f.wait('READY');
    expect((await f.post('/api/v1/surfer/intake/status', {})).body.executionConfigured).toBe(false);
    await f.stop();
    const original = f.execution.authorityDatabaseUrl;
    f.execution.authorityDatabaseUrl = 'invalid-must-not-be-opened';
    await f.start('recovery');
    expect((await f.post('/api/v1/surfer/intake/status', {})).body.executionConfigured).toBe(false);
    expect(f.control.surfer).toBe(0);
    expect(await f.grants()).toEqual([]);
    await f.stop();
    f.execution.authorityDatabaseUrl = original;
    await f.start();
    await f.wait('COMPLETED');
    expect(f.control.surfer).toBe(1);
    expect(await f.grants()).toEqual(['SETTLED']);
  });
  it('retains memory and the exact cited answer across normal application shutdown and restart without another send', async () => {
    const f = await setup();
    await f.start();
    await f.submit();
    await f.wait('COMPLETED');
    const before = await f.post('/api/v1/surfer/memory/catalog', {});
    const originalCatalog = before.body as SurferGuidedCatalog;
    const beforeAnswer = await f.post('/api/v1/surfer/memory/guided-ask', {
      schemaVersion: '1.0.0',
      snapshot: originalCatalog.snapshot,
      memory: originalCatalog.items[0]!.memory,
      kind: 'RECALL',
      observations: [],
      atDate: null,
    });
    await f.stop();
    await f.start();
    const after = await f.post('/api/v1/surfer/memory/catalog', {});
    expect(after.body).toEqual(before.body);
    const c = after.body as SurferGuidedCatalog;
    const answer = await f.post('/api/v1/surfer/memory/guided-ask', {
      schemaVersion: '1.0.0',
      snapshot: c.snapshot,
      memory: c.items[0]!.memory,
      kind: 'RECALL',
      observations: [],
      atDate: null,
    });
    expect(answer.body.status).toBe('ANSWER');
    expect(answer.body.semanticAssessment).toBe('NOT_EVALUATED');
    expect(answer.body).toEqual(beforeAnswer.body);
    expect(f.control.surfer).toBe(1);
    expect(await f.grants()).toEqual(['SETTLED']);
  });
  it('drains an in-flight native provider response and memory commit before closing the application', async () => {
    const f = await setup();
    let enter!: () => void, release!: () => void;
    const entered = new Promise<void>((r) => {
        enter = r;
      }),
      gate = new Promise<void>((r) => {
        release = r;
      });
    f.control.onSend = async () => {
      enter();
      await gate;
    };
    await f.start();
    await f.submit();
    await Promise.race([
      entered,
      new Promise((_, reject) => setTimeout(() => reject(Error('Provider not entered')), 15000)),
    ]);
    let closed = false;
    const closing = f.stop().then(() => {
      closed = true;
    });
    try {
      await new Promise((r) => setTimeout(r, 100));
      expect(closed).toBe(false);
    } finally {
      release();
      await closing;
    }
    expect((await f.job()).state).toBe('COMPLETED');
    expect(await f.grants()).toEqual(['SETTLED']);
    await f.start();
    const c = await f.post('/api/v1/surfer/memory/catalog', {});
    expect(c.body.items).toHaveLength(1);
    expect(f.control.surfer).toBe(1);
  });
  it('recovers a failed completion acknowledgement after real app restart using the stored checkpoint with zero extra sends', async () => {
    const f = await setup();
    await f.start('default');
    await f.submit();
    await f.wait('READY');
    await f.stop();
    await pool.query(
      "CREATE FUNCTION surfer_intake.app_fail_ack() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'isolated app completion ack failure'; END $$; CREATE TRIGGER app_fail_ack BEFORE UPDATE ON surfer_intake.job FOR EACH ROW WHEN(NEW.state='COMPLETED') EXECUTE FUNCTION surfer_intake.app_fail_ack()",
    );
    try {
      await f.start();
      const deadline = Date.now() + 20000;
      while (Date.now() < deadline && (await f.grants())[0] !== 'SETTLED')
        await new Promise((r) => setTimeout(r, 50));
      expect(await f.grants()).toEqual(['SETTLED']);
      await f.stop();
      expect((await f.job()).state).toBe('RUNNING');
    } finally {
      await pool.query(
        'DROP TRIGGER app_fail_ack ON surfer_intake.job; DROP FUNCTION surfer_intake.app_fail_ack()',
      );
    }
    await pool.query(
      "UPDATE surfer_intake.job SET lease_until=clock_timestamp()-interval '1 second',revision=revision+1 WHERE project_id=$1 AND state='RUNNING'",
      [f.actual.projectId],
    );
    await f.start();
    await f.wait('COMPLETED');
    expect(f.control.surfer).toBe(1);
    expect(await f.grants()).toEqual(['SETTLED']);
  });
  it('preserves an uncertain provider grant and UNKNOWN across actual application restart without redispatch', async () => {
    const f = await setup();
    f.control.uncertain = true;
    await f.start();
    await f.submit();
    await f.wait('BLOCKED');
    await f.stop();
    await f.start();
    const status = await f.post('/api/v1/surfer/intake/status', {});
    expect(status.body.items[0]).toMatchObject({
      state: 'BLOCKED',
      code: 'OUTCOME_UNKNOWN',
      recovery: 'UNAVAILABLE',
    });
    expect(await f.grants()).toEqual(['AUTHORIZED']);
    expect(f.control.surfer).toBe(1);
    const q = await pool.query(
      'SELECT payload FROM surfer_execution.budget_state WHERE budget_id=$1',
      [f.execution.policy.budgetId],
    );
    expect(q.rows[0].payload.records[0].state).toBe('OUTCOME_UNKNOWN');
  });
  it('pauses waiting work after owner withdrawal and resumes only when current owner authority returns', async () => {
    const f = await setup();
    await f.start('default');
    await f.submit();
    await f.wait('READY');
    await f.stop();
    await pool.query('UPDATE auth.project_memberships SET is_owner=false WHERE project_id=$1', [
      f.actual.projectId,
    ]);
    await f.start();
    await new Promise((r) => setTimeout(r, 1300));
    expect((await f.job()).state).toBe('READY');
    expect(f.control.surfer).toBe(0);
    expect(await f.grants()).toEqual([]);
    await pool.query('UPDATE auth.project_memberships SET is_owner=true WHERE project_id=$1', [
      f.actual.projectId,
    ]);
    await f.wait('COMPLETED');
    expect(f.control.surfer).toBe(1);
  });
  it('refuses the old fixed binding after key replacement or registration expiry without granting or sending', async () => {
    for (const change of ['key', 'expiry']) {
      const f = await setup();
      await f.start('default');
      await f.submit();
      await f.wait('READY');
      await f.stop();
      if (change === 'key')
        await f.vault.replace({
          projectId: f.actual.projectId,
          providerId: 'deepseek',
          credentialId: f.metadata.credentialId,
          expectedRevision: 1,
          secret: 'ISOLATED_REPLACED_NOT_A_REAL_KEY',
        });
      else
        await admin.query(
          "UPDATE provider_account.registrations SET expires_at=clock_timestamp()-interval '1 second' WHERE registration_id=$1",
          [f.config.registrationId],
        );
      await f.start();
      await new Promise((r) => setTimeout(r, 1300));
      expect((await f.job()).state).toBe('READY');
      expect(f.control.surfer).toBe(0);
      expect(await f.grants()).toEqual([]);
      await f.stop();
    }
  });
  it('protects the real application memory and intake endpoints with session and CSRF while keeping metadata private', async () => {
    const f = await setup();
    await f.start();
    await f.submit();
    await f.wait('COMPLETED');
    expect((await f.post('/api/v1/surfer/intake/status', {}, false)).code).not.toBe(200);
    expect((await f.post('/api/v1/surfer/memory/catalog', {}, false)).code).not.toBe(200);
    expect((await f.post('/api/v1/surfer/intake/status', {}, true, false)).code).not.toBe(200);
    expect((await f.post('/api/v1/surfer/memory/catalog', {}, true, false)).code).not.toBe(200);
    const status = await f.post('/api/v1/surfer/intake/status', {});
    expect(status.code).toBe(200);
    expect(JSON.stringify(status.body)).not.toMatch(
      /credential|postgres|receipt|profile|lease_token|sessionToken/i,
    );
    expect(
      (await f.post('/api/v1/surfer/intake/status', { actor: f.actual.request })).code,
    ).not.toBe(200);
    expect(f.control.surfer).toBe(1);
  });
  it('explicitly replaces the account registration after a key/config change and app drain, then processes the original READY source once', async () => {
    const f = await setup();
    await f.start('default');
    await f.submit();
    await f.wait('READY');
    await f.stop();
    const adminPort = new PostgresSurferRegistrationAdmin(admin),
      before = await adminPort.inspect(f.config, f.actual.projectId);
    const secret = Buffer.from('ISOLATED_REBIND_NOT_A_REAL_KEY_' + randomUUID());
    const metadata = await f.vault.replace({
      projectId: f.actual.projectId,
      providerId: 'deepseek',
      credentialId: f.metadata.credentialId,
      expectedRevision: 1,
      secret,
    });
    expect(
      await f.repository.saveRevision({
        expectedRevision: 1,
        next: {
          ...f.current,
          credentialRevision: metadata.credentialRevision,
          aiConfigurationRevision: 2,
          updatedAt: new Date().toISOString(),
        },
      }),
    ).toBe('UPDATED');
    await f.standing.save({
      projectId: f.actual.projectId,
      expectedRevision: 1,
      enabled: true,
      providerId: 'deepseek',
      aiConfigurationRevision: 2,
      changedBy: principalId,
    });
    const resolved = await f.resolveIdentity();
    const config = decodeSurferAccountAuthorityConfigV2({
      ...f.config,
      registrationId: randomUUID(),
      profile: {
        ...f.profile,
        revision: 'explicit-rebind-' + randomUUID(),
        identity: resolved.executionIdentity,
        accountFingerprint: createHash('sha256').update(secret).digest('hex'),
      },
    });
    secret.fill(0);
    await f.start();
    await new Promise((r) => setTimeout(r, 1100));
    expect((await f.job()).state).toBe('READY');
    expect(f.control.surfer).toBe(0);
    const command: SurferRegistrationCommand = {
      schemaVersion: '1.0.0',
      commandId: randomUUID(),
      action: 'PUBLISH',
      config,
      projectId: f.actual.projectId,
      expiresAtMs: Date.now() + 3600000,
      expected: before.pin,
    };
    const applied = await registerSurferAccountAfterDrain(
      [{ name: 'owned application', close: f.stop }],
      adminPort,
      command,
    );
    expect(applied.current).toBe(true);
    expect(
      (
        await admin.query(
          'SELECT enabled FROM provider_account.registrations WHERE registration_id=$1',
          [f.config.registrationId],
        )
      ).rows[0].enabled,
    ).toBe(false);
    f.execution.accountConfig = config;
    f.execution.runId = randomUUID();
    f.execution.policy = {
      ...f.execution.policy,
      budgetId: randomUUID(),
      executionIdentity: surferDigest(config.profile.identity),
    };
    await f.start();
    await f.wait('COMPLETED');
    expect(f.control.surfer).toBe(1);
    expect(await f.grants()).toEqual(['SETTLED']);
    expect((await f.post('/api/v1/surfer/memory/catalog', {})).body.items).toHaveLength(1);
    expect(await adminPort.apply(command)).toMatchObject({ replayed: true, current: true });
    await writeFile(
      root + '/rebind.json',
      JSON.stringify({
        actualApplication: true,
        keyAndConfigurationReplaced: true,
        oldRegistrationDisabled: true,
        newRegistrationPublished: true,
        sourceReused: true,
        drainBeforePublish: true,
        fakeSurferHttp: 1,
        actualModel: 0,
        automaticRenewal: false,
      }),
    );
  });
  it('renews a DB-expired registration only by an explicit new registration and fixed run, preserving its original row', async () => {
    const f = await setup();
    await f.start('default');
    await f.submit();
    await f.wait('READY');
    await f.stop();
    await admin.query(
      "UPDATE provider_account.registrations SET expires_at=clock_timestamp()-interval '1 second' WHERE registration_id=$1",
      [f.config.registrationId],
    );
    const operator = new PostgresSurferRegistrationAdmin(admin),
      old = await operator.inspect(f.config, f.actual.projectId);
    expect(old.ready).toBe(false);
    const config = decodeSurferAccountAuthorityConfigV2({
      ...f.config,
      registrationId: randomUUID(),
      profile: { ...f.profile, revision: 'explicit-renewal-' + randomUUID() },
    });
    await registerSurferAccountAfterDrain([], operator, {
      schemaVersion: '1.0.0',
      commandId: randomUUID(),
      action: 'PUBLISH',
      config,
      projectId: f.actual.projectId,
      expiresAtMs: Date.now() + 3600000,
      expected: old.pin,
    });
    const row = (
      await admin.query(
        'SELECT enabled,expires_at::text FROM provider_account.registrations WHERE registration_id=$1',
        [f.config.registrationId],
      )
    ).rows[0];
    expect(row.enabled).toBe(false);
    expect(row.expires_at).toBe(old.expiresAt);
    f.execution.accountConfig = config;
    f.execution.runId = randomUUID();
    f.execution.policy = { ...f.execution.policy, budgetId: randomUUID() };
    await f.start();
    await f.wait('COMPLETED');
    expect(f.control.surfer).toBe(1);
    expect(await f.grants()).toEqual(['SETTLED']);
  });
  it('does not reset or rebind an expired RUNNING job pinned to the previous run/profile when publishing a new registration', async () => {
    const f = await setup();
    await f.start('default');
    await f.submit();
    await f.wait('READY');
    await f.stop();
    await new PostgresSurferIntakeInbox(pool).claim({
      projectId: f.actual.projectId,
      principalId,
      runId: f.execution.runId,
      profileDigest: surferDigest(f.profile),
      leaseMs: 30000,
    });
    await pool.query(
      "UPDATE surfer_intake.job SET lease_until=clock_timestamp()-interval '1 second',revision=revision+1 WHERE project_id=$1 AND state='RUNNING'",
      [f.actual.projectId],
    );
    const before = await f.job(),
      operator = new PostgresSurferRegistrationAdmin(admin),
      state = await operator.inspect(f.config, f.actual.projectId);
    const config = decodeSurferAccountAuthorityConfigV2({
      ...f.config,
      registrationId: randomUUID(),
      profile: { ...f.profile, revision: 'new-fixed-profile-' + randomUUID() },
    });
    await registerSurferAccountAfterDrain([], operator, {
      schemaVersion: '1.0.0',
      commandId: randomUUID(),
      action: 'PUBLISH',
      config,
      projectId: f.actual.projectId,
      expiresAtMs: Date.now() + 3600000,
      expected: state.pin,
    });
    f.execution.accountConfig = config;
    f.execution.runId = randomUUID();
    f.execution.policy = { ...f.execution.policy, budgetId: randomUUID() };
    await f.start();
    const status = await f.post('/api/v1/surfer/intake/status', {});
    expect(status.body.items[0]).toMatchObject({
      state: 'RUNNING',
      recovery: 'CONFIGURATION_MISMATCH',
    });
    expect(await f.job()).toEqual(before);
    expect(f.control.surfer).toBe(0);
    expect(await f.grants()).toEqual([]);
  });
  it('prepares an inactive first root, separately activates and registers it, then processes the original source through the real app', async () => {
    const f = await setup(false);
    await f.start('default');
    await f.submit();
    await f.wait('READY');
    await f.stop();
    const operator = new PostgresSurferAccountBootstrap(admin, {
      workloadDatabaseUrl: target!,
      authorityDatabaseUrl: authorityUrl,
    });
    expect((await operator.inspect(f.config)).state).toBe('ABSENT');
    const command: SurferAccountBootstrapCommand = {
      schemaVersion: '1.0.0',
      commandId: randomUUID(),
      action: 'INITIALIZE',
      config: f.config,
      createStore: false,
      expected: 'ABSENT',
      legacyAuthorityIds: [],
    };
    expect((await bootstrapSurferAccountAfterDrain([], operator, command)).receipt.enabled).toBe(
      false,
    );
    const prepared = await operator.inspect(f.config);
    expect(prepared.state).toBe('INACTIVE');
    await f.start();
    await new Promise((r) => setTimeout(r, 1100));
    expect((await f.job()).state).toBe('READY');
    expect(f.control.surfer).toBe(0);
    await bootstrapSurferAccountAfterDrain(
      [{ name: 'owned application', close: f.stop }],
      operator,
      { ...command, commandId: randomUUID(), action: 'ACTIVATE', expected: prepared.pin! },
    );
    await registerSurferAccountAfterDrain([], new PostgresSurferRegistrationAdmin(admin), {
      schemaVersion: '1.0.0',
      commandId: randomUUID(),
      action: 'PUBLISH',
      config: f.config,
      projectId: f.actual.projectId,
      expiresAtMs: Date.now() + 3600000,
      expected: null,
    });
    await f.start();
    await f.wait('COMPLETED');
    expect(f.control.surfer).toBe(1);
    expect(await f.grants()).toEqual(['SETTLED']);
    expect((await f.post('/api/v1/surfer/memory/catalog', {})).body.items).toHaveLength(1);
    expect(await operator.apply(command)).toMatchObject({ replayed: true, current: false });
    await writeFile(
      root + '/bootstrap.json',
      JSON.stringify({
        realApplication: true,
        unseededRoot: true,
        inactivePreparation: true,
        separateActivation: true,
        registrationViaAdminPort: true,
        sourceReused: true,
        fakeSurferHttp: 1,
        actualModel: 0,
        operatingActivation: false,
      }),
    );
  });
  it('uses the actual browser client and CSRF HTTP to inspect native configuration without Source ingestion,work admission or model calls', async () => {
    const f = await setup();
    await f.start();
    const requests: string[] = [];
    const fetcher: typeof fetch = async (input, init) => {
      requests.push(String(input));
      return network(f.httpBase() + String(input), {
        ...init,
        headers: {
          ...Object.fromEntries(new Headers(init?.headers).entries()),
          cookie: `shotgun_session=${f.actual.session.sessionToken}`,
        },
      });
    };
    const result = await createSurferReadinessClient(fetcher).inspect();
    expect(result).toEqual({ schemaVersion: '1.0.0', state: 'PROFILE_CONNECTED' });
    expect(requests).toEqual(['/api/v1/security/csrf', '/api/v1/surfer/execution/readiness']);
    expect(f.control.surfer).toBe(0);
    expect(f.control.other).toBe(0);
    expect(await f.grants()).toEqual([]);
    expect(await f.job()).toBeUndefined();
    expect(
      (
        await pool.query(
          'SELECT count(*)::int AS n FROM surfer_execution.budget_state WHERE budget_id=$1',
          [f.execution.policy.budgetId],
        )
      ).rows[0].n,
    ).toBe(0);
    await writeFile(
      root + '/readiness.json',
      JSON.stringify({
        realApplication: true,
        realClientCsrfHttp: true,
        metadataOnly: true,
        noIngestion: true,
        noBudgetAdmission: true,
        fakeHttp: 0,
        actualModel: 0,
        secretRead: false,
      }),
    );
  });
  it('reports changed configuration,unusable credential,account expiry and run expiry as distinct safe states', async () => {
    for (const [change, expected] of [
      ['configuration', 'CONFIGURATION_CHANGED'],
      ['credential', 'CREDENTIAL_UNAVAILABLE'],
      ['account', 'ACCOUNT_REVIEW_REQUIRED'],
      ['run', 'RUN_EXPIRED'],
    ] as const) {
      const f = await setup();
      if (change === 'configuration')
        await f.repository.saveRevision({
          expectedRevision: 1,
          next: { ...f.current, aiConfigurationRevision: 2, updatedAt: new Date().toISOString() },
        });
      if (change === 'credential')
        await f.vault.revoke({
          projectId: f.actual.projectId,
          providerId: 'deepseek',
          credentialId: f.metadata.credentialId,
          credentialRevision: 1,
        });
      if (change === 'account')
        await admin.query(
          "UPDATE provider_account.registrations SET expires_at=clock_timestamp()-interval '1 second' WHERE registration_id=$1",
          [f.config.registrationId],
        );
      if (change === 'run') f.execution.policy = { ...f.execution.policy, deadlineAtMs: 1 };
      await f.start();
      const r = await f.post('/api/v1/surfer/execution/readiness', {});
      expect(r.code).toBe(200);
      expect(r.body).toEqual({ schemaVersion: '1.0.0', state: expected });
      expect(f.control.surfer).toBe(0);
      expect(await f.grants()).toEqual([]);
      await f.stop();
    }
  });
  it('keeps default and recovery execution visibly unconfigured without activating any account', async () => {
    const f = await setup();
    for (const mode of ['default', 'recovery'] as const) {
      await f.start(mode);
      expect((await f.post('/api/v1/surfer/execution/readiness', {})).body).toEqual({
        schemaVersion: '1.0.0',
        state: 'NOT_CONFIGURED',
      });
      await f.stop();
    }
    expect(f.control.surfer).toBe(0);
    expect(await f.grants()).toEqual([]);
  });
  it('protects readiness with current owner/session/CSRF and does not reveal a binding to another owned project', async () => {
    const f = await setup();
    await f.start();
    expect((await f.post('/api/v1/surfer/execution/readiness', {}, false)).code).not.toBe(200);
    expect((await f.post('/api/v1/surfer/execution/readiness', {}, true, false)).code).not.toBe(
      200,
    );
    for (const payload of [
      { projectId: 'foreign' },
      { actor: f.actual.request },
      { profile: f.profile },
    ])
      expect((await f.post('/api/v1/surfer/execution/readiness', payload)).code).not.toBe(200);
    const foreign = await createSurferSourceFixture(pool, principalId),
      fetcher: typeof fetch = (url, init) =>
        network(f.httpBase() + String(url), {
          ...init,
          headers: {
            ...Object.fromEntries(new Headers(init?.headers).entries()),
            cookie: `shotgun_session=${foreign.session.sessionToken}`,
          },
        });
    expect((await createSurferReadinessClient(fetcher).inspect()).state).toBe('NOT_CONFIGURED');
    await pool.query('UPDATE auth.project_memberships SET is_owner=false WHERE project_id=$1', [
      f.actual.projectId,
    ]);
    expect((await f.post('/api/v1/surfer/execution/readiness', {})).code).not.toBe(200);
    expect(f.control.surfer).toBe(0);
  });
});
