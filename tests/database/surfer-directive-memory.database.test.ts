import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { SurferDirectiveScenarioEvaluator } from '../../adapters/surfer-memory-query/src/index.js';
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
import { memoryFixture, memoryData } from '../helpers/surfer-memory-fixture.js';
import { unicodeLength } from '../../packages/contracts/src/document-evidence.js';
import type { SurferDirectiveMemorySession } from '../../packages/contracts/src/surfer-directive-memory.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL;
describe.skipIf(!target)(
  'Atomic interpretation memory and questions on actual Source PostgreSQL',
  () => {
    let pool: Pool, principalId: string;
    const service = (p = pool) =>
      new SurferDirectiveMemoryService(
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
      item = memoryData.cases[0]!,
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
    it('persists, restarts, recalls and applies a proposed interpretation with exact Unicode citations', async () => {
      const f = await setup(),
        r = await service().remember(f.actual.request, f.request),
        restart = new Pool({ connectionString: target, max: 1 });
      try {
        const answer = await service(restart).ask(f.actual.request, {
          ...f.question,
          snapshotId: r.snapshotId,
        });
        expect(answer.status).toBe('ANSWER');
        expect(answer.answers[0]?.outcome).toBe('REQUIRED');
        expect(answer.answers[0]?.assessment).toBe('DECLARED_INTERPRETATION_NOT_VERIFIED_RULE');
        for (const c of answer.answers[0]!.citations)
          expect(
            Array.from('😀 ' + f.f.item.text)
              .slice(c.start, c.end)
              .join(''),
          ).toBe(c.quote);
        const recall = await service(restart).ask(f.actual.request, {
          ...f.f.question,
          kind: 'RECALL',
          snapshotId: r.snapshotId,
        });
        expect(recall.answers[0]?.outcome).toBe('RECALLED_INTERPRETATION');
        expect(recall.modelCalls).toBe(0);
      } finally {
        await restart.end();
      }
      expect((await service().remember(f.actual.request, f.request)).replayed).toBe(true);
    });
    it('does not expose a changed Source through a stored memory', async () => {
      const f = await setup(),
        r = await service().remember(f.actual.request, f.request);
      await f.actual.source('수정된 규정.', { sourceId: f.stored.sourceId });
      const result = await service().ask(f.actual.request, {
        ...f.question,
        snapshotId: r.snapshotId,
      });
      expect(result.status).toBe('SOURCE_UNAVAILABLE');
      expect(result.answers).toEqual([]);
    });
    it('blocks revoked membership without returning stored quotes', async () => {
      const f = await setup(),
        r = await service().remember(f.actual.request, f.request);
      await pool.query(
        'DELETE FROM auth.project_memberships WHERE project_id=$1 AND principal_id=$2',
        [f.actual.projectId, principalId],
      );
      const result = await service().ask(f.actual.request, {
        ...f.question,
        snapshotId: r.snapshotId,
      });
      expect(result.status).toBe('BLOCKED');
      expect(result.answers).toEqual([]);
    });
    it('does not retrieve another project or confuse an unmatched operation with a negative answer', async () => {
      const f = await setup(),
        r = await service().remember(f.actual.request, f.request),
        other = await createSurferSourceFixture(pool, principalId);
      const denied = await service().ask(other.request, {
        ...f.question,
        snapshotId: r.snapshotId,
      });
      expect(denied.answers).toEqual([]);
      const missing = await service().ask(f.actual.request, {
        ...f.question,
        snapshotId: r.snapshotId,
        operation: '다른 동작',
      });
      expect(missing.status).toBe('UNKNOWN');
      expect(missing.answers).toEqual([]);
    });
    it('rolls append and publish back together when snapshot CAS fails', async () => {
      const f = await setup();
      await expect(
        service().remember(f.actual.request, {
          ...f.request,
          expectedActiveSnapshotId: 'not-current',
        }),
      ).rejects.toBeDefined();
      const row = (
        await pool.query('SELECT payload FROM surfer_knowledge.space_state WHERE space_id=$1', [
          f.actual.projectId,
        ])
      ).rows[0];
      expect(row.payload.artifacts).toEqual([]);
      expect(row.payload.snapshots).toEqual([]);
    });
    it('rejects fabricated provenance and an injected authority field before storing', async () => {
      const f = await setup(),
        bad = structuredClone(f.request);
      bad.packet.meaning!.action.evidenceQuote = '원문에 없는 근거';
      await expect(service().remember(f.actual.request, bad)).rejects.toBeDefined();
      await expect(
        service().remember(f.actual.request, { ...f.request, verified: true }),
      ).rejects.toBeDefined();
      expect(
        (
          await pool.query('SELECT payload FROM surfer_knowledge.space_state WHERE space_id=$1', [
            f.actual.projectId,
          ])
        ).rows[0].payload.artifacts,
      ).toEqual([]);
    });
    it('keeps snapshot pins while replay never reactivates a superseded snapshot', async () => {
      const f = await setup(),
        a = await service().remember(f.actual.request, f.request),
        b = await service().remember(f.actual.request, {
          ...f.request,
          memoryId: 'memory:' + randomUUID(),
          operationId: 'remember:' + randomUUID(),
          expectedActiveSnapshotId: a.snapshotId,
        });
      await service().remember(f.actual.request, f.request);
      const active = await service().ask(f.actual.request, f.question),
        old = await service().ask(f.actual.request, { ...f.question, snapshotId: a.snapshotId });
      expect('snapshot' in active && active.snapshot?.snapshotId).toBe(b.snapshotId);
      expect('snapshot' in old && old.snapshot?.isActive).toBe(false);
      expect(old.answers[0]?.outcome).toBe('REQUIRED');
    });
    it('serializes competing publications with rollback of the losing memory', async () => {
      const f = await setup(),
        results = await Promise.allSettled([
          service().remember(f.actual.request, f.request),
          service().remember(f.actual.request, {
            ...f.request,
            memoryId: 'memory:' + randomUUID(),
            operationId: 'remember:' + randomUUID(),
          }),
        ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const row = (
        await pool.query('SELECT payload FROM surfer_knowledge.space_state WHERE space_id=$1', [
          f.actual.projectId,
        ])
      ).rows[0];
      expect(row.payload.artifacts).toHaveLength(1);
      expect(row.payload.snapshots).toHaveLength(1);
    });
    it('does not allow a session capability to escape its Source transaction', async () => {
      const f = await setup();
      let escaped: SurferDirectiveMemorySession | undefined;
      await new ShotgunSurferDirectiveMemorySession(f.sessions).withSession(
        f.actual.request,
        async (s) => {
          escaped = s;
          return null;
        },
      );
      await expect(escaped!.read(null)).rejects.toThrow('escaped');
    });
    it('reports contradictory applicable interpretations together without choosing a Fact', async () => {
      const f = await setup(),
        a = await service().remember(f.actual.request, f.request),
        old = f.f.item;
      const other = await setup(
        {
          ...old,
          text: old.text.replace('배출을 중단해야 한다', '배출을 중단해서는 안 된다'),
          mode: 'PROHIBITED',
        },
        f.actual,
      );
      const b = await service().remember(f.actual.request, {
        ...other.request,
        expectedActiveSnapshotId: a.snapshotId,
      });
      const snapshotId = 'conflict:' + randomUUID();
      await new ShotgunSurferSourceBridgeV2(new PostgresSurferSourceSession(pool)).execute(
        f.actual.request,
        {
          schemaVersion: '2.0.0',
          basis: null,
          command: {
            action: 'PUBLISH_SNAPSHOT',
            operationId: 'publish:' + randomUUID(),
            snapshotId,
            expectedActiveSnapshotId: b.snapshotId,
            entries: [a.artifact, b.artifact],
            engineRevision: 'MEMORY_CONTRACT',
            createdAt: new Date().toISOString(),
          },
        },
      );
      const answer = await service().ask(f.actual.request, { ...f.question, snapshotId });
      expect(answer.status).toBe('CONFLICT');
      expect(answer.answers.map((a) => a.outcome).sort()).toEqual(['PROHIBITED', 'REQUIRED']);
      expect(new Set(answer.answers.flatMap((a) => a.citations.map((c) => c.sourceId))).size).toBe(
        2,
      );
    });
  },
);
