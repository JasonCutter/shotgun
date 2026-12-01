import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { SurferDirectiveScenarioEvaluator } from '../../adapters/surfer-memory-query/src/index.js';
import { readFileSync } from 'node:fs';
import { SurferDirectiveMemoryCollectionService } from '../../modules/surfer-core/src/directive-memory-collection.js';
import { SurferDocumentMemoryAdapter } from '../../adapters/surfer-document-memory/src/index.js';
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
import type { SurferDirectiveMemorySessionPort } from '../../packages/contracts/src/surfer-directive-memory.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL;
const fresh = JSON.parse(
  readFileSync(
    'docs/implementation/surfer-2026-10-27/execution/fresh-document-protocol-v1.json',
    'utf8',
  ),
) as { cases: NonNullable<Parameters<typeof memoryFixture>[0]>[] };
describe.skipIf(!target)('Atomic cumulative document memory on actual Source PostgreSQL', () => {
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
  ) {
    const f = memoryFixture(item),
      actual = existing ?? (await createSurferSourceFixture(pool, principalId)),
      stored = await actual.source('😀 ' + f.item.text),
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
  it('retains earlier documents in the active collection after adding another and restarting', async () => {
    const a = await setup(),
      first = await service().remember(a.actual.request, a.request),
      b = await setup(fresh.cases[1]!, a.actual),
      second = await service().remember(a.actual.request, {
        ...b.request,
        expectedActiveSnapshotId: first.snapshotId,
      });
    expect(second.memoryCount).toBe(2);
    const restart = new Pool({ connectionString: target, max: 1 });
    try {
      const answer = await consumer(restart).ask(a.actual.request, measured(a));
      expect(answer.answers[0]?.outcome).toBe('REQUIRED');
      expect(answer.modelCalls).toBe(0);
    } finally {
      await restart.end();
    }
  });
  it('replays an earlier collection without dropping or reactivating later memories', async () => {
    const a = await setup(),
      first = await service().remember(a.actual.request, a.request),
      b = await setup(fresh.cases[1]!, a.actual),
      second = await service().remember(a.actual.request, {
        ...b.request,
        expectedActiveSnapshotId: first.snapshotId,
      }),
      again = await service().remember(a.actual.request, a.request);
    expect(again.replayed).toBe(true);
    expect(again.snapshotId).toBe(first.snapshotId);
    const answer = await consumer().ask(a.actual.request, measured(a));
    expect('snapshot' in answer && answer.snapshot?.snapshotId).toBe(second.snapshotId);
    await expect(
      service().remember(a.actual.request, {
        ...a.request,
        expectedActiveSnapshotId: second.snapshotId,
      }),
    ).rejects.toBeDefined();
  });
  it('replaces the same memory ID revision while keeping one active entry', async () => {
    const a = await setup(),
      first = await service().remember(a.actual.request, a.request),
      updated = await service().remember(a.actual.request, {
        ...a.request,
        operationId: randomUUID(),
        expectedRevision: 1,
        expectedActiveSnapshotId: first.snapshotId,
      });
    expect(updated.memoryCount).toBe(1);
    expect(updated.artifact.revision).toBe(2);
    const answer = await consumer().ask(a.actual.request, measured(a));
    expect(answer.answers).toHaveLength(1);
    expect(answer.answers[0]?.memory.revision).toBe(2);
  });
  it('keeps one winner for competing appends against the same active collection', async () => {
    const a = await setup(),
      first = await service().remember(a.actual.request, a.request),
      b = await setup(fresh.cases[1]!, a.actual),
      c = await setup(fresh.cases[2]!, a.actual);
    const results = await Promise.allSettled(
      [b, c].map((f) =>
        service().remember(a.actual.request, {
          ...f.request,
          expectedActiveSnapshotId: first.snapshotId,
        }),
      ),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const state = (
      await pool.query('SELECT payload FROM surfer_knowledge.space_state WHERE space_id=$1', [
        a.actual.projectId,
      ])
    ).rows[0].payload;
    expect(state.artifacts).toHaveLength(2);
    expect(state.snapshots).toHaveLength(4);
  });
  it('rolls the intermediate append/single publication back if collection publication fails', async () => {
    const a = await setup(),
      base = new ShotgunSurferDirectiveMemorySession(new PostgresSurferSourceSession(pool));
    const failing: SurferDirectiveMemorySessionPort = {
      withSession: (actor, apply) =>
        base.withSession(actor, (s) =>
          apply({
            ...s,
            commit: async (e) => {
              if (e.command.operationId.endsWith(':collection'))
                throw Error('injected collection publication failure');
              return s.commit(e);
            },
          }),
        ),
    };
    await expect(
      new SurferDirectiveMemoryCollectionService(
        failing,
        new SurferDirectiveScenarioEvaluator(),
      ).remember(a.actual.request, a.request),
    ).rejects.toThrow('injected');
    const state = (
      await pool.query('SELECT payload FROM surfer_knowledge.space_state WHERE space_id=$1', [
        a.actual.projectId,
      ])
    ).rows[0].payload;
    expect(state.artifacts).toEqual([]);
    expect(state.snapshots).toEqual([]);
  });
  for (const change of ['SOURCE', 'MEMBERSHIP'])
    it('does not discard inaccessible earlier memory after ' + change + ' change', async () => {
      const a = await setup(),
        first = await service().remember(a.actual.request, a.request),
        b = await setup(fresh.cases[1]!, a.actual);
      if (change === 'SOURCE')
        await a.actual.source('changed Source', { sourceId: a.stored.sourceId });
      else
        await pool.query(
          'DELETE FROM auth.project_memberships WHERE project_id=$1 AND principal_id=$2',
          [a.actual.projectId, principalId],
        );
      await expect(
        service().remember(a.actual.request, {
          ...b.request,
          expectedActiveSnapshotId: first.snapshotId,
        }),
      ).rejects.toBeDefined();
      const state = (
        await pool.query('SELECT payload FROM surfer_knowledge.space_state WHERE space_id=$1', [
          a.actual.projectId,
        ])
      ).rows[0].payload;
      expect(state.artifacts).toHaveLength(1);
    });
  it('composes model extraction and cumulative persistence outside a Source transaction with one-use replay', async () => {
    const a = await setup(),
      store = new InMemorySurferExecutionStore(),
      f = providerFixture(store);
    f.profile.promptRevision = 'surfer-directive-role-catalog-v3';
    f.response.rawText = a.f.response.rawText;
    let active = 0;
    const base = new ShotgunSurferDirectiveMemorySession(new PostgresSurferSourceSession(pool)),
      tracking: SurferDirectiveMemorySessionPort = {
        withSession: async (actor, apply) => {
          active++;
          try {
            return await base.withSession(actor, apply);
          } finally {
            active--;
          }
        },
      };
    f.control.onGenerate = () => {
      expect(active).toBe(0);
    };
    const source = new ShotgunSurferCognitiveSource(
      new ShotgunSurferSourceBridgeV2(new PostgresSurferSourceSession(pool)),
    );
    const adapter = new SurferDocumentMemoryAdapter(
        new SurferDirectiveMemoryCollectionService(
          tracking,
          new SurferDirectiveScenarioEvaluator(),
        ),
        source,
        new SurferExecutionLedger(store, { ...f.policy, allowedSpaceIds: [a.actual.projectId] }),
        f.gateway,
        f.profile,
      ),
      task = { ...f.task, basis: a.request.basis, selections: a.request.selections },
      command = {
        memoryId: a.request.memoryId,
        expectedRevision: null,
        expectedActiveSnapshotId: null,
      };
    const first = await adapter.ingest(a.actual.request, task, command),
      again = await adapter.ingest(a.actual.request, task, command);
    expect(first.memory?.memoryCount).toBe(1);
    expect(again.execution.replayed).toBe(true);
    expect(again.memory?.replayed).toBe(true);
    expect(f.control.sends).toBe(1);
    await expect(
      adapter.ingest(a.actual.request, task, { ...command, expectedRevision: -1 }),
    ).rejects.toBeDefined();
    expect(f.control.sends).toBe(1);
  });
});
