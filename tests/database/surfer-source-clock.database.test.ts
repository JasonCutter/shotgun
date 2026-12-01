import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { beforeAll, afterAll, afterEach, describe, it, expect, vi } from 'vitest';
import { PostgresAuthRepository } from '../../adapters/postgres-auth/src/index.js';
import {
  PostgresSourcesStage3ProgressRepository,
  PostgresSourcesStage4ContinuationStore,
  PostgresSourcesStage3AtomicPersistence,
} from '../../adapters/postgres-stage3/src/runtime-data-integrity.js';
import {
  PostgresTransformationRepository,
  PostgresEvidenceRepository,
} from '../../adapters/postgres-stage3/src/index.js';
import { createProductionStage3Pipeline } from '../../adapters/sources-stage3-pipeline/src/index.js';
import { PythonDocumentFormatAdapter } from '../../adapters/document-format-python/src/index.js';
import { LucasAugmentedPlainTextAdapter } from '../../adapters/plain-text-lucas-augmented/src/index.js';
import { sha256Text } from '../../packages/contracts/src/document-evidence.js';
import {
  createSurferSourceFixture,
  migrateSurferSourceDatabase,
} from '../helpers/surfer-source-database.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL,
  root = '.data/surfer-source-clock-postgres';
let pool: Pool,
  principalId: string,
  legacy: Awaited<ReturnType<typeof source>>,
  before: Record<string, unknown>,
  guard: string;
let oldCode: string | undefined,
  rollbackPreserved = false;
const progress = () => new PostgresSourcesStage3ProgressRepository(pool);
async function source() {
  const actual = await createSurferSourceFixture(pool, principalId),
    text = 'Source clock: pressure above 7 bar requires inspection.',
    stored = await actual.source(text, { indexed: false });
  return {
    actual,
    stored,
    text,
    projectId: actual.projectId,
    sourceId: stored.sourceId,
    sourceVersionId: stored.sourceVersionId,
  };
}
const row = async (s: Awaited<ReturnType<typeof source>>) =>
  (
    await pool.query(
      'SELECT to_jsonb(p) AS payload FROM source_product.source_stage3_progress p WHERE project_id=$1 AND source_version_id=$2',
      [s.projectId, s.sourceVersionId],
    )
  ).rows[0].payload as Record<string, unknown>;
async function pipeline(s: Awaited<ReturnType<typeof source>>) {
  return createProductionStage3Pipeline({
    storage: { put: async () => s.stored.storageKey, read: async () => Buffer.from(s.text) },
    transformer: new PythonDocumentFormatAdapter(),
    locator: new LucasAugmentedPlainTextAdapter(),
    transformationRepository: new PostgresTransformationRepository(pool),
    evidenceRepository: new PostgresEvidenceRepository(pool),
    progress: progress(),
    atomicPersistence: new PostgresSourcesStage3AtomicPersistence(pool),
  }).runForSourceVersion({
    projectId: s.projectId,
    sourceId: s.sourceId,
    sourceVersionId: s.sourceVersionId,
    storageKey: s.stored.storageKey,
    contentHash: sha256Text(s.text),
    mediaType: 'text/plain',
    accessScope: ['owner'],
    sensitivity: 'private',
  });
}
const unexpired = async (s: Awaited<ReturnType<typeof source>>) =>
  (
    await pool.query(
      'SELECT lease_acquired_at<=clock_timestamp() AND lease_expires_at>clock_timestamp() AS active,extract(epoch FROM lease_expires_at-lease_acquired_at)*1000 AS ttl FROM source_product.source_stage3_progress WHERE project_id=$1 AND source_version_id=$2',
      [s.projectId, s.sourceVersionId],
    )
  ).rows[0];
describe.skipIf(!target)('Source execution clock and history preservation', () => {
  beforeAll(async () => {
    const u = new URL(target!);
    if (u.hostname !== '127.0.0.1' || u.username !== 'surfer_test' || u.pathname !== '/shotgun_test_surfer')
      throw Error('Disposable DB only');
    await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
    pool = new Pool({ connectionString: target, max: 8, statement_timeout: 15000 });
    await migrateSurferSourceDatabase(pool, '153_surfer_intake_inbox.sql');
    principalId = (
      await new PostgresAuthRepository(pool).bootstrapLocalOwnerPrincipal({
        accountId: 'clock-' + randomUUID(),
      })
    ).principalId;
    await mkdir(root, { recursive: true });
    legacy = await source();
    const future = (await pool.query("SELECT (clock_timestamp()+interval '1 day')::text AS time"))
      .rows[0].time as string;
    await progress().ensureMaterialized({ ...legacy, createdAt: future });
    before = await row(legacy);
    guard = (
      await pool.query(
        "SELECT pg_get_functiondef('source_product.enforce_stage3_progress_transition()'::regprocedure) AS code",
      )
    ).rows[0].code as string;
    try {
      await progress().claim({ ...legacy, workerId: 'old-trigger', leaseDurationMs: 30000 });
    } catch (error) {
      oldCode = (error as { code?: string }).code;
    }
    if (oldCode !== '23514' || JSON.stringify(await row(legacy)) !== JSON.stringify(before))
      throw Error('Legacy clock failure did not reproduce without row mutation');
    const migration = await readFile(
        new URL('../../db/migrations/154_source_execution_clock.sql', import.meta.url),
        'utf8',
      ),
      c = await pool.connect();
    try {
      await c.query('BEGIN');
      await c.query(migration);
      await c.query('ROLLBACK');
      rollbackPreserved =
        (
          await c.query(
            "SELECT 1 FROM information_schema.columns WHERE table_schema='source_product' AND table_name='source_stage3_progress' AND column_name='db_transition_at'",
          )
        ).rowCount === 0;
      await c.query('BEGIN');
      await c.query(migration);
      await c.query('INSERT INTO runtime.schema_migrations(name) VALUES($1)', [
        '154_source_execution_clock.sql',
      ]);
      await c.query('COMMIT');
    } finally {
      await c.query('ROLLBACK');
      c.release();
    }
    await writeFile(
      root + '/upgrade.json',
      JSON.stringify({
        legacyCheckCode: oldCode,
        legacyRowPreserved: true,
        migrationRollbackPreserved: rollbackPreserved,
        operatingDatabaseAccess: false,
      }),
    );
  }, 60000);
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });
  afterAll(async () => {
    await pool?.end();
  });
  it('preserves the legacy row across transactional upgrade and separates logical future time from DB wall-clock', async () => {
    expect(oldCode).toBe('23514');
    expect(rollbackPreserved).toBe(true);
    const { db_transition_at, ...preserved } = await row(legacy);
    expect(db_transition_at).toBeNull();
    expect(preserved).toEqual(before);
    expect(
      (await progress().claim({ ...legacy, workerId: 'upgraded', leaseDurationMs: 30000 })).status,
    ).toBe('CLAIMED');
    const after = await row(legacy);
    expect(after.created_at).toBe(before.created_at);
    expect(after.updated_at).toBe(before.updated_at);
    expect(Date.parse(String(after.db_transition_at))).toBeLessThan(
      Date.parse(String(after.created_at)),
    );
    expect((await unexpired(legacy)).active).toBe(true);
  });
  it('ignores a host clock one day ahead for default materialization and active lease decisions', async () => {
    const s = await source();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 86400000);
    await progress().ensureMaterialized(s);
    expect((await progress().claim({ ...s, workerId: 'a', leaseDurationMs: 30000 })).status).toBe(
      'CLAIMED',
    );
    expect(await progress().claim({ ...s, workerId: 'b', leaseDurationMs: 30000 })).toEqual({
      status: 'DEFERRED',
      reason: 'ACTIVE_LEASE',
    });
    expect(await unexpired(s)).toMatchObject({ active: true, ttl: '30000.000000' });
    expect((await progress().findRecoverable()).some((r) => r.projectId === s.projectId)).toBe(
      false,
    );
    expect(
      (
        await pool.query(
          'SELECT abs(extract(epoch FROM created_at-clock_timestamp()))<5 AS current FROM source_product.source_stage3_progress WHERE project_id=$1',
          [s.projectId],
        )
      ).rows[0].current,
    ).toBe(true);
  });
  it('ignores a host clock one day behind for due retry selection and fencing', async () => {
    const s = await source();
    await progress().ensureMaterialized(s);
    const a = await progress().claim({ ...s, workerId: 'a', leaseDurationMs: 30000 });
    if (a.status !== 'CLAIMED') throw Error('claim');
    const past = (await pool.query("SELECT (clock_timestamp()-interval '1 second')::text AS time"))
      .rows[0].time as string;
    await progress().markFailure({
      lease: a.lease,
      retryable: true,
      code: 'TEST_RETRY',
      message: 'retry',
      nextAttemptAt: past,
    });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() - 86400000);
    expect((await progress().findRecoverable()).some((r) => r.projectId === s.projectId)).toBe(
      true,
    );
    const b = await progress().claim({ ...s, workerId: 'b', leaseDurationMs: 30000 });
    expect(b.status).toBe('CLAIMED');
    await expect(
      progress().markFailure({ lease: a.lease, retryable: true, code: 'STALE', message: 'stale' }),
    ).rejects.toThrow();
  });
  it('reads lease time after waiting for the row lock and grants the complete requested duration', async () => {
    const s = await source();
    await progress().ensureMaterialized(s);
    const holder = await pool.connect();
    await holder.query('BEGIN');
    await holder.query(
      'SELECT 1 FROM source_product.source_stage3_progress WHERE project_id=$1 FOR UPDATE',
      [s.projectId],
    );
    const pending = progress().claim({ ...s, workerId: 'waiter', leaseDurationMs: 30000 });
    try {
      await holder.query('SELECT pg_sleep(0.1)');
      const released = (await holder.query('SELECT clock_timestamp()::text AS time')).rows[0].time;
      await holder.query('COMMIT');
      expect((await pending).status).toBe('CLAIMED');
      expect(
        (
          await pool.query(
            'SELECT lease_acquired_at >= $2::timestamptz AS after FROM source_product.source_stage3_progress WHERE project_id=$1',
            [s.projectId, released],
          )
        ).rows[0].after,
      ).toBe(true);
      expect((await unexpired(s)).ttl).toBe('30000.000000');
    } finally {
      await holder.query('ROLLBACK');
      holder.release();
      await pending;
    }
  });
  it('preserves explicit injected time and compares the final microsecond without early lease theft', async () => {
    const s = await source();
    await progress().ensureMaterialized(s);
    const a = await progress().claim({
      ...s,
      workerId: 'a',
      leaseDurationMs: 1,
      now: '2026-09-05T00:00:00.123456Z',
    });
    expect(a.status).toBe('CLAIMED');
    expect(
      await progress().claim({
        ...s,
        workerId: 'b',
        leaseDurationMs: 1,
        now: '2026-09-05T00:00:00.124455Z',
      }),
    ).toEqual({ status: 'DEFERRED', reason: 'ACTIVE_LEASE' });
    const b = await progress().claim({
      ...s,
      workerId: 'b',
      leaseDurationMs: 1,
      now: '2026-09-05T00:00:00.124456Z',
    });
    expect(b.status).toBe('CLAIMED');
    if (a.status === 'CLAIMED' && b.status === 'CLAIMED')
      expect(b.lease.fencingToken).toBe(a.lease.fencingToken + 1);
  });
  it('rejects malformed time and invalid lease budgets before opening a transaction', async () => {
    const s = await source(),
      connect = vi.spyOn(pool, 'connect');
    for (const input of [
      { now: 'bad', leaseDurationMs: 30000 },
      { leaseDurationMs: 0 },
      { leaseDurationMs: 300001 },
    ])
      await expect(progress().claim({ ...s, workerId: 'bad', ...input })).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
      });
    expect(connect).not.toHaveBeenCalled();
  });
  it('allows only one concurrent default claimant and retains exact token fencing', async () => {
    const s = await source();
    await progress().ensureMaterialized(s);
    const result = await Promise.all(
      ['a', 'b'].map((workerId) => progress().claim({ ...s, workerId, leaseDurationMs: 30000 })),
    );
    expect(result.filter((r) => r.status === 'CLAIMED')).toHaveLength(1);
    expect(result.filter((r) => r.status === 'DEFERRED')).toHaveLength(1);
  });
  it('runs the real default Stage3 pipeline with a future host clock and keeps original event timestamps', async () => {
    const s = await source();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 86400000);
    const result = await pipeline(s);
    expect(result).toMatchObject({ stage4: { status: 'PENDING' } });
    const saved = await row(s);
    expect(saved.state).toBe('STAGE3_COMPLETED');
    expect(saved.db_transition_at).not.toBeNull();
    const outbox = (
      await pool.query(
        'SELECT created_at,db_transition_at FROM evidence.stage4_continuations WHERE project_id=$1',
        [s.projectId],
      )
    ).rows[0];
    expect(outbox.created_at.getTime()).toBeGreaterThan(
      outbox.db_transition_at.getTime() + 86000000,
    );
    vi.useRealTimers();
    await writeFile(
      root + '/pipeline.json',
      JSON.stringify({
        realDefaultPipeline: true,
        hostAheadHours: 24,
        stage3Completed: true,
        sourceTimestampPreserved: true,
        modelCalls: 0,
      }),
    );
  });
  it('uses DB due time for Stage4 scheduling and never expires an active lease from a future host clock', async () => {
    const s = await source();
    await pipeline(s);
    // The dispatcher is global: make only this test continuation eligible.
    await pool.query(
      "UPDATE evidence.stage4_continuations SET next_attempt_at=clock_timestamp()+interval '1 day' WHERE state IN ('PENDING','RETRYABLE_FAILED')",
    );
    await pool.query(
      'UPDATE evidence.stage4_continuations SET next_attempt_at=NULL WHERE project_id=$1',
      [s.projectId],
    );
    const store = new PostgresSourcesStage4ContinuationStore(pool);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 86400000);
    const a = await store.claimNext({ workerId: 's4', leaseDurationMs: 30000 });
    expect(a.status).toBe('CLAIMED');
    expect(await store.recoverExpired()).toBe(0);
    if (a.status !== 'CLAIMED') throw Error('claim');
    await store.complete(a);
    expect(
      (
        await pool.query('SELECT state FROM evidence.stage4_continuations WHERE project_id=$1', [
          s.projectId,
        ])
      ).rows[0].state,
    ).toBe('COMPLETED');
  });
  it('keeps Stage4 future-origin completion logically ordered while retaining its real DB transition clock', async () => {
    const s = await source();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 86400000);
    await pipeline(s);
    vi.useRealTimers();
    await pool.query(
      "UPDATE evidence.stage4_continuations SET next_attempt_at=clock_timestamp()+interval '1 day' WHERE state IN ('PENDING','RETRYABLE_FAILED') AND project_id<>$1",
      [s.projectId],
    );
    const store = new PostgresSourcesStage4ContinuationStore(pool),
      a = await store.claimNext({ workerId: 'future-origin', leaseDurationMs: 30000 });
    if (a.status !== 'CLAIMED') throw Error('claim');
    await store.complete(a);
    const q = (
      await pool.query(
        'SELECT state,completed_at>=created_at AS ordered,db_transition_at<created_at AS actual_preserved FROM evidence.stage4_continuations WHERE project_id=$1',
        [s.projectId],
      )
    ).rows[0];
    expect(q).toEqual({ state: 'COMPLETED', ordered: true, actual_preserved: true });
  });
  it('marks expired Stage4 work UNKNOWN without putting it back into the send queue', async () => {
    const s = await source();
    await pipeline(s);
    await pool.query(
      "UPDATE evidence.stage4_continuations SET next_attempt_at=clock_timestamp()+interval '1 day' WHERE state IN ('PENDING','RETRYABLE_FAILED') AND project_id<>$1",
      [s.projectId],
    );
    const store = new PostgresSourcesStage4ContinuationStore(pool),
      a = await store.claimNext({ workerId: 'unknown', leaseDurationMs: 30000 });
    if (a.status !== 'CLAIMED') throw Error('claim');
    await pool.query(
      "UPDATE evidence.stage4_continuations SET lease_expires_at=lease_acquired_at+interval '1 microsecond' WHERE continuation_id=$1",
      [a.continuationId],
    );
    expect(await store.recoverExpired()).toBe(1);
    expect((await store.claimNext({ workerId: 'later', leaseDurationMs: 30000 })).status).toBe(
      'EMPTY',
    );
    expect(
      (
        await pool.query(
          'SELECT state FROM evidence.stage4_continuations WHERE continuation_id=$1',
          [a.continuationId],
        )
      ).rows[0].state,
    ).toBe('OUTCOME_UNKNOWN');
  });
  it('rolls back clock and claim metadata atomically and resolves a lost claim COMMIT acknowledgement', async () => {
    const s = await source();
    await progress().ensureMaterialized(s);
    const original = await row(s);
    let fail = 'BEFORE',
      lost = false;
    const wrapped = new Proxy(pool, {
      get(t, k) {
        if (k === 'connect')
          return async () => {
            const c = await t.connect();
            return new Proxy(c, {
              get(x, p) {
                if (p === 'query')
                  return async (sql: unknown, ...args: unknown[]) => {
                    if (
                      fail === 'BEFORE' &&
                      typeof sql === 'string' &&
                      sql.startsWith('UPDATE source_product.source_stage3_progress')
                    )
                      throw Error('injected before write');
                    const r = await (x.query as (...a: unknown[]) => Promise<unknown>)(
                      sql,
                      ...args,
                    );
                    if (fail === 'COMMIT' && sql === 'COMMIT' && !lost) {
                      lost = true;
                      throw Error('lost commit ack');
                    }
                    return r;
                  };
                const v = Reflect.get(x, p);
                return typeof v === 'function' ? v.bind(x) : v;
              },
            });
          };
        const v = Reflect.get(t, k);
        return typeof v === 'function' ? v.bind(t) : v;
      },
    });
    const repository = new PostgresSourcesStage3ProgressRepository(wrapped);
    await expect(
      repository.claim({ ...s, workerId: 'rollback', leaseDurationMs: 30000 }),
    ).rejects.toThrow('injected');
    expect(await row(s)).toEqual(original);
    fail = 'COMMIT';
    expect(
      (await repository.claim({ ...s, workerId: 'lost', leaseDurationMs: 30000 })).status,
    ).toBe('CLAIMED');
    expect(lost).toBe(true);
    expect(await progress().claim({ ...s, workerId: 'duplicate', leaseDurationMs: 30000 })).toEqual(
      { status: 'DEFERRED', reason: 'ACTIVE_LEASE' },
    );
  });
  it('preserves the exact image/state guard and still rejects reopening terminal Stage3 progress', async () => {
    expect(
      (
        await pool.query(
          "SELECT pg_get_functiondef('source_product.enforce_stage3_progress_transition()'::regprocedure) AS code",
        )
      ).rows[0].code,
    ).toBe(guard);
    expect(guard).toContain('IMAGE_OBSERVATION_COMPLETED');
    expect(guard).toContain('immutable');
    const s = await source();
    await pipeline(s);
    await expect(
      pool.query(
        "UPDATE source_product.source_stage3_progress SET state='MATERIALIZED' WHERE project_id=$1",
        [s.projectId],
      ),
    ).rejects.toThrow('Invalid Source Stage3 transition');
  });
  it('retains runtime role privileges for DB-clock materialization, claims and timestamp reads', async () => {
    const s = await source(),
      wrapped = new Proxy(pool, {
        get(t, k) {
          if (k === 'query')
            return async (sql: unknown, ...args: unknown[]) => {
              const c = await t.connect();
              try {
                await c.query('BEGIN');
                await c.query('SET LOCAL ROLE shotgun_runtime');
                const result = await (c.query as (...a: unknown[]) => Promise<unknown>)(
                  sql,
                  ...args,
                );
                await c.query('COMMIT');
                return result;
              } finally {
                await c.query('ROLLBACK');
                c.release();
              }
            };
          if (k === 'connect')
            return async () => {
              const c = await t.connect();
              return new Proxy(c, {
                get(x, p) {
                  if (p === 'query')
                    return async (sql: unknown, ...args: unknown[]) => {
                      const r = await (x.query as (...a: unknown[]) => Promise<unknown>)(
                        sql,
                        ...args,
                      );
                      if (typeof sql === 'string' && sql.startsWith('BEGIN'))
                        await x.query('SET LOCAL ROLE shotgun_runtime');
                      return r;
                    };
                  const v = Reflect.get(x, p);
                  return typeof v === 'function' ? v.bind(x) : v;
                },
              });
            };
          const v = Reflect.get(t, k);
          return typeof v === 'function' ? v.bind(t) : v;
        },
      });
    const repository = new PostgresSourcesStage3ProgressRepository(wrapped);
    await repository.ensureMaterialized(s);
    expect(
      (await repository.claim({ ...s, workerId: 'runtime', leaseDurationMs: 30000 })).status,
    ).toBe('CLAIMED');
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      await c.query('SET LOCAL ROLE shotgun_runtime');
      expect(
        (
          await c.query(
            'SELECT db_transition_at FROM source_product.source_stage3_progress WHERE project_id=$1',
            [s.projectId],
          )
        ).rows[0].db_transition_at,
      ).not.toBeNull();
    } finally {
      await c.query('ROLLBACK');
      c.release();
    }
  });
});
