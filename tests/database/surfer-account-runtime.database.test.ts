import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { randomUUID, createHash } from 'node:crypto';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { beforeAll, afterAll, afterEach, describe, it, expect } from 'vitest';
import { PostgresAuthRepository } from '../../adapters/postgres-auth/src/index.js';
import { createProductionStage3Pipeline } from '../../adapters/sources-stage3-pipeline/src/index.js';
import {
  PostgresSourcesStage3ProgressRepository,
  PostgresSourcesStage3AtomicPersistence,
} from '../../adapters/postgres-stage3/src/runtime-data-integrity.js';
import {
  PostgresTransformationRepository,
  PostgresEvidenceRepository,
} from '../../adapters/postgres-stage3/src/index.js';
import { PythonDocumentFormatAdapter } from '../../adapters/document-format-python/src/index.js';
import { LucasAugmentedPlainTextAdapter } from '../../adapters/plain-text-lucas-augmented/src/index.js';
import { sha256Text } from '../../packages/contracts/src/document-evidence.js';
import { CredentialVaultService } from '../../modules/credential-vault/src/index.js';
import { PostgresCredentialVaultRepository } from '../../adapters/credential-vault-postgres/src/index.js';
import { PostgresProjectAIConfigurationRepository } from '../../adapters/ai-configuration-postgres/src/index.js';
import { CredentialBackedAIProviderAdapter } from '../../adapters/ai-provider-router/src/index.js';
import { DeepSeekConnectivityAdapter } from '../../adapters/ai-provider-deepseek/src/index.js';
import { PostgresSurferAccountAuthority } from '../../adapters/surfer-account-authority-postgres/src/index.js';
import { createSurferAccountRuntime } from '../../assemblies/shotgun-app/src/surfer-account-runtime.js';
import { createSurferApplicationRuntime } from '../../assemblies/shotgun-app/src/surfer-runtime.js';
import { decodeSurferAccountAuthorityConfigV2 } from '../../packages/contracts/src/surfer-account-authority-v2.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import {
  SurferProviderNotSentError,
  type SurferProviderBinding,
  type SurferGenerationRequest,
} from '../../packages/contracts/src/surfer-provider.js';
import { memoryFixture } from '../helpers/surfer-memory-fixture.js';
import { executionPolicy } from '../helpers/surfer-execution-contracts.js';
import {
  createSurferSourceFixture,
  migrateSurferSourceDatabase,
} from '../helpers/surfer-source-database.js';

const target = process.env.SURFER_ISOLATED_DATABASE_URL;
describe.skipIf(!target)('Native server account binding in disposable databases', () => {
  let pool: Pool, admin: Pool, role: Pool, authorityUrl: string, principalId: string;
  const storeId = randomUUID(),
    runtimes: ReturnType<typeof createSurferAccountRuntime>[] = [];
  let migrationRollback: boolean;
  beforeAll(async () => {
    const url = new URL(target!);
    if (
      url.hostname !== '127.0.0.1' ||
      url.username !== 'surfer_test' ||
      url.pathname !== '/shotgun_test_surfer'
    )
      throw Error('Disposable databases only');
    await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
    pool = new Pool({ connectionString: target, max: 6, statement_timeout: 15000 });
    await pool.query('CREATE DATABASE surfer_native_authority_test');
    url.pathname = '/surfer_native_authority_test';
    admin = new Pool({ connectionString: url.href, max: 4, statement_timeout: 15000 });
    await migrateSurferSourceDatabase(pool);
    await migrateSurferSourceDatabase(admin, '154_source_execution_clock.sql');
    const client = await admin.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        await readFile('db/migrations/155_surfer_account_binding_inspection.sql', 'utf8'),
      );
      expect(
        (
          await client.query(
            "SELECT to_regproc('provider_account.binding_current') IS NOT NULL AS present",
          )
        ).rows[0].present,
      ).toBe(true);
      await client.query('ROLLBACK');
      migrationRollback = (
        await client.query(
          "SELECT to_regproc('provider_account.binding_current') IS NULL AS absent",
        )
      ).rows[0].absent;
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
    expect(migrationRollback).toBe(true);
    const upgrade = await admin.connect();
    try {
      await upgrade.query('BEGIN');
      await upgrade.query(
        await readFile('db/migrations/155_surfer_account_binding_inspection.sql', 'utf8'),
      );
      await upgrade.query(
        "INSERT INTO runtime.schema_migrations(name) VALUES('155_surfer_account_binding_inspection.sql')",
      );
      await upgrade.query('COMMIT');
    } catch (error) {
      await upgrade.query('ROLLBACK');
      throw error;
    } finally {
      upgrade.release();
    }
    await admin.query('INSERT INTO vp_global_budget.authority_store(store_id) VALUES($1)', [
      storeId,
    ]);
    url.searchParams.set('options', '-c role=shotgun_runtime');
    authorityUrl = url.href;
    role = new Pool({ connectionString: authorityUrl, max: 2, statement_timeout: 15000 });
    principalId = (
      await new PostgresAuthRepository(pool).bootstrapLocalOwnerPrincipal({
        accountId: 'native-' + randomUUID(),
      })
    ).principalId;
  }, 60000);
  afterEach(async () => {
    for (const r of runtimes.splice(0)) await r.close();
  });
  it('rolls back the additive inspection DDL at migration154 and upgrades cleanly to155', async () => {
    expect(migrationRollback).toBe(true);
    expect(
      (await admin.query('SELECT name FROM runtime.schema_migrations ORDER BY name DESC LIMIT 1'))
        .rows[0].name,
    ).toBe('155_surfer_account_binding_inspection.sql');
  });
  afterAll(async () => {
    await role?.end();
    await admin?.end();
    await pool?.end();
  });
  async function setup() {
    const actual = await createSurferSourceFixture(pool, principalId),
      f = memoryFixture(),
      profile = f.p.profile;
    const vault = new CredentialVaultService(new PostgresCredentialVaultRepository(pool), {
      read: () => ({ key: Buffer.alloc(32, 7), keyVersion: 'fixture-v1' }),
    });
    const secret = Buffer.from('ISOLATED_NOT_A_REAL_KEY_' + randomUUID());
    const metadata = await vault.create({
      projectId: actual.projectId,
      providerId: 'deepseek',
      secret,
    });
    const scope = {
      projectId: actual.projectId,
      providerId: 'deepseek',
      credentialId: metadata.credentialId,
      credentialRevision: metadata.credentialRevision,
    };
    profile.identity = {
      ...profile.identity,
      credentialId: metadata.credentialId,
      credentialRevision: metadata.credentialRevision,
    };
    profile.accountFingerprint = createHash('sha256').update(secret).digest('hex');
    secret.fill(0);
    profile.authorityRef = randomUUID();
    profile.promptRevision = 'surfer-directive-role-catalog-v3';
    const repository = new PostgresProjectAIConfigurationRepository(pool);
    const current = {
      projectId: actual.projectId,
      activeProviderId: 'deepseek',
      activeModelId: profile.identity.modelId,
      credentialId: metadata.credentialId,
      credentialRevision: 1,
      aiConfigurationRevision: 1,
      updatedBy: principalId,
      updatedAt: new Date().toISOString(),
    };
    expect(await repository.saveRevision({ expectedRevision: 0, next: current })).toBe('CREATED');
    const config = decodeSurferAccountAuthorityConfigV2({
      registrationId: randomUUID(),
      profile,
      rootPolicy: {
        schemaVersion: '1.1.0',
        rootId: profile.authorityRef,
        storeId,
        provider: 'deepseek',
        accountScopeId: 'fixture-' + randomUUID(),
        mode: 'ISOLATED_CONTRACT',
        currency: 'USD',
        revision: 'native-fixture-v1',
        expiresAtMs: Date.now() + 7200000,
        dailyCallLimit: null,
        surferDailyLimits: null,
      },
    });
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
    const count = { http: 0, resolver: 0 },
      hooks = { onHttp: async () => {}, uncertain: false };
    const adapter = new CredentialBackedAIProviderAdapter(
      new DeepSeekConnectivityAdapter({
        structuredContentValidation: 'CALLER',
        fetch: async () => {
          count.http++;
          await hooks.onHttp();
          if (hooks.uncertain) throw Error('Authored response lost after fake send');
          return new Response(
            JSON.stringify({
              id: 'native-fixture-response',
              model: profile.identity.modelId,
              choices: [{ message: { content: f.response.rawText } }],
              usage: { prompt_tokens: 4, completion_tokens: 3, total_tokens: 7 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        },
      }),
      vault,
      scope,
      profile.identity.modelId,
      undefined,
    );
    const options = {
      projectId: actual.projectId,
      runId: randomUUID(),
      accountConfig: config,
      authorityDatabaseUrl: authorityUrl,
      policy: executionPolicy({
        allowedSpaceIds: [actual.projectId],
        executionIdentity: surferDigest(profile.identity),
        modelRevision: `deepseek/${profile.identity.modelId}`,
        egressPolicyRevision: profile.egressPolicyRevision,
        pricingRevision: profile.pricingRevision,
        currency: profile.currency,
        limits: {
          calls: 10,
          inputTokens: 100000,
          outputTokens: 10000,
          moneyMicros: 200000,
          elapsedMs: 100000,
        },
        backgroundLimits: {
          calls: 5,
          inputTokens: 50000,
          outputTokens: 5000,
          moneyMicros: 100000,
          elapsedMs: 50000,
        },
      }),
      inputBound: { revision: profile.inputBoundRevision, upperBound: () => 100 },
      resolveActor: async () => actual.request,
    };
    const services = {
      workloadDatabaseUrl: target!,
      resolver: {
        resolve: async () => {
          count.resolver++;
          return { adapter, executionIdentity: structuredClone(profile.identity) };
        },
      },
      configuration: { getCurrent: (id: string) => repository.findCurrent(id) },
      vault,
    };
    const native = createSurferAccountRuntime(pool, options, services);
    runtimes.push(native);
    const runtime = createSurferApplicationRuntime(pool, native.execution),
      worker = runtime.createIntakeWorker(native.execution);
    const stored = await actual.source(f.item.text, { indexed: false });
    const pipeline = createProductionStage3Pipeline({
      storage: { put: async () => stored.storageKey, read: async () => Buffer.from(f.item.text) },
      transformer: new PythonDocumentFormatAdapter(),
      locator: new LucasAugmentedPlainTextAdapter(),
      transformationRepository: new PostgresTransformationRepository(pool),
      evidenceRepository: new PostgresEvidenceRepository(pool),
      progress: new PostgresSourcesStage3ProgressRepository(pool),
      atomicPersistence: new PostgresSourcesStage3AtomicPersistence(pool),
    });
    await pipeline.runForSourceVersion({
      projectId: actual.projectId,
      sourceId: stored.sourceId,
      sourceVersionId: stored.sourceVersionId,
      storageKey: stored.storageKey,
      contentHash: sha256Text(f.item.text),
      mediaType: 'text/plain',
      accessScope: ['owner'],
      sensitivity: 'private',
    });
    const event = (
      await pool.query(
        'SELECT revision_id,evidence_count FROM evidence.stage4_continuations WHERE project_id=$1 AND source_version_id=$2',
        [actual.projectId, stored.sourceVersionId],
      )
    ).rows[0];
    const job = await runtime.onSourceIndexed({
      projectId: actual.projectId,
      sourceId: stored.sourceId,
      sourceVersionId: stored.sourceVersionId,
      revisionId: event.revision_id,
      evidenceCount: event.evidence_count,
    });
    const authority = new PostgresSurferAccountAuthority(role, config);
    const state = async () =>
      (await pool.query('SELECT state FROM surfer_intake.job WHERE job_id=$1', [job.jobId])).rows[0]
        .state as string;
    const grants = async () =>
      (
        await admin.query('SELECT state FROM provider_account.grants WHERE root_id=$1', [
          config.rootPolicy.rootId,
        ])
      ).rows.map((r) => r.state as string);
    const drift = () =>
      repository.saveRevision({
        expectedRevision: 1,
        next: { ...current, aiConfigurationRevision: 2, updatedAt: new Date().toISOString() },
      });
    const readyDenied = async () => {
      await expect(worker.cycle(actual.request)).rejects.toBeDefined();
      expect(await state()).toBe('READY');
      expect(count.http).toBe(0);
      expect(await grants()).toEqual([]);
    };
    const request: SurferGenerationRequest = {
      systemInstruction: 'Authored fixture',
      prompt: '{}',
      responseSchema: { type: 'object' },
      maxOutputTokens: profile.maximum.outputTokens,
    };
    const binding: SurferProviderBinding = {
      workloadClass: 'SURFER_COGNITION',
      mode: 'ISOLATED_CONTRACT',
      operationId: 'fixture-' + randomUUID(),
      reservationId: surferDigest(randomUUID()),
      projectId: actual.projectId,
      sourceVersionId: stored.sourceVersionId,
      sensitivity: 'private',
      accessScope: ['owner'],
      identityDigest: surferDigest(profile.identity),
      profileDigest: surferDigest(profile),
      inputDigest: surferDigest(request),
      maximum: structuredClone(profile.maximum),
    };
    return {
      actual,
      f,
      native,
      runtime,
      worker,
      vault,
      scope,
      profile,
      config,
      count,
      hooks,
      authority,
      state,
      grants,
      drift,
      readyDenied,
      binding,
      request,
      options,
      services,
    };
  }
  it('inspects exact runtime-role registration in READ ONLY without creating grants or usage', async () => {
    const f = await setup(),
      client = await role.connect();
    try {
      await client.query('BEGIN READ ONLY');
      const c = f.config;
      expect(
        (
          await client.query(
            'SELECT provider_account.binding_current($1,$2,$3::jsonb,$4,$5,$6::jsonb,$7,$8,$9) AS current',
            [
              c.rootPolicy.rootId,
              storeId,
              JSON.stringify(c.rootPolicy),
              surferDigest(c.rootPolicy),
              c.registrationId,
              JSON.stringify(c.profile),
              surferDigest(c.profile),
              surferDigest(c.profile.identity),
              f.actual.projectId,
            ],
          )
        ).rows[0].current,
      ).toBe(true);
      await client.query('COMMIT');
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
    expect(await f.authority.isCurrent(f.actual.projectId)).toBe(true);
    expect(await f.authority.isCurrent('foreign')).toBe(false);
    expect(
      await new PostgresSurferAccountAuthority(admin, f.config).isCurrent(f.actual.projectId),
    ).toBe(false);
    expect(await f.grants()).toEqual([]);
    expect((await f.authority.status()).calls).toBe(0);
    await expect(
      role.query('UPDATE provider_account.roots SET enabled=true'),
    ).rejects.toBeDefined();
  });
  it('runs native Vault/gateway/account/ledger from indexed Source to memory and settles one fake send', async () => {
    const f = await setup();
    expect((await f.worker.cycle(f.actual.request)).status).toBe('COMPLETED');
    expect(await f.state()).toBe('COMPLETED');
    expect((await f.runtime.catalog(f.actual.request)).items).toHaveLength(1);
    expect(await f.grants()).toEqual(['SETTLED']);
    expect(f.count.http).toBe(1);
    const page = await f.runtime.intakeStatus(f.actual.request, {});
    expect(page.executionConfigured).toBe(true);
    expect(JSON.stringify(page)).not.toMatch(
      /credential|postgres|receipt|profile|lease_token|sessionToken/i,
    );
    expect((await f.worker.cycle(f.actual.request)).status).toBe('EMPTY');
    expect(f.count.http).toBe(1);
    await mkdir('.data/surfer-account-runtime-postgres', { recursive: true });
    await writeFile(
      '.data/surfer-account-runtime-postgres/path.json',
      JSON.stringify({
        actualStage3Pipeline: true,
        actualVaultWithFakeSecret: true,
        nativeGateway: true,
        resolverPortDouble: true,
        dedicatedAccountDatabase: true,
        fakeHttp: 1,
        actualModel: 0,
        settled: true,
        memory: true,
        fullApplicationStartup: false,
      }),
    );
  });
  it('retains READY with no grant when the fixed configuration revision changes', async () => {
    const f = await setup();
    await f.drift();
    await f.readyDenied();
  });
  it('retains READY after credential revocation', async () => {
    const f = await setup();
    await f.vault.revoke(f.scope);
    await f.readyDenied();
  });
  it('retains READY after credential replacement supersedes the captured revision', async () => {
    const f = await setup();
    await f.vault.replace({
      ...f.scope,
      expectedRevision: 1,
      secret: 'ISOLATED_REPLACEMENT_NOT_A_KEY',
    });
    await f.readyDenied();
  });
  it('refuses disabled root and disabled or DB-expired registration without granting', async () => {
    for (const change of ['root', 'registration', 'expiry']) {
      const f = await setup();
      if (change === 'root')
        await admin.query('UPDATE provider_account.roots SET enabled=false WHERE root_id=$1', [
          f.config.rootPolicy.rootId,
        ]);
      else
        await admin.query(
          `UPDATE provider_account.registrations SET ${change === 'expiry' ? "expires_at=clock_timestamp()-interval '1 second'" : 'enabled=false'} WHERE registration_id=$1`,
          [f.config.registrationId],
        );
      expect(await f.authority.isCurrent(f.actual.projectId)).toBe(false);
      await f.readyDenied();
    }
  });
  it('checks the current owner and project before dispatch and preserves waiting work', async () => {
    const f = await setup();
    await expect(
      f.worker.cycle({ ...f.actual.request, projectId: 'foreign' }),
    ).rejects.toBeDefined();
    await pool.query(
      'UPDATE auth.project_memberships SET is_owner=false WHERE principal_id=$1 AND project_id=$2',
      [principalId, f.actual.projectId],
    );
    await f.readyDenied();
    expect(f.count.resolver).toBe(0);
  });
  it('discards a prepared capture and reports NotSent when configuration changes before native generate', async () => {
    const f = await setup(),
      prepared = await f.native.execution.gateway.prepare(f.binding, f.request);
    await f.drift();
    await expect(prepared.generate(new AbortController().signal)).rejects.toBeInstanceOf(
      SurferProviderNotSentError,
    );
    expect(f.count.http).toBe(0);
    expect(await f.grants()).toEqual([]);
  });
  it('settles a response already sent after root and configuration revocation, then blocks further work', async () => {
    const f = await setup();
    f.hooks.onHttp = async () => {
      await f.drift();
      await admin.query('UPDATE provider_account.roots SET enabled=false WHERE root_id=$1', [
        f.config.rootPolicy.rootId,
      ]);
    };
    expect((await f.worker.cycle(f.actual.request)).status).toBe('COMPLETED');
    expect(await f.grants()).toEqual(['SETTLED']);
    expect((await f.runtime.catalog(f.actual.request)).items).toHaveLength(1);
    await expect(f.worker.cycle(f.actual.request)).rejects.toBeDefined();
    expect(f.count.http).toBe(1);
  });
  it('preserves UNKNOWN and an unsettled grant after a lost fake response, without redispatch', async () => {
    const f = await setup();
    f.hooks.uncertain = true;
    await f.worker.cycle(f.actual.request);
    expect(await f.state()).toBe('BLOCKED');
    expect(await f.grants()).toEqual(['AUTHORIZED']);
    expect((await f.worker.cycle(f.actual.request)).status).toBe('EMPTY');
    expect(f.count.http).toBe(1);
  });
  it('refuses profile tampering and account policy drift during readiness inspection', async () => {
    const f = await setup();
    const changed = { ...f.config, profile: { ...f.config.profile, revision: 'tampered' } };
    expect(
      await new PostgresSurferAccountAuthority(role, changed).isCurrent(f.actual.projectId),
    ).toBe(false);
    const changedPolicy = { ...f.config.rootPolicy, revision: 'replaced-policy' };
    await admin.query(
      'UPDATE provider_account.roots SET policy=$2::jsonb,policy_digest=$3 WHERE root_id=$1',
      [f.config.rootPolicy.rootId, JSON.stringify(changedPolicy), surferDigest(changedPolicy)],
    );
    await f.readyDenied();
  });
  it('closes its pool idempotently without changing account lifecycle or allowing another cycle', async () => {
    const f = await setup();
    await f.native.execution.ensureCurrent!(f.actual.request);
    await f.native.close();
    await f.native.close();
    await f.readyDenied();
    expect(await f.authority.isCurrent(f.actual.projectId)).toBe(true);
  });
  it('rejects readiness when owner authority changes during metadata inspection', async () => {
    const f = await setup(),
      runtime = createSurferApplicationRuntime(pool, {
        ...f.native.execution,
        inspectReadiness: async (actor) => {
          const state = await f.native.execution.inspectReadiness!(actor);
          await pool.query(
            'UPDATE auth.project_memberships SET is_owner=false WHERE project_id=$1',
            [f.actual.projectId],
          );
          return state;
        },
      });
    await expect(runtime.executionReadiness(f.actual.request, {})).rejects.toBeDefined();
    expect(f.count.http).toBe(0);
    expect(await f.grants()).toEqual([]);
  });
  it('rejects a changed Source metadata snapshot instead of returning stale readiness', async () => {
    const f = await setup(),
      runtime = createSurferApplicationRuntime(pool, {
        ...f.native.execution,
        inspectReadiness: async (actor) => {
          const state = await f.native.execution.inspectReadiness!(actor);
          await f.actual.source('A new source while readiness was read.');
          return state;
        },
      });
    await expect(runtime.executionReadiness(f.actual.request, {})).rejects.toMatchObject({
      code: 'STALE_VERSION',
    });
    expect(f.count.http).toBe(0);
    expect(await f.grants()).toEqual([]);
  });
  it('labels direct injected execution as external only in its allowed project scope', async () => {
    const f = await setup(),
      runtime = createSurferApplicationRuntime(pool, {
        ...f.native.execution,
        inspectReadiness: undefined,
      });
    expect(await runtime.executionReadiness(f.actual.request, {})).toEqual({
      schemaVersion: '1.0.0',
      state: 'EXTERNAL_EXECUTION',
    });
    const other = await createSurferSourceFixture(pool, principalId);
    expect(await runtime.executionReadiness(other.request, {})).toEqual({
      schemaVersion: '1.0.0',
      state: 'NOT_CONFIGURED',
    });
    expect(f.count.http).toBe(0);
  });
});
