import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { SurferDirectiveScenarioEvaluator } from '../../adapters/surfer-memory-query/src/index.js';
import { readFileSync } from 'node:fs';
import { SurferDirectiveMemoryCollectionService } from '../../modules/surfer-core/src/directive-memory-collection.js';
import { SurferDocumentMemoryRefreshAdapter } from '../../adapters/surfer-document-memory/src/refresh.js';
import { SurferDirectiveMemoryRefreshService } from '../../modules/surfer-core/src/memory-refresh.js';
import { ShotgunSurferMemoryRefreshSession } from '../../adapters/surfer-shotgun-bridge/src/memory-refresh.js';
import type {
  SurferMemoryRefreshSessionPort,
  SurferMemoryRefreshSession,
} from '../../packages/contracts/src/surfer-memory-refresh.js';
import { providerFixture } from '../helpers/surfer-provider-contracts.js';
import { InMemorySurferExecutionStore } from '../../adapters/surfer-execution-in-memory/src/index.js';
import { SurferExecutionLedger } from '../../modules/surfer-execution/src/index.js';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { PostgresAuthRepository } from '../../adapters/postgres-auth/src/index.js';
import { PostgresSurferSourceSession } from '../../adapters/surfer-shotgun-source-postgres/src/index.js';
import {
  ShotgunSurferSourceBridgeV2,
  ShotgunSurferCognitiveSource,
} from '../../adapters/surfer-shotgun-bridge/src/index.js';
import { ShotgunSurferDirectiveMemorySession } from '../../adapters/surfer-shotgun-bridge/src/directive-memory.js';
import { SurferDirectiveMemoryService } from '../../modules/surfer-core/src/directive-memory.js';
import { SurferDirectiveExtractionCodecV3 } from '../../adapters/surfer-structure-extraction/src/directive-v3.js';
import {
  createSurferSourceFixture,
  migrateSurferSourceDatabase,
} from '../helpers/surfer-source-database.js';
import { memoryFixture } from '../helpers/surfer-memory-fixture.js';
import { unicodeLength } from '../../packages/contracts/src/document-evidence.js';

const target = process.env.SURFER_ISOLATED_DATABASE_URL;
const fresh = JSON.parse(
  readFileSync(
    'docs/implementation/surfer-2026-10-27/execution/fresh-document-protocol-v1.json',
    'utf8',
  ),
) as { cases: NonNullable<Parameters<typeof memoryFixture>[0]>[] };
describe.skipIf(!target)('Selective stale-Source memory replacement on actual PostgreSQL', () => {
  let pool: Pool, principalId: string;
  const service = (p = pool) =>
    new SurferDirectiveMemoryCollectionService(
      new ShotgunSurferDirectiveMemorySession(new PostgresSurferSourceSession(p)),
      new SurferDirectiveScenarioEvaluator(),
    );
  beforeAll(async () => {
    const u = new URL(target!);
    if (u.hostname !== '127.0.0.1' || u.username !== 'surfer_test' || u.pathname !== '/shotgun_test_surfer')
      throw new Error('Disposable Source DB only.');
    await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
    pool = new Pool({ connectionString: target, max: 4, statement_timeout: 10000 });
    await migrateSurferSourceDatabase(pool);
    principalId = (
      await new PostgresAuthRepository(pool).bootstrapLocalOwnerPrincipal({
        accountId: 'memory-contract-owner',
      })
    ).principalId;
  }, 60000);
  afterAll(async () => {
    await pool?.end();
  });
  async function setup(
    item = fresh.cases[0]!,
    existing?: Awaited<ReturnType<typeof createSurferSourceFixture>>,
    sourceScope?: string[],
  ) {
    const f = memoryFixture(item),
      actual = existing ?? (await createSurferSourceFixture(pool, principalId)),
      stored = await actual.source(
        '😀 ' + f.item.text,
        sourceScope ? { accessScope: sourceScope } : {},
      ),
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
      }),
      wire = structuredClone(f.wire);
    if (wire.interpretation.state === 'RESOLVED')
      wire.interpretation.action.quote = '😀 ' + f.item.text;
    const packet = new SurferDirectiveExtractionCodecV3().decode(
      { ...f.response, rawText: JSON.stringify(wire) },
      view,
      'AUTHORED_PG_CONTRACT',
      f.p.profile,
    )!;
    const request = {
      schemaVersion: '1.0.0',
      contract: 'surfer.directive-memory.v1',
      memoryId: 'memory:' + randomUUID(),
      operationId: 'remember:' + randomUUID(),
      expectedRevision: null,
      expectedActiveSnapshotId: null,
      basis: view.basis,
      selections: [selection],
      packet,
    };
    return {
      f,
      actual,
      stored,
      request,
      question: {
        ...f.question,
        observations: [
          { predicateId: 'measure1', value: { type: 'NUMBER', decimal: '39', unit: '°C' } },
        ],
      },
      sessions,
    };
  }

  const consumer = (p = pool) =>
    new SurferDirectiveMemoryService(
      new ShotgunSurferDirectiveMemorySession(new PostgresSurferSourceSession(p)),
      new SurferDirectiveScenarioEvaluator(),
    );
  const measured = (f: Awaited<ReturnType<typeof setup>>) => ({
    ...f.f.question,
    observations: [
      { predicateId: 'measure1', value: { type: 'NUMBER', decimal: '8', unit: 'bar' } },
    ],
  });

  const refreshPort = (p = pool) =>
    new ShotgunSurferMemoryRefreshSession(new PostgresSurferSourceSession(p));
  const refresher = (p = pool, port: SurferMemoryRefreshSessionPort = refreshPort(p)) =>
    new SurferDirectiveMemoryRefreshService(port, new SurferDirectiveScenarioEvaluator());
  async function cohort(mode = 'NORMAL') {
    const custom =
      mode === 'WEAKER_SCOPE' ? await createSurferSourceFixture(pool, principalId) : undefined;
    if (custom)
      await pool.query(
        "UPDATE auth.project_memberships SET scopes=ARRAY['owner','reviewer']::text[] WHERE project_id=$1 AND principal_id=$2",
        [custom.projectId, principalId],
      );
    const a = await setup(fresh.cases[0]!, custom, custom ? ['owner', 'reviewer'] : undefined),
      b = await setup(fresh.cases[1]!, a.actual);
    if (['MULTISOURCE', 'QUERY'].includes(mode)) {
      const source = new ShotgunSurferCognitiveSource(
          new ShotgunSurferSourceBridgeV2(new PostgresSurferSourceSession(pool)),
        ),
        bridge = new ShotgunSurferSourceBridgeV2(new PostgresSurferSourceSession(pool));
      const capture = await bridge.capture(a.actual.request, {
        schemaVersion: '2.0.0',
        sourceIds:
          mode === 'MULTISOURCE' ? [a.stored.sourceId, b.stored.sourceId] : [a.stored.sourceId],
        artifacts: [],
        queries:
          mode === 'QUERY'
            ? [{ kind: 'EXPLICIT_SOURCE_SET', sourceIds: [a.stored.sourceId, b.stored.sourceId] }]
            : [],
      });
      const packet = await source.withCurrent(
        a.actual.request,
        capture.basis,
        a.request.selections,
        (view) =>
          new SurferDirectiveExtractionCodecV3().decode(
            a.f.response,
            view,
            'AUTHORED_OLD',
            a.f.p.profile,
          )!,
      );
      a.request = { ...a.request, basis: capture.basis, packet };
    }
    const first = await service().remember(a.actual.request, a.request),
      second = await service().remember(a.actual.request, {
        ...b.request,
        expectedActiveSnapshotId: first.snapshotId,
      });
    const before = await consumer().ask(a.actual.request, measured(a));
    const item = {
        ...fresh.cases[0]!,
        text: fresh.cases[0]!.text.replace('7 bar', '9 bar'),
        condition: [
          { quote: '압력이 9 bar 이상이면', number: '9 bar', comparison: 'gte' as const },
        ],
      },
      model = memoryFixture(item);
    const stored =
      mode === 'UNCHANGED'
        ? a.stored
        : await a.actual.source('😀 ' + item.text, {
            sourceId: a.stored.sourceId,
            ...(mode === 'WEAKER_SCOPE' ? { accessScope: ['owner'] } : {}),
          });
    const raw = new PostgresSurferSourceSession(pool),
      source = new ShotgunSurferCognitiveSource(new ShotgunSurferSourceBridgeV2(raw));
    const material = await raw.withSnapshotV2(
        a.actual.request,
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
    const view = await source.observe(a.actual.request, {
        schemaVersion: '1.0.0',
        selections: [selection],
      }),
      packet = new SurferDirectiveExtractionCodecV3().decode(
        model.response,
        view,
        'AUTHORED_REFRESH',
        model.p.profile,
      );
    const intent = {
      schemaVersion: '1.0.0',
      contract: 'surfer.memory-refresh.v1',
      operationId: randomUUID(),
      expectedActiveSnapshotId: second.snapshotId,
      replaces: first.artifact,
      basis: view.basis,
      selections: [selection],
    };
    return {
      a,
      b,
      first,
      second,
      before,
      model,
      view,
      packet,
      source,
      intent,
      request: { ...intent, packet },
    };
  }
  it('replaces only the changed Source memory and retains every other ref after a new connection', async () => {
    const f = await cohort();
    expect(f.before.answers[0]?.outcome).toBe('REQUIRED');
    const preview = await refresher().inspect(f.a.actual.request, f.intent);
    expect(preview.retained).toEqual([f.second.artifact]);
    expect(JSON.stringify(preview)).not.toContain('공급');
    expect(preview).not.toHaveProperty('packet');
    const r = await refresher().refresh(f.a.actual.request, f.request);
    expect(r.artifact.revision).toBe(2);
    expect(r.memoryCount).toBe(2);
    const restart = new Pool({ connectionString: target, max: 1 });
    try {
      const answer = await consumer(restart).ask(f.a.actual.request, measured(f.a));
      expect(answer.answers[0]?.outcome).toBe('NOT_TRIGGERED');
      const current = await new ShotgunSurferDirectiveMemorySession(
        new PostgresSurferSourceSession(restart),
      ).withSession(f.a.actual.request, (s) => s.read(null));
      if (current.status !== 'CURRENT') throw Error('fixture');
      expect(current.result.snapshot.entries).toContainEqual(f.second.artifact);
    } finally {
      await restart.end();
    }
    const old = await consumer().ask(f.a.actual.request, {
      ...measured(f.a),
      snapshotId: f.second.snapshotId,
    });
    expect(old.status).toBe('SOURCE_UNAVAILABLE');
    expect(old.answers).toEqual([]);
  });
  it('replays exactly and refuses operation reuse with a different target or packet', async () => {
    const f = await cohort(),
      a = await refresher().refresh(f.a.actual.request, f.request),
      b = await refresher().refresh(f.a.actual.request, f.request);
    expect(b).toEqual({ ...a, replayed: true });
    expect((await refresher().inspect(f.a.actual.request, f.intent)).replayed).toBe(true);
    await expect(
      refresher().inspect(f.a.actual.request, { ...f.intent, replaces: f.second.artifact }),
    ).rejects.toBeDefined();
    const packet = structuredClone(f.packet!);
    packet.meaning!.action.evidenceQuote = 'fabricated';
    await expect(
      refresher().refresh(f.a.actual.request, { ...f.request, packet }),
    ).rejects.toBeDefined();
  });
  it('rejects old active snapshots and different Source substitution', async () => {
    const f = await cohort();
    await expect(
      refresher().inspect(f.a.actual.request, {
        ...f.intent,
        expectedActiveSnapshotId: f.first.snapshotId,
      }),
    ).rejects.toBeDefined();
    await expect(
      refresher().inspect(f.a.actual.request, {
        ...f.intent,
        basis: f.b.request.basis,
        selections: f.b.request.selections,
      }),
    ).rejects.toBeDefined();
  });
  it('rejects a superseded target ref without creating another revision', async () => {
    const f = await cohort(),
      r = await refresher().refresh(f.a.actual.request, f.request);
    await expect(
      refresher().inspect(f.a.actual.request, {
        ...f.intent,
        operationId: randomUUID(),
        expectedActiveSnapshotId: r.snapshotId,
      }),
    ).rejects.toBeDefined();
  });
  for (const mode of ['UNCHANGED', 'MULTISOURCE', 'QUERY', 'WEAKER_SCOPE'])
    it('does not waive ' + mode + ' premises', async () => {
      const f = await cohort(mode);
      await expect(refresher().inspect(f.a.actual.request, f.intent)).rejects.toBeDefined();
    });
  it('refuses to hide an unrelated stale Source during target replacement', async () => {
    const f = await cohort();
    await f.b.actual.source('unrelated Source changed', { sourceId: f.b.stored.sourceId });
    await expect(refresher().refresh(f.a.actual.request, f.request)).rejects.toBeDefined();
    const state = (
      await pool.query('SELECT payload FROM surfer_knowledge.space_state WHERE space_id=$1', [
        f.a.actual.projectId,
      ])
    ).rows[0].payload;
    expect(state.artifacts).toHaveLength(2);
  });
  for (const change of ['MEMBERSHIP', 'PROJECT_REVISION', 'RESET_EPOCH'])
    it('rejects authority change ' + change, async () => {
      const f = await cohort();
      if (change === 'MEMBERSHIP')
        await pool.query(
          'DELETE FROM auth.project_memberships WHERE project_id=$1 AND principal_id=$2',
          [f.a.actual.projectId, principalId],
        );
      else if (change === 'PROJECT_REVISION')
        await pool.query('UPDATE project_admin.projects SET revision=revision+1 WHERE id=$1', [
          f.a.actual.projectId,
        ]);
      else
        await pool.query(
          'UPDATE project_admin.project_knowledge_epoch SET epoch=epoch+1 WHERE project_id=$1',
          [f.a.actual.projectId],
        );
      await expect(refresher().inspect(f.a.actual.request, f.intent)).rejects.toBeDefined();
    });
  it('serializes competing target replacements and rolls the loser back', async () => {
    const f = await cohort(),
      results = await Promise.allSettled(
        [f.request, { ...f.request, operationId: randomUUID() }].map((r) =>
          refresher().refresh(f.a.actual.request, r),
        ),
      );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const state = (
      await pool.query('SELECT payload FROM surfer_knowledge.space_state WHERE space_id=$1', [
        f.a.actual.projectId,
      ])
    ).rows[0].payload;
    expect(state.artifacts).toHaveLength(3);
    expect(state.snapshots).toHaveLength(6);
  });
  it('rolls append and singleton publication back when final replacement fails', async () => {
    const f = await cohort(),
      base = refreshPort(),
      failing: SurferMemoryRefreshSessionPort = {
        withRefreshSession: (actor, apply) =>
          base.withRefreshSession(actor, (s) =>
            apply({
              ...s,
              commit: (e) => {
                if (e.command.operationId.endsWith(':refresh'))
                  throw Error('injected final refresh failure');
                return s.commit(e);
              },
            }),
          ),
      };
    await expect(refresher(pool, failing).refresh(f.a.actual.request, f.request)).rejects.toThrow(
      'injected',
    );
    const state = (
      await pool.query('SELECT payload FROM surfer_knowledge.space_state WHERE space_id=$1', [
        f.a.actual.projectId,
      ])
    ).rows[0].payload;
    expect(state.artifacts).toHaveLength(2);
    expect(state.snapshots).toHaveLength(4);
    expect((await refresher().refresh(f.a.actual.request, f.request)).artifact.revision).toBe(2);
  });
  it('does not allow the metadata capability to escape its Source transaction', async () => {
    const f = await cohort();
    let escaped: SurferMemoryRefreshSession | undefined;
    await refreshPort().withRefreshSession(f.a.actual.request, async (s) => {
      escaped = s;
      return null;
    });
    await expect(
      escaped!.planReplacement({
        snapshotId: f.second.snapshotId,
        target: f.first.artifact,
        basis: f.view.basis,
      }),
    ).rejects.toBeDefined();
  });
  it('composes preview, model and refresh with no Source transaction across generation or duplicate send', async () => {
    const f = await cohort(),
      store = new InMemorySurferExecutionStore(),
      provider = providerFixture(store);
    provider.profile.promptRevision = 'surfer-directive-role-catalog-v3';
    provider.response.rawText = f.model.response.rawText;
    let active = 0;
    const base = refreshPort(),
      tracking: SurferMemoryRefreshSessionPort = {
        withRefreshSession: async (actor, apply) => {
          active++;
          try {
            return await base.withRefreshSession(actor, apply);
          } finally {
            active--;
          }
        },
      };
    provider.control.onGenerate = () => expect(active).toBe(0);
    const adapter = new SurferDocumentMemoryRefreshAdapter(
        refresher(pool, tracking),
        f.source,
        new SurferExecutionLedger(store, {
          ...provider.policy,
          allowedSpaceIds: [f.a.actual.projectId],
        }),
        provider.gateway,
        provider.profile,
      ),
      task = { ...provider.task, basis: f.view.basis, selections: f.intent.selections },
      command = { replaces: f.first.artifact, expectedActiveSnapshotId: f.second.snapshotId };
    const a = await adapter.refresh(f.a.actual.request, task, command),
      b = await adapter.refresh(f.a.actual.request, task, command);
    expect(a.memory?.artifact.revision).toBe(2);
    expect(b.execution.replayed).toBe(true);
    expect(b.memory?.replayed).toBe(true);
    expect(provider.control.sends).toBe(1);
  });
});
