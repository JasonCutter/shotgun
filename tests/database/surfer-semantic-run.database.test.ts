import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { randomUUID } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PostgresSurferSemanticRunStore } from '../../adapters/surfer-semantic-run-postgres/src/index.js';
import { PostgresSurferExecutionStore } from '../../adapters/surfer-execution-postgres/src/index.js';
import { PostgresAuthRepository } from '../../adapters/postgres-auth/src/index.js';
import { PostgresSurferSourceSession } from '../../adapters/surfer-shotgun-source-postgres/src/index.js';
import {
  ShotgunSurferCognitiveSource,
  ShotgunSurferSourceBridgeV2,
} from '../../adapters/surfer-shotgun-bridge/src/index.js';
import {
  SurferExecutionLedger,
  SurferProviderInterpreter,
  SurferSemanticBatchRunner,
} from '../../modules/surfer-execution/src/index.js';
import { bindSurferSemanticSources } from '../../packages/contracts/src/surfer-semantic-run.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { unicodeLength } from '../../packages/contracts/src/document-evidence.js';
import {
  migrateSurferSourceDatabase,
  createSurferSourceFixture,
} from '../helpers/surfer-source-database.js';
import {
  semanticRunFixture,
  semanticRunContracts,
} from '../helpers/surfer-semantic-run-contracts.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL;
describe.skipIf(!target)('Surfer durable semantic run journal', () => {
  let pool: Pool, principalId: string;
  beforeAll(async () => {
    const u = new URL(target!);
    if (u.hostname !== '127.0.0.1' || u.username !== 'surfer_test' || u.pathname !== '/shotgun_test_surfer')
      throw new Error('Disposable Surfer DB only.');
    await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
    pool = new Pool({
      connectionString: target,
      max: 5,
      connectionTimeoutMillis: 5000,
      statement_timeout: 10000,
    });
    const migrations = await migrateSurferSourceDatabase(pool);
    expect(migrations.at(-1)).toBe('157_surfer_account_bootstrap.sql');
    await mkdir('.data/surfer-semantic-run-postgres', { recursive: true });
    await writeFile(
      '.data/surfer-semantic-run-postgres/schema.json',
      JSON.stringify({
        migrations,
        version: (await pool.query('select version()')).rows[0].version,
      }),
    );
    principalId = (
      await new PostgresAuthRepository(pool).bootstrapLocalOwnerPrincipal({
        accountId: 'surfer-run-' + randomUUID(),
      })
    ).principalId;
  }, 60000);
  afterAll(async () => {
    if (pool) await pool.end();
  });
  semanticRunContracts(
    'Memory/PG replacement contracts',
    () => new PostgresSurferSemanticRunStore(pool),
    () => new PostgresSurferExecutionStore(pool),
  );
  it('replays the completed evaluation from independent SQL connections', async () => {
    const f = await semanticRunFixture(
        new PostgresSurferSemanticRunStore(pool),
        new PostgresSurferExecutionStore(pool),
      ),
      a = await f.runner().run('allow', f.spec),
      other = new Pool({ connectionString: target, max: 2 });
    try {
      const ledger = new SurferExecutionLedger(new PostgresSurferExecutionStore(other), f.policy),
        interpreter = new SurferProviderInterpreter(f.source, ledger, f.gateway, f.pins.profile),
        runner = new SurferSemanticBatchRunner(
          new PostgresSurferSemanticRunStore(other),
          f.source,
          ledger,
          interpreter,
          f.suite,
          f.approval,
          f.pins,
        );
      expect(await runner.run('allow', f.spec)).toEqual(a);
      expect(f.control.sends).toBe(24);
    } finally {
      await other.end();
    }
  });
  it('enforces one approval reference across two independent SQL connections', async () => {
    const other = new Pool({ connectionString: target, max: 1 }),
      ref = 'approval-' + randomUUID();
    try {
      const stores = [
          new PostgresSurferSemanticRunStore(pool),
          new PostgresSurferSemanticRunStore(other),
        ],
        r = await Promise.allSettled(
          stores.map((s) =>
            s.transaction(randomUUID(), (row) => {
              row.approvalRef = ref;
              row.sequence++;
            }),
          ),
        );
      expect(r.filter((v) => v.status === 'fulfilled')).toHaveLength(1);
      expect(r.filter((v) => v.status === 'rejected')).toHaveLength(1);
    } finally {
      await other.end();
    }
  });
  it('detects checksum drift without silently replacing the journal', async () => {
    const journal = new PostgresSurferSemanticRunStore(pool),
      id = randomUUID();
    await journal.transaction(id, (s) => s);
    const old = (
      await pool.query('SELECT digest FROM surfer_execution.semantic_runs WHERE run_id=$1', [id])
    ).rows[0].digest;
    await pool.query('UPDATE surfer_execution.semantic_runs SET digest=$2 WHERE run_id=$1', [
      id,
      surferDigest('corrupt'),
    ]);
    await expect(journal.transaction(id, (s) => s)).rejects.toThrow('checksum');
    await pool.query('UPDATE surfer_execution.semantic_runs SET digest=$2 WHERE run_id=$1', [
      id,
      old,
    ]);
    expect((await journal.transaction(id, (s) => s)).sequence).toBe(0);
  });
  it('does not resend after losing the COMMIT acknowledgement of a completed batch', async () => {
    let lost = false;
    const wrapped = {
      connect: async () => {
        const c = await pool.connect();
        let final = false;
        return new Proxy(c, {
          get(t, k) {
            const m = Reflect.get(t, k, t);
            if (k === 'query')
              return async (...args: unknown[]) => {
                const r: unknown = await Reflect.apply(m, t, args);
                if (
                  typeof args[0] === 'string' &&
                  args[0].startsWith('UPDATE surfer_execution.semantic_runs') &&
                  JSON.stringify(args[1]).includes('COMPLETED')
                )
                  final = true;
                if (args[0] === 'COMMIT' && final && !lost) {
                  lost = true;
                  throw new Error('lost final COMMIT acknowledgement');
                }
                return r;
              };
            return typeof m === 'function' ? m.bind(t) : m;
          },
        });
      },
    };
    const f = await semanticRunFixture(
      new PostgresSurferSemanticRunStore(wrapped),
      new PostgresSurferExecutionStore(pool),
    );
    await expect(f.runner().run('allow', f.spec)).rejects.toMatchObject({
      code: 'OUTCOME_UNKNOWN',
    });
    expect((await f.runner().run('allow', f.spec)).status).toBe('COMPLETED');
    expect(f.control.sends).toBe(24);
  });
  it('binds all 24 authored inputs to real authorized Source/Evidence and withholds cached evaluation after revocation', async () => {
    const journal = new PostgresSurferSemanticRunStore(pool),
      f = await semanticRunFixture(journal, new PostgresSurferExecutionStore(pool)),
      actual = await createSurferSourceFixture(pool, principalId),
      sessions = new PostgresSurferSourceSession(pool),
      source = new ShotgunSurferCognitiveSource(new ShotgunSurferSourceBridgeV2(sessions)),
      selections = [];
    for (const r of f.suite.manifest.records) {
      const text = f.suite.input(r.id).text,
        stored = await actual.source(text),
        material = await sessions.withSnapshotV2(
          actual.request,
          async (s) => (await s.readMaterialV2(stored.sourceId)).material,
        ),
        e = material.evidence.find((e) => e.pointer === '')!;
      selections.push({
        sourceId: stored.sourceId,
        evidenceId: e.evidenceId,
        start: 0,
        end: unicodeLength(e.quote.exact),
        targetUnit: null,
      });
    }
    const policy = { ...f.policy, allowedSpaceIds: [actual.projectId] },
      ledger = new SurferExecutionLedger(new PostgresSurferExecutionStore(pool), policy),
      protocol = { ...f.protocol, budgetPolicyDigest: surferDigest(ledger.policy) },
      spec = await bindSurferSemanticSources(source, actual.request, protocol, f.suite, selections),
      interpreter = new SurferProviderInterpreter(source, ledger, f.gateway, f.pins.profile),
      runner = new SurferSemanticBatchRunner(
        journal,
        source,
        ledger,
        interpreter,
        f.suite,
        f.approval,
        f.pins,
      ),
      out = await runner.run(actual.request, spec);
    expect(out.status).toBe('COMPLETED');
    expect(out.evidenceKind).toBe('ISOLATED_CONTRACT_NOT_MODEL_EVALUATION');
    expect(f.control.sends).toBe(24);
    await pool.query(
      'DELETE FROM auth.project_memberships WHERE project_id=$1 AND principal_id=$2',
      [actual.projectId, principalId],
    );
    expect((await runner.run(actual.request, spec)).status).toBe('SOURCE_UNAVAILABLE');
    expect(f.control.sends).toBe(24);
  }, 60000);
  it('rehearses additive journal rollback and restores exact rows without touching budget/account authority', async () => {
    const rows = (await pool.query('SELECT * FROM surfer_execution.semantic_runs ORDER BY run_id'))
        .rows,
      budgets = (await pool.query('SELECT * FROM surfer_execution.budget_state ORDER BY budget_id'))
        .rows,
      roots = (await pool.query('SELECT count(*)::int AS n FROM provider_account.roots')).rows;
    await pool.query(
      await readFile(
        new URL('../../adapters/surfer-semantic-run-postgres/rollback.sql', import.meta.url),
        'utf8',
      ),
    );
    expect(
      (await pool.query('SELECT * FROM surfer_execution.budget_state ORDER BY budget_id')).rows,
    ).toEqual(budgets);
    expect(
      (await pool.query('SELECT count(*)::int AS n FROM provider_account.roots')).rows,
    ).toEqual(roots);
    const up = await readFile(
      new URL('../../db/migrations/145_surfer_semantic_run.sql', import.meta.url),
      'utf8',
    );
    await pool.query(up);
    await pool.query(up);
    for (const r of rows)
      await pool.query(
        'INSERT INTO surfer_execution.semantic_runs(run_id,revision,approval_key,payload,digest) VALUES($1,$2,$3,$4::jsonb,$5)',
        [r.run_id, r.revision, r.approval_key, JSON.stringify(r.payload), r.digest],
      );
    expect(
      (await pool.query('SELECT * FROM surfer_execution.semantic_runs ORDER BY run_id')).rows,
    ).toEqual(rows);
  });
});
