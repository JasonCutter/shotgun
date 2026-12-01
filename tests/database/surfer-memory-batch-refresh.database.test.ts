import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { SurferDirectiveScenarioEvaluator } from '../../adapters/surfer-memory-query/src/index.js';
import { readFileSync } from 'node:fs';
import { SurferDirectiveMemoryCollectionService } from '../../modules/surfer-core/src/directive-memory-collection.js';
import { SurferDocumentMemoryBatchRefreshAdapter } from '../../adapters/surfer-document-memory/src/batch-refresh.js';
import { SurferDirectiveMemoryBatchRefreshService } from '../../modules/surfer-core/src/memory-batch-refresh.js';
import { ShotgunSurferMemoryBatchRefreshSession } from '../../adapters/surfer-shotgun-bridge/src/memory-batch-refresh.js';
import type {
  SurferMemoryBatchRefreshSessionPort,
  SurferMemoryBatchRefreshSession,
} from '../../packages/contracts/src/surfer-memory-batch-refresh.js';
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
describe.skipIf(!target)(
  'Atomic multiple stale-Source memory replacement on actual PostgreSQL',
  () => {
    let pool: Pool, principalId: string;
    const service = (p = pool) =>
      new SurferDirectiveMemoryCollectionService(
        new ShotgunSurferDirectiveMemorySession(new PostgresSurferSourceSession(p)),
        new SurferDirectiveScenarioEvaluator(),
      );
    beforeAll(async () => {
      const u = new URL(target!);
      if (
        u.hostname !== '127.0.0.1' ||
        u.username !== 'surfer_test' ||
        u.pathname !== '/shotgun_test_surfer'
      )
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

    const refreshPort = () =>
      new ShotgunSurferMemoryBatchRefreshSession(new PostgresSurferSourceSession(pool));
    const refresher = (port: SurferMemoryBatchRefreshSessionPort = refreshPort()) =>
      new SurferDirectiveMemoryBatchRefreshService(port, new SurferDirectiveScenarioEvaluator());
    async function revise(
      a: Awaited<ReturnType<typeof setup>>,
      threshold = '9',
      accessScope?: string[],
    ) {
      const item = {
        ...a.f.item,
        text: a.f.item.text.replace('7 bar', threshold + ' bar'),
        condition: [
          {
            quote: '압력이 ' + threshold + ' bar 이상이면',
            number: threshold + ' bar',
            comparison: 'gte' as const,
          },
        ],
      };
      const model = memoryFixture(item);
      const stored = await a.actual.source('😀 ' + item.text, {
        sourceId: a.stored.sourceId,
        ...(accessScope ? { accessScope } : {}),
      });
      const source = new ShotgunSurferCognitiveSource(new ShotgunSurferSourceBridgeV2(a.sessions));
      const material = await a.sessions.withSnapshotV2(
        a.actual.request,
        async (s) => (await s.readMaterialV2(stored.sourceId)).material,
      );
      const root = material.evidence.find((e) => e.pointer === '')!;
      const selection = {
        sourceId: stored.sourceId,
        evidenceId: root.evidenceId,
        start: 0,
        end: unicodeLength(root.quote.exact),
        targetUnit: null,
      };
      const view = await source.observe(a.actual.request, {
        schemaVersion: '1.0.0',
        selections: [selection],
      });
      const packet = new SurferDirectiveExtractionCodecV3().decode(
        model.response,
        view,
        'AUTHORED_BATCH_REFRESH',
        model.p.profile,
      )!;
      return { basis: view.basis, selections: [selection], packet, model, view, source };
    }
    async function cohort(sameSource = false, mode = 'NORMAL') {
      const custom =
        mode === 'WEAKER_SCOPE' ? await createSurferSourceFixture(pool, principalId) : undefined;
      if (custom)
        await pool.query(
          "UPDATE auth.project_memberships SET scopes=ARRAY['owner','reviewer']::text[] WHERE project_id=$1 AND principal_id=$2",
          [custom.projectId, principalId],
        );
      const a = await setup(fresh.cases[0]!, custom, custom ? ['owner', 'reviewer'] : undefined);
      const item = {
        ...fresh.cases[0]!,
        text: fresh.cases[0]!.text.replace('V28', 'V29'),
        entity: 'V29',
      };
      const b = sameSource
        ? {
            ...a,
            request: {
              ...a.request,
              memoryId: 'memory:' + randomUUID(),
              operationId: randomUUID(),
            },
          }
        : await setup(item, a.actual);
      const c = await setup(
        mode === 'THIRD_MEASURE'
          ? { ...item, text: item.text.replace('V29', 'V30'), entity: 'V30' }
          : fresh.cases[1]!,
        a.actual,
      );
      if (['MULTISOURCE', 'QUERY'].includes(mode)) {
        const bridge = new ShotgunSurferSourceBridgeV2(a.sessions),
          source = new ShotgunSurferCognitiveSource(bridge);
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
              'AUTHORED_OLD_BATCH',
              a.f.p.profile,
            )!,
        );
        a.request = { ...a.request, basis: capture.basis, packet };
      }
      const first = await service().remember(a.actual.request, a.request);
      const second = await service().remember(a.actual.request, {
        ...b.request,
        expectedActiveSnapshotId: first.snapshotId,
      });
      const last = await service().remember(a.actual.request, {
        ...c.request,
        expectedActiveSnapshotId: second.snapshotId,
      });
      const aa = await revise(a, '9', custom ? ['owner'] : undefined),
        bb = sameSource ? aa : await revise(b, '10');
      const intent = {
        schemaVersion: '1.0.0',
        contract: 'surfer.memory-batch-refresh.v1',
        operationId: randomUUID(),
        expectedActiveSnapshotId: last.snapshotId,
        targets: [
          { replaces: first.artifact, basis: aa.basis, selections: aa.selections },
          { replaces: second.artifact, basis: bb.basis, selections: bb.selections },
        ],
      };
      return {
        a,
        b,
        c,
        first,
        second,
        last,
        aa,
        bb,
        intent,
        request: {
          ...intent,
          targets: intent.targets.map((t, i) => ({ ...t, packet: (i === 0 ? aa : bb).packet })),
        },
      };
    }
    const state = async (projectId: string) =>
      (
        await pool.query('SELECT payload FROM surfer_knowledge.space_state WHERE space_id=$1', [
          projectId,
        ])
      ).rows[0].payload;
    it('atomically replaces two stale Sources, retains a third memory and reads after restart', async () => {
      const f = await cohort();
      expect((await consumer().ask(f.a.actual.request, measured(f.a))).status).toBe(
        'SOURCE_UNAVAILABLE',
      );
      const preview = await refresher().inspect(f.a.actual.request, f.intent);
      expect(preview.retained).toEqual([f.last.artifact]);
      expect(Object.keys(preview).sort()).toEqual([
        'intentDigest',
        'replayed',
        'retained',
        'snapshotDigest',
        'snapshotId',
        'sourceIds',
        'targets',
      ]);
      expect(JSON.stringify(preview)).not.toContain('공급');
      const r = await refresher().refresh(f.a.actual.request, f.request);
      expect(r.artifacts.map((a) => a.revision)).toEqual([2, 2]);
      expect(r.memoryCount).toBe(3);
      const restart = new Pool({ connectionString: target, max: 1 });
      try {
        for (const fixture of [f.a, f.b]) {
          const answer = await consumer(restart).ask(f.a.actual.request, measured(fixture));
          expect(answer.answers).toHaveLength(1);
          expect(answer.answers[0]!.outcome).toBe('NOT_TRIGGERED');
          expect(answer.answers[0]!.memory.revision).toBe(2);
        }
        const read = await new ShotgunSurferDirectiveMemorySession(
          new PostgresSurferSourceSession(restart),
        ).withSession(f.a.actual.request, (s) => s.read(null));
        if (read.status !== 'CURRENT') throw Error('fixture');
        expect(read.result.snapshot.entries).toContainEqual(f.last.artifact);
      } finally {
        await restart.end();
      }
      const old = await consumer().ask(f.a.actual.request, {
        ...measured(f.a),
        snapshotId: f.last.snapshotId,
      });
      expect(old.status).toBe('SOURCE_UNAVAILABLE');
      expect(old.answers).toEqual([]);
    });
    it('refreshes two memories of the same changed Source together', async () => {
      const f = await cohort(true);
      expect((await refresher().inspect(f.a.actual.request, f.intent)).sourceIds).toHaveLength(1);
      const r = await refresher().refresh(f.a.actual.request, f.request);
      expect(r.memoryCount).toBe(3);
      const q = await consumer().ask(f.a.actual.request, measured(f.a));
      expect(q.answers).toHaveLength(2);
      expect(q.answers.every((a) => a.outcome === 'NOT_TRIGGERED')).toBe(true);
    });
    it('canonicalizes target order and replays without reactivating an older snapshot', async () => {
      const f = await cohort(),
        r = await refresher().refresh(f.a.actual.request, f.request);
      const next = await setup(fresh.cases[3]!, f.a.actual);
      const newest = await service().remember(f.a.actual.request, {
        ...next.request,
        expectedActiveSnapshotId: r.snapshotId,
      });
      const replay = await refresher().refresh(f.a.actual.request, {
        ...f.request,
        targets: [...f.request.targets].reverse(),
      });
      expect(replay).toEqual({ ...r, replayed: true });
      const read = await new ShotgunSurferDirectiveMemorySession(
        new PostgresSurferSourceSession(pool),
      ).withSession(f.a.actual.request, (s) => s.read(null));
      if (read.status !== 'CURRENT') throw Error('fixture');
      expect(read.result.snapshot.snapshotId).toBe(newest.snapshotId);
    });
    it('rejects changed intent and forged packet reuse of a completed operation', async () => {
      const f = await cohort();
      await refresher().refresh(f.a.actual.request, f.request);
      await expect(
        refresher().inspect(f.a.actual.request, {
          ...f.intent,
          expectedActiveSnapshotId: 'another-snapshot',
        }),
      ).rejects.toBeDefined();
      const req = structuredClone(f.request);
      req.targets[1]!.packet.meaning!.action.evidenceQuote = 'fabricated';
      await expect(refresher().refresh(f.a.actual.request, req)).rejects.toBeDefined();
    });
    it('does not hide another stale retained memory or partially append targets', async () => {
      const f = await cohort();
      await f.c.actual.source('unrelated change', { sourceId: f.c.stored.sourceId });
      const before = await state(f.a.actual.projectId);
      await expect(refresher().refresh(f.a.actual.request, f.request)).rejects.toBeDefined();
      expect(await state(f.a.actual.projectId)).toEqual(before);
    });
    it('does not omit a stale sibling memory of a targeted Source', async () => {
      const f = await cohort(true, 'THIRD_MEASURE');
      const updated = await revise(f.c);
      await expect(
        refresher().refresh(f.a.actual.request, {
          ...f.request,
          targets: [
            f.request.targets[0],
            {
              replaces: f.last.artifact,
              basis: updated.basis,
              selections: updated.selections,
              packet: updated.packet,
            },
          ],
        }),
      ).rejects.toBeDefined();
    });
    for (const mode of ['MULTISOURCE', 'QUERY', 'WEAKER_SCOPE'])
      it('does not waive batch target ' + mode + ' premises', async () => {
        const f = await cohort(false, mode),
          before = await state(f.a.actual.projectId);
        await expect(refresher().refresh(f.a.actual.request, f.request)).rejects.toBeDefined();
        expect(await state(f.a.actual.projectId)).toEqual(before);
      });
    it('rejects an unchanged current Source as a replacement target', async () => {
      const f = await cohort();
      await expect(
        refresher().refresh(f.a.actual.request, {
          ...f.request,
          targets: [
            f.request.targets[0],
            {
              replaces: f.last.artifact,
              basis: f.c.request.basis,
              selections: f.c.request.selections,
              packet: f.c.request.packet,
            },
          ],
        }),
      ).rejects.toBeDefined();
    });
    it('rejects substituting another Source for a target', async () => {
      const f = await cohort(),
        r = structuredClone(f.request);
      r.targets[0]!.basis = f.bb.basis;
      r.targets[0]!.selections = f.bb.selections;
      r.targets[0]!.packet = f.bb.packet;
      await expect(refresher().refresh(f.a.actual.request, r)).rejects.toBeDefined();
    });
    for (const change of ['PROJECT', 'MEMBERSHIP', 'RESET'])
      it('rejects authority change ' + change, async () => {
        const f = await cohort();
        if (change === 'PROJECT')
          await pool.query('UPDATE project_admin.projects SET revision=revision+1 WHERE id=$1', [
            f.a.actual.projectId,
          ]);
        else if (change === 'MEMBERSHIP')
          await pool.query(
            'DELETE FROM auth.project_memberships WHERE project_id=$1 AND principal_id=$2',
            [f.a.actual.projectId, principalId],
          );
        else
          await pool.query(
            'UPDATE project_admin.project_knowledge_epoch SET epoch=epoch+1 WHERE project_id=$1',
            [f.a.actual.projectId],
          );
        await expect(refresher().refresh(f.a.actual.request, f.request)).rejects.toBeDefined();
      });
    it('serializes competing batches to one winner', async () => {
      const f = await cohort(),
        r = await Promise.allSettled([
          refresher().refresh(f.a.actual.request, f.request),
          refresher().refresh(f.a.actual.request, { ...f.request, operationId: randomUUID() }),
        ]);
      expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
      const s = await state(f.a.actual.projectId);
      expect(s.artifacts.filter((a: { revision: number }) => a.revision === 2)).toHaveLength(2);
    });
    for (const point of ['SECOND_APPEND', 'FINAL_PUBLISH'])
      it('rolls all targets and intermediate publications back on ' + point, async () => {
        const f = await cohort(),
          before = await state(f.a.actual.projectId),
          base = refreshPort();
        let appends = 0;
        const port: SurferMemoryBatchRefreshSessionPort = {
          withBatchRefreshSession: (actor, apply) =>
            base.withBatchRefreshSession(actor, (s) =>
              apply({
                ...s,
                commit: async (e) => {
                  if (
                    e.command.action === 'APPEND_ARTIFACT' &&
                    ++appends === 2 &&
                    point === 'SECOND_APPEND'
                  )
                    throw Error('injected second append');
                  if (
                    e.command.action === 'PUBLISH_SNAPSHOT' &&
                    e.command.operationId.endsWith(':batch') &&
                    point === 'FINAL_PUBLISH'
                  )
                    throw Error('injected final publication');
                  return s.commit(e);
                },
              }),
            ),
        };
        await expect(refresher(port).refresh(f.a.actual.request, f.request)).rejects.toBeDefined();
        expect(await state(f.a.actual.projectId)).toEqual(before);
      });
    it('revalidates Source and active snapshot after a successful preview', async () => {
      const f = await cohort();
      await refresher().inspect(f.a.actual.request, f.intent);
      await revise(f.a, '11');
      await expect(refresher().refresh(f.a.actual.request, f.request)).rejects.toBeDefined();
      const g = await cohort();
      await refresher().inspect(g.a.actual.request, g.intent);
      await refresher().refresh(g.a.actual.request, { ...g.request, operationId: randomUUID() });
      await expect(refresher().refresh(g.a.actual.request, g.request)).rejects.toBeDefined();
    });
    it('expires the historical metadata capability at transaction end', async () => {
      const f = await cohort();
      let escaped: SurferMemoryBatchRefreshSession | undefined;
      await refreshPort().withBatchRefreshSession(f.a.actual.request, async (s) => {
        escaped = s;
      });
      await expect(
        escaped!.planReplacements({ snapshotId: f.last.snapshotId, targets: f.intent.targets }),
      ).rejects.toBeDefined();
    });
    async function composition(mode = 'VALID') {
      const f = await cohort(),
        store = new InMemorySurferExecutionStore(),
        provider = providerFixture(store);
      provider.profile.promptRevision = 'surfer-directive-role-catalog-v3';
      let active = 0;
      const base = refreshPort();
      const tracking: SurferMemoryBatchRefreshSessionPort = {
        withBatchRefreshSession: async (actor, apply) => {
          active++;
          try {
            return await base.withBatchRefreshSession(actor, apply);
          } finally {
            active--;
          }
        },
      };
      const pairs = [
        { target: f.first.artifact, next: f.aa },
        { target: f.second.artifact, next: f.bb },
      ].sort((a, b) => (a.target.artifactId < b.target.artifactId ? -1 : 1));
      provider.control.onGenerate = () => {
        expect(active).toBe(0);
        provider.response.rawText =
          mode === 'INVALID' || (mode === 'INVALID_SECOND' && provider.control.sends === 2)
            ? '{}'
            : pairs[provider.control.sends - 1]!.next.model.response.rawText;
      };
      const adapter = new SurferDocumentMemoryBatchRefreshAdapter(
        refresher(tracking),
        f.aa.source,
        new SurferExecutionLedger(store, {
          ...provider.policy,
          allowedSpaceIds: [f.a.actual.projectId],
        }),
        provider.gateway,
        provider.profile,
      );
      const command = {
        operationId: f.intent.operationId,
        expectedActiveSnapshotId: f.last.snapshotId,
        targets: pairs.map(({ target, next }, i) => ({
          replaces: target,
          task: {
            ...provider.task,
            operationId: f.intent.operationId + ':extract:' + i,
            stepId: 'refresh-' + i,
            basis: next.basis,
            selections: next.selections,
          },
        })),
      };
      return { f, provider, adapter, command };
    }
    it('collects two checkpointed model outputs outside transactions and replays with no duplicate sends', async () => {
      const { f, provider, adapter, command } = await composition();
      const a = await adapter.refresh(f.a.actual.request, command),
        b = await adapter.refresh(f.a.actual.request, command);
      expect(a.memory?.memoryCount).toBe(3);
      expect(b.memory?.replayed).toBe(true);
      expect(b.executions.every((e) => e.replayed)).toBe(true);
      expect(provider.control.sends).toBe(2);
    });
    it('stops on the first invalid model result without publishing any new memory', async () => {
      const { f, provider, adapter, command } = await composition('INVALID'),
        before = await state(f.a.actual.projectId);
      const out = await adapter.refresh(f.a.actual.request, command);
      expect(out.memory).toBeNull();
      expect(out.executions).toHaveLength(1);
      expect(provider.control.sends).toBe(1);
      expect(await state(f.a.actual.projectId)).toEqual(before);
    });
    it('keeps both old memories when the second model result fails', async () => {
      const { f, provider, adapter, command } = await composition('INVALID_SECOND'),
        before = await state(f.a.actual.projectId);
      const out = await adapter.refresh(f.a.actual.request, command);
      expect(out.memory).toBeNull();
      expect(out.executions).toHaveLength(2);
      expect(provider.control.sends).toBe(2);
      expect(await state(f.a.actual.projectId)).toEqual(before);
    });
    it('rejects a stale incomplete target set before any model dispatch', async () => {
      const { f, provider, adapter, command } = await composition();
      await f.c.actual.source('retained changed', { sourceId: f.c.stored.sourceId });
      await expect(adapter.refresh(f.a.actual.request, command)).rejects.toBeDefined();
      expect(provider.control.sends).toBe(0);
    });
  },
);
