import { access, open } from 'node:fs/promises';
import { isAbsolute } from 'node:path';
import type { Pool } from 'pg';
import { PostgresSurferExecutionStore } from '../../../adapters/surfer-execution-postgres/src/index.js';
import { PostgresAuthRepository } from '../../../adapters/postgres-auth/src/index.js';
import { PostgresSurferExperimentStore } from '../../../adapters/surfer-experiment-postgres/src/index.js';
import { SurferBoundedLocalProposer } from '../../../adapters/surfer-symbolic-proposer/src/index.js';
import { SurferWorkerThreads } from '../../../adapters/surfer-worker-threads/src/index.js';
import { SurferExecutionLedger } from '../../../modules/surfer-execution/src/index.js';
import {
  decodeSurferExecutionPolicy,
  zeroSurferUsage,
  type SurferExecutionPolicy,
} from '../../../packages/contracts/src/surfer-execution.js';
import { decodeSurferAccountAuthorityConfigV2 } from '../../../packages/contracts/src/surfer-account-authority-v2.js';
import { SurferDeepSeekContextBound, type SurferDeepSeekMetadata } from '../../../adapters/ai-provider-deepseek/src/surfer-budget.js';
import { SURFER_APPROVED_INDUCTION_REVISION } from '../../../adapters/surfer-structure-extraction/src/induction.js';
import type { SurferAccountApplicationOptions } from './surfer-account-runtime.js';
import { surferDigest } from '../../../packages/contracts/src/surfer-learning.js';
import type { SurferInspectionActivationOptions } from './surfer-inspection-activation.js';
import type { SurferIntakeScheduleOptions } from './surfer-intake-scheduler.js';

type Profile = {
  schemaVersion: '1.0.0';
  principalId: string;
  projectId: string;
  runId: string;
  expiresAtMs: number;
  expectedActiveSnapshotId: string | null;
  certifyIntegerBrackets?: true;
  developmentSourceIds: string[];
  evaluationSourceIds: string[];
  provider?: {
    accountConfig: unknown;
    policy: SurferExecutionPolicy;
    metadata: SurferDeepSeekMetadata;
  };
};

export type SurferInspectionBrowserSession = {
  projectId: string;
  principalId: string;
  sessionToken: string;
  expiresAt: string;
};

const profileVariable = 'SHOTGUN_SURFER_INSPECTION_PROFILE_FILE';
const maximumProfileBytes = 16_384;
const workerUrl = new URL(
  '../../../.data/surfer-bounded-worker-build/adapters/surfer-symbolic-proposer/src/worker.js',
  import.meta.url,
);
const isId = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 256 && value.trim() === value;
const isSourceList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length >= 1 && value.length <= 4 && value.every(isId);

async function readProfile(file: string): Promise<Profile> {
  const invalid = () => new Error('Invalid Surfer inspection approval profile.');
  if (!isAbsolute(file)) throw invalid();
  try {
    const handle = await open(file, 'r');
    let value: Record<string, unknown>;
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.size < 1 || stat.size > maximumProfileBytes) throw invalid();
      const bytes = Buffer.alloc(stat.size + 1);
      const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0);
      if (bytesRead !== stat.size) throw invalid();
      value = JSON.parse(
        new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, bytesRead)),
      );
    } finally {
      await handle.close();
    }
    if (
      !value ||
      Object.keys(value).sort().join(',') !==
        ((Object.hasOwn(value, 'certifyIntegerBrackets') ? 'certifyIntegerBrackets,' : '') + 'developmentSourceIds,evaluationSourceIds,expectedActiveSnapshotId,expiresAtMs,principalId,projectId,' +
          (Object.hasOwn(value, 'provider') ? 'provider,' : '') + 'runId,schemaVersion')
    )
      throw invalid();
    const {
      certifyIntegerBrackets,
      developmentSourceIds,
      evaluationSourceIds,
      expectedActiveSnapshotId,
      expiresAtMs,
      principalId,
      projectId,
      runId,
      schemaVersion,
      provider,
    } = value;
    if (
      schemaVersion !== '1.0.0' ||
      !isId(principalId) ||
      !isId(projectId) ||
      typeof runId !== 'string' ||
      !/^[A-Za-z0-9-]{1,40}$/u.test(runId) ||
      typeof expiresAtMs !== 'number' ||
      !Number.isSafeInteger(expiresAtMs) ||
      expiresAtMs < 1 ||
      (expectedActiveSnapshotId !== null && !isId(expectedActiveSnapshotId)) ||
      !isSourceList(developmentSourceIds) ||
      !isSourceList(evaluationSourceIds) ||
      (Object.hasOwn(value, 'certifyIntegerBrackets') && (certifyIntegerBrackets !== true || !provider))
    )
      throw invalid();
    let model: Profile['provider'];
    if (Object.hasOwn(value, 'provider')) {
      if (!provider || typeof provider !== 'object' || Array.isArray(provider) ||
          Object.keys(provider).sort().join(',') !== 'accountConfig,metadata,policy')
        throw invalid();
      const fields = provider as Record<string, unknown>;
      const policy = decodeSurferExecutionPolicy(fields.policy);
      const accountConfig = decodeSurferAccountAuthorityConfigV2(fields.accountConfig);
      const metadata = fields.metadata as SurferDeepSeekMetadata;
      const input = new SurferDeepSeekContextBound(metadata);
      if (
        accountConfig.profile.promptRevision !== SURFER_APPROVED_INDUCTION_REVISION ||
        accountConfig.profile.mode !== 'LIVE' ||
        accountConfig.profile.identity.providerId !== 'deepseek' ||
        accountConfig.profile.identity.modelId !== 'deepseek-flash' ||
        accountConfig.profile.inputBoundRevision !== input.revision ||
        accountConfig.profile.maximum.outputTokens !== 4096 ||
        accountConfig.profile.maximum.inputTokens < metadata.contextWindow ||
        policy.deadlineAtMs > Math.min(expiresAtMs, metadata.observedAtMs + 3_600_000)
      ) throw invalid();
      model = { accountConfig, policy, metadata };
    }
    const sources = [...developmentSourceIds, ...evaluationSourceIds];
    if (new Set(sources).size !== sources.length) throw invalid();
    return {
      schemaVersion,
      runId,
      projectId,
      principalId,
      expiresAtMs,
      expectedActiveSnapshotId,
      developmentSourceIds,
      evaluationSourceIds,
      ...(model ? { provider: model } : {}),
      ...(certifyIntegerBrackets === true ? { certifyIntegerBrackets } : {}),
    };
  } catch {
    throw invalid();
  }
}

/** Binds explicit operator approval to a real owner session from the Sources product route. */
export async function loadSurferInspectionLaunch(environment: NodeJS.ProcessEnv) {
  const file = environment[profileVariable];
  if (file === undefined) return undefined;
  const profile = await readProfile(file);
  if (profile.expiresAtMs <= Date.now()) throw new Error('Surfer inspection approval has expired.');
  await access(workerUrl).catch(() => {
    throw new Error(
      'The static Surfer inspection worker is missing. Build it before enabling the profile.',
    );
  });
  const profileDigest = surferDigest(profile);
  const {
    projectId,
    principalId,
    expiresAtMs,
    runId,
    developmentSourceIds,
    evaluationSourceIds,
    expectedActiveSnapshotId,
  } = profile;
  const resolveApprovedSources = async () => {
    if (Date.now() >= expiresAtMs) return null;
    const current = await readProfile(file).catch(() => null);
    return current && surferDigest(current) === profileDigest
      ? { developmentSourceIds, evaluationSourceIds }
      : null;
  };
  let session: SurferInspectionBrowserSession | undefined;
  let account: SurferAccountApplicationOptions | undefined;
  if (profile.provider) {
    const authorityDatabaseUrl = environment.VP_GLOBAL_RELATION_BUDGET_DATABASE_URL;
    const { accountConfig, policy, metadata } = profile.provider;
    if (!authorityDatabaseUrl?.trim() || metadata.observedAtMs > Date.now() || policy.deadlineAtMs <= Date.now())
      throw new Error('Invalid fixed Surfer inspection provider profile.');
    const input = new SurferDeepSeekContextBound(metadata);
    account = {
      accountConfig, policy, projectId, runId, authorityDatabaseUrl,
      inputBound: { revision: input.revision, upperBound: (request) => input.upperBound(request) },
      resolveActor: async () => session ? { projectId, sessionToken: session.sessionToken } : null,
    };
  }
  return {
    account,
    accept(current: SurferInspectionBrowserSession) {
      if (
        current.projectId === projectId &&
        current.principalId === principalId &&
        Date.parse(current.expiresAt) > Date.now() &&
        Date.now() < expiresAtMs
      )
        session = current;
    },
    clear() {
      session = undefined;
    },
    create(pool: Pool) {
      const auth = new PostgresAuthRepository(pool);
      const ledger = new SurferExecutionLedger(new PostgresSurferExecutionStore(pool), {
        schemaVersion: '1.0.0',
        budgetId: `inspection:${surferDigest([projectId, runId])}`,
        generation: `inspection:${runId}`,
        executionIdentity: 'local-deterministic-bounded-v1',
        modelRevision: 'local-symbolic/bounded-v1',
        egressPolicyRevision: 'DENY_NETWORK',
        pricingRevision: 'ZERO_PROVIDER',
        currency: 'USD',
        allowedSpaceIds: [projectId],
        limits: { ...zeroSurferUsage(), elapsedMs: 15000 },
        backgroundLimits: zeroSurferUsage(),
        maxConcurrent: 1,
        maxBackgroundConcurrent: 0,
        maxQueued: 4,
        unitMaxMs: 5000,
        workerMemoryMb: 64,
        deadlineAtMs: expiresAtMs,
      });
      const proposer = new SurferBoundedLocalProposer(ledger, new SurferWorkerThreads(workerUrl));
      const options = {
        intervalMs: 1000,
        resolveActor: async () => {
          const current = session;
          if (!current || !(await resolveApprovedSources())) return null;
          const authed = await auth.findSession(current.sessionToken);
          return authed?.principalId === principalId && authed.activeProjectId === projectId
            ? { projectId, sessionToken: current.sessionToken }
            : null;
        },
        registration: {
          context: { spaceId: projectId, accessScope: ['owner'], clearance: 'private' },
          runId,
          expectedActiveSnapshotId,
          requireGuardedEvaluation: true,
          ...(profile.certifyIntegerBrackets ? { certifyIntegerBrackets: true as const } : {}),
          experiments: new PostgresSurferExperimentStore(pool, projectId),
          ledger,
          proposer,
          resolveApprovedSources,
        },
      } satisfies SurferIntakeScheduleOptions & { registration: SurferInspectionActivationOptions };
      return { options, close: () => proposer.close() };
    },
  };
}
