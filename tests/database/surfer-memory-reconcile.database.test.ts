import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { createSurferMemoryReconciler } from '../../adapters/surfer-document-memory/src/reconcile.js';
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
describe.skipIf(!target)('Bounded reconciliation orchestration on actual PostgreSQL', () => {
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
        recipes.push((await memoryOwner.register(a.actual.request, { memory: m.artifact })).recipe);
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

  const trigger = { schemaVersion: '1.0.0', contract: 'surfer.memory-reconcile.v1' };
  const resumeInput = (prepared: unknown) => ({
    schemaVersion: '1.0.0',
    contract: 'surfer.memory-reconcile-resume.v1',
    prepared,
  });
  function connect(f: Awaited<ReturnType<typeof arrange>>, sessions = f.a.sessions) {
    return createSurferMemoryReconciler({
      sessions,
      scenarios: new SurferDirectiveScenarioEvaluator(),
      ledger: new SurferExecutionLedger(f.store, {
        ...f.provider.policy,
        allowedSpaceIds: [f.a.actual.projectId],
      }),
      gateway: f.provider.gateway,
      profile: f.provider.profile,
      runId: f.provider.task.runId,
    });
  }
  it('returns EMPTY for an authenticated empty project without creating work', async () => {
    const f = await arrange(1, false),
      empty = await createSurferSourceFixture(pool, principalId);
    const r = await connect(f).cycle(empty.request, trigger);
    expect(r.status).toBe('EMPTY');
    expect(f.provider.control.sends).toBe(0);
  });
  it('returns UNCHANGED without extra artifacts, preparation, or sends', async () => {
    const f = await arrange(1, false),
      before = await state(f.a.actual.projectId);
    expect((await connect(f).cycle(f.a.actual.request, trigger)).status).toBe('UNCHANGED');
    expect((await state(f.a.actual.projectId)).artifacts).toEqual(before.artifacts);
    expect(f.provider.control.sends).toBe(0);
  });
  it('discovers and refreshes one change without a caller supplied job or task, then replays after restart', async () => {
    const f = await arrange(1);
    f.provider.response.rawText = f.revised[0]!.model.response.rawText;
    const r = await connect(f).cycle(f.a.actual.request, trigger);
    expect(r.status).toBe('COMPLETED');
    if (!('receipt' in r)) throw Error('completion');
    expect(r.receipt!.memoryCount).toBe(2);
    expect(r.receipt!.artifacts[0]!.revision).toBe(2);
    expect(JSON.stringify(r)).not.toContain(f.a.actual.request.sessionToken);
    expect(JSON.stringify(r)).not.toContain('공급');
    expect('executions' in r).toBe(false);
    expect((await consumer().ask(f.a.actual.request, measured(f.a))).answers[0]?.outcome).toBe(
      'NOT_TRIGGERED',
    );
    const restart = new Pool({ connectionString: target, max: 2 });
    try {
      const other = connect(f, new PostgresSurferSourceSession(restart));
      const replay = await other.resume(f.a.actual.request, resumeInput(r.prepared));
      expect(replay).toEqual({ ...r, job: null, replayed: true });
      expect((await other.cycle(f.a.actual.request, trigger)).status).toBe('UNCHANGED');
      expect(f.provider.control.sends).toBe(1);
    } finally {
      await restart.end();
    }
  });
  it('uses the same immutable batch preparation to refresh both targets and retain the sibling', async () => {
    const f = await arrange(),
      p = await prepared(f);
    const r = await connect(f).cycle(f.a.actual.request, trigger);
    expect(r.status).toBe('COMPLETED');
    if (!('receipt' in r)) throw Error('completion');
    expect(r.prepared).toEqual(p.result.prepared);
    expect(r.receipt!.artifacts).toHaveLength(2);
    expect(r.receipt!.memoryCount).toBe(3);
    expect(f.provider.control.sends).toBe(2);
  });
  it('uses automatically published next recipes for a second source change', async () => {
    const f = await arrange(1);
    f.provider.response.rawText = f.revised[0]!.model.response.rawText;
    const first = await connect(f).cycle(f.a.actual.request, trigger);
    const next = await revise(f.a, '11');
    f.provider.response.rawText = next.model.response.rawText;
    const second = await connect(f).cycle(f.a.actual.request, trigger);
    if (!('receipt' in first) || !('receipt' in second)) throw Error('completion');
    expect(second.receipt!.artifacts[0]!.revision).toBe(3);
    expect(second.prepared).not.toEqual(first.prepared);
    expect(f.provider.control.sends).toBe(2);
  });
  it('returns INCOMPLETE on UNKNOWN and does not resend on cycle or explicit resume', async () => {
    const f = await arrange(1);
    f.provider.control.generateError = true;
    const r = await connect(f).cycle(f.a.actual.request, trigger);
    expect(r.status).toBe('INCOMPLETE');
    if (!('prepared' in r)) throw Error('prepared');
    f.provider.control.generateError = false;
    expect((await connect(f).cycle(f.a.actual.request, trigger)).status).toBe('INCOMPLETE');
    expect((await connect(f).resume(f.a.actual.request, resumeInput(r.prepared))).status).toBe(
      'INCOMPLETE',
    );
    expect(f.provider.control.sends).toBe(1);
  });
  it('fails preparation without dispatch if a recipe was not registered while current', async () => {
    const f = await arrange(1, true, false);
    await expect(connect(f).cycle(f.a.actual.request, trigger)).rejects.toThrow('recipe');
    expect(f.provider.control.sends).toBe(0);
  });
  it('does not silently select wider ambiguous evidence', async () => {
    const f = await arrange(1, false);
    await f.a.actual.source('😀 ' + fresh.cases[0]!.text + ' ' + fresh.cases[0]!.text, {
      sourceId: f.a.stored.sourceId,
    });
    await expect(connect(f).cycle(f.a.actual.request, trigger)).rejects.toThrow('scope');
    expect(f.provider.control.sends).toBe(0);
  });
  it('does not rebind a saved job to a different server run', async () => {
    const f = await arrange(1);
    await prepared(f);
    f.provider.task.runId = 'another-run';
    await expect(connect(f).cycle(f.a.actual.request, trigger)).rejects.toThrow(
      'immutable execution context',
    );
    expect(f.provider.control.sends).toBe(0);
  });
  it('rejects a source change after preparation when explicitly resumed', async () => {
    const f = await arrange(1),
      p = await prepared(f);
    await revise(f.a, '12');
    await expect(
      connect(f).resume(f.a.actual.request, resumeInput(p.result.prepared)),
    ).rejects.toBeDefined();
    expect(f.provider.control.sends).toBe(0);
  });
  it('blocks an unavailable source without sending and rechecks revoked membership on resume', async () => {
    const f = await arrange(1),
      p = await prepared(f);
    await f.a.actual.source('unindexed replacement', {
      sourceId: f.a.stored.sourceId,
      indexed: false,
    });
    const r = await connect(f).cycle(f.a.actual.request, trigger);
    expect(r.status).toBe('BLOCKED');
    await pool.query(
      'DELETE FROM auth.project_memberships WHERE project_id=$1 AND principal_id=$2',
      [f.a.actual.projectId, principalId],
    );
    await expect(
      connect(f).resume(f.a.actual.request, resumeInput(p.result.prepared)),
    ).rejects.toBeDefined();
    expect(f.provider.control.sends).toBe(0);
  });
});
