import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PostgresAuthRepository } from '../../adapters/postgres-auth/src/index.js';
import { PostgresSurferSourceSession } from '../../adapters/surfer-shotgun-source-postgres/src/index.js';
import {
  ShotgunSurferSourceBridgeV2,
  ShotgunSurferCognitiveSource,
} from '../../adapters/surfer-shotgun-bridge/src/index.js';
import { PostgresSurferExecutionStore } from '../../adapters/surfer-execution-postgres/src/index.js';
import {
  SurferExecutionLedger,
  SurferProviderInterpreter,
} from '../../modules/surfer-execution/src/index.js';
import { SURFER_SEMANTIC_FIELDS } from '../../packages/contracts/src/surfer-cognition.js';
import { unicodeLength } from '../../packages/contracts/src/document-evidence.js';
import {
  migrateSurferSourceDatabase,
  createSurferSourceFixture,
} from '../helpers/surfer-source-database.js';
import { providerFixture, surferProviderContracts } from '../helpers/surfer-provider-contracts.js';

const target = process.env.SURFER_ISOLATED_DATABASE_URL;
describe.skipIf(!target)('Surfer provider isolated PostgreSQL and real Source', () => {
  let pool: Pool, principalId: string;
  beforeAll(async () => {
    const url = new URL(target!);
    if (
      url.hostname !== '127.0.0.1' ||
      url.username !== 'surfer_test' ||
      url.pathname !== '/shotgun_test_surfer'
    )
      throw new Error('Disposable Surfer DB only.');
    await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
    pool = new Pool({
      connectionString: target,
      max: 5,
      connectionTimeoutMillis: 5000,
      statement_timeout: 10000,
    });
    const migrations = await migrateSurferSourceDatabase(pool);
    await mkdir('.data/surfer-provider-postgres', { recursive: true });
    await writeFile(
      '.data/surfer-provider-postgres/schema.json',
      JSON.stringify({
        migrations,
        version: (await pool.query('SELECT version() AS version')).rows[0].version,
      }),
    );
    principalId = (
      await new PostgresAuthRepository(pool).bootstrapLocalOwnerPrincipal({
        accountId: 'surfer-provider-' + randomUUID(),
      })
    ).principalId;
  }, 60000);
  afterAll(async () => {
    if (pool) await pool.end();
  });
  surferProviderContracts(
    'Same provider replacement contract on real PostgreSQL',
    () => new PostgresSurferExecutionStore(pool),
  );
  async function setup() {
    const actual = await createSurferSourceFixture(pool, principalId),
      text = '標本 Z3의 질량은 3000 g이다.',
      stored = await actual.source(text);
    const sessions = new PostgresSurferSourceSession(pool),
      source = new ShotgunSurferCognitiveSource(new ShotgunSurferSourceBridgeV2(sessions));
    const material = await sessions.withSnapshotV2(
        actual.request,
        async (s) => (await s.readMaterialV2(stored.sourceId)).material,
      ),
      e = material.evidence.find((e) => e.pointer === '')!;
    const selection = {
      sourceId: stored.sourceId,
      evidenceId: e.evidenceId,
      start: 0,
      end: unicodeLength(e.quote.exact),
      targetUnit: null,
    };
    const view = await source.observe(actual.request, {
      schemaVersion: '1.0.0',
      selections: [selection],
    });
    const f = providerFixture(new PostgresSurferExecutionStore(pool)),
      policy = { ...f.policy, allowedSpaceIds: [actual.projectId] },
      ledger = new SurferExecutionLedger(new PostgresSurferExecutionStore(pool), policy),
      refs = view.anchors.map((a) => ({
        anchorId: a.anchorId,
        revision: a.revision,
        digest: a.digest,
      }));
    f.response.rawText = JSON.stringify({
      fields: SURFER_SEMANTIC_FIELDS.map((name) => ({
        name,
        state: 'MISSING',
        reason: 'ISOLATED_CONTRACT_ONLY',
        anchorRefs: refs,
      })),
    });
    const task = { ...f.task, basis: view.basis, selections: [selection] },
      interpreter = new SurferProviderInterpreter(source, ledger, f.gateway, f.profile);
    return { ...f, actual, stored, source, view, policy, ledger, task, interpreter };
  }
  it('replays through new DB connections and then denies a revoked principal without exposing the frame', async () => {
    const f = await setup(),
      first = await f.interpreter.interpret(f.actual.request, f.task);
    expect(first.status).toBe('CANDIDATE_NOT_SEMANTICALLY_VALIDATED');
    const other = new Pool({ connectionString: target, max: 2 });
    try {
      const source = new ShotgunSurferCognitiveSource(
          new ShotgunSurferSourceBridgeV2(new PostgresSurferSourceSession(other)),
        ),
        owner = new SurferProviderInterpreter(
          source,
          new SurferExecutionLedger(new PostgresSurferExecutionStore(other), f.policy),
          f.gateway,
          f.profile,
        );
      const second = await owner.interpret(f.actual.request, f.task);
      expect(second.frame).toEqual(first.frame);
      expect(f.control.sends).toBe(1);
      await pool.query(
        'DELETE FROM auth.project_memberships WHERE project_id=$1 AND principal_id=$2',
        [f.actual.projectId, principalId],
      );
      const denied = await owner.interpret(f.actual.request, f.task);
      expect(denied.status).toBe('SOURCE_UNAVAILABLE');
      expect(denied.frame).toBeNull();
      expect(f.control.sends).toBe(1);
    } finally {
      await other.end();
    }
  });
  it('withholds a candidate after an actual Source head changes during provider work', async () => {
    const f = await setup(),
      base = f.gateway.prepare;
    f.gateway.prepare = async (...args) => {
      const prepared = await base(...args),
        generate = prepared.generate;
      prepared.generate = async (signal) => {
        await f.actual.source('수정된 질량은 4000 g이다.', { sourceId: f.stored.sourceId });
        return generate(signal);
      };
      return prepared;
    };
    const out = await f.interpreter.interpret(f.actual.request, f.task);
    expect(out.status).toBe('SOURCE_UNAVAILABLE');
    expect(out.frame).toBeNull();
    expect(f.control.sends).toBe(1);
    expect((await f.ledger.snapshot()).accounted.calls).toBe(1);
  });
  it('does not hold Source or execution DB transactions while invoking provider work', async () => {
    const f = await setup(),
      base = f.gateway.prepare;
    f.gateway.prepare = async (...args) => {
      const prepared = await base(...args),
        generate = prepared.generate;
      prepared.generate = async (signal) => {
        const q = await pool.query(
          "SELECT count(*)::integer AS count FROM pg_stat_activity WHERE datname=current_database() AND state='idle in transaction'",
        );
        expect(q.rows[0].count).toBe(0);
        return generate(signal);
      };
      return prepared;
    };
    expect((await f.interpreter.interpret(f.actual.request, f.task)).status).toBe(
      'CANDIDATE_NOT_SEMANTICALLY_VALIDATED',
    );
  });
});
