import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import { PostgresAuthRepository } from '../../adapters/postgres-auth/src/index.js';
import { PostgresSurferStorageCutover } from '../../adapters/surfer-storage-postgres/src/index.js';
import { createSurferApplicationRuntime } from '../../assemblies/shotgun-app/src/surfer-runtime.js';
import { createApplication } from '../../assemblies/shotgun-app/src/server.js';
import { projectSurferHistory } from '../../packages/contracts/src/surfer-history.js';
import type { SurferKnowledgeState } from '../../packages/contracts/src/surfer-knowledge.js';
import type { SurferBindingStateV2 } from '../../packages/contracts/src/surfer-source-binding-v2.js';
import type {
  SurferGuidedRuleCatalog,
  SurferGuidedRuleQuestion,
} from '../../packages/contracts/src/surfer-guided-rule.js';
import { createSurferRuleClient } from '../../packages/shotgun-api-client/src/surfer-rule-client.js';
import {
  createSurferSourceFixture,
  migrateSurferSourceDatabase,
} from '../helpers/surfer-source-database.js';
import { ruleReviewFixture } from '../helpers/surfer-rule-review-fixture.js';
import { chainFixture } from '../helpers/surfer-chain-fixture.js';
import { buildBoundedWorker } from '../helpers/surfer-bounded-induction-fixture.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL;
let pool: Pool, principalId: string;
const root = '.data/surfer-rule-ui-postgres';
describe.skipIf(!target)('Surfer learned-rule browser boundary', () => {
  beforeAll(async () => {
    const u = new URL(target!);
    if (u.hostname !== '127.0.0.1' || u.username !== 'surfer_test' || u.pathname !== '/shotgun_test_surfer')
      throw Error('Disposable DB only');
    await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
    pool = new Pool({ connectionString: target, max: 5, statement_timeout: 15000 });
    await migrateSurferSourceDatabase(pool);
    principalId = (
      await new PostgresAuthRepository(pool).bootstrapLocalOwnerPrincipal({
        accountId: 'rule-ui-' + randomUUID(),
      })
    ).principalId;
    buildBoundedWorker();
    await mkdir(root, { recursive: true });
  }, 60000);
  afterAll(async () => {
    await pool?.end();
  });
  const setup = () => ruleReviewFixture(pool, principalId, root + '/' + randomUUID());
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
  async function start(spaceId: string) {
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
      ).rows[0]!.payload;
    return manager(spaceId).begin(projectSurferHistory(k, b).manifest.pins);
  }
  async function migrate(spaceId: string) {
    const m = manager(spaceId);
    let g = await start(spaceId);
    while (g.cursor < g.total) g = await m.copyBatch(g.generationId, g.cursor, 16);
    g = await m.seal(g.generationId);
    return m.activate(g.generationId, g.routeRevision);
  }
  function question(c: SurferGuidedRuleCatalog, full = true): SurferGuidedRuleQuestion {
    return {
      schemaVersion: '1.0.0',
      snapshot: c.snapshot!,
      memory: c.items[0]!.memory,
      kind: 'APPLY',
      values: full ? c.items[0]!.fields.map((f) => ({ name: f.name, valueIndex: 0 })) : [],
    };
  }
  it('returns no learned-rule records when no current rule exists', async () => {
    const f = await createSurferSourceFixture(pool, principalId),
      c = await createSurferApplicationRuntime(pool).ruleCatalog(f.request);
    expect(c.items).toEqual([]);
  });
  it('consumes a completed local proof through legacy,rows,restart and preserved suspension without reading holdouts', async () => {
    const f = await setup(),
      runtime = createSurferApplicationRuntime(pool),
      read = vi.spyOn(f.corpus.evaluation, 'read'),
      future = vi.spyOn(f.corpus.counterexamples, 'read');
    const c = await runtime.ruleCatalog(f.actual.request);
    expect(c).toMatchObject({
      status: 'READY',
      items: [{ state: 'ACTIVE', applySupported: true }],
    });
    expect(JSON.stringify(c)).not.toMatch(
      /"(candidate|expression|proof|cases|basis|witnesses|executionId|receipt|locked|future)"/,
    );
    const before = await runtime.guidedRuleAsk(f.actual.request, question(c)),
      g = await migrate(f.actual.projectId);
    expect(await createSurferApplicationRuntime(pool).ruleCatalog(f.actual.request)).toEqual(c);
    expect(await runtime.guidedRuleAsk(f.actual.request, question(c))).toEqual(before);
    await manager(f.actual.projectId).suspend(g.generationId, g.routeRevision);
    expect(await runtime.guidedRuleAsk(f.actual.request, question(c))).toEqual(before);
    expect(read).not.toHaveBeenCalled();
    expect(future).not.toHaveBeenCalled();
  });
  it('preserves missing UNKNOWN and builds typed values exclusively from current observed indexes', async () => {
    const f = await setup(),
      r = createSurferApplicationRuntime(pool),
      c = await r.ruleCatalog(f.actual.request);
    expect((await r.guidedRuleAsk(f.actual.request, question(c, false))).answers[0]!.outcome).toBe(
      'UNKNOWN',
    );
    const q = question(c),
      features = Object.fromEntries(
        c.items[0]!.fields.map((x) => [
          x.name,
          { value: x.values[0], ...(x.unit === null ? {} : { unit: x.unit }) },
        ]),
      );
    const expected = await f.memory.ask(f.actual.request, { ...f.question, features });
    expect((await r.guidedRuleAsk(f.actual.request, q)).answers[0]!.outcome).toBe(
      expected.answers[0]!.outcome,
    );
    expect(
      (await r.guidedRuleAsk(f.actual.request, { ...q, kind: 'RECALL', values: [] })).answers[0]!
        .outcome,
    ).toBe('RECALLED');
  });
  it('rejects forged indexes,duplicate fields,raw features and an altered memory digest', async () => {
    const f = await setup(),
      r = createSurferApplicationRuntime(pool),
      c = await r.ruleCatalog(f.actual.request),
      q = question(c);
    for (const values of [
      [{ name: q.values[0]!.name, valueIndex: 999 }],
      [q.values[0]!, q.values[0]!],
      [{ name: 'foreign', valueIndex: 0 }],
      [{ name: q.values[0]!.name, valueIndex: -1 }],
    ])
      await expect(r.guidedRuleAsk(f.actual.request, { ...q, values })).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
      });
    await expect(
      r.guidedRuleAsk(f.actual.request, { ...q, features: f.question.features }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(r.guidedRuleAsk(f.actual.request, { ...q, kind: 'RECALL' })).rejects.toMatchObject(
      { code: 'VALIDATION_ERROR' },
    );
    await expect(
      r.guidedRuleAsk(f.actual.request, {
        ...q,
        memory: { ...q.memory, digest: 'sha256:' + '0'.repeat(64) },
      }),
    ).rejects.toMatchObject({ code: 'STALE_VERSION' });
  });
  it('keeps runtime-role catalog/Ask in actual READ ONLY transactions with zero SQL mutations', async () => {
    const f = await setup();
    await migrate(f.actual.projectId);
    let writes = 0,
      readonly = 0;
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
                    if (/^\s*(INSERT|UPDATE|DELETE)/i.test(text)) writes++;
                    const result = await (x.query as (...a: unknown[]) => Promise<unknown>)(
                      sql,
                      ...args,
                    );
                    if (text.startsWith('BEGIN')) await x.query('SET LOCAL ROLE shotgun_runtime');
                    if (text === 'SET TRANSACTION READ ONLY') {
                      expect(
                        (await x.query('SHOW transaction_read_only')).rows[0].transaction_read_only,
                      ).toBe('on');
                      readonly++;
                    }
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
    const r = createSurferApplicationRuntime(tracked),
      c = await r.ruleCatalog(f.actual.request);
    await r.guidedRuleAsk(f.actual.request, question(c));
    expect(readonly).toBe(2);
    expect(writes).toBe(0);
  });
  it('retains counterexample quarantine and explicit withdrawal instead of applying a selected rule', async () => {
    for (const action of ['ASSESS', 'RETRACT']) {
      const f = await setup(),
        r = createSurferApplicationRuntime(pool),
        old = await r.ruleCatalog(f.actual.request),
        g = await f.ground(f.observation());
      await f.review.review(f.actual.request, { ...f.command(g), action });
      await expect(r.guidedRuleAsk(f.actual.request, question(old))).rejects.toMatchObject({
        code: 'STALE_VERSION',
      });
      await migrate(f.actual.projectId);
      const c = await r.ruleCatalog(f.actual.request);
      expect(c.items[0]).toMatchObject({
        state: action === 'ASSESS' ? 'QUARANTINED' : 'RETRACTED',
        applySupported: false,
      });
      const a = await r.guidedRuleAsk(f.actual.request, question(c));
      expect(a.answers[0]!.outcome).toBe('UNKNOWN');
    }
  });
  it('blocks COPY and changed Source without returning old rules or citations', async () => {
    const f = await setup(),
      r = createSurferApplicationRuntime(pool),
      c = await r.ruleCatalog(f.actual.request),
      g = await start(f.actual.projectId);
    await expect(r.ruleCatalog(f.actual.request)).rejects.toMatchObject({
      code: 'REVISION_CONFLICT',
    });
    await manager(f.actual.projectId).abort(g.generationId, g.routeRevision);
    await f.actual.source('changed learning evidence', { sourceId: f.stored.sourceId });
    expect((await r.ruleCatalog(f.actual.request)).status).toBe('UNAVAILABLE');
    await expect(r.guidedRuleAsk(f.actual.request, question(c))).rejects.toMatchObject({
      code: 'STALE_VERSION',
    });
  });
  it('uses the actual CSRF client and server actor and rejects revoked access', async () => {
    const f = await setup();
    await migrate(f.actual.projectId);
    const runtime = createSurferApplicationRuntime(pool),
      app = await createApplication({
        authRepository: new PostgresAuthRepository(pool),
        surferRuntime: runtime,
      });
    const fetcher: typeof fetch = async (url, init) => {
      const res = await app.server.inject({
        method: (init?.method ?? 'GET') as 'GET' | 'POST',
        url: String(url),
        headers: {
          ...Object.fromEntries(new Headers(init?.headers)),
          cookie: 'shotgun_session=' + f.actual.session.sessionToken,
        },
        payload: init?.body as string | undefined,
      });
      return new Response(res.body, {
        status: res.statusCode,
        headers: res.headers as Record<string, string>,
      });
    };
    try {
      const client = createSurferRuleClient(fetcher),
        c = await client.catalog();
      expect((await client.ask(question(c))).status).toBe('ANSWER');
      const csrf = await (await fetcher('/api/v1/security/csrf')).json(),
        headers = {
          cookie: 'shotgun_session=' + f.actual.session.sessionToken,
          'x-csrf-token': csrf.csrfToken,
        };
      expect(
        (
          await app.server.inject({
            method: 'POST',
            url: '/api/v1/surfer/memory/rule-catalog',
            headers,
            payload: { actor: 'foreign' },
          })
        ).statusCode,
      ).toBe(400);
      expect(
        (
          await app.server.inject({
            method: 'POST',
            url: '/api/v1/surfer/memory/rule-catalog',
            payload: {},
          })
        ).statusCode,
      ).not.toBe(200);
      await pool.query('UPDATE auth.project_memberships SET is_owner=false WHERE project_id=$1', [
        f.actual.projectId,
      ]);
      expect((await client.catalog()).items).toHaveLength(1);
      await pool.query('DELETE FROM auth.project_memberships WHERE project_id=$1', [
        f.actual.projectId,
      ]);
      await expect(client.catalog()).rejects.toBeTruthy();
      await writeFile(
        root + '/http.json',
        JSON.stringify({
          actualClientCsrfHttp: true,
          memberRead: true,
          revokedDenied: true,
          actorServerOwned: true,
          modelCalls: 0,
        }),
      );
    } finally {
      await app.server.close();
    }
  });
  it('presents a validated successor and next-generation chain without exposing training packets', async () => {
    const f = await chainFixture(pool, principalId, root + '/' + randomUUID());
    try {
      const r = createSurferApplicationRuntime(pool),
        first = await r.ruleCatalog(f.actual.request);
      expect(first.items.some((i) => i.memory.artifactId === f.first.artifact.artifactId)).toBe(
        true,
      );
      await f.reviewNext('C');
      const p = await f.prepareNext();
      await p.run();
      const current = await r.ruleCatalog(f.actual.request);
      expect(current.items.some((i) => i.state === 'ACTIVE')).toBe(true);
      await migrate(f.actual.projectId);
      expect(await r.ruleCatalog(f.actual.request)).toEqual(current);
      const answer = await r.guidedRuleAsk(f.actual.request, question(current));
      expect(answer.execution).toBe('ADVISORY_NOT_ACTION');
      expect(JSON.stringify(current)).not.toMatch(/"(proof|cases|expression|receipt)"/);
    } finally {
      f.close();
    }
  });
});
