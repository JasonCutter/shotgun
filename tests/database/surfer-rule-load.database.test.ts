import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { Pool } from 'pg';
import { execFileSync } from 'node:child_process';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { PostgresAuthRepository } from '../../adapters/postgres-auth/src/index.js';
import { migrateSurferSourceDatabase } from '../helpers/surfer-source-database.js';
import { buildBoundedWorker } from '../helpers/surfer-bounded-induction-fixture.js';
import { empiricalMissFixture } from '../helpers/surfer-empirical-miss-fixture.js';
import { PostgresSurferSourceSession } from '../../adapters/surfer-shotgun-source-postgres/src/index.js';
import { ShotgunSurferScopedRuleMemorySession } from '../../adapters/surfer-shotgun-bridge/src/rule-memory.js';
import { SurferScopedRuleMemoryService } from '../../modules/surfer-learning/src/rule-memory.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { ShotgunError } from '../../packages/contracts/src/errors.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL,
  out = path.resolve(
    'docs/implementation/surfer-2026-10-27/execution/r2-08-load-evidence/diagnostic',
  );
describe.skipIf(!target)(
  'Bounded retained history/load/RSS diagnostic on actual PostgreSQL',
  () => {
    let pool: Pool, principalId: string, root: string;
    const save = (n: string, v: unknown) =>
      writeFile(path.join(out, n), JSON.stringify(v, null, 2) + '\n', 'utf8');
    beforeAll(async () => {
      const u = new URL(target!);
      if (
        u.hostname !== '127.0.0.1' ||
        u.username !== 'surfer_test' ||
        u.pathname !== '/shotgun_test_surfer'
      )
        throw Error('Disposable DB only');
      await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
      buildBoundedWorker();
      pool = new Pool({ connectionString: target, max: 4, statement_timeout: 10000 });
      await migrateSurferSourceDatabase(pool);
      principalId = (
        await new PostgresAuthRepository(pool).bootstrapLocalOwnerPrincipal({
          accountId: 'rule-load',
        })
      ).principalId;
      root = await mkdtemp(path.join(os.tmpdir(), 'surfer-rule-load-'));
      await mkdir(out, { recursive: true });
    }, 60000);
    afterAll(async () => {
      await pool?.end();
      if (root) {
        if (
          path.dirname(path.resolve(root)) !== path.resolve(os.tmpdir()) ||
          !path.basename(root).startsWith('surfer-rule-load-')
        )
          throw Error('Unexpected cleanup');
        await rm(root, { recursive: true, force: true });
      }
    });
    it('retains real history,measures serial and concurrent reads,and verifies budget rollback', async () => {
      await writeFile(
        path.join(out, 'run-state.json'),
        JSON.stringify({
          stage: 'STARTED',
          providerCalls: 0,
          accountDatabaseAccess: false,
          productionChanged: false,
        }) + '\n',
        { flag: 'wx' },
      );
      const maxHistory = Number(process.env.SURFER_LOAD_HISTORY_LIMIT ?? '300');
      if (![300, 600].includes(maxHistory)) throw Error('Unsupported history probe limit');
      let phase = 'setup';
      const memory: {
          tMs: number;
          phase: string;
          rss: number;
          heapUsed: number;
          external: number;
        }[] = [],
        start = performance.now(),
        sample = () => {
          const m = process.memoryUsage();
          memory.push({
            tMs: performance.now() - start,
            phase,
            rss: m.rss,
            heapUsed: m.heapUsed,
            external: m.external,
          });
        };
      sample();
      const timer = setInterval(sample, 50);
      timer.unref();
      const seeds = JSON.parse(await readFile('.data/surfer-load-private.json', 'utf8')) as {
        originalSeed: string;
        firstSeed: string;
        correctionSeed: string;
      };
      let f: Awaited<ReturnType<typeof empiricalMissFixture>> | undefined;
      try {
        f = await empiricalMissFixture(
          pool,
          principalId,
          root,
          seeds.originalSeed,
          seeds.firstSeed,
        );
        await f.reviewChallenge();
        const correction = await f.prepareCorrection(seeds.correctionSeed);
        expect((await correction.run()).status).toBe('PUBLISHED');
        const current = f.current(),
          sourceId = f.stored.sourceId,
          actor = f.actual.request,
          space = f.actual.projectId;
        const summaries = async () => {
          const rows = await pool.query<{
            owner: string;
            revision: string;
            digest: string;
            payload: unknown;
          }>(
            "SELECT 'knowledge' AS owner,revision::text,digest,payload FROM surfer_knowledge.space_state WHERE space_id=$1 UNION ALL SELECT 'binding',revision::text,digest,payload FROM surfer_knowledge.source_binding_v2 WHERE space_id=$1",
            [space],
          );
          const count = (x: unknown): number =>
            1 +
            (Array.isArray(x)
              ? x.reduce((n, v) => n + count(v), 0)
              : x && typeof x === 'object'
                ? Object.values(x).reduce<number>((n, v) => n + count(v), 0)
                : 0);
          return rows.rows
            .map((r) => {
              const p = r.payload as {
                artifacts?: unknown[];
                commands?: unknown[];
                bindings?: unknown[];
              };
              return {
                owner: r.owner,
                revision: r.revision,
                digest: r.digest,
                entries: count(r.payload),
                jsonBytes: Buffer.byteLength(JSON.stringify(r.payload)),
                artifacts: p.artifacts?.length ?? 0,
                commands: p.commands?.length ?? 0,
                bindings: p.bindings?.length ?? 0,
              };
            })
            .sort((a, b) => a.owner.localeCompare(b.owner));
        };
        const container = process.env.SURFER_ISOLATED_CONTAINER_ID,
          dbMemory: unknown[] = [];
        const containerSample = (label: string) => {
          if (!container || !/^[a-f0-9]{64}$/.test(container))
            throw Error('Own container identity required');
          const r = JSON.parse(
            execFileSync('docker', ['stats', '--no-stream', '--format', '{{json .}}', container], {
              encoding: 'utf8',
              windowsHide: true,
              timeout: 10000,
            }),
          ) as Record<string, string>;
          dbMemory.push({
            phase: label,
            memUsage: r.MemUsage,
            memPercent: r.MemPerc,
            cpuPercent: r.CPUPerc,
            pids: r.PIDs,
          });
        };
        const source = new PostgresSurferSourceSession(pool),
          service = new SurferScopedRuleMemoryService(
            new ShotgunSurferScopedRuleMemorySession(source),
          ),
          question = {
            ...f.question,
            memoryId: current.artifact.artifactId,
            features: f.challenge.features,
          };
        let expectedDigest: string | undefined;
        const ask = async () => {
          const t = performance.now(),
            answer = await service.ask(actor, question);
          expect(answer.answers[0]).toMatchObject({ state: 'ACTIVE', outcome: 'FALSE' });
          expectedDigest ??= surferDigest(answer);
          expect(surferDigest(answer)).toBe(expectedDigest);
          sample();
          return performance.now() - t;
        };
        const quantile = (xs: number[], p: number) =>
          [...xs].sort((a, b) => a - b)[Math.max(0, Math.ceil(p * xs.length) - 1)]!;
        const measure = async (label: string, n: number, concurrency: number) => {
          phase = label;
          const delay = monitorEventLoopDelay({ resolution: 10 });
          delay.enable();
          const values: number[] = [],
            t = performance.now();
          try {
            for (let i = 0; i < n; i += concurrency)
              values.push(
                ...(await Promise.all(Array.from({ length: Math.min(concurrency, n - i) }, ask))),
              );
          } finally {
            delay.disable();
          }
          const result = {
            phase: label,
            samples: n,
            concurrency,
            wallMs: performance.now() - t,
            medianMs: quantile(values, 0.5),
            p95Ms: quantile(values, 0.95),
            maxMs: Math.max(...values),
            values,
            eventLoopBackendP95Ms: delay.percentile(95) / 1e6,
            eventLoopBackendMaxMs: delay.max / 1e6,
          };
          await save(label + '.json', result);
          return result;
        };
        const initial = await summaries();
        await save('initial-state.json', initial);
        containerSample('initial');
        const baseline = await measure('baseline-serial', 5, 1);
        phase = 'history-growth';
        const captured = await f.sessions.withSession(actor, (s) =>
            s.capture({
              schemaVersion: '2.0.0',
              sourceIds: [sourceId],
              artifacts: [],
              queries: [{ kind: 'EXPLICIT_SOURCE_SET', sourceIds: [sourceId] }],
            }),
          ),
          producer = (await f.sessions.withSession(actor, (s) => s.readArtifact(current.artifact)))
            .producer,
          historyId = 'load-history:' + space;
        const history: {
          committed: number;
          state: Awaited<ReturnType<typeof summaries>>;
          elapsedMs: number;
        }[] = [];
        let committed = 0,
          boundary: unknown = null;
        await save('history-checkpoints.json', history);
        for (let revision = 1; revision <= maxHistory; revision++) {
          const before = await summaries();
          try {
            await f.sessions.withSession(actor, (s) =>
              s.commit({
                schemaVersion: '2.0.0',
                basis: captured.basis,
                command: {
                  action: 'APPEND_ARTIFACT',
                  operationId: `load-history:${revision}`,
                  expectedRevision: revision === 1 ? null : revision - 1,
                  draft: {
                    schemaVersion: '1.0.0',
                    artifactId: historyId,
                    revision,
                    kind: 'EPISODE',
                    origin: 'EXPERIENCE',
                    scope: captured.knowledgeScope,
                    domain: 'surfer.load-history.v1',
                    createdAt: new Date().toISOString(),
                    observedAt: captured.basis.readWatermark.observedAt,
                    producer,
                    payloadSchema: 'surfer.opaque.v1',
                    payload: {
                      contract: 'surfer.load-history.v1',
                      ordinal: revision,
                      note: 'x'.repeat(512),
                    },
                    basis: captured.basis.coreBasis,
                  },
                },
              }),
            );
            committed = revision;
            if (revision % 10 === 0) {
              history.push({
                committed,
                state: await summaries(),
                elapsedMs: performance.now() - start,
              });
              await save('history-checkpoints.json', history);
            }
          } catch (e) {
            if (
              !(e instanceof ShotgunError) ||
              e.code !== 'VALIDATION_ERROR' ||
              !/(structural|text) budget/.test(e.safeMessage)
            )
              throw e;
            const after = await summaries();
            expect(after).toEqual(before);
            boundary = {
              attemptedRevision: revision,
              committed,
              error: { code: e.code, message: e.safeMessage },
              before,
              after,
              bothOwnersUnchanged: true,
            };
            break;
          }
        }
        await save(
          'boundary.json',
          boundary ?? { observed: false, maxAttempts: maxHistory, committed },
        );
        const retained = await summaries();
        await save('retained-state.json', retained);
        expect(committed).toBeGreaterThan(0);
        expect(retained.find((x) => x.owner === 'knowledge')!.artifacts).toBe(
          initial.find((x) => x.owner === 'knowledge')!.artifacts + committed,
        );
        containerSample('near-capacity');
        const serial = await measure('near-capacity-serial', 20, 1),
          burst = await measure('near-capacity-read-burst', 12, 4);
        containerSample('after-read-burst');
        const final = await summaries();
        await save('final-state.json', final);
        expect(final).toEqual(retained);
        expect(f.current()).toEqual(current);
        expect((await f.state()).cases).toHaveLength(41);
        await save('checks.json', {
          committedHistoryRevisions: committed,
          historyPayloadCharactersEach: 512,
          capacityBoundaryObserved: boundary !== null,
          maxAttemptedHistoryRevisions: maxHistory,
          baseline,
          serial,
          burst,
          activeRuleUnchanged: true,
          caseCount: 41,
          correctReads: 37,
          answerOutcome: 'FALSE',
          node: process.version,
          platform: process.platform,
          arch: process.arch,
          providerCalls: 0,
          accountDatabaseAccess: false,
          newIndependentLearningScores: 0,
          fullProductAcceptance: false,
          twoHourSoak: false,
          backgroundWriteUiAcceptance: false,
          resourceScope:
            'VITEST_WORKER_NODE_RSS_INCLUDES_FRAMEWORK_THREADS_EXCLUDES_PARENT_UI_PYTHON_SHARED_WSL',
          containerMemory: dbMemory,
        });
        await save('run-state.json', {
          stage: 'COMPLETED',
          providerCalls: 0,
          accountDatabaseAccess: false,
          productionChanged: false,
        });
      } finally {
        clearInterval(timer);
        sample();
        await save('memory.json', {
          sampleIntervalMs: 50,
          samples: memory,
          peakObservedRssBytes: Math.max(...memory.map((x) => x.rss)),
          peakObservedHeapUsedBytes: Math.max(...memory.map((x) => x.heapUsed)),
          resourceUsage: process.resourceUsage(),
          scope: 'TEST_WORKER_ONLY;CONTAINER_MEMORY_SEPARATE;DO_NOT_ADD_CONTAINER_TO_SHARED_VM',
        });
        f?.close();
      }
    }, 600000);
  },
);
