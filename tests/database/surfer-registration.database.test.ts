import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { randomUUID } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { Pool, type PoolClient } from 'pg';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import {
  PostgresSurferRegistrationAdmin,
  PostgresSurferAccountAuthority,
} from '../../adapters/surfer-account-authority-postgres/src/index.js';
import { decodeSurferAccountAuthorityConfigV2 } from '../../packages/contracts/src/surfer-account-authority-v2.js';
import type { SurferRegistrationCommand } from '../../packages/contracts/src/surfer-account-registration.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import {
  priceSurferProviderUsage,
  type SurferProviderBinding,
} from '../../packages/contracts/src/surfer-provider.js';
import { closeoutFixture } from '../helpers/surfer-runtime-controls.js';
import { migrateSurferSourceDatabase } from '../helpers/surfer-source-database.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL;
describe.skipIf(!target)('Operator registration lifecycle in disposable account PostgreSQL', () => {
  let pool: Pool;
  const storeId = randomUUID();
  let rollbackPreserved = false;
  beforeAll(async () => {
    const u = new URL(target!);
    if (u.hostname !== '127.0.0.1' || u.username !== 'surfer_test' || u.pathname !== '/shotgun_test_surfer')
      throw Error('Disposable DB only');
    await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
    pool = new Pool({ connectionString: target, max: 1, statement_timeout: 15000 });
    await migrateSurferSourceDatabase(pool, '155_surfer_account_binding_inspection.sql');
    await pool.query('INSERT INTO vp_global_budget.authority_store(store_id) VALUES($1)', [
      storeId,
    ]);
    const f = await setup(),
      before = await snapshot(f.command.config.rootPolicy.rootId);
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      await c.query(await readFile('db/migrations/156_surfer_registration_commands.sql', 'utf8'));
      await c.query('ROLLBACK');
      rollbackPreserved = (
        await c.query(
          "SELECT to_regclass('provider_account.registration_commands') IS NULL AS absent",
        )
      ).rows[0].absent;
    } finally {
      c.release();
    }
    expect(await snapshot(f.command.config.rootPolicy.rootId)).toEqual(before);
    const c2 = await pool.connect();
    try {
      await c2.query('BEGIN');
      await c2.query(await readFile('db/migrations/156_surfer_registration_commands.sql', 'utf8'));
      await c2.query(
        "INSERT INTO runtime.schema_migrations(name) VALUES('156_surfer_registration_commands.sql')",
      );
      await c2.query('COMMIT');
    } catch (e) {
      await c2.query('ROLLBACK');
      throw e;
    } finally {
      c2.release();
    }
    expect(await snapshot(f.command.config.rootPolicy.rootId)).toEqual(before);
    await mkdir('.data/surfer-registration-postgres', { recursive: true });
    await writeFile(
      '.data/surfer-registration-postgres/upgrade.json',
      JSON.stringify({
        rollbackPreserved,
        rootPreserved: true,
        runtimeDmlGranted: false,
        operatingAccess: false,
      }),
    );
  }, 60000);
  afterAll(async () => {
    await pool?.end();
  });
  async function setup() {
    const c = closeoutFixture().config,
      config = decodeSurferAccountAuthorityConfigV2({
        ...c,
        rootPolicy: {
          ...c.rootPolicy,
          storeId,
          schemaVersion: '1.1.0',
          dailyCallLimit: null,
          surferDailyLimits: null,
        },
      });
    await pool.query(
      'INSERT INTO provider_account.roots(root_id,store_id,policy,policy_digest,enabled) VALUES($1,$2,$3::jsonb,$4,true)',
      [
        config.rootPolicy.rootId,
        storeId,
        JSON.stringify(config.rootPolicy),
        surferDigest(config.rootPolicy),
      ],
    );
    const command: SurferRegistrationCommand = {
      schemaVersion: '1.0.0',
      commandId: randomUUID(),
      action: 'PUBLISH',
      config,
      projectId: 'fixture-project',
      expiresAtMs: Date.now() + 300000,
      expected: null,
    };
    const admin = new PostgresSurferRegistrationAdmin(pool);
    const successor = async () => ({
      ...command,
      commandId: randomUUID(),
      config: decodeSurferAccountAuthorityConfigV2({
        ...config,
        registrationId: randomUUID(),
        profile: { ...config.profile, revision: randomUUID() },
      }),
      expected: (await admin.inspect(config, command.projectId)).pin,
    });
    return { command, admin, successor };
  }
  async function snapshot(rid: string) {
    return (
      await pool.query(
        `SELECT policy,policy_digest,enabled,(SELECT coalesce(jsonb_agg(to_jsonb(g) ORDER BY receipt_id),'[]') FROM provider_account.grants g WHERE g.root_id=r.root_id) AS grants,(SELECT coalesce(jsonb_agg(to_jsonb(d) ORDER BY budget_day),'[]') FROM provider_account.daily_calls d WHERE d.root_id=r.root_id) AS calls FROM provider_account.roots r WHERE root_id=$1`,
        [rid],
      )
    ).rows[0];
  }
  async function grant(f: Awaited<ReturnType<typeof setup>>, overage = false) {
    const runtime = new Pool({
      connectionString: target,
      options: '-c role=shotgun_runtime',
      max: 1,
    });
    try {
      const authority = new PostgresSurferAccountAuthority(runtime, f.command.config),
        p = f.command.config.profile;
      const binding: SurferProviderBinding = {
        workloadClass: 'SURFER_COGNITION',
        mode: 'ISOLATED_CONTRACT',
        operationId: 'fixture-' + randomUUID(),
        reservationId: surferDigest(randomUUID()),
        projectId: f.command.projectId,
        sourceVersionId: randomUUID(),
        sensitivity: 'private',
        accessScope: ['owner'],
        identityDigest: surferDigest(p.identity),
        profileDigest: surferDigest(p),
        inputDigest: surferDigest('fixture'),
        maximum: structuredClone(p.maximum),
      };
      const receipt = await authority.authorize(binding),
        usage = priceSurferProviderUsage(4, 3, overage ? p.maximum.elapsedMs + 1 : 5, p);
      if (overage) await authority.settle(binding, receipt, usage);
      return { binding, receipt, usage };
    } finally {
      await runtime.end();
    }
  }
  it('upgrades155→156 and rolls back new DDL without changing the existing root', () => {
    expect(rollbackPreserved).toBe(true);
  });
  it('publishes an exact single-project owner registration and reads a stable pin with no send/counter', async () => {
    const f = await setup(),
      before = await snapshot(f.command.config.rootPolicy.rootId),
      r = await f.admin.apply(f.command);
    expect(r).toMatchObject({ replayed: false, current: true });
    expect((await f.admin.inspect(f.command.config, f.command.projectId)).pin).toEqual(
      r.receipt.registration,
    );
    expect(await snapshot(f.command.config.rootPolicy.rootId)).toEqual(before);
  });
  it('replays a command exactly and rejects the same commandId with changed meaning', async () => {
    const f = await setup(),
      a = await f.admin.apply(f.command),
      b = await f.admin.apply(f.command);
    expect(b).toEqual({ ...a, replayed: true });
    await expect(
      f.admin.apply({ ...f.command, expiresAtMs: f.command.expiresAtMs! - 1 }),
    ).rejects.toBeDefined();
  });
  it('replaces by adding a new profile and disabling the old registration without changing its payload/lifetime', async () => {
    const f = await setup();
    await f.admin.apply(f.command);
    const before = (
      await pool.query('SELECT * FROM provider_account.registrations WHERE registration_id=$1', [
        f.command.config.registrationId,
      ])
    ).rows[0];
    const next = await f.successor();
    await f.admin.apply(next);
    const after = (
      await pool.query('SELECT * FROM provider_account.registrations WHERE registration_id=$1', [
        f.command.config.registrationId,
      ])
    ).rows[0];
    expect(after).toEqual({ ...before, enabled: false });
    expect(await f.admin.apply(f.command)).toMatchObject({ replayed: true, current: false });
    expect((await f.admin.inspect(next.config, next.projectId)).pin!.registrationId).toBe(
      next.config.registrationId,
    );
  });
  it('rejects stale CAS and concurrent competing changes while exact repeats share one receipt', async () => {
    const f = await setup();
    const repeat = await Promise.all([f.admin.apply(f.command), f.admin.apply(f.command)]);
    expect(repeat.map((x) => x.replayed)).toEqual([false, true]);
    const a = await f.successor(),
      b = await f.successor();
    const results = await Promise.allSettled([f.admin.apply(a), f.admin.apply(b)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });
  it('refuses mutation while another authority connection remains, including idle connections', async () => {
    const f = await setup(),
      peer = new Pool({ connectionString: target, max: 1 });
    await peer.query('SELECT 1');
    try {
      await expect(f.admin.apply(f.command)).rejects.toThrow('connections');
      expect((await f.admin.inspect(f.command.config, f.command.projectId)).pin).toBe(null);
    } finally {
      await peer.end();
    }
    expect((await f.admin.apply(f.command)).current).toBe(true);
  });
  it('blocks publication around an unsettled grant but permits revoke and preserves later settlement', async () => {
    const f = await setup();
    await f.admin.apply(f.command);
    const g = await grant(f),
      next = await f.successor(),
      before = await snapshot(f.command.config.rootPolicy.rootId);
    await expect(f.admin.apply(next)).rejects.toThrow('Unsettled');
    const revoke: SurferRegistrationCommand = {
      ...f.command,
      commandId: randomUUID(),
      action: 'REVOKE',
      expiresAtMs: null,
      expected: next.expected,
    };
    await f.admin.apply(revoke);
    expect(await snapshot(f.command.config.rootPolicy.rootId)).toEqual(before);
    const runtime = new Pool({
      connectionString: target,
      options: '-c role=shotgun_runtime',
      max: 1,
    });
    try {
      await new PostgresSurferAccountAuthority(runtime, f.command.config).settle(
        g.binding,
        g.receipt,
        g.usage,
      );
    } finally {
      await runtime.end();
    }
    expect((await f.admin.apply({ ...next, expected: null })).current).toBe(true);
  });
  it('refuses a new registration when a settled grant has unresolved overage', async () => {
    const f = await setup();
    await f.admin.apply(f.command);
    await grant(f, true);
    await expect(f.admin.apply(await f.successor())).rejects.toThrow('Unsettled');
  });
  it('does not extend or activate disabled/expired roots and rejects an already expired registration lifetime', async () => {
    for (const state of ['disabled', 'expired', 'registration']) {
      const f = await setup();
      if (state === 'disabled')
        await pool.query('UPDATE provider_account.roots SET enabled=false WHERE root_id=$1', [
          f.command.config.rootPolicy.rootId,
        ]);
      if (state === 'expired') {
        const r = {
          ...f.command.config.rootPolicy,
          expiresAtMs: Number(
            (
              await pool.query(
                'SELECT floor(extract(epoch FROM clock_timestamp())*1000)-1000 AS expired',
              )
            ).rows[0].expired,
          ),
        };
        await pool.query(
          'UPDATE provider_account.roots SET policy=$2::jsonb,policy_digest=$3 WHERE root_id=$1',
          [r.rootId, JSON.stringify(r), surferDigest(r)],
        );
      }
      await expect(
        f.admin.apply(
          state === 'registration'
            ? {
                ...f.command,
                expiresAtMs: Number(
                  (
                    await pool.query(
                      'SELECT floor(extract(epoch FROM clock_timestamp())*1000)-1000 AS expired',
                    )
                  ).rows[0].expired,
                ),
              }
            : f.command,
        ),
      ).rejects.toBeDefined();
    }
  });
  it('rolls back disabled-old/insert-new if the append-only receipt insert fails', async () => {
    const f = await setup();
    await f.admin.apply(f.command);
    const next = await f.successor();
    await pool.query(
      "CREATE FUNCTION provider_account.fail_registration_receipt() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'isolated receipt failure'; END $$; CREATE TRIGGER fail_registration_receipt BEFORE INSERT ON provider_account.registration_commands FOR EACH ROW EXECUTE FUNCTION provider_account.fail_registration_receipt()",
    );
    try {
      await expect(f.admin.apply(next)).rejects.toThrow('isolated receipt');
      expect((await f.admin.inspect(f.command.config, f.command.projectId)).pin).toEqual(
        next.expected,
      );
    } finally {
      await pool.query(
        'DROP TRIGGER fail_registration_receipt ON provider_account.registration_commands; DROP FUNCTION provider_account.fail_registration_receipt()',
      );
    }
    expect((await f.admin.apply(next)).current).toBe(true);
  });
  it('recovers a lost COMMIT acknowledgement by exact receipt replay with no second registration', async () => {
    const f = await setup();
    let lost = false;
    const uncertain = {
      connect: async () => {
        const c = await pool.connect();
        return new Proxy(c, {
          get(t, k) {
            if (k === 'query')
              return async (...a: unknown[]) => {
                const r = await (t.query as (...a: unknown[]) => Promise<unknown>)(...a);
                if (a[0] === 'COMMIT' && !lost) {
                  lost = true;
                  throw Error('isolated COMMIT ack loss');
                }
                return r;
              };
            const v = Reflect.get(t, k);
            return typeof v === 'function' ? v.bind(t) : v;
          },
        }) as PoolClient;
      },
    };
    await expect(
      new PostgresSurferRegistrationAdmin(uncertain).apply(f.command),
    ).rejects.toMatchObject({ code: 'OUTCOME_UNKNOWN' });
    expect((await f.admin.apply(f.command)).replayed).toBe(true);
    expect(
      (
        await pool.query(
          'SELECT count(*)::int AS n FROM provider_account.registrations WHERE root_id=$1',
          [f.command.config.rootPolicy.rootId],
        )
      ).rows[0].n,
    ).toBe(1);
  });
  it('preserves append-only receipts and grants no registration DML to the runtime role', async () => {
    const f = await setup();
    await f.admin.apply(f.command);
    await expect(
      pool.query('DELETE FROM provider_account.registration_commands WHERE command_id=$1', [
        f.command.commandId,
      ]),
    ).rejects.toThrow('append-only');
    const runtime = new Pool({
      connectionString: target,
      options: '-c role=shotgun_runtime',
      max: 1,
    });
    try {
      await expect(
        new PostgresSurferRegistrationAdmin(runtime).apply(await f.successor()),
      ).rejects.toBeDefined();
      await expect(
        runtime.query('UPDATE provider_account.registrations SET enabled=true'),
      ).rejects.toBeDefined();
      await expect(
        runtime.query('SELECT * FROM provider_account.registration_commands'),
      ).rejects.toBeDefined();
    } finally {
      await runtime.end();
    }
  });
  it('preserves PostgreSQL microseconds in the CAS pin and rejects even a one-microsecond lifetime change', async () => {
    const f = await setup();
    await f.admin.apply(f.command);
    const next = await f.successor();
    await pool.query(
      "UPDATE provider_account.registrations SET expires_at=expires_at+interval '1 microsecond' WHERE registration_id=$1",
      [f.command.config.registrationId],
    );
    await expect(f.admin.apply(next)).rejects.toBeDefined();
    const state = await f.admin.inspect(f.command.config, f.command.projectId);
    expect(state.pin).not.toEqual(next.expected);
    expect((await f.admin.apply({ ...next, expected: state.pin })).current).toBe(true);
  });
  it('refuses to replace a shared multi-project registration as a single-project registration', async () => {
    const f = await setup();
    await f.admin.apply(f.command);
    const next = await f.successor();
    await pool.query(
      'UPDATE provider_account.registrations SET project_ids=$2 WHERE registration_id=$1',
      [f.command.config.registrationId, [f.command.projectId, 'another-project']],
    );
    await expect(f.admin.apply(next)).rejects.toBeDefined();
    expect(
      (
        await pool.query(
          'SELECT enabled FROM provider_account.registrations WHERE registration_id=$1',
          [f.command.config.registrationId],
        )
      ).rows[0].enabled,
    ).toBe(true);
  });
  it('retains the existing credential-to-root fence and rolls back a conflicting new registration', async () => {
    const f = await setup();
    await f.admin.apply(f.command);
    const other = await setup();
    const config = decodeSurferAccountAuthorityConfigV2({
      ...other.command.config,
      profile: {
        ...other.command.config.profile,
        accountFingerprint: f.command.config.profile.accountFingerprint,
      },
    });
    await expect(other.admin.apply({ ...other.command, config })).rejects.toThrow(
      'CREDENTIAL_ROOT_CONFLICT',
    );
    expect((await other.admin.inspect(config, other.command.projectId)).pin).toBe(null);
    expect((await f.admin.inspect(f.command.config, f.command.projectId)).ready).toBe(true);
  });
});
