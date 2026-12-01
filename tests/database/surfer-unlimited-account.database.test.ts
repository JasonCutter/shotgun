import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { migrateSurferSourceDatabase } from '../helpers/surfer-source-database.js';
import { closeoutFixture } from '../helpers/surfer-runtime-controls.js';
import {
  PostgresSurferAccountAuthority,
  PostgresSurferAccountCloseout,
} from '../../adapters/surfer-account-authority-postgres/src/index.js';
import { decodeSurferAccountAuthorityConfigV2 } from '../../packages/contracts/src/surfer-account-authority-v2.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import {
  priceSurferProviderUsage,
  type SurferProviderBinding,
} from '../../packages/contracts/src/surfer-provider.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL;
describe.skipIf(!target)(
  'Uncapped daily admission in disposable PostgreSQL, zero model calls',
  () => {
    let admin: Pool, runtime: Pool;
    const store = randomUUID();
    const newRuntime = () =>
      new Pool({
        connectionString: target,
        options: '-c role=shotgun_runtime',
        max: 3,
        statement_timeout: 10000,
      });
    beforeAll(async () => {
      const u = new URL(target!);
      if (
        u.hostname !== '127.0.0.1' ||
        u.username !== 'surfer_test' ||
        u.pathname !== '/shotgun_test_surfer'
      )
        throw new Error('Disposable database required.');
      await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
      admin = new Pool({ connectionString: target, max: 1, statement_timeout: 10000 });
      await migrateSurferSourceDatabase(admin);
      await admin.query('INSERT INTO vp_global_budget.authority_store(store_id) VALUES($1)', [
        store,
      ]);
      runtime = newRuntime();
    }, 60000);
    afterAll(async () => {
      await runtime?.end();
      await admin?.end();
    });
    async function setup(bounded = false) {
      const request = closeoutFixture();
      request.config = decodeSurferAccountAuthorityConfigV2({
        ...request.config,
        rootPolicy: bounded
          ? { ...request.config.rootPolicy, storeId: store }
          : {
              ...request.config.rootPolicy,
              storeId: store,
              schemaVersion: '1.1.0',
              dailyCallLimit: null,
              surferDailyLimits: null,
            },
      });
      const config = decodeSurferAccountAuthorityConfigV2(request.config),
        r = config.rootPolicy,
        p = config.profile;
      await admin.query(
        "INSERT INTO vp_global_budget.policies(authority_id,provider,account_fingerprint,workload_class,budget_timezone,daily_limit) VALUES($1,'deepseek',$2,'VP_RELATION','UTC',100)",
        [request.legacyAuthorityId, p.accountFingerprint],
      );
      if (!bounded)
        await admin.query(
          'INSERT INTO vp_global_budget.daily_usage VALUES($1,vp_global_budget.current_budget_day(),100)',
          [request.legacyAuthorityId],
        );
      await admin.query(
        'INSERT INTO provider_account.roots(root_id,store_id,policy,policy_digest,enabled) VALUES($1,$2,$3::jsonb,$4,true)',
        [r.rootId, store, JSON.stringify(r), surferDigest(r)],
      );
      await admin.query(
        "INSERT INTO provider_account.registrations(registration_id,root_id,profile,profile_digest,identity_digest,project_ids,access_scopes,runtime_role,expires_at,enabled) VALUES($1,$2,$3::jsonb,$4,$5,ARRAY['fixture-project'],ARRAY['owner'],'shotgun_runtime',clock_timestamp()+interval '1 hour',true)",
        [
          config.registrationId,
          r.rootId,
          JSON.stringify(p),
          surferDigest(p),
          surferDigest(p.identity),
        ],
      );
      await admin.query('INSERT INTO provider_account.legacy_links VALUES($1,$2)', [
        request.legacyAuthorityId,
        r.rootId,
      ]);
      const authority = new PostgresSurferAccountAuthority(runtime, config),
        binding = (): SurferProviderBinding => ({
          workloadClass: 'SURFER_COGNITION',
          mode: 'ISOLATED_CONTRACT',
          operationId: 'semantic:' + request.stoppedRunId + ':' + randomUUID(),
          reservationId: surferDigest(randomUUID()),
          projectId: 'fixture-project',
          sourceVersionId: randomUUID(),
          sensitivity: 'private',
          accessScope: ['owner'],
          identityDigest: surferDigest(p.identity),
          profileDigest: surferDigest(p),
          inputDigest: surferDigest('test'),
          maximum: structuredClone(p.maximum),
        });
      return { request, config, authority, binding, usage: priceSurferProviderUsage(4, 3, 5, p) };
    }
    it('admits and records101 same-day Surfer calls above100 legacy calls, retaining an UNKNOWN hold', async () => {
      const f = await setup();
      let last: SurferProviderBinding | undefined;
      for (let i = 0; i < 101; i++) {
        const b = f.binding(),
          receipt = await f.authority.authorize(b);
        if (i < 100) await f.authority.settle(b, receipt, f.usage);
        else last = b;
      }
      expect(await f.authority.status()).toMatchObject({
        dailyCallLimit: null,
        calls: 201,
        pending: 1,
      });
      await expect(f.authority.authorize(last!)).rejects.toBeDefined();
      expect((await f.authority.status()).calls).toBe(201);
      expect(
        (
          await admin.query(
            'SELECT claimed_count FROM vp_global_budget.daily_usage WHERE authority_id=$1',
            [f.request.legacyAuthorityId],
          )
        ).rows[0].claimed_count,
      ).toBe(100);
    }, 30000);
    it('preserves finite v1 quota decisions', async () => {
      const f = await setup(true);
      for (let i = 0; i < 4; i++) await f.authority.authorize(f.binding());
      await expect(f.authority.authorize(f.binding())).rejects.toBeDefined();
      expect((await f.authority.status()).calls).toBe(4);
    });
    it('rejects wrong scope, tampered maximum and runtime policy writes', async () => {
      const f = await setup(),
        b = f.binding();
      await expect(
        f.authority.authorize({ ...b, projectId: 'another-project' }),
      ).rejects.toBeDefined();
      await expect(
        f.authority.authorize({ ...b, maximum: { ...b.maximum, calls: 2 } }),
      ).rejects.toBeDefined();
      await expect(
        runtime.query('UPDATE provider_account.roots SET enabled=true'),
      ).rejects.toBeDefined();
      expect((await f.authority.status()).calls).toBe(100);
    });
    it('still refuses disabled and expired roots', async () => {
      const f = await setup();
      await admin.query('UPDATE provider_account.roots SET enabled=false WHERE root_id=$1', [
        f.config.rootPolicy.rootId,
      ]);
      await expect(f.authority.authorize(f.binding())).rejects.toBeDefined();
      const root = { ...f.config.rootPolicy, expiresAtMs: Date.now() - 1000 };
      await admin.query(
        'UPDATE provider_account.roots SET enabled=true,policy=$2::jsonb,policy_digest=$3 WHERE root_id=$1',
        [root.rootId, JSON.stringify(root), surferDigest(root)],
      );
      await expect(
        new PostgresSurferAccountAuthority(runtime, { ...f.config, rootPolicy: root }).authorize(
          f.binding(),
        ),
      ).rejects.toBeDefined();
    });
    it('keeps overage blocking and immutable settlement', async () => {
      const f = await setup(),
        b = f.binding(),
        r = await f.authority.authorize(b);
      const usage = priceSurferProviderUsage(
        4,
        3,
        f.config.profile.maximum.elapsedMs + 1,
        f.config.profile,
      );
      await f.authority.settle(b, r, usage);
      await expect(f.authority.authorize(f.binding())).rejects.toBeDefined();
      await expect(f.authority.settle(b, r, f.usage)).rejects.toBeDefined();
    });
    it('supports exact closeout and preserves counters/grants with null limits', async () => {
      const f = await setup();
      await f.authority.authorize(f.binding());
      await runtime.end();
      try {
        const receipt = await new PostgresSurferAccountCloseout(admin).close(f.request);
        expect(receipt).toMatchObject({
          rootDisabled: true,
          registrationDisabled: true,
          legacyLinkAbsent: true,
          grantsPreserved: 1,
          unsettledGrantsPreserved: 1,
        });
        expect(
          (
            await admin.query('SELECT calls FROM provider_account.daily_calls WHERE root_id=$1', [
              f.config.rootPolicy.rootId,
            ])
          ).rows[0].calls,
        ).toBe('101');
      } finally {
        runtime = newRuntime();
      }
    });
    it('requires explicit bounded policy migration before rollback and preserves all grants', async () => {
      const rollback = await readFile(
        'adapters/surfer-account-authority-postgres/daily-quota-rollback.sql',
        'utf8',
      );
      await admin.query('BEGIN');
      try {
        await expect(admin.query(rollback)).rejects.toBeDefined();
      } finally {
        await admin.query('ROLLBACK');
      }
      const before = (
        await admin.query('SELECT * FROM provider_account.grants ORDER BY receipt_id')
      ).rows;
      await admin.query(
        `UPDATE provider_account.roots SET policy=policy || jsonb_build_object('schemaVersion','1.0.0','dailyCallLimit',1000,'surferDailyLimits',jsonb_build_object('calls',1000,'inputTokens',1000000000,'outputTokens',1000000000,'moneyMicros',1000000000,'elapsedMs',1000000000)) WHERE policy->>'schemaVersion'='1.1.0'`,
      );
      for (const row of (await admin.query('SELECT root_id,policy FROM provider_account.roots'))
        .rows)
        await admin.query('UPDATE provider_account.roots SET policy_digest=$2 WHERE root_id=$1', [
          row.root_id,
          surferDigest(row.policy),
        ]);
      await admin.query('BEGIN');
      try {
        await admin.query(rollback);
        await admin.query('COMMIT');
      } catch (e) {
        await admin.query('ROLLBACK');
        throw e;
      }
      expect(
        (await admin.query('SELECT * FROM provider_account.grants ORDER BY receipt_id')).rows,
      ).toEqual(before);
      expect(
        (
          await admin.query(
            "SELECT to_regprocedure('provider_account.valid_bounded_root_v144(jsonb)') IS NULL absent",
          )
        ).rows[0].absent,
      ).toBe(true);
      const bounded = await setup(true);
      await expect(bounded.authority.authorize(bounded.binding())).resolves.toMatchObject({
        workloadClass: 'SURFER_COGNITION',
      });
      await admin.query('BEGIN');
      try {
        await admin.query(
          await readFile('db/migrations/147_surfer_unlimited_daily_policy.sql', 'utf8'),
        );
        await admin.query('COMMIT');
      } catch (e) {
        await admin.query('ROLLBACK');
        throw e;
      }
    });
  },
);
