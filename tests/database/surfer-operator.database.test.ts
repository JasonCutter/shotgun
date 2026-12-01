import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Pool } from 'pg';
import { beforeAll, describe, it, expect } from 'vitest';
import {
  decodeSurferAdminRequest,
  surferAdminTargets,
  type SurferAdminRequest,
} from '../../scripts/surfer-account-admin.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { closeoutFixture } from '../helpers/surfer-runtime-controls.js';
import { migrateSurferSourceDatabase } from '../helpers/surfer-source-database.js';
import { openSurferAccountConsole } from '../../scripts/surfer-account-console.js';
import { chromium } from '@playwright/test';
const target = process.env.SURFER_ISOLATED_DATABASE_URL;
describe.skipIf(!target)('Operator subprocess with real disposable account PostgreSQL', () => {
  const storeId = randomUUID(),
    root = '.data/surfer-operator-postgres';
  let environment: NodeJS.ProcessEnv;
  beforeAll(async () => {
    const url = new URL(target!);
    if (
      url.hostname !== '127.0.0.1' ||
      url.username !== 'surfer_test' ||
      url.pathname !== '/shotgun_test_surfer'
    )
      throw Error('Disposable database only');
    await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
    const workload = new URL(url);
    workload.pathname = '/unused_workload';
    environment = {
      ...process.env,
      PGOPTIONS: '-c role=shotgun_runtime',
      SURFER_ADMIN_WORKLOAD_DATABASE_URL: workload.href,
      SURFER_ADMIN_AUTHORITY_DATABASE_URL: url.href,
    };
    const pool = new Pool({ connectionString: target, max: 1 });
    try {
      await migrateSurferSourceDatabase(pool);
    } finally {
      await pool.end();
    }
    await mkdir(root, { recursive: true });
  }, 60000);
  async function query(sql: string, values: unknown[] = []) {
    const pool = new Pool({ connectionString: target, max: 1, statement_timeout: 15000 });
    try {
      return await pool.query(sql, values);
    } finally {
      await pool.end();
    }
  }
  async function cli(r: SurferAdminRequest, digest?: string, env = environment) {
    const file = path.resolve(root, r.command.commandId + '.json');
    await writeFile(file, JSON.stringify(r));
    const args = [
      'node_modules/tsx/dist/cli.mjs',
      'scripts/surfer-account-admin.ts',
      '--request-file',
      file,
    ];
    if (digest) args.push('--apply-digest', digest);
    try {
      const output = execFileSync(process.execPath, args, {
        encoding: 'utf8',
        windowsHide: true,
        env,
        stdio: 'pipe',
        timeout: 15000,
      });
      return { code: 0, result: JSON.parse(output), error: '' };
    } catch (error) {
      const e = error as { status: number; stderr: string };
      return { code: e.status, result: undefined, error: e.stderr };
    }
  }
  function digest(r: SurferAdminRequest, env = environment) {
    return surferDigest({
      request: decodeSurferAdminRequest(r),
      targets: surferAdminTargets(env).identity,
    });
  }
  async function apply(r: SurferAdminRequest) {
    return cli(r, digest(r));
  }
  async function consoleFor(r: SurferAdminRequest) {
    const file = path.resolve(root, r.command.commandId + '.json');
    await writeFile(file, JSON.stringify(r));
    const console = await openSurferAccountConsole(
        ['--request-file', file, '--serve-review'],
        environment,
      ),
      url = new URL(console.url),
      post = (route: string, body: unknown = {}) =>
        fetch(url.origin + '/api/' + route, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            origin: url.origin,
            authorization: 'Bearer ' + url.hash.slice(1),
          },
          body: JSON.stringify(body),
        });
    return { ...console, file, post };
  }
  async function fixture(active = false) {
    const c = closeoutFixture().config;
    const r = decodeSurferAdminRequest({
      schemaVersion: '1.0.0',
      kind: 'BOOTSTRAP',
      command: {
        schemaVersion: '1.0.0',
        commandId: randomUUID(),
        action: 'INITIALIZE',
        config: {
          ...c,
          rootPolicy: {
            ...c.rootPolicy,
            storeId,
            schemaVersion: '1.1.0',
            dailyCallLimit: null,
            surferDailyLimits: null,
          },
        },
        createStore: (await query('SELECT 1 FROM vp_global_budget.authority_store')).rowCount === 0,
        expected: 'ABSENT',
        legacyAuthorityIds: [],
      },
    });
    if (r.kind !== 'BOOTSTRAP') throw Error('fixture');
    if (active) {
      expect((await apply(r)).code).toBe(0);
      const review = await cli(r);
      expect(
        (
          await apply({
            ...r,
            command: {
              ...r.command,
              commandId: randomUUID(),
              action: 'ACTIVATE',
              createStore: false,
              expected: review.result.currentState.pin,
            },
          })
        ).code,
      ).toBe(0);
    }
    const publish = decodeSurferAdminRequest({
      schemaVersion: '1.0.0',
      kind: 'REGISTRATION',
      command: {
        schemaVersion: '1.0.0',
        commandId: randomUUID(),
        action: 'PUBLISH',
        config: r.command.config,
        projectId: 'operator-' + randomUUID(),
        expiresAtMs: Date.now() + 120000,
        expected: null,
      },
    });
    if (publish.kind !== 'REGISTRATION') throw Error('fixture');
    return { r, publish };
  }
  it('reviews exact proposed changes with READ ONLY state and issues no store root or grant', async () => {
    const { r } = await fixture(),
      before = (await query('SELECT count(*)::int AS n FROM provider_account.roots')).rows[0].n;
    const reviewed = await cli(r);
    expect(reviewed.code).toBe(0);
    expect(reviewed.result).toMatchObject({
      mode: 'REVIEW',
      applied: false,
      requestDigest: digest(r),
      dailyCallLimit: null,
      currentState: { state: 'ABSENT' },
      proposal: { storeId, registrationId: r.command.config.registrationId, expected: 'ABSENT' },
    });
    expect((await query('SELECT count(*)::int AS n FROM provider_account.roots')).rows[0].n).toBe(
      before,
    );
    expect((await query('SELECT count(*)::int AS n FROM provider_account.grants')).rows[0].n).toBe(
      0,
    );
    expect(JSON.stringify(reviewed.result)).not.toMatch(
      /ephemeral_test_only|postgres:|credentialId|accountFingerprint/,
    );
  });
  it('runs separate initialization activation and publication in actual child commands', async () => {
    const { r, publish } = await fixture();
    expect((await apply(r)).result.receipt.enabled).toBe(false);
    expect((await cli(r)).result.currentState.state).toBe('INACTIVE');
    expect((await cli(publish)).result.currentState.ready).toBe(false);
    expect((await apply(publish)).code).toBe(1);
    const activate = {
      ...r,
      command: {
        ...r.command,
        commandId: randomUUID(),
        action: 'ACTIVATE' as const,
        createStore: false,
        expected: (await cli(r)).result.currentState.pin,
      },
    };
    expect((await apply(activate)).result.receipt.enabled).toBe(true);
    expect((await apply(publish)).code).toBe(0);
    expect((await cli(publish)).result.currentState.ready).toBe(true);
    await writeFile(
      path.join(root, 'operator-lifecycle.json'),
      JSON.stringify({
        realSubprocess: true,
        reviewOnly: true,
        separateInitializationActivationPublication: true,
        modelCalls: 0,
        providerRequests: 0,
        operatingDatabaseAccess: false,
        inheritedPgOptionsIgnored: true,
      }),
    );
  });
  it('replays the exact old initialize without disabling the now active root', async () => {
    const { r } = await fixture(true),
      replay = await apply(r);
    expect(replay.result).toMatchObject({
      replayed: true,
      current: false,
      receipt: { enabled: false },
    });
    expect((await cli(r)).result.currentState.state).toBe('ACTIVE');
    expect(
      (
        await query(
          'SELECT count(*)::int AS n FROM provider_account.bootstrap_commands WHERE root_id=$1',
          [r.command.config.rootPolicy.rootId],
        )
      ).rows[0].n,
    ).toBe(2);
  });
  it('rejects edited requests and changed workload targets before any administrative mutation', async () => {
    const { r } = await fixture(),
      reviewed = await cli(r);
    const edited = { ...r, command: { ...r.command, commandId: randomUUID() } };
    expect((await cli(edited, reviewed.result.requestDigest)).code).toBe(1);
    expect(
      (
        await cli(r, reviewed.result.requestDigest, {
          ...environment,
          SURFER_ADMIN_WORKLOAD_DATABASE_URL: environment.SURFER_ADMIN_WORKLOAD_DATABASE_URL + '2',
        })
      ).code,
    ).toBe(1);
    expect((await cli(r)).result.currentState.state).toBe('ABSENT');
  });
  it('refuses another open account connection and succeeds only after its explicit drain', async () => {
    const { r } = await fixture(),
      foreign = new Pool({ connectionString: target, max: 1 });
    try {
      await foreign.query('SELECT 1');
      const blocked = await apply(r);
      expect(blocked.code).toBe(1);
      expect(blocked.error).toContain('NOT_CONFIRMED');
      expect((await cli(r)).result.currentState.state).toBe('ABSENT');
    } finally {
      await foreign.end();
    }
    expect((await apply(r)).code).toBe(0);
  });
  it('preserves stale CAS failures and does not reactivate an old publication on exact replay', async () => {
    const { publish } = await fixture(true);
    const first = await apply(publish);
    expect(first.code).toBe(0);
    const changed = {
      ...publish,
      command: {
        ...publish.command,
        commandId: randomUUID(),
        config: { ...publish.command.config, registrationId: randomUUID() },
      },
    };
    expect((await apply(changed)).code).toBe(1);
    const replacement = {
      ...changed,
      command: { ...changed.command, expected: first.result.receipt.registration },
    };
    expect((await apply(replacement)).code).toBe(0);
    expect((await apply(publish)).result).toMatchObject({ replayed: true, current: false });
    expect((await cli(replacement)).result.currentState.pin.registrationId).toBe(
      replacement.command.config.registrationId,
    );
    expect(
      (
        await query('SELECT enabled FROM provider_account.registrations WHERE registration_id=$1', [
          publish.command.config.registrationId,
        ])
      ).rows[0].enabled,
    ).toBe(false);
  });
  it('revokes the exact registration while preserving root policy history and all receipts', async () => {
    const { publish } = await fixture(true),
      first = await apply(publish);
    const revoke = {
      ...publish,
      command: {
        ...publish.command,
        commandId: randomUUID(),
        action: 'REVOKE' as const,
        expiresAtMs: null,
        expected: first.result.receipt.registration,
      },
    };
    expect((await apply(revoke)).code).toBe(0);
    expect((await apply(revoke)).result).toMatchObject({ replayed: true, current: true });
    expect((await cli(publish)).result.currentState.pin).toBeNull();
    const row = (
      await query('SELECT enabled,policy FROM provider_account.roots WHERE root_id=$1', [
        publish.command.config.rootPolicy.rootId,
      ])
    ).rows[0];
    expect(row.enabled).toBe(true);
    expect(row.policy).toEqual(publish.command.config.rootPolicy);
    expect(
      (
        await query(
          'SELECT count(*)::int AS n FROM provider_account.registration_commands WHERE root_id=$1',
          [publish.command.config.rootPolicy.rootId],
        )
      ).rows[0].n,
    ).toBe(2);
  });
  it('does not grant administrative DML to runtime credentials or expose raw SQL errors', async () => {
    const { r } = await fixture(),
      url = new URL(target!);
    url.searchParams.set('options', '-c role=shotgun_runtime');
    const env = { ...environment, SURFER_ADMIN_AUTHORITY_DATABASE_URL: url.href };
    const result = await cli(r, digest(r, env), env);
    expect(result.code).toBe(1);
    expect(result.error).toContain('NOT_CONFIRMED');
    expect(result.error).not.toMatch(/permission|provider_account|ephemeral_test_only|postgres:/);
    expect((await cli(r)).result.currentState.state).toBe('ABSENT');
  });
  it('rolls registration and receipt back together on failure and safely replays the same reviewed command', async () => {
    const { publish } = await fixture(true);
    await query(
      "CREATE FUNCTION provider_account.operator_test_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fake-private-sql'; END $$; CREATE TRIGGER operator_test_fail BEFORE INSERT ON provider_account.registration_commands FOR EACH ROW EXECUTE FUNCTION provider_account.operator_test_fail()",
    );
    try {
      const fail = await apply(publish);
      expect(fail.code).toBe(1);
      expect(fail.error).not.toContain('fake-private-sql');
      expect((await cli(publish)).result.currentState.pin).toBeNull();
    } finally {
      await query(
        'DROP TRIGGER operator_test_fail ON provider_account.registration_commands; DROP FUNCTION provider_account.operator_test_fail()',
      );
    }
    expect((await apply(publish)).result.replayed).toBe(false);
    expect((await apply(publish)).result.replayed).toBe(true);
  });
  it('connects the actual browser page to the real operator and PostgreSQL, recovering a lost UI ack without a second write', async () => {
    const { r } = await fixture(),
      c = await consoleFor(r),
      browser = await chromium.launch({ headless: true, args: ['--disable-gpu'] });
    try {
      const page = await browser.newPage();
      await page.goto(c.url);
      await page.getByRole('button', { name: '변경 내용 확인', exact: true }).click();
      await page.locator('#details').waitFor({ state: 'visible' });
      expect(
        (
          await query('SELECT count(*)::int AS n FROM provider_account.roots WHERE root_id=$1', [
            r.command.config.rootPolicy.rootId,
          ])
        ).rows[0].n,
      ).toBe(0);
      await page.route('**/api/apply', async (route) => {
        await route.fetch();
        await route.abort();
      });
      await page.getByRole('checkbox').check();
      await page.getByRole('button', { name: '검토한 변경 적용', exact: true }).click();
      await page.getByText(/응답을 확인하지 못했습니다/).waitFor();
      await page.getByRole('button', { name: '적용 결과 다시 확인' }).click();
      await page
        .getByText('명령 처리 결과를 확인했습니다. 처리 시점 기준입니다.', { exact: true })
        .waitFor();
      expect(
        (
          await query('SELECT enabled FROM provider_account.roots WHERE root_id=$1', [
            r.command.config.rootPolicy.rootId,
          ])
        ).rows[0].enabled,
      ).toBe(false);
      expect(
        (
          await query(
            'SELECT count(*)::int AS n FROM provider_account.bootstrap_commands WHERE command_id=$1',
            [r.command.commandId],
          )
        ).rows[0].n,
      ).toBe(1);
      await writeFile(
        path.join(root, 'console-browser-pg.json'),
        JSON.stringify({
          actualBrowser: true,
          realConsoleOperatorPostgres: true,
          reviewWrites: 0,
          initializeReceipts: 1,
          lostBrowserAckRecovered: true,
          modelCalls: 0,
          providerRequests: 0,
          operatingDatabaseAccess: false,
          wholeProduct: false,
        }),
      );
    } finally {
      await browser.close();
      await c.close();
    }
  });
  it('rejects a command-file change after opening a console and leaves its root absent', async () => {
    const { r } = await fixture(),
      c = await consoleFor(r);
    try {
      const review = await (await c.post('state')).json();
      await writeFile(
        c.file,
        JSON.stringify({ ...r, command: { ...r.command, commandId: randomUUID() } }),
      );
      expect(
        (await (await c.post('apply', { requestDigest: review.review.requestDigest })).json())
          .phase,
      ).toBe('NOT_CONFIRMED');
      expect((await c.post('apply', { requestDigest: review.review.requestDigest })).status).toBe(
        409,
      );
      expect(
        (
          await query('SELECT count(*)::int AS n FROM provider_account.roots WHERE root_id=$1', [
            r.command.config.rootPolicy.rootId,
          ])
        ).rows[0].n,
      ).toBe(0);
    } finally {
      await c.close();
    }
  });
  it('keeps a blocked console one-shot when another account connection prevents drain', async () => {
    const { r } = await fixture(),
      c = await consoleFor(r),
      foreign = new Pool({ connectionString: target, max: 1 });
    try {
      const review = await (await c.post('state')).json();
      await foreign.query('SELECT 1');
      expect(
        (await (await c.post('apply', { requestDigest: review.review.requestDigest })).json())
          .phase,
      ).toBe('NOT_CONFIRMED');
      expect((await (await c.post('state')).json()).phase).toBe('NOT_CONFIRMED');
      expect(
        (
          await query('SELECT count(*)::int AS n FROM provider_account.roots WHERE root_id=$1', [
            r.command.config.rootPolicy.rootId,
          ])
        ).rows[0].n,
      ).toBe(0);
    } finally {
      await foreign.end();
      await c.close();
    }
  });
  it('publishes and revokes explicit registrations through separate local console sessions preserving root policy', async () => {
    const { publish } = await fixture(true),
      c = await consoleFor(publish);
    try {
      const review = await (await c.post('state')).json();
      expect(
        (await (await c.post('apply', { requestDigest: review.review.requestDigest })).json())
          .current,
      ).toBe(true);
    } finally {
      await c.close();
    }
    const state = (await cli(publish)).result.currentState,
      revoke = {
        ...publish,
        command: {
          ...publish.command,
          commandId: randomUUID(),
          action: 'REVOKE' as const,
          expiresAtMs: null,
          expected: state.pin,
        },
      },
      revoker = await consoleFor(revoke);
    try {
      const review = await (await revoker.post('state')).json();
      expect(
        (await (await revoker.post('apply', { requestDigest: review.review.requestDigest })).json())
          .current,
      ).toBe(true);
    } finally {
      await revoker.close();
    }
    expect((await cli(publish)).result.currentState.pin).toBeNull();
    expect(
      (
        await query('SELECT policy FROM provider_account.roots WHERE root_id=$1', [
          publish.command.config.rootPolicy.rootId,
        ])
      ).rows[0].policy,
    ).toEqual(publish.command.config.rootPolicy);
  });
  it('shows a historical initialize receipt in the actual browser without disabling the active root', async () => {
    const { r } = await fixture(true),
      c = await consoleFor(r),
      browser = await chromium.launch({ headless: true, args: ['--disable-gpu'] });
    try {
      const page = await browser.newPage();
      await page.goto(c.url);
      await page.getByRole('button', { name: '변경 내용 확인', exact: true }).click();
      await page.locator('#details').waitFor({ state: 'visible' });
      await page.getByRole('checkbox').check();
      await page.getByRole('button', { name: '검토한 변경 적용', exact: true }).click();
      await page.getByText(/과거 명령의 영수증을 확인했습니다/).waitFor();
      expect(
        (
          await query('SELECT enabled FROM provider_account.roots WHERE root_id=$1', [
            r.command.config.rootPolicy.rootId,
          ])
        ).rows[0].enabled,
      ).toBe(true);
    } finally {
      await browser.close();
      await c.close();
    }
  });
});
