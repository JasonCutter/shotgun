import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { randomUUID } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { Pool, type PoolClient } from 'pg';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import {
  PostgresSurferAccountBootstrap,
  PostgresSurferRegistrationAdmin,
} from '../../adapters/surfer-account-authority-postgres/src/index.js';
import { decodeSurferAccountAuthorityConfigV2 } from '../../packages/contracts/src/surfer-account-authority-v2.js';
import type { SurferAccountBootstrapCommand } from '../../packages/contracts/src/surfer-account-bootstrap.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { closeoutFixture } from '../helpers/surfer-runtime-controls.js';
import { migrateSurferSourceDatabase } from '../helpers/surfer-source-database.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL;
describe.skipIf(!target)('First account store/root bootstrap in disposable PostgreSQL', () => {
  let pool: Pool, targets: { workloadDatabaseUrl: string; authorityDatabaseUrl: string };
  const storeId = randomUUID();
  let upgrade = false;
  beforeAll(async () => {
    const u = new URL(target!);
    if (u.hostname !== '127.0.0.1' || u.username !== 'surfer_test' || u.pathname !== '/shotgun_test_surfer')
      throw Error('Disposable authority only');
    await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
    pool = new Pool({ connectionString: target, max: 1, statement_timeout: 15000 });
    const w = new URL(target!);
    w.pathname = '/unused_workload';
    targets = { workloadDatabaseUrl: w.href, authorityDatabaseUrl: target! };
    await migrateSurferSourceDatabase(pool, '156_surfer_registration_commands.sql');
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      await c.query(await readFile('db/migrations/157_surfer_account_bootstrap.sql', 'utf8'));
      await c.query('ROLLBACK');
      upgrade = (
        await c.query("SELECT to_regclass('provider_account.bootstrap_commands') IS NULL AS absent")
      ).rows[0].absent;
      await c.query('BEGIN');
      await c.query(await readFile('db/migrations/157_surfer_account_bootstrap.sql', 'utf8'));
      await c.query(
        "INSERT INTO runtime.schema_migrations(name) VALUES('157_surfer_account_bootstrap.sql')",
      );
      await c.query('COMMIT');
    } finally {
      c.release();
    }
    await mkdir('.data/surfer-bootstrap-postgres', { recursive: true });
    await writeFile(
      '.data/surfer-bootstrap-postgres/upgrade.json',
      JSON.stringify({
        rollback: upgrade,
        storeIssuedByMigration: false,
        rootIssuedByMigration: false,
        runtimeDml: false,
      }),
    );
  }, 60000);
  afterAll(async () => {
    await pool?.end();
  });
  async function setup(legacy = false) {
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
    const exists =
      (await pool.query('SELECT store_id FROM vp_global_budget.authority_store')).rowCount !== 0;
    const command: SurferAccountBootstrapCommand = {
      schemaVersion: '1.0.0',
      commandId: randomUUID(),
      action: 'INITIALIZE',
      config,
      createStore: !exists,
      expected: 'ABSENT',
      legacyAuthorityIds: [],
    };
    if (legacy) {
      const id = randomUUID();
      command.legacyAuthorityIds = [id];
      await pool.query(
        "INSERT INTO vp_global_budget.policies(authority_id,provider,account_fingerprint,workload_class,budget_timezone,daily_limit) VALUES($1,'deepseek',$2,'VP_RELATION','UTC',100)",
        [id, config.profile.accountFingerprint],
      );
      await pool.query(
        'INSERT INTO vp_global_budget.daily_usage VALUES($1,vp_global_budget.current_budget_day(),57),($1,vp_global_budget.current_budget_day()-1,13)',
        [id],
      );
    }
    const port = new PostgresSurferAccountBootstrap(pool, targets),
      activate = async () => ({
        ...command,
        commandId: randomUUID(),
        action: 'ACTIVATE' as const,
        createStore: false,
        expected: (await port.inspect(config)).pin!,
      });
    return { command, port, activate };
  }
  it('rolls back157 DDL and creates no account/store from migration or readonly prepare', async () => {
    expect(upgrade).toBe(true);
    const f = await setup();
    expect(await f.port.inspect(f.command.config)).toMatchObject({
      state: 'ABSENT',
      store: 'ABSENT',
      pin: null,
    });
    expect(
      (await pool.query('SELECT count(*)::int AS n FROM vp_global_budget.authority_store')).rows[0]
        .n,
    ).toBe(0);
    await f.port.apply(f.command);
    expect(await f.port.inspect(f.command.config)).toMatchObject({
      state: 'INACTIVE',
      store: 'MATCH',
    });
    expect(
      (await pool.query('SELECT count(*)::int AS n FROM provider_account.registrations')).rows[0].n,
    ).toBe(0);
  });
  it('requires a separately pinned activation after inactive initialization', async () => {
    const f = await setup();
    await f.port.apply(f.command);
    const a = await f.activate();
    expect((await f.port.apply(a)).receipt.enabled).toBe(true);
    expect((await f.port.inspect(f.command.config)).state).toBe('ACTIVE');
  });
  it('imports exactly matching legacy usage without changing original policies or history', async () => {
    const f = await setup(true),
      id = f.command.legacyAuthorityIds[0];
    const before = (
      await pool.query(
        'SELECT * FROM vp_global_budget.daily_usage WHERE authority_id=$1 ORDER BY budget_day',
        [id],
      )
    ).rows;
    await expect(f.port.apply({ ...f.command, legacyAuthorityIds: [] })).rejects.toThrow('exact');
    await f.port.apply(f.command);
    expect(
      (
        await pool.query(
          'SELECT * FROM vp_global_budget.daily_usage WHERE authority_id=$1 ORDER BY budget_day',
          [id],
        )
      ).rows,
    ).toEqual(before);
    expect(
      (
        await pool.query(
          'SELECT calls::text FROM provider_account.daily_calls WHERE root_id=$1 ORDER BY budget_day',
          [f.command.config.rootPolicy.rootId],
        )
      ).rows.map((r) => r.calls),
    ).toEqual(['13', '57']);
    await f.port.apply(await f.activate());
    expect(
      (
        await pool.query(
          'SELECT calls::text FROM provider_account.daily_calls WHERE root_id=$1 ORDER BY budget_day',
          [f.command.config.rootPolicy.rootId],
        )
      ).rows.map((r) => r.calls),
    ).toEqual(['13', '57']);
  });
  it('replays initialization without disabling a later active root and rejects changed command identity', async () => {
    const f = await setup();
    await f.port.apply(f.command);
    expect((await f.port.apply(f.command)).replayed).toBe(true);
    await f.port.apply(await f.activate());
    expect(await f.port.apply(f.command)).toMatchObject({ replayed: true, current: false });
    expect((await f.port.inspect(f.command.config)).state).toBe('ACTIVE');
    await expect(f.port.apply({ ...f.command, createStore: true })).rejects.toThrow();
  });
  it('rejects stale activation pins and profile changes after review', async () => {
    const f = await setup();
    await f.port.apply(f.command);
    const a = await f.activate();
    await expect(
      f.port.apply({ ...a, expected: 'sha256:' + 'a'.repeat(64) }),
    ).rejects.toBeDefined();
    await expect(
      f.port.apply({
        ...a,
        config: decodeSurferAccountAuthorityConfigV2({
          ...a.config,
          profile: { ...a.config.profile, revision: 'changed' },
        }),
      }),
    ).rejects.toBeDefined();
    expect((await f.port.inspect(f.command.config)).state).toBe('INACTIVE');
  });
  it('does not mutate a different existing store or a credential mapped to another root', async () => {
    const f = await setup();
    await f.port.apply(f.command);
    const other = await setup();
    const conflicting = decodeSurferAccountAuthorityConfigV2({
      ...other.command.config,
      profile: {
        ...other.command.config.profile,
        accountFingerprint: f.command.config.profile.accountFingerprint,
      },
    });
    expect((await other.port.inspect(conflicting)).state).toBe('CONFLICT');
    await expect(other.port.apply({ ...other.command, config: conflicting })).rejects.toBeDefined();
    const wrong = decodeSurferAccountAuthorityConfigV2({
      ...other.command.config,
      rootPolicy: { ...other.command.config.rootPolicy, storeId: randomUUID() },
    });
    await expect(other.port.apply({ ...other.command, config: wrong })).rejects.toBeDefined();
  });
  it('refuses outstanding legacy claims and preserves their UNKNOWN/reserved hold', async () => {
    const f = await setup(true),
      aid = f.command.legacyAuthorityIds[0];
    await pool.query(
      "INSERT INTO vp_global_budget.claims(claim_id,authority_id,budget_day,workload_identity,state) VALUES($1,$2,vp_global_budget.current_budget_day(),'fixture','RESERVED')",
      [randomUUID(), aid],
    );
    await expect(f.port.apply(f.command)).rejects.toThrow('pending');
    expect((await f.port.inspect(f.command.config)).state).toBe('ABSENT');
    expect(
      (await pool.query('SELECT state FROM vp_global_budget.claims WHERE authority_id=$1', [aid]))
        .rows[0].state,
    ).toBe('RESERVED');
  });
  it('rejects another live or idle authority connection before issuing root/store state', async () => {
    const f = await setup(),
      peer = new Pool({ connectionString: target, max: 1 });
    await peer.query('SELECT 1');
    try {
      await expect(f.port.apply(f.command)).rejects.toThrow('drain');
      expect((await f.port.inspect(f.command.config)).state).toBe('ABSENT');
    } finally {
      await peer.end();
    }
  });
  it('never adopts or reactivates a root after registrations exist', async () => {
    const f = await setup();
    await f.port.apply(f.command);
    await f.port.apply(await f.activate());
    await new PostgresSurferRegistrationAdmin(pool).apply({
      schemaVersion: '1.0.0',
      commandId: randomUUID(),
      action: 'PUBLISH',
      config: f.command.config,
      projectId: 'fixture-project',
      expiresAtMs: Date.now() + 300000,
      expected: null,
    });
    await pool.query('UPDATE provider_account.roots SET enabled=false WHERE root_id=$1', [
      f.command.config.rootPolicy.rootId,
    ]);
    await expect(f.port.apply(await f.activate())).rejects.toThrow('registrations');
    expect((await f.port.inspect(f.command.config)).state).toBe('INACTIVE');
  });
  it('rolls back root/credential and activation changes when receipt persistence fails', async () => {
    const f = await setup();
    await pool.query(
      "CREATE FUNCTION provider_account.fail_bootstrap_receipt() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'isolated bootstrap receipt failure'; END $$; CREATE TRIGGER fail_bootstrap_receipt BEFORE INSERT ON provider_account.bootstrap_commands FOR EACH ROW EXECUTE FUNCTION provider_account.fail_bootstrap_receipt()",
    );
    try {
      await expect(f.port.apply(f.command)).rejects.toThrow('receipt');
      expect((await f.port.inspect(f.command.config)).state).toBe('ABSENT');
    } finally {
      await pool.query(
        'DROP TRIGGER fail_bootstrap_receipt ON provider_account.bootstrap_commands; DROP FUNCTION provider_account.fail_bootstrap_receipt()',
      );
    }
    await f.port.apply(f.command);
  });
  it('recovers lost COMMIT acknowledgement by exact receipt replay without another root', async () => {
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
                  throw Error('isolated ack loss');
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
      new PostgresSurferAccountBootstrap(uncertain, targets).apply(f.command),
    ).rejects.toMatchObject({ code: 'OUTCOME_UNKNOWN' });
    expect(await f.port.apply(f.command)).toMatchObject({ replayed: true, current: true });
  });
  it('preserves append-only commands and denies bootstrap DML to runtime role', async () => {
    const f = await setup();
    await f.port.apply(f.command);
    await expect(
      pool.query('DELETE FROM provider_account.bootstrap_commands WHERE command_id=$1', [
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
        new PostgresSurferAccountBootstrap(runtime, targets).apply(await f.activate()),
      ).rejects.toBeDefined();
      await expect(
        runtime.query('SELECT * FROM provider_account.bootstrap_commands'),
      ).rejects.toBeDefined();
    } finally {
      await runtime.end();
    }
  });
  it('checks the actual database name rather than trusting only declared target URLs', async () => {
    const f = await setup(),
      url = new URL(target!);
    url.pathname = '/not_this_database';
    await expect(
      new PostgresSurferAccountBootstrap(pool, {
        ...targets,
        authorityDatabaseUrl: url.href,
      }).inspect(f.command.config),
    ).rejects.toThrow('target changed');
    await expect(
      new PostgresSurferAccountBootstrap(pool, {
        ...targets,
        authorityDatabaseUrl: url.href,
      }).apply(f.command),
    ).rejects.toThrow('target changed');
  });
  it('reports an expired prepared root and never extends or activates it', async () => {
    const f = await setup();
    await f.port.apply(f.command);
    const expired = Number(
        (await pool.query('SELECT floor(extract(epoch FROM clock_timestamp())*1000)-1000 AS t'))
          .rows[0].t,
      ),
      p = { ...f.command.config.rootPolicy, expiresAtMs: expired };
    const config = decodeSurferAccountAuthorityConfigV2({ ...f.command.config, rootPolicy: p });
    await pool.query(
      'UPDATE provider_account.roots SET policy=$2::jsonb,policy_digest=$3 WHERE root_id=$1',
      [p.rootId, JSON.stringify(p), surferDigest(p)],
    );
    expect((await f.port.inspect(config)).state).toBe('EXPIRED');
    await expect(f.port.apply({ ...(await f.activate()), config })).rejects.toBeDefined();
  });
});
