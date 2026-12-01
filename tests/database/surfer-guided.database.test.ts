import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import type { SurferGuidedQuestion } from '../../packages/contracts/src/surfer-guided-memory.js';
import { SurferDirectiveMemoryCollectionService } from '../../modules/surfer-core/src/directive-memory-collection.js';
import { SurferDirectiveScenarioEvaluatorV2 } from '../../adapters/surfer-memory-query/src/index.js';
import { createSurferMemoryClient } from '../../packages/shotgun-api-client/src/surfer-memory-client.js';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { PostgresAuthRepository } from '../../adapters/postgres-auth/src/index.js';
import { PostgresSurferSourceSession } from '../../adapters/surfer-shotgun-source-postgres/src/index.js';
import { PostgresSurferStorageCutover } from '../../adapters/surfer-storage-postgres/src/index.js';
import { createSurferApplicationRuntime } from '../../assemblies/shotgun-app/src/surfer-runtime.js';
import { createApplication } from '../../assemblies/shotgun-app/src/server.js';
import { SurferDirectiveExtractionCodecV3 } from '../../adapters/surfer-structure-extraction/src/directive-v3.js';
import { unicodeLength } from '../../packages/contracts/src/document-evidence.js';
import { projectSurferHistory } from '../../packages/contracts/src/surfer-history.js';
import type { SurferKnowledgeState } from '../../packages/contracts/src/surfer-knowledge.js';
import type { SurferBindingStateV2 } from '../../packages/contracts/src/surfer-source-binding-v2.js';
import { memoryFixture, memoryData } from '../helpers/surfer-memory-fixture.js';
import {
  createSurferSourceFixture,
  migrateSurferSourceDatabase,
} from '../helpers/surfer-source-database.js';

const target = process.env.SURFER_ISOLATED_DATABASE_URL;
let pool: Pool, principalId: string;
describe.skipIf(!target)('Surfer guided memory catalog and submission', () => {
  beforeAll(async () => {
    const u = new URL(target!);
    if (u.hostname !== '127.0.0.1' || u.username !== 'surfer_test' || u.pathname !== '/shotgun_test_surfer')
      throw new Error('Disposable database only');
    await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
    pool = new Pool({ connectionString: target, max: 5, statement_timeout: 15000 });
    await migrateSurferSourceDatabase(pool);
    principalId = (
      await new PostgresAuthRepository(pool).bootstrapLocalOwnerPrincipal({
        accountId: `routing-${randomUUID()}`,
      })
    ).principalId;
    await mkdir('.data/surfer-guided-postgres', { recursive: true });
  }, 60000);
  afterAll(async () => {
    await pool?.end();
  });
  async function setup(nativeRows = false, item = memoryData.cases[0]!) {
    const f = memoryFixture(item),
      actual = await createSurferSourceFixture(pool, principalId),
      stored = await actual.source('😀 ' + f.item.text),
      sessions = new PostgresSurferSourceSession(pool),
      runtime = createSurferApplicationRuntime(pool);
    if (nativeRows)
      await sessions.withRowsSnapshot(actual.request, 'WRITE', (s) => s.core.initialize());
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
    const view = await runtime.sessions.withSession(actual.request, (s) =>
        s.source.observe(actual.request, { schemaVersion: '1.0.0', selections: [selection] }),
      ),
      wire = structuredClone(f.wire);
    if (wire.interpretation.state === 'RESOLVED')
      wire.interpretation.action.quote = '😀 ' + f.item.text;
    const packet = new SurferDirectiveExtractionCodecV3().decode(
      { ...f.response, rawText: JSON.stringify(wire) },
      view,
      'AUTHORED_ROUTING_CONTRACT',
      f.p.profile,
    )!;
    const remember = {
        schemaVersion: '1.0.0',
        contract: 'surfer.directive-memory.v1',
        memoryId: 'memory:' + randomUUID(),
        operationId: 'remember:' + randomUUID(),
        expectedRevision: null,
        expectedActiveSnapshotId: null,
        basis: view.basis,
        selections: [selection],
        packet,
      },
      question = {
        ...f.question,
        observations: [
          {
            predicateId: 'measure1',
            value: { type: 'NUMBER' as const, decimal: '39', unit: '°C' },
          },
        ],
      };
    await runtime.directive.remember(actual.request, remember);
    return { f, actual, stored, runtime, remember, question };
  }
  type F = Awaited<ReturnType<typeof setup>>;

  function manager(projectId: string) {
    return new PostgresSurferStorageCutover(pool, {
      spaceId: projectId,
      authorize: async (c, s) => {
        if (
          !(
            await c.query(
              'SELECT 1 FROM auth.project_memberships WHERE principal_id=$1 AND project_id=$2 AND is_owner',
              [principalId, s],
            )
          ).rowCount
        )
          throw Error('admin denied');
      },
    });
  }
  async function startMigration(projectId: string) {
    const k = (
        await pool.query<{ payload: SurferKnowledgeState }>(
          'SELECT payload FROM surfer_knowledge.space_state WHERE space_id=$1',
          [projectId],
        )
      ).rows[0]!.payload,
      b = (
        await pool.query<{ payload: SurferBindingStateV2 }>(
          'SELECT payload FROM surfer_knowledge.source_binding_v2 WHERE space_id=$1',
          [projectId],
        )
      ).rows[0]!.payload;
    return manager(projectId).begin(projectSurferHistory(k, b).manifest.pins);
  }
  async function migrate(projectId: string) {
    const m = manager(projectId);
    let g = await startMigration(projectId);
    while (g.cursor < g.total) g = await m.copyBatch(g.generationId, g.cursor, 16);
    g = await m.seal(g.generationId);
    return m.activate(g.generationId, g.routeRevision);
  }
  const question = (
    c: Awaited<ReturnType<ReturnType<typeof createSurferApplicationRuntime>['catalog']>>,
    kind: 'RECALL' | 'APPLY' = 'APPLY',
  ): SurferGuidedQuestion => ({
    schemaVersion: '1.0.0',
    snapshot: c.snapshot!,
    memory: c.items[0]!.memory,
    kind,
    observations: [],
    atDate: null,
  });
  async function append(f: F, changeMode = false, changeField = false, changeMeaning = false) {
    const c = await f.runtime.catalog(f.actual.request),
      wire = structuredClone(f.f.wire);
    if (wire.interpretation.state === 'RESOLVED') {
      if (changeMode) wire.interpretation.action.mode = 'PROHIBITED';
      if (changeField && wire.interpretation.conditions)
        wire.interpretation.conditions.terms[0]!.quote =
          wire.interpretation.conditions.terms[0]!.quote.slice(1);
      if (changeMeaning && wire.interpretation.conditions) {
        const term = wire.interpretation.conditions.terms[0]!;
        if (term.type === 'NUMBER') term.comparison = 'lt';
      }
      wire.interpretation.action.quote = '😀 ' + f.f.item.text;
    }
    const view = await f.runtime.sessions.withSession(f.actual.request, (s) =>
      s.source.observe(f.actual.request, {
        schemaVersion: '1.0.0',
        selections: f.remember.selections,
      }),
    );
    const packet = new SurferDirectiveExtractionCodecV3().decode(
      { ...f.f.response, rawText: JSON.stringify(wire) },
      view,
      'GUIDED_EXTRA_' + randomUUID(),
      f.f.p.profile,
    )!;
    return new SurferDirectiveMemoryCollectionService(
      f.runtime.sessions,
      new SurferDirectiveScenarioEvaluatorV2(),
    ).remember(f.actual.request, {
      ...f.remember,
      memoryId: 'memory:' + randomUUID(),
      operationId: 'remember:' + randomUUID(),
      basis: view.basis,
      packet,
      expectedActiveSnapshotId: c.snapshot!.snapshotId,
    });
  }
  it('exposes a bounded display catalog and preserves it through cutover/restart/suspension', async () => {
    const f = await setup(),
      before = await f.runtime.catalog(f.actual.request);
    expect(before).toMatchObject({
      status: 'READY',
      items: [
        { subject: f.question.subject, operation: f.question.operation, applySupported: true },
      ],
    });
    expect(JSON.stringify(before)).not.toMatch(
      /sessionToken|accessDigest|coreBasis|sourceSnapshotDigest|packet|producer/,
    );
    const g = await migrate(f.actual.projectId);
    expect(await createSurferApplicationRuntime(pool).catalog(f.actual.request)).toEqual(before);
    await manager(f.actual.projectId).suspend(g.generationId, g.routeRevision);
    expect(await f.runtime.catalog(f.actual.request)).toEqual(before);
    const result = await f.runtime.guidedAsk(f.actual.request, {
      ...question(before),
      observations: f.question.observations,
    });
    expect(result).toMatchObject({
      status: 'ANSWER',
      answers: [{ outcome: 'REQUIRED' }],
      modelCalls: 0,
      execution: 'ADVISORY_NOT_ACTION',
    });
  });
  it('checks runtime-role catalog and submission in real READ ONLY transactions without capture/metadata writes', async () => {
    const f = await setup(true);
    let mutations = 0,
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
                    if (/^\s*(INSERT|UPDATE|DELETE)/i.test(text)) mutations++;
                    const r = await (x.query as (...a: unknown[]) => Promise<unknown>)(
                      sql,
                      ...args,
                    );
                    if (text.startsWith('BEGIN')) await x.query('SET LOCAL ROLE shotgun_runtime');
                    if (text === 'SET TRANSACTION READ ONLY') {
                      const mode = await x.query('SHOW transaction_read_only');
                      expect(mode.rows[0].transaction_read_only).toBe('on');
                      readonly++;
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
    const runtime = createSurferApplicationRuntime(tracked),
      c = await runtime.catalog(f.actual.request);
    await runtime.guidedAsk(f.actual.request, question(c));
    expect(readonly).toBe(2);
    expect(mutations).toBe(0);
  });
  it('keeps omitted conditions UNKNOWN and decimal strings exact', async () => {
    const f = await setup(true),
      c = await f.runtime.catalog(f.actual.request);
    expect((await f.runtime.guidedAsk(f.actual.request, question(c))).status).toBe('UNKNOWN');
    expect(
      (
        await f.runtime.guidedAsk(f.actual.request, {
          ...question(c),
          observations: f.question.observations,
        })
      ).answers[0]!.outcome,
    ).toBe('REQUIRED');
    await expect(
      f.runtime.guidedAsk(f.actual.request, {
        ...question(c),
        observations: [
          { predicateId: 'measure1', value: { type: 'NUMBER', decimal: '3e1', unit: '°C' } },
        ],
      }),
    ).rejects.toBeTruthy();
  });
  it('rejects a stale active snapshot and a forged memory/authority without returning prior citations', async () => {
    const f = await setup(true),
      c = await f.runtime.catalog(f.actual.request);
    await expect(
      f.runtime.guidedAsk(f.actual.request, {
        ...question(c),
        memory: { ...c.items[0]!.memory, digest: 'sha256:' + '0'.repeat(64) },
      }),
    ).rejects.toMatchObject({ code: 'STALE_VERSION' });
    await expect(
      f.runtime.guidedAsk(f.actual.request, { ...question(c), actor: { projectId: 'foreign' } }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await append(f);
    await expect(f.runtime.guidedAsk(f.actual.request, question(c))).rejects.toMatchObject({
      code: 'STALE_VERSION',
    });
  });
  it('refuses changed Source and COPY routes and resumes preserved reads after abort', async () => {
    const f = await setup(),
      c = await f.runtime.catalog(f.actual.request),
      g = await startMigration(f.actual.projectId);
    await expect(f.runtime.catalog(f.actual.request)).rejects.toMatchObject({
      code: 'REVISION_CONFLICT',
    });
    await manager(f.actual.projectId).abort(g.generationId, g.routeRevision);
    expect((await f.runtime.catalog(f.actual.request)).status).toBe('READY');
    await f.actual.source('revised source', { sourceId: f.stored.sourceId });
    expect((await f.runtime.catalog(f.actual.request)).status).toBe('UNAVAILABLE');
    await expect(f.runtime.guidedAsk(f.actual.request, question(c))).rejects.toMatchObject({
      code: 'STALE_VERSION',
    });
  });
  it('includes matching contradictory interpretations instead of trusting a selected memory', async () => {
    const f = await setup(true);
    await append(f, true);
    const c = await f.runtime.catalog(f.actual.request);
    expect(c.items).toHaveLength(2);
    expect(c.items.every((i) => i.applySupported)).toBe(true);
    const answer = await f.runtime.guidedAsk(f.actual.request, {
      ...question(c),
      observations: f.question.observations,
    });
    expect(answer.status).toBe('CONFLICT');
    expect(answer.answers).toHaveLength(2);
  });
  it('allows recall but refuses one form for different meanings of the same predicate ID', async () => {
    for (const changeMeaning of [false, true]) {
      const f = await setup(true);
      await append(f, false, !changeMeaning, changeMeaning);
      const c = await f.runtime.catalog(f.actual.request);
      if (changeMeaning) expect(c.items[0]!.fields).toEqual(c.items[1]!.fields);
      expect(c.items.every((i) => !i.applySupported)).toBe(true);
      await expect(f.runtime.guidedAsk(f.actual.request, question(c))).rejects.toMatchObject({
        code: 'VALIDATION_ERROR',
      });
      expect(
        (await f.runtime.guidedAsk(f.actual.request, question(c, 'RECALL'))).answers,
      ).toHaveLength(2);
    }
  });
  it('preserves Boolean false as a supplied state rather than treating it as missing', async () => {
    const item = memoryData.cases.find((i) => i.condition?.some((c) => !c.number))!,
      f = await setup(true, item),
      c = await f.runtime.catalog(f.actual.request),
      field = c.items[0]!.fields.find((f) => f.type === 'BOOLEAN')!;
    const observations = [
      { predicateId: field.predicateId, value: { type: 'BOOLEAN' as const, value: false } },
    ];
    const result = await f.runtime.guidedAsk(f.actual.request, { ...question(c), observations });
    const expected = await f.runtime.directive.ask(f.actual.request, {
      ...f.question,
      observations,
    });
    expect(result.answers.map((a) => a.outcome)).toEqual(expected.answers.map((a) => a.outcome));
    expect(result.answers[0]!.needed.some((n) => n.predicateId === field.predicateId)).toBe(false);
  });
  it('leaves a missing date unresolved and applies exact Source time bounds', async () => {
    const item = memoryData.cases.find((i) => i.from)!,
      f = await setup(true, item),
      c = await f.runtime.catalog(f.actual.request);
    expect(c.items[0]!.dateRequired).toBe(true);
    expect((await f.runtime.guidedAsk(f.actual.request, question(c))).status).toBe('UNKNOWN');
    const result = await f.runtime.guidedAsk(f.actual.request, {
      ...question(c),
      atDate: item.from,
    });
    const expected = await f.runtime.directive.ask(f.actual.request, {
      ...f.question,
      atDate: item.from,
      observations: [],
    });
    expect(result.answers.map((a) => a.outcome)).toEqual(expected.answers.map((a) => a.outcome));
  });
  it('uses the actual CSRF client against authenticated HTTP and denies caller authority', async () => {
    const f = await setup(true),
      app = await createApplication({
        authRepository: new PostgresAuthRepository(pool),
        surferRuntime: f.runtime,
      });
    const fetcher: typeof fetch = async (url, init) => {
      const response = await app.server.inject({
        method: (init?.method ?? 'GET') as 'GET' | 'POST',
        url: String(url),
        headers: {
          ...Object.fromEntries(new Headers(init?.headers)),
          cookie: 'shotgun_session=' + f.actual.session.sessionToken,
        },
        payload: init?.body as string | undefined,
      });
      return new Response(response.body, {
        status: response.statusCode,
        headers: response.headers as Record<string, string>,
      });
    };
    try {
      const client = createSurferMemoryClient(fetcher),
        c = await client.catalog(),
        answer = await client.ask({ ...question(c), observations: f.question.observations });
      expect(answer.status).toBe('ANSWER');
      const csrf = await (await fetcher('/api/v1/security/csrf')).json();
      const headers = {
        cookie: 'shotgun_session=' + f.actual.session.sessionToken,
        'x-csrf-token': csrf.csrfToken,
      };
      expect(
        (
          await app.server.inject({
            method: 'POST',
            url: '/api/v1/surfer/memory/catalog',
            headers,
            payload: { profile: 'LEGACY' },
          })
        ).statusCode,
      ).toBe(400);
      expect(
        (
          await app.server.inject({
            method: 'POST',
            url: '/api/v1/surfer/memory/catalog',
            payload: {},
          })
        ).statusCode,
      ).not.toBe(200);
      await pool.query('UPDATE auth.project_memberships SET is_owner=false WHERE project_id=$1', [
        f.actual.projectId,
      ]);
      expect((await client.catalog()).status).toBe('READY');
      await pool.query('DELETE FROM auth.project_memberships WHERE project_id=$1', [
        f.actual.projectId,
      ]);
      await expect(client.catalog()).rejects.toBeTruthy();
      await writeFile(
        '.data/surfer-guided-postgres/http.json',
        JSON.stringify({
          actualClientCsrfHttp: true,
          actorServerOwned: true,
          memberRead: true,
          revokedMemberDenied: true,
          modelCalls: 0,
        }),
      );
    } finally {
      await app.server.close();
    }
  });
});
