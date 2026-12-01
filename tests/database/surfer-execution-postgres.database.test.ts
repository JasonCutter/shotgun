import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { readFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PostgresSurferExecutionStore } from '../../adapters/surfer-execution-postgres/src/index.js';
import { SurferExecutionLedger } from '../../modules/surfer-execution/src/index.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import {
  actualUsage,
  executionPolicy,
  executionRequest,
  successful,
  surferExecutionContracts,
} from '../helpers/surfer-execution-contracts.js';

const target = process.env.SURFER_ISOLATED_DATABASE_URL;
let pool: Pool, up: string, down: string;
describe.skipIf(!target)('Surfer isolated execution PostgreSQL', () => {
  beforeAll(async () => {
    const url = new URL(target!);
    if (
      url.hostname !== '127.0.0.1' ||
      url.pathname !== '/shotgun_test_surfer' ||
      url.username !== 'surfer_test'
    )
      throw new Error('Only disposable Surfer PostgreSQL is accepted.');
    await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
    pool = new Pool({
      connectionString: target,
      max: 4,
      connectionTimeoutMillis: 5000,
      statement_timeout: 5000,
    });
    up = await readFile(
      new URL('../../db/migrations/142_surfer_execution_budget.sql', import.meta.url),
      'utf8',
    );
    down = await readFile(
      new URL('../../adapters/surfer-execution-postgres/rollback.sql', import.meta.url),
      'utf8',
    );
    await pool.query(
      'CREATE TABLE public.surfer_execution_external_sentinel (id integer PRIMARY KEY); INSERT INTO public.surfer_execution_external_sentinel VALUES (1)',
    );
    await pool.query(up);
  });
  afterAll(async () => {
    if (pool) await pool.end();
  });
  surferExecutionContracts(
    'Memory/PostgreSQL replacement contract',
    () => new PostgresSurferExecutionStore(pool),
  );

  function losingCommitPool() {
    let lost = false;
    return {
      connect: async () => {
        const client = await pool.connect();
        return new Proxy(client, {
          get(targetClient, key) {
            const member = Reflect.get(targetClient, key, targetClient);
            if (key === 'query')
              return async (...args: unknown[]) => {
                const result: unknown = await Reflect.apply(member, targetClient, args);
                if (args[0] === 'COMMIT' && !lost) {
                  lost = true;
                  throw new Error('simulated lost COMMIT acknowledgement');
                }
                return result;
              };
            return typeof member === 'function' ? member.bind(targetClient) : member;
          },
        });
      },
    };
  }
  it('recovers an unknown outcome and checkpoint through a fresh independent connection', async () => {
    const p = executionPolicy(),
      a = new SurferExecutionLedger(new PostgresSurferExecutionStore(pool), p);
    const r = (await a.reserve(executionRequest())).record,
      c = await a.dispatch(r.reservationId, 'team-a');
    await a.saveCheckpoint(r.reservationId, 'team-a', c.record.dispatchToken!, 1, { cursor: 2 });
    await a.markUnknown(r.reservationId, 'team-a', c.record.dispatchToken!);
    const restarted = new Pool({ connectionString: target, max: 1 });
    try {
      const b = new SurferExecutionLedger(new PostgresSurferExecutionStore(restarted), p);
      expect((await b.read(r.reservationId, 'team-a')).checkpoint).toEqual({ cursor: 2 });
      expect((await b.dispatch(r.reservationId, 'team-a')).granted).toBe(false);
      await b.settle(r.reservationId, 'team-a', c.record.dispatchToken!, actualUsage, successful);
      expect((await a.snapshot()).accounted).toEqual(actualUsage);
    } finally {
      await restarted.end();
    }
  });
  it('reads back a committed reservation after response loss without charging twice', async () => {
    const p = executionPolicy(),
      req = executionRequest();
    const lost = new SurferExecutionLedger(new PostgresSurferExecutionStore(losingCommitPool()), p);
    await expect(lost.reserve(req)).rejects.toMatchObject({ code: 'OUTCOME_UNKNOWN' });
    const normal = new SurferExecutionLedger(new PostgresSurferExecutionStore(pool), p);
    expect((await normal.reserve(req)).replayed).toBe(true);
    expect((await normal.snapshot()).accounted.calls).toBe(1);
  });
  it('never re-grants dispatch after its committed one-use permission acknowledgement is lost', async () => {
    const p = executionPolicy(),
      normal = new SurferExecutionLedger(new PostgresSurferExecutionStore(pool), p);
    const r = (await normal.reserve(executionRequest())).record;
    const lost = new SurferExecutionLedger(new PostgresSurferExecutionStore(losingCommitPool()), p);
    await expect(lost.dispatch(r.reservationId, 'team-a')).rejects.toMatchObject({
      code: 'OUTCOME_UNKNOWN',
    });
    expect((await normal.dispatch(r.reservationId, 'team-a')).granted).toBe(false);
    await expect(normal.cancelBeforeDispatch(r.reservationId, 'team-a')).rejects.toThrow();
    expect((await normal.snapshot()).accounted).toEqual(r.request.maximum);
  });
  it('reads back and idempotently confirms a checkpoint after its COMMIT acknowledgement is lost', async () => {
    const p = executionPolicy(),
      normal = new SurferExecutionLedger(new PostgresSurferExecutionStore(pool), p);
    const r = (await normal.reserve(executionRequest())).record;
    const c = await normal.dispatch(r.reservationId, 'team-a');
    const lost = new SurferExecutionLedger(new PostgresSurferExecutionStore(losingCommitPool()), p);
    await expect(
      lost.saveCheckpoint(r.reservationId, 'team-a', c.record.dispatchToken!, 1, { cursor: 7 }),
    ).rejects.toMatchObject({ code: 'OUTCOME_UNKNOWN' });
    expect((await normal.read(r.reservationId, 'team-a')).checkpoint).toEqual({ cursor: 7 });
    expect(
      (
        await normal.saveCheckpoint(r.reservationId, 'team-a', c.record.dispatchToken!, 1, {
          cursor: 7,
        })
      ).checkpointSequence,
    ).toBe(1);
    expect((await normal.dispatch(r.reservationId, 'team-a')).granted).toBe(false);
  });
  it('detects checksum drift without erasing prior usage', async () => {
    const p = executionPolicy(),
      ledger = new SurferExecutionLedger(new PostgresSurferExecutionStore(pool), p);
    await ledger.reserve(executionRequest());
    const stored = await pool.query<{ digest: string }>(
      'SELECT digest FROM surfer_execution.budget_state WHERE budget_id=$1',
      [p.budgetId],
    );
    await pool.query('UPDATE surfer_execution.budget_state SET digest=$2 WHERE budget_id=$1', [
      p.budgetId,
      surferDigest('corrupt'),
    ]);
    await expect(ledger.snapshot()).rejects.toThrow('digest mismatch');
    await pool.query('UPDATE surfer_execution.budget_state SET digest=$2 WHERE budget_id=$1', [
      p.budgetId,
      stored.rows[0]!.digest,
    ]);
    expect((await ledger.snapshot()).accounted.calls).toBe(1);
  });
  it('rehearses additive migration/rollback and restores exact isolated budget snapshots', async () => {
    const saved = (await pool.query('SELECT * FROM surfer_execution.budget_state')).rows;
    await pool.query(down);
    expect(
      (await pool.query('SELECT count(*)::int AS n FROM public.surfer_execution_external_sentinel'))
        .rows[0].n,
    ).toBe(1);
    await pool.query(up);
    await pool.query(up);
    for (const row of saved)
      await pool.query(
        'INSERT INTO surfer_execution.budget_state (budget_id, revision, payload, digest) VALUES ($1,$2,$3::jsonb,$4)',
        [row.budget_id, row.revision, JSON.stringify(row.payload), row.digest],
      );
    expect(
      (await pool.query('SELECT * FROM surfer_execution.budget_state ORDER BY budget_id')).rows,
    ).toEqual(saved.sort((a, b) => a.budget_id.localeCompare(b.budget_id)));
  });
});
