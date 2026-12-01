import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { SurferMemoryRefreshDiscoveryService } from '../../modules/surfer-core/src/memory-refresh-discovery.js';
import { ShotgunSurferMemoryRefreshDiscoverySession } from '../../adapters/surfer-shotgun-bridge/src/memory-refresh-discovery.js';
import type {
  SurferMemoryRefreshDiscoverySession,
  SurferMemoryRefreshDiscoveryPort,
} from '../../packages/contracts/src/surfer-memory-refresh-discovery.js';
import { SurferDirectiveScenarioEvaluator } from '../../adapters/surfer-memory-query/src/index.js';
import { readFileSync } from 'node:fs';
import { SurferDirectiveMemoryCollectionService } from '../../modules/surfer-core/src/directive-memory-collection.js';
import { SurferDirectiveMemoryBatchRefreshService } from '../../modules/surfer-core/src/memory-batch-refresh.js';
import { ShotgunSurferMemoryBatchRefreshSession } from '../../adapters/surfer-shotgun-bridge/src/memory-batch-refresh.js';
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
  'Refresh impact discovery and durable metadata jobs on actual PostgreSQL',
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
    const discoveryPort = (p = pool) =>
      new ShotgunSurferMemoryRefreshDiscoverySession(new PostgresSurferSourceSession(p));
    const discovery = (p = pool, port: SurferMemoryRefreshDiscoveryPort = discoveryPort(p)) =>
      new SurferMemoryRefreshDiscoveryService(port);
    const scanRequest = { schemaVersion: '1.0.0', contract: 'surfer.memory-refresh-scan.v1' };
    const state = async (projectId: string) =>
      (
        await pool.query('SELECT payload FROM surfer_knowledge.space_state WHERE space_id=$1', [
          projectId,
        ])
      ).rows[0]?.payload ?? { artifacts: [] };
    const jobs = async (projectId: string) =>
      (await state(projectId)).artifacts.filter(
        (a: { domain: string }) => a.domain === 'surfer.memory-refresh-discovery.v1',
      );
    async function cohort(changed = true, sameSource = false, mode = 'NORMAL') {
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
      const c = await setup(fresh.cases[1]!, a.actual);
      if (['MULTISOURCE', 'QUERY'].includes(mode)) {
        const bridge = new ShotgunSurferSourceBridgeV2(a.sessions),
          source = new ShotgunSurferCognitiveSource(bridge);
        const cap = await bridge.capture(a.actual.request, {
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
          cap.basis,
          a.request.selections,
          (view) =>
            new SurferDirectiveExtractionCodecV3().decode(
              a.f.response,
              view,
              'AUTHORED_DISCOVERY_OLD',
              a.f.p.profile,
            )!,
        );
        a.request = { ...a.request, basis: cap.basis, packet };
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
      const aa = changed ? await revise(a, '9', custom ? ['owner'] : undefined) : null;
      const bb = changed ? (sameSource ? aa : await revise(b, '10')) : null;
      return { a, b, c, first, second, last, aa, bb };
    }
    it('reports an empty active memory without creating a job', async () => {
      const f = await createSurferSourceFixture(pool, principalId);
      const r = await discovery().scan(f.request, scanRequest);
      expect(r.status).toBe('EMPTY');
      expect(r.job).toBeNull();
      expect(await jobs(f.projectId)).toHaveLength(0);
    });
    it('does not queue unchanged memories or unrelated new Source changes', async () => {
      const f = await cohort(false);
      const before = await discovery().scan(f.a.actual.request, scanRequest);
      expect(before.status).toBe('UNCHANGED');
      expect(before.plan.retained).toHaveLength(3);
      await f.a.actual.source('unrelated fresh material');
      const after = await discovery().scan(f.a.actual.request, scanRequest);
      expect(after.planDigest).toBe(before.planDigest);
      expect(after.job).toBeNull();
      expect(await jobs(f.a.actual.projectId)).toHaveLength(0);
    });
    it('automatically identifies two changed Sources and persists metadata without changing the active snapshot', async () => {
      const f = await cohort(),
        r = await discovery().scan(f.a.actual.request, scanRequest);
      expect(r.status).toBe('REFRESH_REQUIRED');
      expect(r.plan.targets).toHaveLength(2);
      expect(r.plan.retained).toEqual([f.last.artifact]);
      expect(r.job).not.toBeNull();
      expect(r.modelCalls).toBe(0);
      const serialized = JSON.stringify(r);
      expect(serialized).not.toContain('공급');
      expect(serialized).not.toContain('packet');
      expect(serialized).not.toContain(f.a.actual.request.sessionToken);
      const stored = (await jobs(f.a.actual.projectId))[0];
      expect(stored.payload.basis.sources).toHaveLength(2);
      expect(
        stored.payload.basis.dependencies.map((d: { artifact: unknown }) => d.artifact),
      ).toEqual([f.last.artifact]);
      const binding = await pool.query(
        'SELECT payload FROM surfer_knowledge.source_binding_v2 WHERE space_id=$1',
        [f.a.actual.projectId],
      );
      expect(binding.rows[0].payload.activeSnapshotId).toBe(f.last.snapshotId);
      expect((await consumer().ask(f.a.actual.request, measured(f.a))).answers).toEqual([]);
    });
    it('finds a single changed memory without a caller-supplied target list', async () => {
      const f = await cohort(false);
      await revise(f.a);
      const r = await discovery().scan(f.a.actual.request, scanRequest);
      expect(r.plan.targets.map((t) => t.memory)).toEqual([f.first.artifact]);
      expect(r.plan.retained).toHaveLength(2);
    });
    it('finds both memories of the same changed Source', async () => {
      const f = await cohort(true, true),
        r = await discovery().scan(f.a.actual.request, scanRequest);
      expect(r.plan.targets).toHaveLength(2);
      expect(new Set(r.plan.targets.map((t) => t.sourceId)).size).toBe(1);
      expect(r.plan.retained).toEqual([f.last.artifact]);
    });
    it('deduplicates repeated scans and loads the same preparation after a new connection', async () => {
      const f = await cohort(),
        a = await discovery().scan(f.a.actual.request, scanRequest),
        b = await discovery().scan(f.a.actual.request, scanRequest);
      expect(b.job).toEqual(a.job);
      expect(b.planDigest).toBe(a.planDigest);
      expect(b.replayed).toBe(true);
      expect(await jobs(f.a.actual.projectId)).toHaveLength(1);
      const restart = new Pool({ connectionString: target, max: 2 });
      try {
        const loaded = await discovery(restart).load(f.a.actual.request, a.job);
        expect(loaded.status).toBe('CURRENT');
        expect(loaded.job).toEqual(a.job);
        if (loaded.status !== 'CURRENT') throw Error('fixture');
        expect(loaded.requires).toBe('CURRENT_SOURCE_SELECTION_AND_IMMUTABLE_TASK');
      } finally {
        await restart.end();
      }
    });
    it('deduplicates competing scans to one stored job', async () => {
      const f = await cohort();
      const runs = await Promise.allSettled([
        discovery().scan(f.a.actual.request, scanRequest),
        discovery().scan(f.a.actual.request, scanRequest),
      ]);
      expect(runs.some((r) => r.status === 'fulfilled')).toBe(true);
      expect(await jobs(f.a.actual.projectId)).toHaveLength(1);
      expect((await discovery().scan(f.a.actual.request, scanRequest)).replayed).toBe(true);
    });
    it('blocks an old job after another Source revision and creates a different preparation', async () => {
      const f = await cohort(),
        first = await discovery().scan(f.a.actual.request, scanRequest);
      await revise(f.a, '11');
      const old = await discovery().load(f.a.actual.request, first.job);
      expect(old.status).toBe('UNAVAILABLE');
      expect(old.job).toBeNull();
      const next = await discovery().scan(f.a.actual.request, scanRequest);
      expect(next.job).not.toEqual(first.job);
      expect(await jobs(f.a.actual.projectId)).toHaveLength(2);
    });
    it('supersedes the preparation after the normal batch refresh without reactivating the old snapshot', async () => {
      const f = await cohort(),
        r = await discovery().scan(f.a.actual.request, scanRequest);
      const refreshed = await new SurferDirectiveMemoryBatchRefreshService(
        new ShotgunSurferMemoryBatchRefreshSession(new PostgresSurferSourceSession(pool)),
        new SurferDirectiveScenarioEvaluator(),
      ).refresh(f.a.actual.request, {
        schemaVersion: '1.0.0',
        contract: 'surfer.memory-batch-refresh.v1',
        operationId: randomUUID(),
        expectedActiveSnapshotId: f.last.snapshotId,
        targets: [
          {
            replaces: f.first.artifact,
            basis: f.aa!.basis,
            selections: f.aa!.selections,
            packet: f.aa!.packet,
          },
          {
            replaces: f.second.artifact,
            basis: f.bb!.basis,
            selections: f.bb!.selections,
            packet: f.bb!.packet,
          },
        ],
      });
      const loaded = await discovery().load(f.a.actual.request, r.job);
      expect(loaded.status).toBe('SUPERSEDED');
      expect(loaded.job).toBeNull();
      const next = await discovery().scan(f.a.actual.request, scanRequest);
      expect(next.status).toBe('UNCHANGED');
      expect(next.plan.snapshot?.snapshotId).toBe(refreshed.snapshotId);
    });
    for (const mode of ['MULTISOURCE', 'QUERY', 'WEAKER_SCOPE'])
      it(
        'blocks the whole job for ' + mode + ' rather than silently omitting a memory',
        async () => {
          const f = await cohort(true, false, mode),
            r = await discovery().scan(f.a.actual.request, scanRequest);
          expect(r.status).toBe('BLOCKED');
          expect(r.job).toBeNull();
          expect(r.plan.blocked.length).toBeGreaterThan(0);
          expect(await jobs(f.a.actual.projectId)).toHaveLength(0);
        },
      );
    it('blocks unavailable Source material instead of rebinding old selectors', async () => {
      const f = await cohort();
      await f.a.actual.source('unindexed replacement', {
        sourceId: f.a.stored.sourceId,
        indexed: false,
      });
      const r = await discovery().scan(f.a.actual.request, scanRequest);
      expect(r.status).toBe('BLOCKED');
      expect(r.plan.blocked.some((b) => b.reason === 'SOURCE_UNAVAILABLE')).toBe(true);
      expect(r.job).toBeNull();
    });
    for (const change of ['PROJECT_REVISION', 'MEMBERSHIP', 'RESET'])
      it('does not produce a usable job after authority change ' + change, async () => {
        const f = await cohort();
        if (change === 'PROJECT_REVISION')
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
        if (change === 'MEMBERSHIP')
          await expect(discovery().scan(f.a.actual.request, scanRequest)).rejects.toBeDefined();
        else {
          const r = await discovery().scan(f.a.actual.request, scanRequest);
          expect(r.status).not.toBe('REFRESH_REQUIRED');
          expect(r.job).toBeNull();
        }
        expect(await jobs(f.a.actual.projectId)).toHaveLength(0);
      });
    it('refuses more than eight changed target memories as one job', async () => {
      const a = await setup(fresh.cases[0]!);
      let active: string | null = null;
      for (let i = 0; i < 9; i++)
        active = (
          await service().remember(a.actual.request, {
            ...a.request,
            memoryId: 'many:' + i,
            operationId: randomUUID(),
            expectedActiveSnapshotId: active,
          })
        ).snapshotId;
      await revise(a);
      const r = await discovery().scan(a.actual.request, scanRequest);
      expect(r.status).toBe('BLOCKED');
      expect(r.plan.targets).toHaveLength(9);
      expect(r.plan.blocked).toContainEqual({ memory: null, reason: 'BATCH_CAPACITY' });
      expect(r.job).toBeNull();
    });
    it('rolls back a failed job append and allows an unchanged retry', async () => {
      const f = await cohort(),
        base = discoveryPort();
      const broken: SurferMemoryRefreshDiscoveryPort = {
        withDiscoverySession: (actor, apply) =>
          base.withDiscoverySession(actor, (s) =>
            apply({
              ...s,
              commit: async () => {
                throw Error('injected job write failure');
              },
            }),
          ),
      };
      await expect(discovery(pool, broken).scan(f.a.actual.request, scanRequest)).rejects.toThrow(
        'injected',
      );
      expect(await jobs(f.a.actual.projectId)).toHaveLength(0);
      expect((await discovery().scan(f.a.actual.request, scanRequest)).job).not.toBeNull();
    });
    it('rejects an ordinary interpretation as a refresh job', async () => {
      const f = await cohort(false);
      await expect(discovery().load(f.a.actual.request, f.first.artifact)).rejects.toThrow(
        'Invalid refresh discovery artifact',
      );
    });
    it('does not let a discovery capability escape its Source transaction', async () => {
      const f = await cohort();
      let escaped: SurferMemoryRefreshDiscoverySession | undefined;
      await discoveryPort().withDiscoverySession(f.a.actual.request, async (s) => {
        escaped = s;
      });
      await expect(escaped!.discoverActive()).rejects.toBeDefined();
    });
    it('blocks a previously saved preparation after a project authority revision while preserving history', async () => {
      const f = await cohort(),
        saved = await discovery().scan(f.a.actual.request, scanRequest);
      await pool.query('UPDATE project_admin.projects SET revision=revision+1 WHERE id=$1', [
        f.a.actual.projectId,
      ]);
      const loaded = await discovery().load(f.a.actual.request, saved.job);
      expect(loaded.status).toBe('UNAVAILABLE');
      expect(loaded.job).toBeNull();
      expect(await jobs(f.a.actual.projectId)).toHaveLength(1);
    });
    it('does not expose a saved job to a different project context', async () => {
      const f = await cohort(),
        saved = await discovery().scan(f.a.actual.request, scanRequest),
        other = await createSurferSourceFixture(pool, principalId);
      await expect(discovery().load(other.request, saved.job)).rejects.toBeDefined();
      expect(await jobs(other.projectId)).toHaveLength(0);
    });
  },
);
