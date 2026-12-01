import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  decodeSurferAdminRequest,
  readSurferAdminRequest,
  runSurferAccountAdmin,
  surferAdminTargets,
} from '../../scripts/surfer-account-admin.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { closeoutFixture } from '../helpers/surfer-runtime-controls.js';
function request() {
  const c = closeoutFixture().config;
  return {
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
          schemaVersion: '1.1.0',
          dailyCallLimit: null,
          surferDailyLimits: null,
        },
      },
      createStore: true,
      expected: 'ABSENT',
      legacyAuthorityIds: [] as string[],
    },
  };
}
const env = {
  SURFER_ADMIN_WORKLOAD_DATABASE_URL: 'postgres://operator:fake-secret@127.0.0.1:1/workload',
  SURFER_ADMIN_AUTHORITY_DATABASE_URL: 'postgres://operator:fake-secret@127.0.0.1:1/authority',
};
describe('Separate operator reviewed account commands', () => {
  it('rejects extra envelope fields and retains existing bootstrap and registration validators', () => {
    const r = request();
    expect(decodeSurferAdminRequest(r).kind).toBe('BOOTSTRAP');
    for (const x of [
      { ...r, admin: true },
      { ...r, kind: 'AUTO_ACTIVATE' },
      { ...r, command: { ...r.command, expected: null } },
    ])
      expect(() => decodeSurferAdminRequest(x)).toThrow();
    expect(() => decodeSurferAdminRequest({ ...r, kind: 'REGISTRATION' })).toThrow();
    expect(
      decodeSurferAdminRequest({
        ...r,
        kind: 'REGISTRATION',
        command: {
          schemaVersion: '1.0.0',
          commandId: randomUUID(),
          action: 'PUBLISH',
          config: r.command.config,
          projectId: 'p',
          expiresAtMs: Date.now() + 10000,
          expected: null,
        },
      }).kind,
    ).toBe('REGISTRATION');
  });
  it('preserves the null daily policy and canonicalizes legacy order without changing input', () => {
    const r = request(),
      ids = [randomUUID(), randomUUID()].sort().reverse();
    r.command.legacyAuthorityIds = ids;
    const decoded = decodeSurferAdminRequest(r);
    expect(r.command.legacyAuthorityIds).toEqual(ids);
    expect(surferDigest(decoded)).toBe(
      surferDigest(
        decodeSurferAdminRequest({
          ...r,
          command: { ...r.command, legacyAuthorityIds: [...ids].reverse() },
        }),
      ),
    );
    expect(() =>
      decodeSurferAdminRequest({
        ...r,
        command: { ...r.command, config: closeoutFixture().config },
      }),
    ).toThrow();
  });
  it('requires explicit separate password-auth URLs and rejects redirected targets or PG fallback', () => {
    expect(() => surferAdminTargets({})).toThrow();
    for (const authority of [
      env.SURFER_ADMIN_WORKLOAD_DATABASE_URL.replace('127.0.0.1', 'localhost'),
      'postgres://operator@localhost/authority',
      env.SURFER_ADMIN_AUTHORITY_DATABASE_URL + '?database=other',
      env.SURFER_ADMIN_AUTHORITY_DATABASE_URL + '?password=injected',
    ])
      expect(() =>
        surferAdminTargets({ ...env, SURFER_ADMIN_AUTHORITY_DATABASE_URL: authority }),
      ).toThrow();
  });
  it('binds review digests to both DB targets and the operator identity without printing passwords', () => {
    const r = decodeSurferAdminRequest(request()),
      a = surferAdminTargets(env).identity;
    expect(JSON.stringify(a)).not.toContain('fake-secret');
    const digest = surferDigest({ request: r, targets: a });
    for (const changed of [
      { ...env, SURFER_ADMIN_WORKLOAD_DATABASE_URL: env.SURFER_ADMIN_WORKLOAD_DATABASE_URL + '2' },
      {
        ...env,
        SURFER_ADMIN_AUTHORITY_DATABASE_URL: env.SURFER_ADMIN_AUTHORITY_DATABASE_URL.replace(
          'operator:',
          'other:',
        ),
      },
    ])
      expect(surferDigest({ request: r, targets: surferAdminTargets(changed).identity })).not.toBe(
        digest,
      );
  });
  it('bounds the actual JSON file read and rejects malformed files and directories', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'surfer-operator-'));
    try {
      const f = path.join(dir, 'command.json');
      await writeFile(f, JSON.stringify(request()));
      expect((await readSurferAdminRequest(f)).kind).toBe('BOOTSTRAP');
      await writeFile(f, ' '.repeat(65537));
      await expect(readSurferAdminRequest(f)).rejects.toThrow();
      await writeFile(f, '{');
      await expect(readSurferAdminRequest(f)).rejects.toThrow();
      await expect(readSurferAdminRequest(dir)).rejects.toThrow();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
  it('rejects malformed CLI flags before file or database access', async () => {
    for (const args of [
      [],
      ['--request-file', 'missing', '--apply'],
      ['--request-file', 'missing', '--apply-digest', 'bad'],
      ['--request-file', 'missing', '--apply-digest', 'sha256:' + '0'.repeat(64), 'extra'],
    ])
      await expect(runSurferAccountAdmin(args, env)).rejects.toThrow('Invalid explicit');
  });
  it('rejects a mismatched apply digest before connecting to the database', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'surfer-operator-'));
    try {
      const f = path.join(dir, 'command.json');
      await writeFile(f, JSON.stringify(request()));
      await expect(
        runSurferAccountAdmin(
          ['--request-file', f, '--apply-digest', 'sha256:' + '0'.repeat(64)],
          env,
        ),
      ).rejects.toThrow('Invalid explicit');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
  it('prints only NOT_CONFIRMED on subprocess failure rather than secrets, payloads or retry promises', () => {
    try {
      execFileSync(
        process.execPath,
        [
          'node_modules/tsx/dist/cli.mjs',
          'scripts/surfer-account-admin.ts',
          '--request-file',
          'missing-fake-secret',
        ],
        {
          encoding: 'utf8',
          windowsHide: true,
          stdio: 'pipe',
          env: { ...process.env, ...env },
          timeout: 10000,
        },
      );
      throw Error('Expected CLI rejection');
    } catch (error) {
      const e = error as { status: number; stdout: string; stderr: string };
      expect(e.status).toBe(1);
      expect(e.stdout).toBe('');
      expect(e.stderr).toContain('NOT_CONFIRMED');
      expect(e.stderr).not.toMatch(/fake-secret|postgres:|missing-fake|ENOENT|stack/);
    }
  });
});
