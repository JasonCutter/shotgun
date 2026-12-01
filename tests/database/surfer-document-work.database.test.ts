import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { PostgresAuthRepository } from '../../adapters/postgres-auth/src/index.js';
import { PostgresSurferSourceSession } from '../../adapters/surfer-shotgun-source-postgres/src/index.js';
import { PostgresSurferStorageCutover } from '../../adapters/surfer-storage-postgres/src/index.js';
import { PostgresSurferExecutionStore } from '../../adapters/surfer-execution-postgres/src/index.js';
import { SurferExecutionLedger } from '../../modules/surfer-execution/src/index.js';
import { createSurferApplicationRuntime } from '../../assemblies/shotgun-app/src/surfer-runtime.js';
import { createApplication } from '../../assemblies/shotgun-app/src/server.js';
import { createSurferMemoryClient } from '../../packages/shotgun-api-client/src/surfer-memory-client.js';
import { projectSurferHistory } from '../../packages/contracts/src/surfer-history.js';
import type { SurferKnowledgeState } from '../../packages/contracts/src/surfer-knowledge.js';
import type { SurferBindingStateV2 } from '../../packages/contracts/src/surfer-source-binding-v2.js';
import type { SurferProviderGatewayPort } from '../../packages/contracts/src/surfer-provider.js';
import { providerFixture } from '../helpers/surfer-provider-contracts.js';
import { memoryFixture, memoryData } from '../helpers/surfer-memory-fixture.js';
import {
  createSurferSourceFixture,
  migrateSurferSourceDatabase,
} from '../helpers/surfer-source-database.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL;
let pool: Pool, principalId: string;
const root = '.data/surfer-document-work-postgres';
describe.skipIf(!target)('Durable new-Source interpretation work', () => {
  beforeAll(async () => {
    const u = new URL(target!);
    if (u.hostname !== '127.0.0.1' || u.username !== 'surfer_test' || u.pathname !== '/shotgun_test_surfer')
      throw Error('Disposable DB only');
    await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
    pool = new Pool({ connectionString: target, max: 7, statement_timeout: 15000 });
    await migrateSurferSourceDatabase(pool);
    principalId = (
      await new PostgresAuthRepository(pool).bootstrapLocalOwnerPrincipal({
        accountId: 'document-work-' + randomUUID(),
      })
    ).principalId;
    await mkdir(root, { recursive: true });
  }, 60000);
  afterAll(async () => {
    await pool?.end();
  });
  async function setup(rows = true) {
    const f = memoryFixture(),
      actual = await createSurferSourceFixture(pool, principalId),
      stored = await actual.source(f.item.text),
      store = new PostgresSurferExecutionStore(pool),
      p = providerFixture(store);
    p.profile.promptRevision = 'surfer-directive-role-catalog-v3';
    p.response.rawText = f.response.rawText;
    p.policy.allowedSpaceIds = [actual.projectId];
    if (rows)
      await new PostgresSurferSourceSession(pool).withRowsSnapshot(actual.request, 'WRITE', (s) =>
        s.core.initialize(),
      );
    const runId = randomUUID(),
      ledger = new SurferExecutionLedger(store, p.policy),
      options = { runId, profile: p.profile, ledger, gateway: p.gateway },
      runtime = createSurferApplicationRuntime(pool),
      worker = runtime.createDocumentWorker(options),
      request = {
        schemaVersion: '1.0.0',
        requestId: randomUUID(),
        sourceId: stored.sourceId,
        expectedActiveSnapshotId: null,
      };
    return { f, actual, stored, store, p, runId, ledger, options, runtime, worker, request };
  }
  function manager(spaceId: string) {
    return new PostgresSurferStorageCutover(pool, {
      spaceId,
      authorize: async (c, s) => {
        if (
          !(
            await c.query(
              'SELECT 1 FROM auth.project_memberships WHERE project_id=$1 AND principal_id=$2 AND is_owner',
              [s, principalId],
            )
          ).rowCount
        )
          throw Error('admin denied');
      },
    });
  }
  async function migrate(spaceId: string) {
    const k = (
        await pool.query<{ payload: SurferKnowledgeState }>(
          'SELECT payload FROM surfer_knowledge.space_state WHERE space_id=$1',
          [spaceId],
        )
      ).rows[0]!.payload,
      b = (
        await pool.query<{ payload: SurferBindingStateV2 }>(
          'SELECT payload FROM surfer_knowledge.source_binding_v2 WHERE space_id=$1',
          [spaceId],
        )
      ).rows[0]!.payload,
      m = manager(spaceId);
    let g = await m.begin(projectSurferHistory(k, b).manifest.pins);
    while (g.cursor < g.total) g = await m.copyBatch(g.generationId, g.cursor, 16);
    g = await m.seal(g.generationId);
    return m.activate(g.generationId, g.routeRevision);
  }
  it('prepares an immutable row task,stores memory,and serves it through the real CSRF question client', async () => {
    const f = await setup(),
      a = await f.worker.prepare(f.actual.request, f.request);
    expect((await f.runtime.catalog(f.actual.request)).items).toEqual([]);
    expect((await f.worker.prepare(f.actual.request, f.request)).prepared).toEqual(a.prepared);
    const done = await f.worker.run(f.actual.request, a.prepared);
    expect(done).toMatchObject({ status: 'COMPLETED', receipt: { memoryCount: 1 } });
    expect(f.p.control.sends).toBe(1);
    const app = await createApplication({
        authRepository: new PostgresAuthRepository(pool),
        surferRuntime: f.runtime,
      }),
      fetcher: typeof fetch = async (url, init) => {
        const r = await app.server.inject({
          method: (init?.method ?? 'GET') as 'GET' | 'POST',
          url: String(url),
          headers: {
            ...Object.fromEntries(new Headers(init?.headers)),
            cookie: 'shotgun_session=' + f.actual.session.sessionToken,
          },
          payload: init?.body as string | undefined,
        });
        return new Response(r.body, {
          status: r.statusCode,
          headers: r.headers as Record<string, string>,
        });
      };
    try {
      const client = createSurferMemoryClient(fetcher),
        c = await client.catalog(),
        answer = await client.ask({
          schemaVersion: '1.0.0',
          snapshot: c.snapshot!,
          memory: c.items[0]!.memory,
          kind: 'RECALL',
          observations: [],
          atDate: null,
        });
      expect(answer.answers[0]!.outcome).toBe('RECALLED_INTERPRETATION');
      expect(answer.execution).toBe('ADVISORY_NOT_ACTION');
      expect(JSON.stringify(done)).not.toMatch(/sessionToken|coreBasis|rawText|packet/);
      await writeFile(
        root + '/path.json',
        JSON.stringify({
          newSourcePrepared: true,
          atomicMemoryAndReceipt: true,
          realClientHttp: true,
          modelCalls: 0,
          contractGatewaySends: 1,
          semanticPerformance: false,
        }),
      );
    } finally {
      await app.server.close();
    }
  });
  it('resumes a legacy preparation after lossless row cutover and preserves completed replay under suspension', async () => {
    const f = await setup(false),
      a = await f.worker.prepare(f.actual.request, f.request),
      pending = await f.worker.prepare(f.actual.request, { ...f.request, requestId: randomUUID() }),
      g = await migrate(f.actual.projectId);
    const w = createSurferApplicationRuntime(pool).createDocumentWorker(f.options);
    expect((await w.run(f.actual.request, a.prepared)).status).toBe('COMPLETED');
    await manager(f.actual.projectId).suspend(g.generationId, g.routeRevision);
    expect(await w.run(f.actual.request, a.prepared)).toMatchObject({
      status: 'COMPLETED',
      replayed: true,
    });
    await expect(w.run(f.actual.request, pending.prepared)).rejects.toMatchObject({
      code: 'REVISION_CONFLICT',
    });
    expect(f.p.control.sends).toBe(1);
  });
  it('accumulates two documents and never reactivates an older completed snapshot on replay', async () => {
    const f = await setup(),
      a = await f.worker.prepare(f.actual.request, f.request),
      first = await f.worker.run(f.actual.request, a.prepared);
    expect(first.receipt).not.toBeNull();
    const next = memoryFixture(memoryData.cases[1]!),
      source = await f.actual.source(next.item.text);
    f.p.response.rawText = next.response.rawText;
    const b = await f.worker.prepare(f.actual.request, {
        ...f.request,
        requestId: randomUUID(),
        sourceId: source.sourceId,
        expectedActiveSnapshotId: first.receipt!.snapshotId,
      }),
      second = await f.worker.run(f.actual.request, b.prepared);
    expect(second.receipt!.memoryCount).toBe(2);
    const before = await f.runtime.catalog(f.actual.request);
    expect((await f.worker.run(f.actual.request, a.prepared)).receipt).toEqual(first.receipt);
    expect(await f.runtime.catalog(f.actual.request)).toEqual(before);
    expect(f.p.control.sends).toBe(2);
  });
  it('rolls memory/publication back on final receipt failure and resumes the persisted provider checkpoint after restart', async () => {
    const f = await setup(),
      a = await f.worker.prepare(f.actual.request, f.request);
    await pool.query(
      "CREATE FUNCTION surfer_rows.document_work_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected receipt failure'; END $$",
    );
    await pool.query(
      "CREATE TRIGGER document_work_fail BEFORE INSERT ON surfer_rows.record FOR EACH ROW WHEN (NEW.kind='ARTIFACT' AND NEW.record_id LIKE 'doc-done:%') EXECUTE FUNCTION surfer_rows.document_work_fail()",
    );
    try {
      await expect(f.worker.run(f.actual.request, a.prepared)).rejects.toThrow('injected receipt');
      expect((await f.runtime.catalog(f.actual.request)).items).toEqual([]);
      expect(
        (
          await pool.query(
            "SELECT count(*)::int AS n FROM surfer_rows.record WHERE space_id=$1 AND kind='ARTIFACT'",
            [f.actual.projectId],
          )
        ).rows[0].n,
      ).toBe(1);
    } finally {
      await pool.query('DROP TRIGGER document_work_fail ON surfer_rows.record');
      await pool.query('DROP FUNCTION surfer_rows.document_work_fail()');
    }
    const ledger = new SurferExecutionLedger(new PostgresSurferExecutionStore(pool), f.p.policy),
      restart = createSurferApplicationRuntime(pool).createDocumentWorker({ ...f.options, ledger });
    expect((await restart.run(f.actual.request, a.prepared)).status).toBe('COMPLETED');
    expect(f.p.control.sends).toBe(1);
    await writeFile(
      root + '/recovery.json',
      JSON.stringify({
        receiptFailureRolledBackMemory: true,
        providerCheckpointRestartReused: true,
        contractGatewaySends: 1,
        modelCalls: 0,
      }),
    );
  });
  it('keeps an uncertain provider send UNKNOWN across repeated work execution without resending', async () => {
    const f = await setup(),
      a = await f.worker.prepare(f.actual.request, f.request);
    f.p.control.generateError = true;
    expect(await f.worker.run(f.actual.request, a.prepared)).toMatchObject({
      status: 'INCOMPLETE',
      executionStatus: 'OUTCOME_UNKNOWN',
    });
    expect(await f.worker.run(f.actual.request, a.prepared)).toMatchObject({
      status: 'INCOMPLETE',
      executionStatus: 'OUTCOME_UNKNOWN',
    });
    expect(f.p.control.sends).toBe(1);
    expect((await f.runtime.catalog(f.actual.request)).items).toEqual([]);
  });
  it('rejects changed Source or revoked access before dispatching a stored preparation', async () => {
    for (const change of ['SOURCE', 'ACCESS', 'WRITE']) {
      const f = await setup(),
        a = await f.worker.prepare(f.actual.request, f.request);
      if (change === 'SOURCE')
        await f.actual.source('revised document', { sourceId: f.stored.sourceId });
      else if (change === 'WRITE')
        await pool.query('UPDATE auth.project_memberships SET is_owner=false WHERE project_id=$1', [
          f.actual.projectId,
        ]);
      else
        await pool.query('DELETE FROM auth.project_memberships WHERE project_id=$1', [
          f.actual.projectId,
        ]);
      await expect(f.worker.run(f.actual.request, a.prepared)).rejects.toBeTruthy();
      expect(f.p.control.sends).toBe(0);
    }
  });
  it('rejects obsolete active collections before dispatch and detects Source changes during provider execution', async () => {
    const f = await setup(),
      a = await f.worker.prepare(f.actual.request, f.request),
      b = await f.worker.prepare(f.actual.request, { ...f.request, requestId: randomUUID() });
    await f.worker.run(f.actual.request, a.prepared);
    await expect(f.worker.run(f.actual.request, b.prepared)).rejects.toMatchObject({
      code: 'STALE_VERSION',
    });
    expect(f.p.control.sends).toBe(1);
    const changed = await setup(),
      prepared = await changed.worker.prepare(changed.actual.request, changed.request),
      gateway: SurferProviderGatewayPort = {
        ...changed.p.gateway,
        prepare: async (binding, request) => {
          const p = await changed.p.gateway.prepare(binding, request);
          return {
            ...p,
            generate: async (signal) => {
              const result = await p.generate(signal);
              await changed.actual.source('changed while generating', {
                sourceId: changed.stored.sourceId,
              });
              return result;
            },
          };
        },
      };
    expect(
      (
        await changed.runtime
          .createDocumentWorker({ ...changed.options, gateway })
          .run(changed.actual.request, prepared.prepared)
      ).status,
    ).toBe('INCOMPLETE');
    expect(changed.p.control.sends).toBe(1);
  });
  it('pins server profile/run identity and refuses request/ref/actor substitution', async () => {
    const f = await setup(),
      a = await f.worker.prepare(f.actual.request, f.request);
    await expect(
      f.runtime
        .createDocumentWorker({ ...f.options, runId: randomUUID() })
        .run(f.actual.request, a.prepared),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(
      f.runtime
        .createDocumentWorker({
          ...f.options,
          profile: { ...f.p.profile, revision: 'different-profile' },
        })
        .run(f.actual.request, a.prepared),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(
      f.worker.prepare(f.actual.request, { ...f.request, expectedActiveSnapshotId: 'other' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(
      f.worker.run(f.actual.request, { ...a.prepared, digest: 'sha256:' + '0'.repeat(64) }),
    ).rejects.toBeTruthy();
    const other = await createSurferSourceFixture(pool, principalId);
    await expect(f.worker.run(other.request, a.prepared)).rejects.toBeTruthy();
    expect(f.p.control.sends).toBe(0);
  });
  it('rejects caller spans/profile/task fields and overlong or unavailable full roots without truncation', async () => {
    const f = await setup();
    await expect(
      f.worker.prepare(f.actual.request, { ...f.request, profile: f.p.profile }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    for (const options of [
      { text: 'x'.repeat(2049), noEvidence: false },
      { text: 'missing evidence', noEvidence: true },
    ]) {
      const source = await f.actual.source(options.text, { noEvidence: options.noEvidence });
      await expect(
        f.worker.prepare(f.actual.request, {
          ...f.request,
          requestId: randomUUID(),
          sourceId: source.sourceId,
        }),
      ).rejects.toBeTruthy();
    }
    expect(f.p.control.sends).toBe(0);
  });
  it('keeps one provider send and one durable completion for concurrent identical work', async () => {
    const f = await setup(),
      a = await f.worker.prepare(f.actual.request, f.request);
    const results = await Promise.allSettled([
      f.worker.run(f.actual.request, a.prepared),
      f.worker.run(f.actual.request, a.prepared),
    ]);
    expect(results.some((r) => r.status === 'fulfilled' && r.value.status === 'COMPLETED')).toBe(
      true,
    );
    expect(f.p.control.sends).toBe(1);
    expect(await f.worker.run(f.actual.request, a.prepared)).toMatchObject({
      status: 'COMPLETED',
      replayed: true,
    });
  });
  it('runs provider prepare/generate outside all Source transactions using the runtime role', async () => {
    const f = await setup(),
      active = new Set();
    const tracked = new Proxy(pool, {
      get(t, k) {
        if (k === 'connect')
          return async () => {
            const c = await t.connect();
            return new Proxy(c, {
              get(x, p) {
                if (p === 'query')
                  return async (sql: unknown, ...args: unknown[]) => {
                    const text =
                      typeof sql === 'string' ? sql : String((sql as { text: string }).text);
                    const result = await (x.query as (...a: unknown[]) => Promise<unknown>)(
                      sql,
                      ...args,
                    );
                    if (text.startsWith('BEGIN')) {
                      active.add(x);
                      await x.query('SET LOCAL ROLE shotgun_runtime');
                    }
                    if (['COMMIT', 'ROLLBACK'].includes(text)) active.delete(x);
                    return result;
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
    f.p.control.onPrepare = () => expect(active.size).toBe(0);
    f.p.control.onGenerate = () => expect(active.size).toBe(0);
    const worker = createSurferApplicationRuntime(tracked).createDocumentWorker(f.options),
      a = await worker.prepare(f.actual.request, f.request);
    expect((await worker.run(f.actual.request, a.prepared)).status).toBe('COMPLETED');
    expect(active.size).toBe(0);
    let expired!: () => Promise<string | null>;
    await new PostgresSurferSourceSession(pool).withRowsSnapshot(
      f.actual.request,
      'READ',
      async (s) => {
        expired = s.core.currentSnapshotId;
        expect(await expired()).not.toBeNull();
      },
    );
    await expect(expired()).rejects.toBeTruthy();
  });
});
