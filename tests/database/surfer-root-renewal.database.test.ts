import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Pool } from 'pg';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { PostgresSurferRootRenewal } from '../../adapters/surfer-account-authority-postgres/src/root-renewal.js';
import { PostgresSurferRegistrationAdmin } from '../../adapters/surfer-account-authority-postgres/src/registration.js';
import { PostgresSurferAccountAuthority } from '../../adapters/surfer-account-authority-postgres/src/index.js';
import { decodeSurferAccountAuthorityConfigV2 } from '../../packages/contracts/src/surfer-account-authority-v2.js';
import type { SurferRootRenewalCommand } from '../../packages/contracts/src/surfer-root-renewal.js';
import type { SurferProviderBinding } from '../../packages/contracts/src/surfer-provider.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { closeoutFixture } from '../helpers/surfer-runtime-controls.js';
import { migrateSurferSourceDatabase } from '../helpers/surfer-source-database.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL;
describe.skipIf(!target)('Used root renewal with exact retained UNKNOWN reservations', () => {
  let pool: Pool;
  let missingMigrationBlocked = false;
  const storeId = randomUUID();
  beforeAll(async () => {
    const u = new URL(target!);
    if (u.hostname !== '127.0.0.1' || u.username !== 'surfer_test' || u.pathname !== '/shotgun_test_surfer')
      throw Error('Disposable only');
    await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
    pool = new Pool({ connectionString: target, max: 1, statement_timeout: 15000 });
    await migrateSurferSourceDatabase(pool, '161_surfer_meaning_auto.sql');
    await pool.query('INSERT INTO vp_global_budget.authority_store(store_id) VALUES($1)', [
      storeId,
    ]);
    const preMigration = await setup();
    missingMigrationBlocked = !preMigration.state.migrationReady && preMigration.state.blocked;
    const c = await pool.connect();
    try {
      const sql = await readFile('db/migrations/162_surfer_root_renewal.sql', 'utf8');
      await c.query('BEGIN');
      await c.query(sql);
      await c.query('ROLLBACK');
      expect(
        (await c.query("SELECT to_regclass('provider_account.root_renewal_commands') t")).rows[0].t,
      ).toBeNull();
      await c.query(sql);
      await c.query(
        "INSERT INTO runtime.schema_migrations(name) VALUES('162_surfer_root_renewal.sql')",
      );
    } finally {
      c.release();
    }

    await mkdir('.data/surfer-root-renewal-postgres', { recursive: true });
  }, 60000);
  afterAll(async () => {
    await pool?.end();
  });
  async function setup() {
    const old = closeoutFixture().config,
      config = decodeSurferAccountAuthorityConfigV2({
        ...old,
        rootPolicy: {
          ...old.rootPolicy,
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
    const registration = new PostgresSurferRegistrationAdmin(pool);
    await registration.apply({
      schemaVersion: '1.0.0',
      commandId: randomUUID(),
      action: 'PUBLISH',
      config,
      projectId: 'fixture-project',
      expiresAtMs: Date.now() + 300000,
      expected: null,
    });
    const runtime = new Pool({
      connectionString: target,
      max: 1,
      options: '-c role=shotgun_runtime',
    });
    const binding: SurferProviderBinding = {
      workloadClass: 'SURFER_COGNITION',
      mode: 'ISOLATED_CONTRACT',
      operationId: 'unknown-' + randomUUID(),
      reservationId: surferDigest(randomUUID()),
      projectId: 'fixture-project',
      sourceVersionId: randomUUID(),
      sensitivity: 'private',
      accessScope: ['owner'],
      identityDigest: surferDigest(config.profile.identity),
      profileDigest: surferDigest(config.profile),
      inputDigest: surferDigest('original-request'),
      maximum: structuredClone(config.profile.maximum),
    };
    let receipt;
    try {
      receipt = await new PostgresSurferAccountAuthority(runtime, config).authorize(binding);
    } finally {
      await runtime.end();
    }
    await pool.query('UPDATE provider_account.registrations SET enabled=false WHERE root_id=$1', [
      config.rootPolicy.rootId,
    ]);
    await pool.query('UPDATE provider_account.roots SET enabled=false WHERE root_id=$1', [
      config.rootPolicy.rootId,
    ]);
    const renewal = new PostgresSurferRootRenewal(pool),
      state = await renewal.inspect(config);
    const command: SurferRootRenewalCommand = {
      schemaVersion: '1.0.0',
      commandId: randomUUID(),
      action: 'RENEW',
      config,
      expectedDigest: state.digest,
      expiresAtMs: config.rootPolicy.expiresAtMs + 600000,
      retained: state.pending.map((p) => ({
        receiptId: p.receiptId,
        grantDigest: p.grantDigest,
        evidenceDigest: surferDigest('review: unknown retained, not settled'),
        disposition: 'KEEP_UNKNOWN_RESERVED',
      })),
    };
    const next = () =>
      decodeSurferAccountAuthorityConfigV2({
        ...config,
        rootPolicy: { ...config.rootPolicy, expiresAtMs: command.expiresAtMs },
        registrationId: randomUUID(),
        profile: { ...config.profile, revision: randomUUID() },
      });
    const publish = async () => {
      const c = next();
      await registration.apply({
        schemaVersion: '1.0.0',
        commandId: randomUUID(),
        action: 'PUBLISH',
        config: c,
        projectId: 'fixture-project',
        expiresAtMs: command.expiresAtMs - 1000,
        expected: (await registration.inspect(c, 'fixture-project')).pin,
      });
      return c;
    };
    return { config, renewal, state, command, binding, receipt: receipt!, publish };
  }
  async function history(rid: string) {
    return (
      await pool.query(
        `SELECT (SELECT jsonb_agg(to_jsonb(g) ORDER BY receipt_id) FROM provider_account.grants g WHERE root_id=$1) grants,(SELECT jsonb_agg(to_jsonb(d) ORDER BY budget_day) FROM provider_account.daily_calls d WHERE root_id=$1) calls,(SELECT jsonb_agg(to_jsonb(r) ORDER BY registration_id) FROM provider_account.registrations r WHERE root_id=$1) registrations`,
        [rid],
      )
    ).rows[0];
  }
  it('reports a missing lifecycle migration as blocked during read-only review', () => {
    expect(missingMigrationBlocked).toBe(true);
  });
  it('renews a used root while preserving grants, counters, old profiles and daily null; publication stays separate', async () => {
    const f = await setup(),
      before = await history(f.config.rootPolicy.rootId);
    expect(f.state.pending).toHaveLength(1);
    const r = await f.renewal.apply(f.command);
    expect(r.current).toBe(true);
    expect(await history(f.config.rootPolicy.rootId)).toEqual(before);
    const row = (
      await pool.query('SELECT policy,enabled FROM provider_account.roots WHERE root_id=$1', [
        f.config.rootPolicy.rootId,
      ])
    ).rows[0];
    expect(row).toEqual({
      policy: { ...f.config.rootPolicy, expiresAtMs: f.command.expiresAtMs },
      enabled: true,
    });
    expect((await f.publish()).registrationId).not.toBe(f.config.registrationId);
  });
  it('preserves the same-operation no-resend fence after a new profile is registered', async () => {
    const f = await setup();
    await f.renewal.apply(f.command);
    const config = await f.publish(),
      runtime = new Pool({ connectionString: target, max: 1, options: '-c role=shotgun_runtime' });
    try {
      const b = {
        ...f.binding,
        reservationId: surferDigest('fresh-reservation'),
        profileDigest: surferDigest(config.profile),
      };
      await expect(
        new PostgresSurferAccountAuthority(runtime, config).authorize(b),
      ).rejects.toThrow();
    } finally {
      await runtime.end();
    }
    expect(
      (
        await pool.query('SELECT count(*)::int n FROM provider_account.grants WHERE root_id=$1', [
          config.rootPolicy.rootId,
        ])
      ).rows[0].n,
    ).toBe(1);
  });
  it('renews an expired enabled root after all registrations close', async () => {
    const f = await setup();
    const rid = f.config.rootPolicy.rootId;
    const expired = decodeSurferAccountAuthorityConfigV2({
      ...f.config,
      rootPolicy: { ...f.config.rootPolicy, expiresAtMs: Date.now() - 60_000 },
    });
    await pool.query(
      'UPDATE provider_account.roots SET policy=$2,policy_digest=$3,enabled=true WHERE root_id=$1',
      [rid, JSON.stringify(expired.rootPolicy), surferDigest(expired.rootPolicy)],
    );
    const state = await f.renewal.inspect(expired);
    expect(state).toMatchObject({ blocked: false, enabled: true });
    const before = await history(rid);
    const receipt = await f.renewal.apply({
      ...f.command,
      config: expired,
      expectedDigest: state.digest,
    });
    expect(receipt.current).toBe(true);
    expect(await history(rid)).toEqual(before);
  });
  it.each([
    'omitted',
    'changed',
    'stale',
    'too-long',
    'active-root',
    'active-registration',
  ] as const)('refuses %s renewal without a write', async (kind) => {
    const f = await setup();
    if (kind === 'omitted') f.command.retained = [];
    if (kind === 'changed') f.command.retained[0]!.grantDigest = surferDigest('forged');
    if (kind === 'stale') f.command.expectedDigest = surferDigest('stale');
    if (kind === 'too-long') f.command.expiresAtMs = Date.now() + 31 * 86400000;
    if (kind === 'active-root')
      await pool.query('UPDATE provider_account.roots SET enabled=true WHERE root_id=$1', [
        f.config.rootPolicy.rootId,
      ]);
    if (kind === 'active-root') {
      const current = await f.renewal.inspect(f.config);
      expect(current.blocked).toBe(true);
      f.command.expectedDigest = current.digest;
    }
    if (kind === 'active-registration')
      await pool.query(
        'UPDATE provider_account.registrations SET enabled=true WHERE registration_id=$1',
        [f.config.registrationId],
      );
    const before = await history(f.config.rootPolicy.rootId);
    await expect(f.renewal.apply(f.command)).rejects.toThrow();
    expect(await history(f.config.rootPolicy.rootId)).toEqual(before);
  });
  it('rejects peer connections including idle peers and stale concurrent commands', async () => {
    const f = await setup(),
      peer = new Pool({ connectionString: target, max: 1 });
    await peer.query('SELECT 1');
    try {
      await expect(f.renewal.apply(f.command)).rejects.toThrow('connections');
    } finally {
      await peer.end();
    }
    const a = await f.renewal.apply(f.command);
    expect(a.replayed).toBe(false);
    await expect(f.renewal.apply({ ...f.command, commandId: randomUUID() })).rejects.toThrow();
    expect(await f.renewal.apply(f.command)).toEqual({ ...a, replayed: true });
  });
  it('does not reactivate a root when replaying a previous renewal after disable', async () => {
    const f = await setup();
    await f.renewal.apply(f.command);
    await pool.query('UPDATE provider_account.roots SET enabled=false WHERE root_id=$1', [
      f.config.rootPolicy.rootId,
    ]);
    expect(await f.renewal.apply(f.command)).toMatchObject({ replayed: true, current: false });
  });
  it('blocks registration for changed retained grant metadata', async () => {
    const f = await setup();
    await f.renewal.apply(f.command);
    await pool.query(
      "UPDATE provider_account.grants SET operation_id=operation_id||'-changed' WHERE receipt_id=$1",
      [f.receipt.receiptId],
    );
    await expect(f.publish()).rejects.toThrow('Unsettled');
  });
  it('blocks the next publication for new uncertainty that was never retained', async () => {
    const f = await setup();
    await f.renewal.apply(f.command);
    const config = await f.publish(),
      runtime = new Pool({ connectionString: target, max: 1, options: '-c role=shotgun_runtime' });
    try {
      await new PostgresSurferAccountAuthority(runtime, config).authorize({
        ...f.binding,
        operationId: 'new-unknown-' + randomUUID(),
        reservationId: surferDigest(randomUUID()),
        profileDigest: surferDigest(config.profile),
      });
    } finally {
      await runtime.end();
    }
    await expect(f.publish()).rejects.toThrow('Unsettled');
  });
  it('does not retain unresolved overage as an ordinary unknown reservation', async () => {
    const f = await setup(),
      runtime = new Pool({ connectionString: target, max: 1, options: '-c role=shotgun_runtime' });
    try {
      const profile = f.config.profile;
      await new PostgresSurferAccountAuthority(runtime, f.config).settle(f.binding, f.receipt, {
        calls: 1,
        inputTokens: 0,
        outputTokens: 0,
        moneyMicros: 0,
        elapsedMs: profile.maximum.elapsedMs + 1,
      });
    } finally {
      await runtime.end();
    }
    const s = await f.renewal.inspect(f.config);
    expect(s.blocked).toBe(true);
    await expect(
      f.renewal.apply({ ...f.command, expectedDigest: s.digest, retained: [] }),
    ).rejects.toThrow();
  });
  it('recovers the exact renewal receipt after lost COMMIT acknowledgement without a second mutation', async () => {
    const f = await setup();
    let armed = true;
    const faulty = new PostgresSurferRootRenewal(
      new Proxy(pool, {
        get(t, k) {
          if (k === 'connect')
            return async () => {
              const c = await t.connect();
              return new Proxy(c, {
                get(q, p) {
                  if (p === 'query')
                    return async (...args: unknown[]) => {
                      const result = await Reflect.apply(q.query, q, args);
                      if (String(args[0]) === 'COMMIT' && armed) {
                        armed = false;
                        throw Error('lost commit acknowledgement');
                      }
                      return result;
                    };
                  const v = Reflect.get(q, p);
                  return typeof v === 'function' ? v.bind(q) : v;
                },
              });
            };
          const v = Reflect.get(t, k);
          return typeof v === 'function' ? v.bind(t) : v;
        },
      }),
    );
    await expect(faulty.apply(f.command)).rejects.toMatchObject({ code: 'OUTCOME_UNKNOWN' });
    expect(await f.renewal.apply(f.command)).toMatchObject({ replayed: true, current: true });
    expect(
      (
        await pool.query(
          'SELECT count(*)::int n FROM provider_account.root_renewal_commands WHERE command_id=$1',
          [f.command.commandId],
        )
      ).rows[0].n,
    ).toBe(1);
  });
  it('rejects a corrupted receipt before reporting a replay as current', async () => {
    const f = await setup();
    await f.renewal.apply(f.command);
    await pool.query(
      'ALTER TABLE provider_account.root_renewal_commands DISABLE TRIGGER immutable_root_renewal',
    );
    try {
      await pool.query(
        "UPDATE provider_account.root_renewal_commands SET receipt=jsonb_set(receipt,'{afterPolicyDigest}',to_jsonb($2::text)) WHERE command_id=$1",
        [f.command.commandId, surferDigest('corruption')],
      );
    } finally {
      await pool.query(
        'ALTER TABLE provider_account.root_renewal_commands ENABLE TRIGGER immutable_root_renewal',
      );
    }
    await expect(f.renewal.apply(f.command)).rejects.toThrow();
  });
  it('enforces immutable renewal receipts and denies all runtime retention DML', async () => {
    const f = await setup();
    await f.renewal.apply(f.command);
    await expect(
      pool.query('DELETE FROM provider_account.root_renewal_commands WHERE command_id=$1', [
        f.command.commandId,
      ]),
    ).rejects.toThrow();
    const runtime = new Pool({
      connectionString: target,
      max: 1,
      options: '-c role=shotgun_runtime',
    });
    try {
      await expect(
        runtime.query('SELECT * FROM provider_account.retained_unknown_grants'),
      ).rejects.toMatchObject({ code: '42501' });
    } finally {
      await runtime.end();
    }
  });
  it('rolls back root renewal when writing its receipt fails', async () => {
    const f = await setup();
    await pool.query(
      "CREATE FUNCTION provider_account.fail_renewal_test() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'receipt failure'; END $$; CREATE TRIGGER fail_renewal_test BEFORE INSERT ON provider_account.root_renewal_commands FOR EACH ROW EXECUTE FUNCTION provider_account.fail_renewal_test()",
    );
    try {
      await expect(f.renewal.apply(f.command)).rejects.toThrow();
    } finally {
      await pool.query(
        'DROP TRIGGER fail_renewal_test ON provider_account.root_renewal_commands;DROP FUNCTION provider_account.fail_renewal_test()',
      );
    }
    expect((await f.renewal.inspect(f.config)).digest).toBe(f.state.digest);
  });
  it('supports an actual reviewed CLI and exact replay without granting another model call', async () => {
    const f = await setup(),
      file = path.resolve('.data/surfer-root-renewal-postgres/cli-request.json');
    await writeFile(
      file,
      JSON.stringify({ schemaVersion: '1.0.0', kind: 'ROOT_RENEWAL', command: f.command }),
    );
    const authority = new URL(target!),
      workload = new URL(target!);
    workload.pathname = '/unused_workload';
    await pool.end();
    try {
      const env = {
        ...process.env,
        PGOPTIONS: '-c role=shotgun_runtime',
        SURFER_ADMIN_AUTHORITY_DATABASE_URL: authority.href,
        SURFER_ADMIN_WORKLOAD_DATABASE_URL: workload.href,
      };
      const cli = (digest?: string) =>
        JSON.parse(
          execFileSync(
            process.execPath,
            [
              'node_modules/tsx/dist/cli.mjs',
              'scripts/surfer-account-admin.ts',
              '--request-file',
              file,
              ...(digest ? ['--apply-digest', digest] : []),
            ],
            { env, encoding: 'utf8', windowsHide: true, timeout: 30000 },
          ),
        );
      const review = cli();
      expect(review.applied).toBe(false);
      expect(review.currentState.pending).toHaveLength(1);
      expect(cli(review.requestDigest).current).toBe(true);
      expect(cli(review.requestDigest)).toMatchObject({ replayed: true, current: true });
    } finally {
      pool = new Pool({ connectionString: target, max: 1, statement_timeout: 15000 });
    }
  });
});
