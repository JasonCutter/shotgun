import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { ShotgunSurferMemoryRefreshWork } from '../../adapters/surfer-shotgun-bridge/src/memory-refresh-work.js';
import { SurferMemoryRefreshWorker } from '../../adapters/surfer-document-memory/src/refresh-work.js';
import { providerFixture } from '../helpers/surfer-provider-contracts.js';
import { InMemorySurferExecutionStore } from '../../adapters/surfer-execution-in-memory/src/index.js';
import { SurferExecutionLedger } from '../../modules/surfer-execution/src/index.js';
import type { SurferSourceSessionPortV2 } from '../../packages/contracts/src/surfer-source-binding-v2.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { SurferMemoryRefreshDiscoveryService } from '../../modules/surfer-core/src/memory-refresh-discovery.js';
import { ShotgunSurferMemoryRefreshDiscoverySession } from '../../adapters/surfer-shotgun-bridge/src/memory-refresh-discovery.js';
import { SurferDirectiveScenarioEvaluator } from '../../adapters/surfer-memory-query/src/index.js';
import { readFileSync } from 'node:fs';
import { SurferDirectiveMemoryCollectionService } from '../../modules/surfer-core/src/directive-memory-collection.js';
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
  'Registered recipe and prepared refresh worker on actual PostgreSQL',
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
    const owner = (sessions: SurferSourceSessionPortV2 = new PostgresSurferSourceSession(pool)) =>
      new ShotgunSurferMemoryRefreshWork(sessions, new SurferDirectiveScenarioEvaluator());
    const discovery = () =>
      new SurferMemoryRefreshDiscoveryService(
        new ShotgunSurferMemoryRefreshDiscoverySession(new PostgresSurferSourceSession(pool)),
      );
    const state = async (projectId: string) =>
      (
        await pool.query('SELECT payload FROM surfer_knowledge.space_state WHERE space_id=$1', [
          projectId,
        ])
      ).rows[0].payload;
    async function arrange(count = 2, change = true, register = true, sameSource = false) {
      const a = await setup(fresh.cases[0]!),
        fixtures = [a];
      if (count === 2)
        fixtures.push(
          sameSource
            ? {
                ...a,
                request: {
                  ...a.request,
                  memoryId: 'memory:' + randomUUID(),
                  operationId: randomUUID(),
                },
              }
            : await setup(
                {
                  ...fresh.cases[0]!,
                  text: fresh.cases[0]!.text.replace('V28', 'V29'),
                  entity: 'V29',
                },
                a.actual,
              ),
        );
      const c = await setup(fresh.cases[1]!, a.actual),
        memories = [];
      let active: string | null = null;
      for (const item of [...fixtures, c]) {
        const memory = await service().remember(a.actual.request, {
          ...item.request,
          expectedActiveSnapshotId: active,
        });
        active = memory.snapshotId;
        memories.push(memory);
      }
      const memoryOwner = owner(),
        recipes = [];
      if (register)
        for (const m of memories.slice(0, count))
          recipes.push(
            (await memoryOwner.register(a.actual.request, { memory: m.artifact })).recipe,
          );
      const revised: Awaited<ReturnType<typeof revise>>[] = [];
      if (change)
        for (const [index, item] of fixtures.entries())
          revised.push(
            sameSource && index === 1 ? revised[0]! : await revise(item, index === 0 ? '9' : '10'),
          );
      const store = new InMemorySurferExecutionStore(),
        provider = providerFixture(store);
      provider.profile.promptRevision = 'surfer-directive-role-catalog-v3';
      return {
        a,
        c,
        fixtures,
        memories,
        active,
        owner: memoryOwner,
        recipes,
        revised,
        store,
        provider,
      };
    }
    async function prepared(f: Awaited<ReturnType<typeof arrange>>) {
      const job = await discovery().scan(f.a.actual.request, {
        schemaVersion: '1.0.0',
        contract: 'surfer.memory-refresh-scan.v1',
      });
      if (!job.job) throw Error('job fixture');
      const request = {
        job: job.job,
        runId: f.provider.task.runId,
        profileDigest: surferDigest(f.provider.profile),
      };
      const result = await f.owner.prepare(f.a.actual.request, request),
        work = await f.owner.read(f.a.actual.request, result.prepared);
      const sorted = work.targets.map(
        (t) =>
          f.revised[f.memories.findIndex((m) => m.artifact.artifactId === t.replaces.artifactId)]!,
      );
      const startingSends = f.provider.control.sends;
      f.provider.control.onGenerate = () => {
        f.provider.response.rawText =
          sorted[f.provider.control.sends - startingSends - 1]!.model.response.rawText;
      };
      const source = new ShotgunSurferCognitiveSource(
        new ShotgunSurferSourceBridgeV2(new PostgresSurferSourceSession(pool)),
      );
      const ledger = new SurferExecutionLedger(f.store, {
        ...f.provider.policy,
        allowedSpaceIds: [f.a.actual.projectId],
      });
      const worker = new SurferMemoryRefreshWorker(
        f.owner,
        source,
        ledger,
        f.provider.gateway,
        f.provider.profile,
      );
      return { job, request, result, work, worker, source, ledger };
    }
    it('registers a recipe only for a current whole Evidence memory and replays it', async () => {
      const f = await arrange(1, false);
      expect(
        await f.owner.register(f.a.actual.request, { memory: f.memories[0]!.artifact }),
      ).toEqual({ recipe: f.recipes[0], replayed: true });
      const st = await state(f.a.actual.projectId);
      expect(
        st.artifacts.filter(
          (a: { domain: string }) => a.domain === 'surfer.memory-refresh-recipe.v1',
        ),
      ).toHaveLength(1);
      const binding = await pool.query(
        'SELECT payload FROM surfer_knowledge.source_binding_v2 WHERE space_id=$1',
        [f.a.actual.projectId],
      );
      expect(binding.rows[0].payload.activeSnapshotId).toBe(f.active);
    });
    it('does not backfill a missing recipe from a stale memory', async () => {
      const f = await arrange(1, true, false);
      await expect(
        f.owner.register(f.a.actual.request, { memory: f.memories[0]!.artifact }),
      ).rejects.toBeDefined();
      await expect(prepared(f)).rejects.toThrow('recipe');
      expect(f.provider.control.sends).toBe(0);
    });
    it('prepares current selectors and fixed task IDs without exposing historical guards or session tokens', async () => {
      const f = await arrange();
      f.provider.task.runId = randomUUID();
      const p = await prepared(f);
      expect(p.work.operationId.length).toBeLessThanOrEqual(80);
      expect(p.work.targets).toHaveLength(2);
      for (const [i, t] of p.work.targets.entries()) {
        expect(t.task.operationId).toBe(p.work.operationId + ':extract:' + i);
        expect(t.task.operationId.startsWith('semantic:' + t.task.runId + ':')).toBe(true);
        const old =
          f.fixtures[f.memories.findIndex((m) => m.artifact.artifactId === t.replaces.artifactId)]!
            .request.selections[0]!;
        expect(t.task.selections[0]!.evidenceId).not.toBe(old.evidenceId);
        expect(t.task.basis.dependencies).toEqual([]);
      }
      expect(JSON.stringify(p.work)).not.toContain('공급');
      expect(JSON.stringify(p.work)).not.toContain(f.a.actual.request.sessionToken);
      expect(await f.owner.prepare(f.a.actual.request, p.request)).toEqual({
        ...p.result,
        replayed: true,
      });
    });
    it('refuses a different run/profile for an already prepared discovery job', async () => {
      const f = await arrange(1),
        p = await prepared(f);
      await expect(
        f.owner.prepare(f.a.actual.request, { ...p.request, runId: 'another-run' }),
      ).rejects.toThrow('execution context');
      await expect(
        f.owner.prepare(f.a.actual.request, {
          ...p.request,
          profileDigest: surferDigest('another-profile'),
        }),
      ).rejects.toThrow('execution context');
      expect(f.provider.control.sends).toBe(0);
    });
    it('executes two prepared interpretations and atomically renews memory recipes and completion', async () => {
      const f = await arrange(),
        p = await prepared(f),
        r = await p.worker.run(f.a.actual.request, p.result.prepared);
      expect(r.status).toBe('COMPLETED');
      expect(r.receipt?.artifacts.map((a) => a.revision)).toEqual([2, 2]);
      expect(r.receipt?.nextRecipes).toHaveLength(2);
      expect(r.receipt?.memoryCount).toBe(3);
      expect(f.provider.control.sends).toBe(2);
      for (const item of f.fixtures)
        expect((await consumer().ask(f.a.actual.request, measured(item))).answers[0]?.outcome).toBe(
          'NOT_TRIGGERED',
        );
      const loaded = await discovery().load(f.a.actual.request, p.job.job);
      expect(loaded.status).toBe('SUPERSEDED');
    });
    it('uses the existing singleton refresh owner for one prepared target', async () => {
      const f = await arrange(1),
        p = await prepared(f),
        r = await p.worker.run(f.a.actual.request, p.result.prepared);
      expect(r.receipt?.artifacts).toHaveLength(1);
      expect(r.receipt?.memoryCount).toBe(2);
      expect(f.provider.control.sends).toBe(1);
    });
    it('supports two memories of one Source without broadening either recipe', async () => {
      const f = await arrange(2, true, true, true),
        p = await prepared(f),
        r = await p.worker.run(f.a.actual.request, p.result.prepared);
      expect(r.receipt?.artifacts).toHaveLength(2);
      expect(new Set(p.work.targets.map((t) => t.task.basis.sources[0]!.sourceId)).size).toBe(1);
      expect(f.provider.control.sends).toBe(2);
    });
    it('replays completion after a new connection without another provider send or snapshot activation', async () => {
      const f = await arrange(1),
        p = await prepared(f),
        first = await p.worker.run(f.a.actual.request, p.result.prepared);
      const added = await setup(fresh.cases[3]!, f.a.actual),
        latest = await service().remember(f.a.actual.request, {
          ...added.request,
          expectedActiveSnapshotId: first.receipt!.snapshotId,
        });
      const restart = new Pool({ connectionString: target, max: 2 });
      try {
        const other = new SurferMemoryRefreshWorker(
          owner(new PostgresSurferSourceSession(restart)),
          p.source,
          p.ledger,
          f.provider.gateway,
          f.provider.profile,
        );
        const replay = await other.run(f.a.actual.request, p.result.prepared);
        expect(replay.replayed).toBe(true);
        expect(replay.receipt).toEqual(first.receipt);
        expect(f.provider.control.sends).toBe(1);
        const current = await discovery().scan(f.a.actual.request, {
          schemaVersion: '1.0.0',
          contract: 'surfer.memory-refresh-scan.v1',
        });
        expect(current.plan.snapshot?.snapshotId).toBe(latest.snapshotId);
      } finally {
        await restart.end();
      }
    });
    it('automatically registers the next revision recipe for a second Source change cycle', async () => {
      const f = await arrange(1),
        p = await prepared(f);
      await p.worker.run(f.a.actual.request, p.result.prepared);
      const next = await revise(f.a, '11');
      f.revised[0] = next;
      const second = await prepared(f),
        r = await second.worker.run(f.a.actual.request, second.result.prepared);
      expect(r.receipt?.artifacts[0]!.revision).toBe(3);
      expect(f.provider.control.sends).toBe(2);
    });
    it('does not run a prepared task after the Source changes again', async () => {
      const f = await arrange(1),
        p = await prepared(f);
      await revise(f.a, '12');
      await expect(p.worker.run(f.a.actual.request, p.result.prepared)).rejects.toBeDefined();
      expect(f.provider.control.sends).toBe(0);
    });
    it('blocks ambiguous current Evidence before creating immutable tasks or calling the provider', async () => {
      const f = await arrange(1, false);
      await f.a.actual.source('😀 ' + fresh.cases[0]!.text + ' ' + fresh.cases[0]!.text, {
        sourceId: f.a.stored.sourceId,
      });
      await expect(prepared(f)).rejects.toThrow('scope');
      expect(f.provider.control.sends).toBe(0);
      expect(
        (await state(f.a.actual.projectId)).artifacts.filter(
          (a: { domain: string }) => a.domain === 'surfer.memory-refresh-work.v1',
        ),
      ).toHaveLength(0);
    });
    it('refuses a partial-span recipe rather than widening it to the whole document', async () => {
      const a = await setup(fresh.cases[0]!),
        selection = { ...a.request.selections[0]!, start: 2 };
      const source = new ShotgunSurferCognitiveSource(
          new ShotgunSurferSourceBridgeV2(new PostgresSurferSourceSession(pool)),
        ),
        view = await source.observe(a.actual.request, {
          schemaVersion: '1.0.0',
          selections: [selection],
        });
      const packet = new SurferDirectiveExtractionCodecV3().decode(
        a.f.response,
        view,
        'AUTHORED_PARTIAL_RECIPE',
        a.f.p.profile,
      )!;
      const stored = await service().remember(a.actual.request, {
        ...a.request,
        basis: view.basis,
        selections: [selection],
        packet,
      });
      await expect(owner().register(a.actual.request, { memory: stored.artifact })).rejects.toThrow(
        'whole unique Evidence',
      );
    });
    it('rejects the wrong registered subject/action even when a model packet grounds in the current unit', async () => {
      const f = await arrange(1, false);
      const text =
        fresh.cases[0]!.text.replace('7 bar', '9 bar') + ' 별도 장치 V99는 경고를 표시해야 한다.';
      f.revised.push({
        ...(await revise(f.a)),
        model: memoryFixture({
          ...fresh.cases[0]!,
          text,
          entity: 'V99',
          operation: '경고를 표시',
          condition: undefined,
        }),
      });
      await f.a.actual.source('😀 ' + text, { sourceId: f.a.stored.sourceId });
      const p = await prepared(f);
      await expect(p.worker.run(f.a.actual.request, p.result.prepared)).rejects.toThrow('identity');
      expect(f.provider.control.sends).toBe(1);
      expect(
        (await state(f.a.actual.projectId)).artifacts.filter(
          (a: { kind: string; revision: number }) =>
            a.kind === 'INTERPRETATION' && a.revision === 2,
        ),
      ).toHaveLength(0);
    });
    it('does not duplicate unknown sends when an incomplete work item is called again', async () => {
      const f = await arrange(1),
        p = await prepared(f);
      f.provider.control.generateError = true;
      expect((await p.worker.run(f.a.actual.request, p.result.prepared)).status).toBe('INCOMPLETE');
      expect((await p.worker.run(f.a.actual.request, p.result.prepared)).status).toBe('INCOMPLETE');
      expect(f.provider.control.sends).toBe(1);
    });
    it('rolls all memory and recipe writes back if the final completion write fails, then reuses checkpointed outputs', async () => {
      const f = await arrange(),
        p = await prepared(f),
        base = new PostgresSurferSourceSession(pool);
      let fail = true;
      const broken: SurferSourceSessionPortV2 = {
        withSnapshotV2: (request, apply) =>
          base.withSnapshotV2(request, (s) =>
            apply({
              ...s,
              store: {
                transaction: (space, fn) =>
                  s.store.transaction(space, (st) => {
                    const n = st.artifacts.filter(
                        (a) => a.domain === 'surfer.memory-refresh-completion.v1',
                      ).length,
                      result = fn(st);
                    if (
                      fail &&
                      st.artifacts.filter((a) => a.domain === 'surfer.memory-refresh-completion.v1')
                        .length > n
                    )
                      throw Error('injected completion write');
                    return result;
                  }),
              },
            }),
          ),
      };
      const worker = new SurferMemoryRefreshWorker(
          owner(broken),
          p.source,
          p.ledger,
          f.provider.gateway,
          f.provider.profile,
        ),
        before = await state(f.a.actual.projectId);
      await expect(worker.run(f.a.actual.request, p.result.prepared)).rejects.toThrow('injected');
      const after = await state(f.a.actual.projectId);
      expect(after.artifacts).toEqual(before.artifacts);
      expect(after.snapshots).toEqual(before.snapshots);
      fail = false;
      const recovered = await worker.run(f.a.actual.request, p.result.prepared);
      expect(recovered.status).toBe('COMPLETED');
      expect(recovered.executions.every((e) => e.replayed)).toBe(true);
      expect(f.provider.control.sends).toBe(2);
    });
    it('never holds a Source transaction during provider generation', async () => {
      const f = await arrange(1),
        p = await prepared(f),
        base = new PostgresSurferSourceSession(pool);
      let active = 0;
      const tracking: SurferSourceSessionPortV2 = {
        withSnapshotV2: async (request, apply) => {
          active++;
          try {
            return await base.withSnapshotV2(request, apply);
          } finally {
            active--;
          }
        },
      };
      const old = f.provider.control.onGenerate;
      f.provider.control.onGenerate = () => {
        expect(active).toBe(0);
        old();
      };
      const worker = new SurferMemoryRefreshWorker(
        owner(tracking),
        new ShotgunSurferCognitiveSource(new ShotgunSurferSourceBridgeV2(tracking)),
        p.ledger,
        f.provider.gateway,
        f.provider.profile,
      );
      expect((await worker.run(f.a.actual.request, p.result.prepared)).status).toBe('COMPLETED');
    });
    it('refuses a saved task from another project or a changed provider profile before sending', async () => {
      const f = await arrange(1),
        p = await prepared(f),
        other = await createSurferSourceFixture(pool, principalId);
      await expect(p.worker.run(other.request, p.result.prepared)).rejects.toBeDefined();
      const changed = new SurferMemoryRefreshWorker(
        f.owner,
        p.source,
        p.ledger,
        f.provider.gateway,
        { ...f.provider.profile, promptRevision: 'another-profile' },
      );
      await expect(changed.run(f.a.actual.request, p.result.prepared)).rejects.toThrow('profile');
      expect(f.provider.control.sends).toBe(0);
    });
    it('rejects different packets on completion replay', async () => {
      const f = await arrange(1),
        p = await prepared(f),
        r = await p.worker.run(f.a.actual.request, p.result.prepared);
      const frames = r.executions.map((e) => structuredClone(e.frame!));
      frames[0]!.meaning!.action.evidenceQuote = 'fabricated';
      await expect(
        f.owner.complete(f.a.actual.request, { prepared: p.result.prepared, frames }),
      ).rejects.toThrow('packets differ');
    });
  },
);
