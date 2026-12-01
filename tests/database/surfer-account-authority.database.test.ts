import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { randomUUID, createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import {
  PostgresSurferAccountAuthority,
  surferAccountAuthorityFromConfig,
} from '../../adapters/surfer-account-authority-postgres/src/index.js';
import { PostgresGlobalRelationBudget } from '../../adapters/vp-global-provider-budget-postgres/src/index.js';
import { PostgresSurferExecutionStore } from '../../adapters/surfer-execution-postgres/src/index.js';
import {
  SurferExecutionLedger,
  SurferProviderInterpreter,
} from '../../modules/surfer-execution/src/index.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import {
  priceSurferProviderUsage,
  type SurferProviderBinding,
} from '../../packages/contracts/src/surfer-provider.js';
import type {
  SurferAccountAuthorityConfig,
  SurferAccountRootPolicy,
} from '../../packages/contracts/src/surfer-account-authority.js';
import { providerFixture } from '../helpers/surfer-provider-contracts.js';
import {
  migrateSurferSourceDatabase,
  createSurferSourceFixture,
} from '../helpers/surfer-source-database.js';
import { PostgresAuthRepository } from '../../adapters/postgres-auth/src/index.js';
import { PostgresSurferSourceSession } from '../../adapters/surfer-shotgun-source-postgres/src/index.js';
import {
  ShotgunSurferSourceBridgeV2,
  ShotgunSurferCognitiveSource,
  ShotgunSurferProviderGateway,
} from '../../adapters/surfer-shotgun-bridge/src/index.js';
import { CredentialBackedAIProviderAdapter } from '../../adapters/ai-provider-router/src/index.js';
import { DeepSeekConnectivityAdapter } from '../../adapters/ai-provider-deepseek/src/index.js';
import type { CredentialVaultPort } from '../../modules/credential-vault/src/index.js';
import { unicodeLength } from '../../packages/contracts/src/document-evidence.js';
import { SURFER_SEMANTIC_FIELDS } from '../../packages/contracts/src/surfer-cognition.js';

const target = process.env.SURFER_ISOLATED_DATABASE_URL;
describe.skipIf(!target)('Surfer shared account authority in disposable PostgreSQL', () => {
  let workload: Pool,
    authorityAdmin: Pool,
    runtime: Pool,
    otherWorkload: Pool,
    authorityUrl: string,
    workloadBUrl: string;
  const storeId = randomUUID();
  beforeAll(async () => {
    const url = new URL(target!);
    if (
      url.hostname !== '127.0.0.1' ||
      url.username !== 'surfer_test' ||
      url.pathname !== '/shotgun_test_surfer'
    )
      throw new Error('Disposable Surfer target only.');
    await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
    workload = new Pool({ connectionString: target, max: 4, statement_timeout: 10000 });
    await workload.query('CREATE DATABASE surfer_authority_test');
    await workload.query('CREATE DATABASE surfer_workload_b');
    const a = new URL(target!);
    a.pathname = '/surfer_authority_test';
    authorityUrl = a.href;
    const b = new URL(target!);
    b.pathname = '/surfer_workload_b';
    workloadBUrl = b.href;
    authorityAdmin = new Pool({ connectionString: authorityUrl, max: 8, statement_timeout: 10000 });
    otherWorkload = new Pool({ connectionString: workloadBUrl, max: 4, statement_timeout: 10000 });
    const migrations = await migrateSurferSourceDatabase(authorityAdmin);
    await migrateSurferSourceDatabase(workload);
    await migrateSurferSourceDatabase(otherWorkload);
    await authorityAdmin.query(
      'INSERT INTO vp_global_budget.authority_store(store_id) VALUES($1)',
      [storeId],
    );
    runtime = new Pool({
      connectionString: authorityUrl,
      options: '-c role=shotgun_runtime',
      max: 8,
      statement_timeout: 10000,
    });
    await mkdir('.data/surfer-account-authority', { recursive: true });
    await writeFile(
      '.data/surfer-account-authority/schema.json',
      JSON.stringify({
        migrations,
        version: (await authorityAdmin.query('SELECT version() AS version')).rows[0].version,
        workloadDatabase: 'shotgun_test_surfer',
        secondWorkloadDatabase: 'surfer_workload_b',
        authorityDatabase: 'surfer_authority_test',
        actualProviderCalls: 0,
      }),
    );
  }, 60000);
  afterAll(async () => {
    await Promise.all([
      runtime?.end(),
      authorityAdmin?.end(),
      workload?.end(),
      otherWorkload?.end(),
    ]);
  });

  async function setup(
    options: {
      limit?: number;
      seedLegacy?: number;
      link?: boolean;
      surferLimits?: Partial<SurferAccountRootPolicy['surferDailyLimits']>;
    } = {},
  ) {
    const f = providerFixture(new PostgresSurferExecutionStore(workload)),
      rootId = randomUUID(),
      registrationId = randomUUID(),
      limit = options.limit ?? 4;
    f.profile.authorityRef = rootId;
    const fixtureSecret = Buffer.from('ISOLATED_ACCOUNT_FIXTURE_' + rootId);
    f.profile.accountFingerprint = createHash('sha256').update(fixtureSecret).digest('hex');
    const policy: SurferAccountRootPolicy = {
      schemaVersion: '1.0.0',
      rootId,
      storeId,
      provider: 'deepseek',
      accountScopeId: 'fixture-declared-account-' + randomUUID(),
      mode: 'ISOLATED_CONTRACT',
      currency: 'USD',
      revision: 'fixture-root-v1',
      expiresAtMs: Date.now() + 3600000,
      dailyCallLimit: limit,
      surferDailyLimits: {
        calls: limit,
        inputTokens: 1000000,
        outputTokens: 100000,
        moneyMicros: 1000000,
        elapsedMs: 1000000,
        ...options.surferLimits,
      },
    };
    const config: SurferAccountAuthorityConfig = {
      rootPolicy: policy,
      registrationId,
      profile: f.profile,
    };
    await authorityAdmin.query(
      'INSERT INTO provider_account.roots(root_id,store_id,policy,policy_digest,enabled) VALUES($1,$2,$3::jsonb,$4,true)',
      [rootId, storeId, JSON.stringify(policy), surferDigest(policy)],
    );
    await authorityAdmin.query(
      `INSERT INTO provider_account.registrations(registration_id,root_id,profile,profile_digest,identity_digest,project_ids,access_scopes,runtime_role,expires_at,enabled) VALUES($1,$2,$3::jsonb,$4,$5,$6,$7,'shotgun_runtime',clock_timestamp()+interval '1 hour',true)`,
      [
        registrationId,
        rootId,
        JSON.stringify(f.profile),
        surferDigest(f.profile),
        surferDigest(f.profile.identity),
        [f.basis.authority.projectId],
        ['owner'],
      ],
    );
    const relationAuthorityId = randomUUID();
    await authorityAdmin.query(
      `INSERT INTO vp_global_budget.policies(authority_id,provider,account_fingerprint,workload_class,budget_timezone,daily_limit) VALUES($1,'deepseek',$2,'VP_RELATION','UTC',100)`,
      [relationAuthorityId, f.profile.accountFingerprint],
    );
    const relation = new PostgresGlobalRelationBudget(runtime, {
      storeId,
      authorityId: relationAuthorityId,
      provider: 'deepseek',
      accountFingerprint: f.profile.accountFingerprint,
      dailyLimit: 100,
    });
    for (let i = 0; i < (options.seedLegacy ?? 0); i++)
      await relation.claim('seed-' + randomUUID());
    if (options.link !== false)
      await authorityAdmin.query(
        'INSERT INTO provider_account.legacy_links(authority_id,root_id) VALUES($1,$2)',
        [relationAuthorityId, rootId],
      );
    const authority = new PostgresSurferAccountAuthority(runtime, config);
    const binding = (extra: Partial<SurferProviderBinding> = {}): SurferProviderBinding => ({
      workloadClass: 'SURFER_COGNITION',
      mode: 'ISOLATED_CONTRACT',
      operationId: randomUUID(),
      reservationId: surferDigest(randomUUID()),
      projectId: f.basis.authority.projectId,
      sourceVersionId: f.anchor.source.sourceVersionId,
      sensitivity: 'private',
      accessScope: ['owner'],
      identityDigest: surferDigest(f.profile.identity),
      profileDigest: surferDigest(f.profile),
      inputDigest: surferDigest('fixture-input'),
      maximum: structuredClone(f.profile.maximum),
      ...extra,
    });
    const usage = priceSurferProviderUsage(4, 3, 5, f.profile);
    return {
      ...f,
      fixtureSecret,
      rootId,
      registrationId,
      policy: f.policy,
      rootPolicy: policy,
      config,
      relationAuthorityId,
      relation,
      authority,
      binding,
      usage,
    };
  }
  it('executes real SQL grants and idempotent settlement without minting another send permit', async () => {
    const f = await setup(),
      b = f.binding(),
      receipt = await f.authority.authorize(b);
    expect(receipt.bindingDigest).toBe(surferDigest(b));
    expect((await f.authority.status()).calls).toBe(1);
    await f.authority.settle(b, receipt, f.usage);
    await f.authority.settle(b, receipt, f.usage);
    expect((await f.authority.status()).pending).toBe(0);
    await expect(f.authority.authorize(b)).rejects.toThrow();
    await expect(f.authority.settle(b, receipt, { ...f.usage, elapsedMs: 6 })).rejects.toThrow();
    expect((await f.authority.status()).calls).toBe(1);
  });
  it('imports existing VP counts without changing them and shares one concurrent call ceiling', async () => {
    const f = await setup({ limit: 5, seedLegacy: 2 });
    expect((await f.authority.status()).calls).toBe(2);
    expect((await f.relation.status()).claimedCount).toBe(2);
    const attempts = await Promise.allSettled(
      Array.from({ length: 10 }, (_, i) =>
        i % 2
          ? f.relation.claim('workload-vp-' + randomUUID())
          : f.authority.authorize(f.binding()),
      ),
    );
    expect(attempts.filter((x) => x.status === 'fulfilled')).toHaveLength(3);
    expect((await f.authority.status()).calls).toBe(5);
    const q = await authorityAdmin.query(
      'SELECT count(*)::integer AS n FROM provider_account.grants WHERE root_id=$1',
      [f.rootId],
    );
    expect(q.rows[0].n + (await f.relation.status()).claimedCount).toBe(5);
  });
  it('uses one account authority from two different workload databases and survives workload reset', async () => {
    const f = await setup({ limit: 2 });
    expect((await workload.query('SELECT current_database() AS n')).rows[0].n).not.toBe(
      (await otherWorkload.query('SELECT current_database() AS n')).rows[0].n,
    );
    const runtimeUrl = new URL(authorityUrl);
    runtimeUrl.searchParams.set('options', '-c role=shotgun_runtime');
    const a = surferAccountAuthorityFromConfig({
        workloadDatabaseUrl: target!,
        authorityDatabaseUrl: runtimeUrl.href,
        config: f.config,
      }),
      b = surferAccountAuthorityFromConfig({
        workloadDatabaseUrl: workloadBUrl,
        authorityDatabaseUrl: runtimeUrl.href,
        config: f.config,
      });
    try {
      await a.authority.authorize(f.binding());
      await workload.query('TRUNCATE surfer_execution.budget_state');
      await b.authority.authorize(f.binding());
      await expect(a.authority.authorize(f.binding())).rejects.toThrow();
      expect((await f.authority.status()).calls).toBe(2);
    } finally {
      await a.close();
      await b.close();
    }
  });
  it('holds unknown maximum reservations and blocks concurrent copies of the same operation', async () => {
    const f = await setup(),
      b = f.binding();
    await f.authority.authorize(b);
    await expect(
      f.authority.authorize({ ...b, reservationId: surferDigest('restore-copy') }),
    ).rejects.toThrow();
    expect((await f.authority.status()).pending).toBe(1);
    expect((await f.authority.status()).calls).toBe(1);
  });
  it('rejects stale profile, forged scope, restricted data, fake mode and wrong store', async () => {
    const f = await setup();
    for (const change of [
      { projectId: 'other' },
      { accessScope: ['admin'] },
      { mode: 'LIVE' as const },
      { profileDigest: surferDigest('foreign') },
    ])
      await expect(f.authority.authorize(f.binding(change))).rejects.toThrow();
    const wrong = new PostgresSurferAccountAuthority(runtime, {
      ...f.config,
      rootPolicy: { ...f.rootPolicy, storeId: randomUUID() },
    });
    await expect(wrong.authorize(f.binding())).rejects.toThrow();
    expect((await f.authority.status()).calls).toBe(0);
  });
  it('rejects disabled/expired registrations and a changed root quota without resetting usage', async () => {
    const f = await setup();
    await f.authority.authorize(f.binding());
    await authorityAdmin.query(
      "UPDATE provider_account.registrations SET expires_at=clock_timestamp()-interval '1 second' WHERE registration_id=$1",
      [f.registrationId],
    );
    await expect(f.authority.authorize(f.binding())).rejects.toThrow();
    await authorityAdmin.query(
      "UPDATE provider_account.registrations SET expires_at=clock_timestamp()+interval '1 hour' WHERE registration_id=$1",
      [f.registrationId],
    );
    await authorityAdmin.query(
      "UPDATE provider_account.roots SET policy=jsonb_set(policy,'{dailyCallLimit}','100') WHERE root_id=$1",
      [f.rootId],
    );
    await expect(f.authority.authorize(f.binding())).rejects.toThrow();
    expect((await f.authority.status()).calls).toBe(1);
  });
  it('preserves grants and blocks reauthorization after a lost COMMIT acknowledgement', async () => {
    const f = await setup(),
      b = f.binding();
    let lost = false;
    const pool = {
      connect: async () => {
        const c = await runtime.connect();
        return new Proxy(c, {
          get(t, k) {
            const v = Reflect.get(t, k, t);
            if (k === 'query')
              return async (...args: unknown[]) => {
                const result = await Reflect.apply(v, t, args);
                if (args[0] === 'COMMIT' && !lost) {
                  lost = true;
                  throw new Error('lost COMMIT ack');
                }
                return result;
              };
            return typeof v === 'function' ? v.bind(t) : v;
          },
        });
      },
    };
    const owner = new PostgresSurferAccountAuthority(pool, f.config);
    await expect(owner.authorize(b)).rejects.toMatchObject({ code: 'OUTCOME_UNKNOWN' });
    await expect(f.authority.authorize(b)).rejects.toThrow();
    expect((await f.authority.status()).calls).toBe(1);
  });
  it('records real usage overages and stops further grants instead of clipping/refunding', async () => {
    const f = await setup(),
      b = f.binding(),
      r = await f.authority.authorize(b),
      usage = priceSurferProviderUsage(f.profile.maximum.inputTokens + 1, 3, 5, f.profile);
    await f.authority.settle(b, r, usage);
    await expect(f.authority.authorize(f.binding())).rejects.toThrow();
    expect((await f.authority.status()).calls).toBe(1);
  });
  it('permits only a proven unused VP release and refuses resetting counters or clearing a send fence', async () => {
    const f = await setup(),
      claim = await f.relation.claim('unused');
    await f.relation.releaseUnused(claim);
    await f.relation.releaseUnused(claim);
    expect((await f.authority.status()).calls).toBe(0);
    const input = {
        workloadIdentity: 'sent',
        projectId: 'fixture-project',
        relationJobId: randomUUID(),
        semanticAttemptId: randomUUID(),
        executionKey: surferDigest('sent'),
        providerIdentity: 'deepseek/fixture-only-model',
      },
      sent = await f.relation.reserveAttempt(input);
    await f.relation.authorizeExecution({ ...input, claim: sent });
    await expect(f.relation.releaseUnused(sent)).rejects.toThrow();
    await expect(
      runtime.query(
        'UPDATE vp_global_budget.daily_usage SET claimed_count=0 WHERE authority_id=$1',
        [f.relationAuthorityId],
      ),
    ).rejects.toThrow();
    await expect(
      runtime.query(
        'UPDATE vp_global_budget.claims SET execution_authorized_at=NULL WHERE claim_id=$1',
        [sent.claimId],
      ),
    ).rejects.toThrow();
    expect((await f.authority.status()).calls).toBe(1);
  });
  it('cannot forge a legacy released/unadmitted claim to manufacture a shared-budget refund', async () => {
    const f = await setup();
    await f.relation.claim('genuinely-admitted');
    for (const state of ['RELEASED', 'RESERVED'])
      await expect(
        runtime.query(
          `INSERT INTO vp_global_budget.claims(claim_id,authority_id,budget_day,workload_identity,state) VALUES($1,$2,vp_global_budget.current_budget_day(),'forged',$3)`,
          [randomUUID(), f.relationAuthorityId, state],
        ),
      ).rejects.toThrow();
    await expect(
      runtime.query(
        'UPDATE vp_global_budget.daily_usage SET claimed_count=claimed_count-1 WHERE authority_id=$1',
        [f.relationAuthorityId],
      ),
    ).rejects.toThrow();
    expect((await f.authority.status()).calls).toBe(1);
  });
  it('denies direct runtime writes and grants only the narrow function capability', async () => {
    const f = await setup();
    for (const sql of [
      'UPDATE provider_account.roots SET enabled=false',
      'DELETE FROM provider_account.grants',
      'TRUNCATE provider_account.daily_calls',
      'SELECT provider_account.admit($1,current_date,-1)',
    ])
      await expect(runtime.query(sql, sql.includes('$1') ? [f.rootId] : [])).rejects.toThrow();
    expect((await f.authority.status()).calls).toBe(0);
  });
  it('retains the legacy reserve, one-use execution, settle and replay contract under a shared root', async () => {
    const f = await setup(),
      input = {
        workloadIdentity: 'linked-vp',
        projectId: 'fixture-vp',
        relationJobId: randomUUID(),
        semanticAttemptId: randomUUID(),
        executionKey: surferDigest('legacy-settle'),
        providerIdentity: 'deepseek/fixture-only-model',
      },
      claim = await f.relation.reserveAttempt(input);
    expect((await f.relation.reserveAttempt(input)).claimId).toBe(claim.claimId);
    await f.relation.authorizeExecution({ ...input, claim });
    await expect(f.relation.authorizeExecution({ ...input, claim })).rejects.toThrow();
    const settlement = {
      claim,
      state: 'PROVIDER_SUCCEEDED' as const,
      projectId: input.projectId,
      relationRequestId: 'fixture-request',
      providerRequestId: 'fixture-provider',
      model: 'fixture-only-model',
      inputTokens: 4,
      outputTokens: 3,
    };
    await f.relation.settle(settlement);
    await f.relation.settle(settlement);
    await f.relation.releaseUnused(claim);
    expect((await f.relation.status()).claimedCount).toBe(1);
    expect((await f.authority.status()).calls).toBe(1);
  });
  it('keeps unlinked legacy policies unchanged and cannot split one credential across account roots', async () => {
    const f = await setup({ link: false, limit: 1 });
    await f.relation.claim('legacy-unlinked-a');
    await f.relation.claim('legacy-unlinked-b');
    expect((await f.relation.status()).claimedCount).toBe(2);
    expect((await f.authority.status()).calls).toBe(0);
    const other = await setup();
    await expect(
      authorityAdmin.query(
        'INSERT INTO provider_account.legacy_links(authority_id,root_id) VALUES($1,$2)',
        [f.relationAuthorityId, other.rootId],
      ),
    ).rejects.toThrow();
  });
  it('validates URL target separation with an actual pinned configuration', async () => {
    const f = await setup();
    expect(() =>
      surferAccountAuthorityFromConfig({
        workloadDatabaseUrl: target!,
        authorityDatabaseUrl: target!,
        config: f.config,
      }),
    ).toThrow('Workload');
    expect(() =>
      surferAccountAuthorityFromConfig({
        workloadDatabaseUrl: target!,
        authorityDatabaseUrl: authorityUrl + '?host=127.0.0.1',
        config: f.config,
      }),
    ).toThrow('Ambiguous');
  });
  it('applies Surfer resource reservations across registrations and accounts only known usage on settlement', async () => {
    const f = await setup({ surferLimits: { inputTokens: 15000 } }),
      b = f.binding(),
      r = await f.authority.authorize(b),
      registration = randomUUID();
    await authorityAdmin.query(
      `INSERT INTO provider_account.registrations SELECT $1,root_id,profile,profile_digest,identity_digest,project_ids,access_scopes,runtime_role,expires_at,enabled FROM provider_account.registrations WHERE registration_id=$2`,
      [registration, f.registrationId],
    );
    const other = new PostgresSurferAccountAuthority(runtime, {
      ...f.config,
      registrationId: registration,
    });
    await expect(other.authorize(f.binding())).rejects.toThrow();
    await f.authority.settle(b, r, f.usage);
    await other.authorize(f.binding());
    expect((await other.status()).calls).toBe(2);
  });
  it('shares the same UTC day with VP and never reissues an older-day unknown grant', async () => {
    const f = await setup({ limit: 1 }),
      b = f.binding();
    try {
      await authorityAdmin.query(
        "CREATE OR REPLACE FUNCTION vp_global_budget.current_budget_day() RETURNS date LANGUAGE sql VOLATILE AS $$ SELECT DATE '2026-10-26' $$",
      );
      await f.authority.authorize(b);
      expect((await f.authority.status()).calls).toBe(1);
      await authorityAdmin.query(
        "CREATE OR REPLACE FUNCTION vp_global_budget.current_budget_day() RETURNS date LANGUAGE sql VOLATILE AS $$ SELECT DATE '2026-10-27' $$",
      );
      await f.relation.claim('next-day');
      await expect(f.authority.authorize(f.binding())).rejects.toThrow();
      await expect(f.authority.authorize(b)).rejects.toThrow();
      expect((await f.authority.status()).pending).toBe(1);
      expect((await f.authority.status()).calls).toBe(1);
    } finally {
      await authorityAdmin.query(
        "CREATE OR REPLACE FUNCTION vp_global_budget.current_budget_day() RETURNS date LANGUAGE sql VOLATILE AS $$ SELECT (clock_timestamp() AT TIME ZONE 'UTC')::date $$",
      );
    }
  });
  it('enforces binding checks in the DB even when a caller bypasses the TypeScript codec', async () => {
    const f = await setup();
    for (const changed of [
      { ...f.binding(), projectId: 'foreign' },
      { ...f.binding(), workloadClass: 'VP_RELATION' },
      { ...f.binding(), accessScope: ['admin'] },
      { ...f.binding(), accessScope: [] },
      { ...f.binding(), authorized: true },
    ]) {
      await expect(
        runtime.query(
          'SELECT provider_account.authorize($1,$2::jsonb,$3,$4,$5::jsonb,$6,$7::jsonb,$8,$9)',
          [
            f.rootId,
            JSON.stringify(f.rootPolicy),
            surferDigest(f.rootPolicy),
            f.registrationId,
            JSON.stringify(f.profile),
            surferDigest(f.profile),
            JSON.stringify(changed),
            surferDigest(changed),
            randomUUID(),
          ],
        ),
      ).rejects.toThrow();
    }
    expect((await f.authority.status()).calls).toBe(0);
  });
  it('checks the registered runtime role, not an asserted identity in a request', async () => {
    const f = await setup();
    await authorityAdmin.query(
      'CREATE ROLE surfer_unapproved NOLOGIN; GRANT USAGE ON SCHEMA provider_account TO surfer_unapproved; GRANT EXECUTE ON FUNCTION provider_account.authorize(uuid,jsonb,text,uuid,jsonb,text,jsonb,text,uuid),provider_account.settle(uuid,uuid,uuid,uuid,jsonb,text,jsonb,text),provider_account.status(uuid,uuid,uuid) TO surfer_unapproved',
    );
    const pool = new Pool({ connectionString: authorityUrl, options: '-c role=surfer_unapproved' });
    try {
      const other = new PostgresSurferAccountAuthority(pool, f.config);
      await expect(other.authorize(f.binding())).rejects.toThrow();
      await expect(other.status()).rejects.toThrow();
      expect((await f.authority.status()).calls).toBe(0);
    } finally {
      await pool.end();
    }
  });
  it('settles already incurred usage after expiry or disable without granting more work', async () => {
    const f = await setup(),
      b = f.binding(),
      r = await f.authority.authorize(b);
    await authorityAdmin.query(
      'UPDATE provider_account.registrations SET enabled=false WHERE registration_id=$1',
      [f.registrationId],
    );
    await authorityAdmin.query('UPDATE provider_account.roots SET enabled=false WHERE root_id=$1', [
      f.rootId,
    ]);
    await f.authority.settle(b, r, f.usage);
    await expect(f.authority.authorize(f.binding())).rejects.toThrow();
    await expect(f.relation.claim('paused')).rejects.toThrow();
    expect((await f.authority.status()).pending).toBe(0);
    expect((await f.authority.status()).calls).toBe(1);
  });
  it('blocks an unstarted legacy send after root disable, while preserving a provably unused release', async () => {
    const f = await setup(),
      input = {
        workloadIdentity: 'pre-pause-vp',
        projectId: 'fixture-vp',
        relationJobId: randomUUID(),
        semanticAttemptId: randomUUID(),
        executionKey: surferDigest('pause'),
        providerIdentity: 'deepseek/fixture-only-model',
      },
      claim = await f.relation.reserveAttempt(input);
    await authorityAdmin.query('UPDATE provider_account.roots SET enabled=false WHERE root_id=$1', [
      f.rootId,
    ]);
    await expect(f.relation.authorizeExecution({ ...input, claim })).rejects.toThrow();
    await f.relation.releaseUnused(claim);
    expect((await f.authority.status()).calls).toBe(0);
  });
  it('connects real Source, vault capture, DeepSeek Fake HTTP, shared authority and durable response replay', async () => {
    const f = await setup(),
      principal = (
        await new PostgresAuthRepository(workload).bootstrapLocalOwnerPrincipal({
          accountId: 'account-source-' + randomUUID(),
        })
      ).principalId,
      actual = await createSurferSourceFixture(workload, principal),
      stored = await actual.source('표본 A의 질량은 3000 g이다.');
    await authorityAdmin.query(
      'UPDATE provider_account.registrations SET project_ids=$1 WHERE registration_id=$2',
      [[actual.projectId], f.registrationId],
    );
    const sessions = new PostgresSurferSourceSession(workload),
      source = new ShotgunSurferCognitiveSource(new ShotgunSurferSourceBridgeV2(sessions)),
      material = await sessions.withSnapshotV2(
        actual.request,
        async (s) => (await s.readMaterialV2(stored.sourceId)).material,
      ),
      e = material.evidence.find((e) => e.pointer === '')!,
      selection = {
        sourceId: stored.sourceId,
        evidenceId: e.evidenceId,
        start: 0,
        end: unicodeLength(e.quote.exact),
        targetUnit: null,
      },
      view = await source.observe(actual.request, {
        schemaVersion: '1.0.0',
        selections: [selection],
      });
    let http = 0,
      vaultReads = 0;
    const vault = {
      withCredential: async (
        _scope: unknown,
        callback: (secret: Uint8Array, metadata: unknown) => Promise<unknown>,
      ) => {
        vaultReads++;
        return callback(f.fixtureSecret, {
          projectId: actual.projectId,
          providerId: 'deepseek',
          credentialId: f.profile.identity.credentialId,
          credentialRevision: 1,
          lifecycleState: 'active',
        });
      },
    } as unknown as CredentialVaultPort;
    const connectivity = new DeepSeekConnectivityAdapter({
      fetch: async () => {
        http++;
        return new Response(
          JSON.stringify({
            id: 'isolated-fake-response',
            model: f.profile.identity.modelId,
            usage: { prompt_tokens: 4, completion_tokens: 3, total_tokens: 7 },
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    fields: SURFER_SEMANTIC_FIELDS.map((name) => ({
                      name,
                      state: 'MISSING',
                      reason: 'ISOLATED_CONTRACT_NOT_ACTUAL_MODEL',
                      anchorRefs: view.anchors.map((a) => ({
                        anchorId: a.anchorId,
                        revision: a.revision,
                        digest: a.digest,
                      })),
                    })),
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      },
    });
    const adapter = new CredentialBackedAIProviderAdapter(
        connectivity,
        vault,
        {
          projectId: actual.projectId,
          providerId: 'deepseek',
          credentialId: f.profile.identity.credentialId,
          credentialRevision: 1,
        },
        f.profile.identity.modelId,
        undefined,
      ),
      gateway = new ShotgunSurferProviderGateway(
        { resolve: async () => ({ adapter, executionIdentity: f.profile.identity }) },
        f.profile,
        f.authority,
        { revision: f.profile.inputBoundRevision, upperBound: () => 100 },
      );
    const ledger = new SurferExecutionLedger(new PostgresSurferExecutionStore(workload), {
        ...f.policy,
        allowedSpaceIds: [actual.projectId],
      }),
      owner = new SurferProviderInterpreter(source, ledger, gateway, f.profile),
      task = { ...f.task, basis: view.basis, selections: [selection] };
    expect((await owner.interpret(actual.request, task)).status).toBe(
      'CANDIDATE_NOT_SEMANTICALLY_VALIDATED',
    );
    expect((await owner.interpret(actual.request, task)).replayed).toBe(true);
    expect(http).toBe(1);
    expect(vaultReads).toBe(1);
    expect((await f.authority.status()).calls).toBe(1);
    expect((await f.authority.status()).pending).toBe(0);
    await workload.query(
      'DELETE FROM auth.project_memberships WHERE project_id=$1 AND principal_id=$2',
      [actual.projectId, principal],
    );
    expect((await owner.interpret(actual.request, task)).status).toBe('SOURCE_UNAVAILABLE');
    expect(http).toBe(1);
  });
  it('resolves an observed response after real account settlement acknowledgement loss without a second grant', async () => {
    const f = await setup(),
      base = f.gateway.prepare;
    let lost = true;
    f.gateway.prepare = async (binding, request) => {
      const p = await base(binding, request),
        generate = p.generate;
      return {
        ...p,
        generate: async (signal) => {
          const receipt = await f.authority.authorize(binding),
            out = await generate(signal);
          return { ...out, receipt };
        },
      };
    };
    f.gateway.reconcile = async (b, r, u) => {
      await f.authority.settle(b, r, u);
      if (lost) {
        lost = false;
        throw new Error('lost settlement ack');
      }
    };
    const owner = () =>
      new SurferProviderInterpreter(
        f.source,
        new SurferExecutionLedger(new PostgresSurferExecutionStore(workload), f.policy),
        f.gateway,
        f.profile,
      );
    expect((await owner().interpret('allow', f.task)).status).toBe('OUTCOME_UNKNOWN');
    expect((await owner().interpret('allow', f.task)).status).toBe(
      'CANDIDATE_NOT_SEMANTICALLY_VALIDATED',
    );
    expect(f.control.sends).toBe(1);
    expect((await f.authority.status()).calls).toBe(1);
  });
  it('rehearses schema rollback and exact ledger restoration without resetting VP or shared grants', async () => {
    const f = await setup({ limit: 2, seedLegacy: 1 }),
      b = f.binding();
    await f.authority.authorize(b);
    const tables = [
      'roots',
      'registrations',
      'daily_calls',
      'grants',
      'legacy_links',
      'credential_accounts',
      'legacy_releases',
      'legacy_admissions',
    ] as const;
    const dump = async (table: string) =>
      (
        await authorityAdmin.query(`SELECT to_jsonb(t) AS row FROM provider_account.${table} t`)
      ).rows
        .map((x) => x.row)
        .sort((a, b) => surferDigest(a).localeCompare(surferDigest(b)));
    const saved = new Map<string, unknown[]>();
    for (const t of tables) saved.set(t, await dump(t));
    const before = (
      await authorityAdmin.query(
        'SELECT to_jsonb(t) AS row FROM vp_global_budget.daily_usage t ORDER BY authority_id,budget_day',
      )
    ).rows;
    await authorityAdmin.query(
      await readFile(
        new URL('../../adapters/surfer-account-authority-postgres/rollback.sql', import.meta.url),
        'utf8',
      ),
    );
    expect(
      (
        await authorityAdmin.query(
          'SELECT to_jsonb(t) AS row FROM vp_global_budget.daily_usage t ORDER BY authority_id,budget_day',
        )
      ).rows,
    ).toEqual(before);
    await authorityAdmin.query(
      await readFile(
        new URL('../../db/migrations/144_surfer_account_authority.sql', import.meta.url),
        'utf8',
      ),
    );
    for (const t of ['roots', 'registrations', 'legacy_links', 'grants'] as const)
      await authorityAdmin.query(
        `INSERT INTO provider_account.${t} SELECT * FROM jsonb_populate_recordset(NULL::provider_account.${t},$1::jsonb)`,
        [JSON.stringify(saved.get(t))],
      );
    await authorityAdmin.query('TRUNCATE provider_account.daily_calls');
    await authorityAdmin.query(
      'INSERT INTO provider_account.daily_calls SELECT * FROM jsonb_populate_recordset(NULL::provider_account.daily_calls,$1::jsonb)',
      [JSON.stringify(saved.get('daily_calls'))],
    );
    for (const t of ['credential_accounts', 'legacy_releases', 'legacy_admissions'] as const)
      await authorityAdmin.query(
        `INSERT INTO provider_account.${t} SELECT * FROM jsonb_populate_recordset(NULL::provider_account.${t},$1::jsonb) ON CONFLICT DO NOTHING`,
        [JSON.stringify(saved.get(t))],
      );
    for (const t of tables) expect(await dump(t)).toEqual(saved.get(t));
    expect((await f.authority.status()).calls).toBe(2);
    await expect(f.authority.authorize(b)).rejects.toThrow();
    await expect(f.relation.claim('after-restore')).rejects.toThrow();
  });
});
