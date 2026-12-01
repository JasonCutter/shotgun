import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdir, writeFile } from 'node:fs/promises';
import { PostgresAuthRepository } from '../../adapters/postgres-auth/src/index.js';
import { PostgresSurferSourceSession } from '../../adapters/surfer-shotgun-source-postgres/src/index.js';
import {
  ShotgunSurferSourceBridgeV2,
  ShotgunSurferCognitiveSource,
} from '../../adapters/surfer-shotgun-bridge/src/index.js';
import { SurferExecutionLedger } from '../../modules/surfer-execution/src/index.js';
import { SurferProviderExecutor } from '../../modules/surfer-execution/src/provider-executor.js';
import { InMemorySurferExecutionStore } from '../../adapters/surfer-execution-in-memory/src/index.js';
import { groundSurferDirective } from '../../modules/surfer-core/src/directive.js';
import { unicodeLength } from '../../packages/contracts/src/document-evidence.js';
import {
  createSurferSourceFixture,
  migrateSurferSourceDatabase,
} from '../helpers/surfer-source-database.js';
import {
  directiveFixture as clauseFixture,
  directiveData as clauseData,
} from '../helpers/surfer-directive-fixture.js';
import { providerFixture } from '../helpers/surfer-provider-contracts.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL;
describe.skipIf(!target)('Directive packet on actual disposable Source PostgreSQL', () => {
  let pool: Pool, principalId: string;
  beforeAll(async () => {
    const u = new URL(target!);
    if (u.hostname !== '127.0.0.1' || u.username !== 'surfer_test' || u.pathname !== '/shotgun_test_surfer')
      throw new Error('Disposable DB only.');
    await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
    pool = new Pool({ connectionString: target, max: 3, statement_timeout: 10000 });
    const migrations = await migrateSurferSourceDatabase(pool);
    principalId = (
      await new PostgresAuthRepository(pool).bootstrapLocalOwnerPrincipal({
        accountId: 'directive-' + randomUUID(),
      })
    ).principalId;
    await mkdir('.data/surfer-directive-postgres', { recursive: true });
    await writeFile(
      '.data/surfer-directive-postgres/schema.json',
      JSON.stringify({ migrations, actualModelCalls: 0 }),
    );
  }, 60000);
  afterAll(async () => {
    await pool?.end();
  });
  async function setup(unicode = false) {
    const item = { ...clauseData.cases[0]! };
    if (unicode) item.text = '😀 ' + item.text;
    const f = clauseFixture(item),
      actual = await createSurferSourceFixture(pool, principalId),
      stored = await actual.source(item.text),
      sessions = new PostgresSurferSourceSession(pool),
      source = new ShotgunSurferCognitiveSource(new ShotgunSurferSourceBridgeV2(sessions));
    const material = await sessions.withSnapshotV2(
        actual.request,
        async (s) => (await s.readMaterialV2(stored.sourceId)).material,
      ),
      root = material.evidence.find((e) => e.pointer === '')!,
      selection = {
        sourceId: stored.sourceId,
        evidenceId: root.evidenceId,
        start: 0,
        end: unicodeLength(root.quote.exact),
        targetUnit: null,
      };
    const view = await source.observe(actual.request, {
      schemaVersion: '1.0.0',
      selections: [selection],
    });
    const p = providerFixture(new InMemorySurferExecutionStore());
    p.profile.promptRevision = f.codec.revision;
    p.policy.allowedSpaceIds = [actual.projectId];
    p.response.rawText = JSON.stringify(f.wire);
    const ledger = new SurferExecutionLedger(p.store, p.policy),
      task = { ...p.task, basis: view.basis, selections: [selection] };
    const executor = () =>
      new SurferProviderExecutor(source, ledger, p.gateway, p.profile, f.codec);
    return { f, p, actual, stored, source, view, selection, task, ledger, executor };
  }
  it('binds real Evidence/Unicode clauses and replays through the provider codec Port', async () => {
    const f = await setup(true),
      a = await f.executor().interpret(f.actual.request, f.task),
      b = await f.executor().interpret(f.actual.request, f.task);
    expect(a.status).toBe('CANDIDATE_NOT_SEMANTICALLY_VALIDATED');
    expect(b.replayed).toBe(true);
    expect(f.p.control.sends).toBe(1);
    expect(a.frame!.clauses.bindings[0]!.mention.start).toBe(
      Array.from(
        '😀 ' +
          clauseData.cases[0]!.text.slice(
            0,
            clauseData.cases[0]!.text.indexOf(clauseData.cases[0]!.action!),
          ),
      ).length,
    );
    expect(groundSurferDirective(a.frame, f.view)).toEqual(a.frame);
  });
  it('rejects membership revocation before prepare', async () => {
    const f = await setup();
    await pool.query(
      'DELETE FROM auth.project_memberships WHERE project_id=$1 AND principal_id=$2',
      [f.actual.projectId, principalId],
    );
    expect((await f.executor().interpret(f.actual.request, f.task)).status).toBe(
      'SOURCE_UNAVAILABLE',
    );
    expect(f.p.control.sends).toBe(0);
  });
  it('rejects a changed Source head before prepare', async () => {
    const f = await setup();
    await f.actual.source('수정한 규정.', { sourceId: f.stored.sourceId });
    expect((await f.executor().interpret(f.actual.request, f.task)).status).toBe(
      'SOURCE_UNAVAILABLE',
    );
    expect(f.p.control.sends).toBe(0);
  });
  it('retains observed usage but withholds clauses when membership is revoked after dispatch', async () => {
    const f = await setup(),
      gateway = {
        ...f.p.gateway,
        prepare: async (...args: Parameters<typeof f.p.gateway.prepare>) => {
          const prepared = await f.p.gateway.prepare(...args);
          return {
            ...prepared,
            generate: async (signal: AbortSignal) => {
              const out = await prepared.generate(signal);
              await pool.query(
                'DELETE FROM auth.project_memberships WHERE project_id=$1 AND principal_id=$2',
                [f.actual.projectId, principalId],
              );
              return out;
            },
          };
        },
      };
    const r = await new SurferProviderExecutor(
      f.source,
      f.ledger,
      gateway,
      f.p.profile,
      f.f.codec,
    ).interpret(f.actual.request, f.task);
    expect(r.frame).toBeNull();
    expect(r.status).toBe('SOURCE_UNAVAILABLE');
    expect((await f.ledger.read(r.reservationId!, f.actual.projectId)).usage?.calls).toBe(1);
    expect(f.p.control.sends).toBe(1);
  });
  it('rejects another project context and fabricated clause positions', async () => {
    const f = await setup(),
      other = await createSurferSourceFixture(pool, principalId);
    expect((await f.executor().interpret(other.request, f.task)).status).toBe('SOURCE_UNAVAILABLE');
    expect(f.p.control.sends).toBe(0);
    const out = f.f.codec.decode(f.f.response(), f.view, 'fixture', f.p.profile)!;
    out.clauses.bindings[0]!.mention.end++;
    expect(() => groundSurferDirective(out, f.view)).toThrow();
  });
});
