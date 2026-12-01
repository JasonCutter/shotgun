import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import {
  PostgresSurferAccountAuthority,
  PostgresSurferAccountCloseout,
} from '../../adapters/surfer-account-authority-postgres/src/index.js';
import { PostgresGlobalRelationBudget } from '../../adapters/vp-global-provider-budget-postgres/src/index.js';
import { closeSurferAccountAfterDrain } from '../../modules/surfer-execution/src/runtime-controls.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import {
  priceSurferProviderUsage,
  type SurferProviderBinding,
} from '../../packages/contracts/src/surfer-provider.js';
import { migrateSurferSourceDatabase } from '../helpers/surfer-source-database.js';
import { closeoutFixture } from '../helpers/surfer-runtime-controls.js';
import { surferCloseoutContracts } from '../helpers/surfer-closeout-contracts.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL;
describe.skipIf(!target)('Surfer administrative closeout in disposable PostgreSQL', () => {
  let admin: Pool;
  const store = randomUUID();
  beforeAll(async () => {
    const u = new URL(target!);
    if (u.hostname !== '127.0.0.1' || u.username !== 'surfer_test' || u.pathname !== '/shotgun_test_surfer')
      throw new Error('Disposable Surfer DB only.');
    await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
    admin = new Pool({ connectionString: target, max: 1, statement_timeout: 10000 });
    const migrations = await migrateSurferSourceDatabase(admin);
    await admin.query('INSERT INTO vp_global_budget.authority_store(store_id) VALUES($1)', [store]);
    await mkdir('.data/surfer-runtime-controls-postgres', { recursive: true });
    await writeFile(
      '.data/surfer-runtime-controls-postgres/schema.json',
      JSON.stringify({ migrations, actualProviderCalls: 0 }),
    );
  }, 60000);
  afterAll(async () => {
    await admin?.end();
  });
  async function setup(pendingVP = false) {
    const request = closeoutFixture(),
      root = request.config.rootPolicy,
      p = request.config.profile;
    root.storeId = store;
    await admin.query(
      "INSERT INTO vp_global_budget.policies(authority_id,provider,account_fingerprint,workload_class,budget_timezone,daily_limit) VALUES($1,'deepseek',$2,'VP_RELATION','UTC',100)",
      [request.legacyAuthorityId, p.accountFingerprint],
    );
    await admin.query(
      'INSERT INTO vp_global_budget.daily_usage VALUES($1,vp_global_budget.current_budget_day(),1)',
      [request.legacyAuthorityId],
    );
    await admin.query(
      'INSERT INTO provider_account.roots(root_id,store_id,policy,policy_digest,enabled) VALUES($1,$2,$3::jsonb,$4,true)',
      [root.rootId, store, JSON.stringify(root), surferDigest(root)],
    );
    await admin.query(
      `INSERT INTO provider_account.registrations(registration_id,root_id,profile,profile_digest,identity_digest,project_ids,access_scopes,runtime_role,expires_at,enabled) VALUES($1,$2,$3::jsonb,$4,$5,ARRAY['fixture-project'],ARRAY['owner'],'shotgun_runtime',clock_timestamp()+interval '10 minutes',true)`,
      [
        request.config.registrationId,
        root.rootId,
        JSON.stringify(p),
        surferDigest(p),
        surferDigest(p.identity),
      ],
    );
    await admin.query(
      'INSERT INTO provider_account.legacy_links(authority_id,root_id) VALUES($1,$2)',
      [request.legacyAuthorityId, root.rootId],
    );
    const runtime = new Pool({
        connectionString: target,
        options: '-c role=shotgun_runtime',
        max: 1,
      }),
      authority = new PostgresSurferAccountAuthority(runtime, request.config);
    try {
      for (let i = 0; i < 2; i++) {
        const binding: SurferProviderBinding = {
          workloadClass: 'SURFER_COGNITION',
          mode: 'ISOLATED_CONTRACT',
          operationId: 'semantic:' + request.stoppedRunId + ':S0' + i,
          reservationId: surferDigest(randomUUID()),
          projectId: 'fixture-project',
          sourceVersionId: randomUUID(),
          sensitivity: 'private',
          accessScope: ['owner'],
          identityDigest: surferDigest(p.identity),
          profileDigest: surferDigest(p),
          inputDigest: surferDigest(i),
          maximum: p.maximum,
        };
        const receipt = await authority.authorize(binding);
        if (i === 0) await authority.settle(binding, receipt, priceSurferProviderUsage(4, 3, 5, p));
      }
      if (pendingVP)
        await new PostgresGlobalRelationBudget(runtime, {
          storeId: store,
          authorityId: request.legacyAuthorityId,
          provider: 'deepseek',
          accountFingerprint: p.accountFingerprint,
          dailyLimit: 100,
        }).claim('fixture-pending-' + randomUUID());
    } finally {
      await runtime.end();
    }
    return { request, port: new PostgresSurferAccountCloseout(admin), root, p };
  }
  const enabled = async (id: string) =>
    (await admin.query('SELECT enabled FROM provider_account.roots WHERE root_id=$1', [id])).rows[0]
      .enabled;
  surferCloseoutContracts('Administrative adapter replacement contract', async () => {
    const f = await setup();
    return { request: f.request, port: f.port, isRootEnabled: () => enabled(f.root.rootId) };
  });
  it('drains its own identically named connection and preserves SETTLED/unknown grants and all counters', async () => {
    const f = await setup(),
      own = new Pool({
        connectionString: target,
        max: 1,
        application_name: 'surfer-bounded-runtime',
      });
    await own.query('SELECT 1');
    const receipt = await closeSurferAccountAfterDrain(
      [{ name: 'runtime', close: () => own.end() }],
      f.port,
      f.request,
    );
    expect(receipt.grantsPreserved).toBe(2);
    expect(receipt.unsettledGrantsPreserved).toBe(1);
    expect(receipt.alreadyClosed).toBe(false);
    expect(await enabled(f.root.rootId)).toBe(false);
    expect(
      (
        await admin.query(
          'SELECT calls::int AS n FROM provider_account.daily_calls WHERE root_id=$1',
          [f.root.rootId],
        )
      ).rows[0].n,
    ).toBe(3);
  });

  it('rejects a different root or store before any mutation', async () => {
    const f = await setup();
    for (const field of ['rootId', 'storeId'] as const) {
      const changed = structuredClone(f.request);
      changed.config.rootPolicy[field] = randomUUID();
      if (field === 'rootId')
        changed.config.profile.authorityRef = changed.config.rootPolicy.rootId;
      await expect(f.port.close(changed)).rejects.toThrow('exact');
    }
    expect(await enabled(f.root.rootId)).toBe(true);
  });
  it('rejects changed profile or registration pins', async () => {
    const f = await setup();
    for (const changed of [
      { ...f.request, config: { ...f.request.config, registrationId: randomUUID() } },
      { ...f.request, config: { ...f.request.config, profile: { ...f.p, revision: 'changed' } } },
    ])
      await expect(f.port.close(changed)).rejects.toThrow('exact');
    expect(await enabled(f.root.rootId)).toBe(true);
  });

  it('does not exempt a foreign connection with the expected application_name', async () => {
    const f = await setup(),
      peer = new Pool({
        connectionString: target,
        max: 1,
        application_name: 'surfer-bounded-runtime',
      });
    try {
      await peer.query('SELECT 1');
      await expect(f.port.close(f.request)).rejects.toThrow('drained');
      expect(await enabled(f.root.rootId)).toBe(true);
    } finally {
      await peer.end();
    }
  });
  it('refuses an in-flight VP claim', async () => {
    const f = await setup(true);
    await expect(f.port.close(f.request)).rejects.toThrow('in-flight');
    expect(await enabled(f.root.rootId)).toBe(true);
  });
  it('does not grant administrative closeout to the runtime role', async () => {
    const f = await setup(),
      runtime = new Pool({ connectionString: target, max: 1, options: '-c role=shotgun_runtime' });
    try {
      await expect(
        new PostgresSurferAccountCloseout(runtime).close(f.request),
      ).rejects.toMatchObject({ code: '42501' });
    } finally {
      await runtime.end();
    }
    expect(await enabled(f.root.rootId)).toBe(true);
  });
  it('refuses a root shared with an additional Surfer registration', async () => {
    const f = await setup();
    await admin.query(
      `INSERT INTO provider_account.registrations SELECT $1,root_id,profile,profile_digest,identity_digest,project_ids,access_scopes,runtime_role,expires_at,enabled FROM provider_account.registrations WHERE registration_id=$2`,
      [randomUUID(), f.request.config.registrationId],
    );
    await expect(f.port.close(f.request)).rejects.toThrow('exact');
    expect(await enabled(f.root.rootId)).toBe(true);
  });
  it('preserves disabled historical registrations and their foreign-run unknown grants', async () => {
    const f = await setup(),
      old = randomUUID();
    await admin.query(
      `INSERT INTO provider_account.registrations SELECT $1,root_id,profile,profile_digest,identity_digest,project_ids,access_scopes,runtime_role,expires_at,false FROM provider_account.registrations WHERE registration_id=$2`,
      [old, f.request.config.registrationId],
    );
    await admin.query(
      `UPDATE provider_account.grants SET registration_id=$1,operation_id='semantic:historical:unknown' WHERE root_id=$2 AND state='AUTHORIZED'`,
      [old, f.root.rootId],
    );
    const a = await f.port.close(f.request);
    expect(a.grantsPreserved).toBe(2);
    expect(a.unsettledGrantsPreserved).toBe(1);
    expect(
      (
        await admin.query(
          'SELECT enabled FROM provider_account.registrations WHERE registration_id=$1',
          [old],
        )
      ).rows[0].enabled,
    ).toBe(false);
  });
  it('relinks without double seeding and imports only usage accumulated while unlinked', async () => {
    const f = await setup(),
      rid = f.root.rootId,
      aid = f.request.legacyAuthorityId;
    await f.port.close(f.request);
    await admin.query('INSERT INTO provider_account.legacy_links VALUES($1,$2)', [aid, rid]);
    expect(
      (
        await admin.query(
          'SELECT calls::int n FROM provider_account.daily_calls WHERE root_id=$1',
          [rid],
        )
      ).rows[0].n,
    ).toBe(3);
    await admin.query('DELETE FROM provider_account.legacy_links WHERE root_id=$1', [rid]);
    await admin.query(
      'UPDATE vp_global_budget.daily_usage SET claimed_count=claimed_count+1 WHERE authority_id=$1',
      [aid],
    );
    await admin.query('INSERT INTO provider_account.legacy_links VALUES($1,$2)', [aid, rid]);
    expect(
      (
        await admin.query(
          'SELECT calls::int n FROM provider_account.daily_calls WHERE root_id=$1',
          [rid],
        )
      ).rows[0].n,
    ).toBe(4);
  });
  it('requires exact admin reconciliation for an unlinked pre-watermark import', async () => {
    const f = await setup(),
      rid = f.root.rootId,
      aid = f.request.legacyAuthorityId;
    await f.port.close(f.request);
    await admin.query('DELETE FROM provider_account.legacy_usage_watermarks WHERE root_id=$1', [
      rid,
    ]);
    await expect(
      admin.query('INSERT INTO provider_account.legacy_links VALUES($1,$2)', [aid, rid]),
    ).rejects.toThrow('RECONCILIATION_REQUIRED');
    await admin.query('UPDATE provider_account.daily_calls SET calls=calls+1 WHERE root_id=$1', [
      rid,
    ]);
    await expect(
      admin.query('SELECT provider_account.adopt_legacy_accounting($1,$2)', [aid, rid]),
    ).rejects.toThrow('MISMATCH');
    await admin.query('UPDATE provider_account.daily_calls SET calls=calls-1 WHERE root_id=$1', [
      rid,
    ]);
    await admin.query('SELECT provider_account.adopt_legacy_accounting($1,$2)', [aid, rid]);
    await admin.query('INSERT INTO provider_account.legacy_links VALUES($1,$2)', [aid, rid]);
    expect(
      (
        await admin.query(
          'SELECT calls::int n FROM provider_account.daily_calls WHERE root_id=$1',
          [rid],
        )
      ).rows[0].n,
    ).toBe(3);
  });
  it('does not grant accounting adoption or watermark writes to runtime', async () => {
    const f = await setup(),
      runtime = new Pool({ connectionString: target, max: 1, options: '-c role=shotgun_runtime' });
    try {
      await expect(
        runtime.query('SELECT provider_account.adopt_legacy_accounting($1,$2)', [
          f.request.legacyAuthorityId,
          f.root.rootId,
        ]),
      ).rejects.toMatchObject({ code: '42501' });
      await expect(
        runtime.query('DELETE FROM provider_account.legacy_usage_watermarks'),
      ).rejects.toMatchObject({ code: '42501' });
    } finally {
      await runtime.end();
    }
  });
  it('recovers a lost closeout COMMIT acknowledgement without changing unknown or counters', async () => {
    const f = await setup();
    let lost = false;
    const pool = {
      connect: async () => {
        const c = await admin.connect();
        return new Proxy(c, {
          get(t, k) {
            const m = Reflect.get(t, k, t);
            if (k === 'query')
              return async (...args: unknown[]) => {
                const result: unknown = await Reflect.apply(m, t, args);
                if (args[0] === 'COMMIT' && !lost) {
                  lost = true;
                  throw new Error('fixture lost COMMIT acknowledgement');
                }
                return result;
              };
            return typeof m === 'function' ? m.bind(t) : m;
          },
        });
      },
    };
    await expect(new PostgresSurferAccountCloseout(pool).close(f.request)).rejects.toMatchObject({
      code: 'OUTCOME_UNKNOWN',
    });
    const result = await f.port.close(f.request);
    expect(result.alreadyClosed).toBe(true);
    expect(result.grantsPreserved).toBe(2);
    expect(result.unsettledGrantsPreserved).toBe(1);
  });
  it('rejects legacy account mismatch and missing active link', async () => {
    const f = await setup();
    await expect(f.port.close({ ...f.request, legacyAuthorityId: randomUUID() })).rejects.toThrow(
      'legacy',
    );
    await admin.query('DELETE FROM provider_account.legacy_links WHERE root_id=$1', [
      f.root.rootId,
    ]);
    await expect(f.port.close(f.request)).rejects.toThrow('link');
    expect(await enabled(f.root.rootId)).toBe(true);
  });
});
