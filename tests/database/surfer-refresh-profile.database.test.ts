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
import { Session, type Profiler } from 'node:inspector';
import { mkdir, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import path from 'node:path';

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
describe.skipIf(!target)('Diagnostic-only refresh work performance on actual PostgreSQL', () => {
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
  let phase = 'setup';
  const operations: Record<string, { calls: number; elapsedMs: number }> = {};
  const sql: Record<string, number> = {};
  function tracedPool(): Pool {
    return new Proxy(pool, {
      get(target, key) {
        if (key === 'connect')
          return async () => {
            const client = await target.connect();
            return new Proxy(client, {
              get(connection, property) {
                if (property === 'query')
                  return (...args: unknown[]) => {
                    const statement = typeof args[0] === 'string' ? args[0] : '';
                    const table = statement.includes('surfer_knowledge.space_state')
                      ? 'knowledge'
                      : statement.includes('surfer_knowledge.source_binding_v2')
                        ? 'binding'
                        : 'other';
                    const kind = statement.trim().split(/\s/)[0]?.toUpperCase() ?? 'UNKNOWN';
                    const label = phase + ':' + table + ':' + kind;
                    sql[label] = (sql[label] ?? 0) + 1;
                    return Reflect.apply(connection.query, connection, args);
                  };
                const value = Reflect.get(connection, property);
                return typeof value === 'function' ? value.bind(connection) : value;
              },
            });
          };
        const value = Reflect.get(target, key);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
  }
  async function timed<T>(name: string, apply: () => Promise<T>) {
    const key = phase + ':' + name,
      t = performance.now();
    try {
      return await apply();
    } finally {
      const r = (operations[key] ??= { calls: 0, elapsedMs: 0 });
      r.calls++;
      r.elapsedMs += performance.now() - t;
    }
  }
  function trackedSessions(): SurferSourceSessionPortV2 {
    const base = new PostgresSurferSourceSession(tracedPool());
    return {
      withSnapshotV2: (request, apply) =>
        timed('snapshot', () =>
          base.withSnapshotV2(request, (s) =>
            apply({
              ...s,
              store: {
                transaction: (space, fn) =>
                  timed('knowledge', () => s.store.transaction(space, fn)),
              },
              bindingStore: {
                transaction: (space, fn) =>
                  timed('binding', () => s.bindingStore.transaction(space, fn)),
              },
              readMaterialV2: (id) => timed('material', () => s.readMaterialV2(id)),
              readContentProofV2: (id) => timed('proof', () => s.readContentProofV2(id)),
            }),
          ),
        ),
    };
  }
  const owner = (sessions: SurferSourceSessionPortV2 = trackedSessions()) =>
    new ShotgunSurferMemoryRefreshWork(sessions, new SurferDirectiveScenarioEvaluator());
  const discovery = () =>
    new SurferMemoryRefreshDiscoveryService(
      new ShotgunSurferMemoryRefreshDiscoverySession(trackedSessions()),
    );
  const _state = async (projectId: string) =>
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
      new ShotgunSurferSourceBridgeV2(trackedSessions()),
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
  it('records a bounded diagnostic without adding another functional sample', async () => {
    const label = process.env.SURFER_PROFILE_LABEL ?? 'baseline';
    if (!/^[a-z0-9-]{1,40}$/.test(label)) throw Error('Invalid diagnostic label');
    const directory = path.resolve('.data/surfer-refresh-profile-postgres');
    await mkdir(directory, { recursive: true });
    const session = new Session();
    session.connect();
    const command = <T>(method: string, params: Record<string, unknown> = {}) =>
      new Promise<T>((resolve, reject) =>
        session.post(method, params, (error, result) =>
          error ? reject(error) : resolve(result as T),
        ),
      );
    const spans: Record<string, { wallMs: number; cpuUserMs: number; cpuSystemMs: number }> = {};
    async function span<T>(name: string, apply: () => Promise<T>) {
      phase = name;
      const start = performance.now(),
        cpu = process.cpuUsage();
      try {
        return await apply();
      } finally {
        const used = process.cpuUsage(cpu);
        spans[name] = {
          wallMs: performance.now() - start,
          cpuUserMs: used.user / 1000,
          cpuSystemMs: used.system / 1000,
        };
      }
    }
    await command('Profiler.enable');
    await command('Profiler.setSamplingInterval', { interval: 1000 });
    await command('Profiler.start');
    let cpuProfile: Profiler.Profile | undefined;
    try {
      const f = await span('fixture', () => arrange());
      const p = await span('prepare', () => prepared(f));
      const result = await span('worker', () =>
        p.worker.run(f.a.actual.request, p.result.prepared),
      );
      expect(result.status).toBe('COMPLETED');
      expect(result.receipt?.artifacts.map((a) => a.revision)).toEqual([2, 2]);
      expect(result.receipt?.memoryCount).toBe(3);
      expect(f.provider.control.sends).toBe(2);
      const replay = await span('replay', () =>
        p.worker.run(f.a.actual.request, p.result.prepared),
      );
      expect(replay.replayed).toBe(true);
      expect(f.provider.control.sends).toBe(2);
      const answer = await span('query', () => consumer().ask(f.a.actual.request, measured(f.a)));
      expect(answer.answers[0]?.outcome).toBe('NOT_TRIGGERED');
    } finally {
      cpuProfile = (await command<{ profile: Profiler.Profile }>('Profiler.stop')).profile;
      session.disconnect();
      await writeFile(path.join(directory, label + '.cpuprofile'), JSON.stringify(cpuProfile));
    }
    const self = new Map<number, number>();
    for (const [i, id] of (cpuProfile.samples ?? []).entries())
      self.set(id, (self.get(id) ?? 0) + (cpuProfile.timeDeltas?.[i] ?? 0));
    const nodes = new Map(cpuProfile.nodes.map((n) => [n.id, n])),
      parents = new Map<number, number>();
    for (const n of cpuProfile.nodes)
      for (const child of n.children ?? []) parents.set(child, n.id);
    const relative = (value: string) =>
      value
        .replaceAll('\\', '/')
        .replace(/^file:\/\/\//, '')
        .split('?')[0]!
        .replace(process.cwd().replaceAll('\\', '/') + '/', '');
    const top = [...self.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 30)
      .map(([id, micros]) => {
        const stack = [];
        let cursor: number | undefined = id;
        for (let depth = 0; cursor !== undefined && depth < 30; depth++) {
          const n = nodes.get(cursor)!;
          stack.push({
            function: n.callFrame.functionName,
            file: relative(n.callFrame.url),
            line: n.callFrame.lineNumber + 1,
          });
          cursor = parents.get(cursor);
        }
        return { selfMs: micros / 1000, stack };
      });
    await writeFile(
      path.join(directory, label + '.json'),
      JSON.stringify(
        {
          schema: 'surfer-refresh-performance-diagnostic-v1',
          label,
          node: process.version,
          datasetDigest: surferDigest(fresh),
          scope:
            'Two changed Source memories+one retained;provider doubles;fixture includes reference construction,not product latency',
          spans,
          operations,
          sql,
          cpuSampledMs: [...self.values()].reduce((a, b) => a + b, 0) / 1000,
          top,
          actualModelCalls: 0,
          fakeSends: 2,
          functionalEvidenceAdded: 0,
        },
        null,
        2,
      ) + '\n',
    );
  });
});
