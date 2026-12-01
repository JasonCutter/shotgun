import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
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
import { SurferMemoryLanguageService } from '../../modules/surfer-core/src/memory-language.js';
import { SurferDirectiveExtractionCodecV3 } from '../../adapters/surfer-structure-extraction/src/directive-v3.js';
import { SurferMemoryQuestionCodec } from '../../adapters/surfer-structure-extraction/src/memory-question.js';
import { SurferDirectiveScenarioEvaluatorV2 } from '../../adapters/surfer-memory-query/src/index.js';
import {
  createSurferSourceFixture,
  migrateSurferSourceDatabase,
} from '../helpers/surfer-source-database.js';
import { memoryFixture, memoryData } from '../helpers/surfer-memory-fixture.js';
import { unicodeLength } from '../../packages/contracts/src/document-evidence.js';
import { SurferNaturalMemoryAdapter } from '../../adapters/surfer-memory-language/src/index.js';
import { providerFixture } from '../helpers/surfer-provider-contracts.js';
import { InMemorySurferExecutionStore } from '../../adapters/surfer-execution-in-memory/src/index.js';
import { SurferExecutionLedger } from '../../modules/surfer-execution/src/index.js';
import type { SurferDirectiveMemorySessionPort } from '../../packages/contracts/src/surfer-directive-memory.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL;
describe.skipIf(!target)('Persisted natural question inquiry on real Source PostgreSQL', () => {
  let pool: Pool, principalId: string;
  const sessions = (p = pool) =>
    new ShotgunSurferDirectiveMemorySession(new PostgresSurferSourceSession(p));
  const service = (p = pool) =>
    new SurferMemoryLanguageService(sessions(p), new SurferDirectiveScenarioEvaluatorV2());
  beforeAll(async () => {
    const u = new URL(target!);
    if (u.hostname !== '127.0.0.1' || u.username !== 'surfer_test' || u.pathname !== '/shotgun_test_surfer')
      throw Error('Disposable Source DB only.');
    await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
    pool = new Pool({ connectionString: target, max: 4, statement_timeout: 10000 });
    await migrateSurferSourceDatabase(pool);
    principalId = (
      await new PostgresAuthRepository(pool).bootstrapLocalOwnerPrincipal({
        accountId: 'natural-inquiry-owner',
      })
    ).principalId;
  }, 60000);
  afterAll(async () => {
    await pool?.end();
  });
  async function setup(index = 0) {
    const f = memoryFixture(memoryData.cases[index]!),
      actual = await createSurferSourceFixture(pool, principalId),
      stored = await actual.source(f.item.text),
      ss = new PostgresSurferSourceSession(pool),
      source = new ShotgunSurferCognitiveSource(new ShotgunSurferSourceBridgeV2(ss));
    const material = await ss.withSnapshotV2(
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
      packet = new SurferDirectiveExtractionCodecV3().decode(
        f.response,
        view,
        'AUTHORED_PG_NATURAL',
        f.p.profile,
      )!;
    const memory = await new SurferDirectiveMemoryService(
      sessions(),
      new SurferDirectiveScenarioEvaluatorV2(),
    ).remember(actual.request, {
      schemaVersion: '1.0.0',
      contract: 'surfer.directive-memory.v1',
      memoryId: 'memory:' + randomUUID(),
      operationId: 'remember:' + randomUUID(),
      expectedRevision: null,
      expectedActiveSnapshotId: null,
      basis: view.basis,
      selections: [selection],
      packet,
    });
    const question = {
      schemaVersion: '1.0.0',
      requestId: randomUUID(),
      snapshotId: memory.snapshotId,
      question: f.item.entity + '의 ' + f.item.operation + ' 의무가 적용되나?',
    };
    const context = await service().capture(actual.request, question),
      codec = new SurferMemoryQuestionCodec(context);
    f.p.profile.promptRevision = codec.revision;
    const proposal = codec.decode(
      {
        ...f.response,
        rawText: JSON.stringify({
          interpretation: {
            state: 'RESOLVED',
            candidate: 'C0',
            kind: 'APPLY',
            observations: [],
            dateQuote: null,
          },
        }),
      },
      view,
      'AUTHORED_PROPOSAL_NOT_LIVE',
      f.p.profile,
    )!;
    return { f, actual, stored, memory, question, context, proposal };
  }
  it('persists one missing premise, restarts owner and answers without a model or active snapshot replacement', async () => {
    const f = await setup(),
      first = await service().finish(f.actual.request, f.context, f.proposal);
    expect(first.nextQuestion).toMatchObject({
      predicateId: 'measure1',
      type: 'NUMBER',
      unit: '°C',
    });
    expect(first.inquiry).not.toBeNull();
    const restart = new Pool({ connectionString: target, max: 1 });
    try {
      const r = await service(restart).resume(f.actual.request, {
        schemaVersion: '1.0.0',
        inquiry: first.inquiry,
        turnId: randomUUID(),
        value: { type: 'NUMBER', decimal: '39', unit: '°C' },
      });
      expect(r.result).toMatchObject({ status: 'ANSWER', answers: [{ outcome: 'REQUIRED' }] });
      expect(r.nextQuestion).toBeNull();
      expect(r.modelCalls).toBe(0);
      expect(r.inquiry.revision).toBe(2);
      expect(
        (
          await service(restart).capture(f.actual.request, {
            ...f.question,
            requestId: randomUUID(),
            snapshotId: null,
          })
        ).snapshot.snapshotId,
      ).toBe(f.memory.snapshotId);
    } finally {
      await restart.end();
    }
  });
  it('replays the same opening operation and rejects changed proposals under that request ID', async () => {
    const f = await setup(),
      a = await service().finish(f.actual.request, f.context, f.proposal),
      b = await service().finish(f.actual.request, f.context, f.proposal);
    expect(b.inquiry).toEqual(a.inquiry);
    expect(b.replayed).toBe(true);
    const changed = structuredClone(f.proposal);
    changed.producer.executionRef = 'different';
    await expect(service().finish(f.actual.request, f.context, changed)).rejects.toBeDefined();
  });
  it('replays a completed turn exactly and rejects the same turn ID with a different value', async () => {
    const f = await setup(),
      first = await service().finish(f.actual.request, f.context, f.proposal),
      input = {
        schemaVersion: '1.0.0',
        inquiry: first.inquiry,
        turnId: randomUUID(),
        value: { type: 'NUMBER', decimal: '39', unit: '°C' },
      };
    const a = await service().resume(f.actual.request, input),
      b = await service().resume(f.actual.request, input);
    expect(b).toEqual({ ...a, replayed: true });
    await expect(
      service().resume(f.actual.request, { ...input, value: { ...input.value, decimal: '37' } }),
    ).rejects.toBeDefined();
  });
  it('allows one winner for concurrent different turns on the same inquiry revision', async () => {
    const f = await setup(),
      first = await service().finish(f.actual.request, f.context, f.proposal);
    const results = await Promise.allSettled(
      ['39', '37'].map((decimal) =>
        service().resume(f.actual.request, {
          schemaVersion: '1.0.0',
          inquiry: first.inquiry,
          turnId: randomUUID(),
          value: { type: 'NUMBER', decimal, unit: '°C' },
        }),
      ),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
  });
  it('rechecks Source after proposal generation and before inquiry opening', async () => {
    const f = await setup();
    await f.actual.source('새 원문', { sourceId: f.stored.sourceId });
    await expect(service().finish(f.actual.request, f.context, f.proposal)).rejects.toBeDefined();
  });
  it('does not return cached quotes on turn replay after Source changes', async () => {
    const f = await setup(),
      first = await service().finish(f.actual.request, f.context, f.proposal),
      input = {
        schemaVersion: '1.0.0',
        inquiry: first.inquiry,
        turnId: randomUUID(),
        value: { type: 'NUMBER', decimal: '39', unit: '°C' },
      };
    await service().resume(f.actual.request, input);
    await f.actual.source('새 원문', { sourceId: f.stored.sourceId });
    await expect(service().resume(f.actual.request, input)).rejects.toBeDefined();
  });
  it('blocks revoked membership on resume', async () => {
    const f = await setup(),
      first = await service().finish(f.actual.request, f.context, f.proposal);
    await pool.query(
      'DELETE FROM auth.project_memberships WHERE project_id=$1 AND principal_id=$2',
      [f.actual.projectId, principalId],
    );
    await expect(
      service().resume(f.actual.request, {
        schemaVersion: '1.0.0',
        inquiry: first.inquiry,
        turnId: randomUUID(),
        value: { type: 'NUMBER', decimal: '39', unit: '°C' },
      }),
    ).rejects.toBeDefined();
  });
  it('asks date before applying a time-bounded statement and validates the reply type', async () => {
    const f = await setup(6),
      first = await service().finish(f.actual.request, f.context, f.proposal);
    expect(first.nextQuestion?.type).toBe('DATE');
    const input = {
      schemaVersion: '1.0.0',
      inquiry: first.inquiry,
      turnId: randomUUID(),
      value: { type: 'DATE', value: '2034-06-16' },
    };
    await expect(
      service().resume(f.actual.request, { ...input, value: { type: 'BOOLEAN', value: true } }),
    ).rejects.toBeDefined();
    await expect(
      service().resume(f.actual.request, {
        ...input,
        value: { type: 'DATE', value: '2034-02-30' },
      }),
    ).rejects.toBeDefined();
    const r = await service().resume(f.actual.request, input);
    expect(r.result).toMatchObject({ answers: [{ outcome: 'OUTSIDE_TIME_SCOPE' }] });
  });
  it('asks the exception and then the antecedent one at a time', async () => {
    const f = await setup(2),
      first = await service().finish(f.actual.request, f.context, f.proposal);
    expect(first.nextQuestion?.predicateId).toBe('exception1');
    const a = await service().resume(f.actual.request, {
      schemaVersion: '1.0.0',
      inquiry: first.inquiry,
      turnId: randomUUID(),
      value: { type: 'BOOLEAN', value: false },
    });
    expect(a.nextQuestion?.predicateId).toBe('condition1');
    const b = await service().resume(f.actual.request, {
      schemaVersion: '1.0.0',
      inquiry: a.inquiry,
      turnId: randomUUID(),
      value: { type: 'BOOLEAN', value: true },
    });
    expect(b.result).toMatchObject({ answers: [{ outcome: 'REQUIRED' }] });
    expect(b.inquiry.revision).toBe(3);
  });
  it('stores the private question with memory dependencies without promoting it to Fact', async () => {
    const f = await setup(),
      r = await service().finish(f.actual.request, f.context, f.proposal);
    const a = await sessions().withSession(f.actual.request, (s) => s.readArtifact(r.inquiry!));
    expect(a.kind).toBe('EPISODE');
    expect(a.scope.sensitivity).toBe('private');
    expect(a.semanticAssessment).toBe('NOT_EVALUATED');
    expect(a.basis.artifacts).toHaveLength(1);
  });
  it('continues a stored inquiry in a separate CLI process using only a ref and the new value', async () => {
    const f = await setup(),
      first = await service().finish(f.actual.request, f.context, f.proposal),
      dir = mkdtempSync(path.join(tmpdir(), 'surfer-inquiry-'));
    try {
      const file = path.join(dir, 'resume.json');
      writeFileSync(
        file,
        JSON.stringify({
          action: 'RESUME',
          payload: {
            schemaVersion: '1.0.0',
            inquiry: first.inquiry,
            turnId: randomUUID(),
            value: { type: 'NUMBER', decimal: '39', unit: '°C' },
          },
        }),
      );
      const child = spawnSync(
        process.execPath,
        [
          'node_modules/tsx/dist/cli.mjs',
          'scripts/surfer-memory-resume.ts',
          '--request-file',
          file,
        ],
        {
          encoding: 'utf8',
          timeout: 30000,
          windowsHide: true,
          env: {
            ...process.env,
            SURFER_MEMORY_DATABASE_URL: target,
            SURFER_MEMORY_PROJECT_ID: f.actual.projectId,
            SURFER_MEMORY_SESSION_TOKEN: f.actual.request.sessionToken,
          },
        },
      );
      expect(child.status, child.stderr).toBe(0);
      expect(JSON.parse(child.stdout)).toMatchObject({
        nextQuestion: null,
        modelCalls: 0,
        result: { answers: [{ outcome: 'REQUIRED' }] },
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  for (const version of [1, 2] as const)
    it(
      'composes question codec v' +
        version +
        ' with Source and durable inquiry without holding a Source transaction during generation',
      async () => {
        const f = await setup(1),
          store = new InMemorySurferExecutionStore(),
          provider = providerFixture(store);
        let activeSessions = 0,
          generated = 0;
        provider.profile.promptRevision =
          version === 1 ? 'surfer-memory-language-v1' : 'surfer-memory-language-role-catalog-v2';
        provider.response.rawText = JSON.stringify({
          interpretation: {
            state: 'RESOLVED',
            candidate: 'C0',
            kind: 'APPLY',
            observations: [
              {
                predicate: 'condition1',
                type: 'BOOLEAN',
                truth: 'FALSE',
                quote: '승인이 거짓인 상태다',
              },
            ],
            dateQuote: null,
          },
        });
        const underlying = sessions(),
          tracking: SurferDirectiveMemorySessionPort = {
            withSession: async (actor, apply) => {
              activeSessions++;
              try {
                return await underlying.withSession(actor, apply);
              } finally {
                activeSessions--;
              }
            },
          };
        const owner = new SurferMemoryLanguageService(
          tracking,
          new SurferDirectiveScenarioEvaluatorV2(),
        );
        const gateway = {
          ...provider.gateway,
          prepare: async (...args: Parameters<typeof provider.gateway.prepare>) => {
            expect(activeSessions).toBe(0);
            expect(args[0].sensitivity).toBe('private');
            const prepared = await provider.gateway.prepare(...args);
            return {
              ...prepared,
              generate: async (...generation: Parameters<typeof prepared.generate>) => {
                expect(activeSessions).toBe(0);
                generated++;
                return prepared.generate(...generation);
              },
            };
          },
        };
        const source = new ShotgunSurferCognitiveSource(
          new ShotgunSurferSourceBridgeV2(new PostgresSurferSourceSession(pool)),
        );
        const adapter = new SurferNaturalMemoryAdapter(
          owner,
          source,
          new SurferExecutionLedger(store, {
            ...provider.policy,
            allowedSpaceIds: [f.actual.projectId],
          }),
          gateway,
          provider.profile,
          undefined,
        );
        const request = {
            ...f.question,
            requestId: randomUUID(),
            question: 'Q46은 승인이 거짓인 상태다. 흡입 중단 금지가 적용되나?',
          },
          task = { ...provider.task, basis: undefined, selections: undefined };
        const { basis: _basis, selections: _selections, ...execution } = task;
        const first = await adapter.ask(f.actual.request, request, execution),
          again = await adapter.ask(f.actual.request, request, execution);
        expect(first.answer?.result).toMatchObject({ answers: [{ outcome: 'PROHIBITED' }] });
        expect(again.execution.replayed).toBe(true);
        expect(again.answer?.replayed).toBe(true);
        expect(generated).toBe(1);
      },
    );
});
