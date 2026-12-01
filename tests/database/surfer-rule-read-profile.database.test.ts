import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { Pool } from 'pg';
import { Session, type Profiler } from 'node:inspector';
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
import type { SurferSourceSessionPortV2 } from '../../packages/contracts/src/surfer-source-binding-v2.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL;
describe.skipIf(!target)('Current rule read performance diagnostic', () => {
  let pool: Pool, principalId: string, root: string;
  beforeAll(async () => {
    const u = new URL(target!);
    if (u.hostname !== '127.0.0.1' || u.username !== 'surfer_test' || u.pathname !== '/shotgun_test_surfer')
      throw Error('Disposable DB only');
    await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
    buildBoundedWorker();
    pool = new Pool({ connectionString: target, max: 4, statement_timeout: 10000 });
    await migrateSurferSourceDatabase(pool);
    principalId = (
      await new PostgresAuthRepository(pool).bootstrapLocalOwnerPrincipal({
        accountId: 'read-profile',
      })
    ).principalId;
    root = await mkdtemp(path.join(os.tmpdir(), 'surfer-read-profile-'));
  }, 60000);
  afterAll(async () => {
    await pool?.end();
    if (root) {
      if (
        path.dirname(path.resolve(root)) !== path.resolve(os.tmpdir()) ||
        !path.basename(root).startsWith('surfer-read-profile-')
      )
        throw Error('Unexpected cleanup');
      await rm(root, { recursive: true, force: true });
    }
  });
  it('profiles current answers with identical logical checks on one authored performance workload', async () => {
    const label = process.env.SURFER_READ_PROFILE_LABEL ?? 'baseline';
    if (!['baseline', 'optimized'].includes(label)) throw Error('Invalid profile label');
    const dir = path.resolve('.data/surfer-rule-read-profile-postgres');
    await mkdir(dir, { recursive: true });
    const seeds = JSON.parse(
      await readFile('.data/surfer-read-performance-private.json', 'utf8'),
    ) as { originalSeed: string; firstSeed: string; correctionSeed: string };
    const f = await empiricalMissFixture(
      pool,
      principalId,
      root,
      seeds.originalSeed,
      seeds.firstSeed,
    );
    try {
      await f.reviewChallenge();
      const p = await f.prepareCorrection(seeds.correctionSeed);
      expect((await p.run()).status).toBe('PUBLISHED');
      type Counts = { knowledge: number; binding: number; sql: Record<string, number> };
      let current: Counts | undefined;
      const counted = new Proxy(pool, {
        get(target, key) {
          if (key === 'connect')
            return async () => {
              const c = await pool.connect();
              return new Proxy(c, {
                get(target, k) {
                  if (k === 'query')
                    return (...args: unknown[]) => {
                      if (current) {
                        const sql = typeof args[0] === 'string' ? args[0] : '',
                          category = /surfer_knowledge\.space_state/.test(sql)
                            ? 'knowledge'
                            : /surfer_knowledge\.source_binding_v2/.test(sql)
                              ? 'binding'
                              : 'source',
                          kind = /^\s*(\w+)/.exec(sql)?.[1]?.toUpperCase() ?? 'OTHER',
                          name = category + ':' + kind;
                        current.sql[name] = (current.sql[name] ?? 0) + 1;
                      }
                      return Reflect.apply(c.query, c, args);
                    };
                  const v = Reflect.get(target, k);
                  return typeof v === 'function' ? v.bind(target) : v;
                },
              });
            };
          const v = Reflect.get(target, key);
          return typeof v === 'function' ? v.bind(target) : v;
        },
      });
      const original = new PostgresSurferSourceSession(counted),
        sessions: SurferSourceSessionPortV2 = {
          withSnapshotV2: (actor, apply) =>
            original.withSnapshotV2(actor, (s) =>
              apply({
                ...s,
                store: {
                  ...s.store,
                  ...(s.store.read
                    ? {
                        read: ((id, fn) => {
                          if (current) current.knowledge++;
                          return s.store.read!(id, fn);
                        }) as NonNullable<typeof s.store.read>,
                      }
                    : {}),
                  transaction: (id, fn) => {
                    if (current) current.knowledge++;
                    return s.store.transaction(id, fn);
                  },
                },
                bindingStore: {
                  ...s.bindingStore,
                  ...(s.bindingStore.read
                    ? {
                        read: ((id, fn) => {
                          if (current) current.binding++;
                          return s.bindingStore.read!(id, fn);
                        }) as NonNullable<typeof s.bindingStore.read>,
                      }
                    : {}),
                  transaction: (id, fn) => {
                    if (current) current.binding++;
                    return s.bindingStore.transaction(id, fn);
                  },
                },
              }),
            ),
        },
        memory = new SurferScopedRuleMemoryService(
          new ShotgunSurferScopedRuleMemorySession(sessions),
        ),
        question = {
          ...f.question,
          memoryId: f.current().artifact.artifactId,
          features: f.challenge.features,
        };
      let digest: string | undefined;
      const measure = async () => {
        current = { knowledge: 0, binding: 0, sql: {} };
        const start = performance.now(),
          cpu = process.cpuUsage(),
          answer = await memory.ask(f.actual.request, question),
          used = process.cpuUsage(cpu),
          elapsedMs = performance.now() - start,
          counts = current;
        current = undefined;
        expect(answer.answers[0]).toMatchObject({ state: 'ACTIVE', outcome: 'FALSE' });
        digest ??= surferDigest(answer);
        expect(surferDigest(answer)).toBe(digest);
        return { elapsedMs, cpuMs: (used.user + used.system) / 1000, ...counts };
      };
      const runs = [];
      for (let i = 0; i < 3; i++) runs.push(await measure());
      const inspector = new Session();
      inspector.connect();
      const post = <T>(method: string, params: Record<string, unknown> = {}) =>
        new Promise<T>((resolve, reject) =>
          inspector.post(method, params, (e, r) => (e ? reject(e) : resolve(r as T))),
        );
      let profile: Profiler.Profile, profiled;
      try {
        await post('Profiler.enable');
        await post('Profiler.setSamplingInterval', { interval: 1000 });
        await post('Profiler.start');
        profiled = await measure();
        profile = (await post<{ profile: Profiler.Profile }>('Profiler.stop')).profile;
      } finally {
        inspector.disconnect();
      }
      const self = new Map<number, number>();
      for (const [i, id] of (profile.samples ?? []).entries())
        self.set(id, (self.get(id) ?? 0) + (profile.timeDeltas?.[i] ?? 0));
      const nodes = new Map(profile.nodes.map((n) => [n.id, n])),
        parents = new Map<number, number>();
      for (const n of profile.nodes) for (const c of n.children ?? []) parents.set(c, n.id);
      const top = [...self]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 20)
        .map(([id, us]) => {
          const stack = [];
          let n: number | undefined = id;
          for (let depth = 0; n !== undefined && depth < 18; depth++) {
            const node = nodes.get(n)!;
            stack.push({
              function: node.callFrame.functionName,
              file: node.callFrame.url.replaceAll('\\', '/').split('?')[0],
              line: node.callFrame.lineNumber + 1,
            });
            n = parents.get(n);
          }
          return { selfMs: us / 1000, stack };
        });
      await writeFile(path.join(dir, label + '.cpuprofile'), JSON.stringify(profile));
      const state = await f.state();
      await writeFile(
        path.join(dir, label + '.json'),
        JSON.stringify(
          {
            schema: 'surfer-current-rule-read-performance-v1',
            label,
            node: process.version,
            runs,
            profiled,
            top,
            expressionDigest: surferDigest(state.candidate.expression),
            cases: state.cases.length,
            answerOutcome: 'FALSE',
            providerCalls: 0,
            accountDatabaseAccess: false,
            generalLaptopAcceptance: false,
            sampling: 'THREE_UNPROFILED_READS_PLUS_ONE_SEPARATE_PROFILED_READ',
            meaning: 'PAIRED_TIMING_WORKLOAD_NOT_INDEPENDENT_LEARNING_SCORE',
          },
          null,
          2,
        ) + '\n',
      );
    } finally {
      f.close();
    }
  });
});
