import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { beforeAll, afterAll, afterEach, describe, it, expect, vi } from 'vitest';
import { Pool } from 'pg';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PostgresAuthRepository } from '../../adapters/postgres-auth/src/index.js';
import { migrateSurferSourceDatabase } from '../helpers/surfer-source-database.js';
import { buildBoundedWorker } from '../helpers/surfer-bounded-induction-fixture.js';
import { empiricalMissFixture } from '../helpers/surfer-empirical-miss-fixture.js';
import { SurferRuleChainTrial } from '../../adapters/surfer-document-memory/src/rule-chain.js';
import { SurferScopedRuleMemoryService } from '../../modules/surfer-learning/src/rule-memory.js';
import { ShotgunSurferScopedRuleMemorySession } from '../../adapters/surfer-shotgun-bridge/src/rule-memory.js';
import { PostgresSurferSourceSession } from '../../adapters/surfer-shotgun-source-postgres/src/index.js';
import type { SurferScopedRuleMemorySessionPort } from '../../packages/contracts/src/surfer-rule-memory.js';
import { chainNovelValues } from '../../modules/surfer-learning/src/rule-chain-state.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL;
describe.skipIf(!target)('Supported-scope miss correction PostgreSQL', () => {
  let pool: Pool, principalId: string, root: string;
  const active: Awaited<ReturnType<typeof empiricalMissFixture>>[] = [];
  beforeAll(async () => {
    const u = new URL(target!);
    if (u.hostname !== '127.0.0.1' || u.username !== 'surfer_test' || u.pathname !== '/shotgun_test_surfer')
      throw Error('Disposable DB only.');
    await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
    buildBoundedWorker();
    pool = new Pool({ connectionString: target, max: 4, statement_timeout: 10000 });
    await migrateSurferSourceDatabase(pool);
    principalId = (
      await new PostgresAuthRepository(pool).bootstrapLocalOwnerPrincipal({
        accountId: 'empirical-miss-contract',
      })
    ).principalId;
    root = await mkdtemp(path.join(os.tmpdir(), 'surfer-miss-'));
  }, 60000);
  afterEach(() => {
    for (const f of active.splice(0)) f.close();
  });
  afterAll(async () => {
    await pool?.end();
    if (root) {
      if (
        path.dirname(path.resolve(root)) !== path.resolve(os.tmpdir()) ||
        !path.basename(root).startsWith('surfer-miss-')
      )
        throw Error('Unexpected cleanup');
      await rm(root, { recursive: true, force: true });
    }
  });
  const setup = async () => {
    const f = await empiricalMissFixture(pool, principalId, root);
    active.push(f);
    return f;
  };
  it('quarantines a supported prediction miss and qualifies a changed expression without new support values', async () => {
    const f = await setup(),
      base = await f.state();
    expect((await f.ask()).answers[0]?.outcome).toBe('TRUE');
    const review = await f.reviewChallenge();
    expect(review.result).toMatchObject({
      state: 'QUARANTINED',
      diagnosis: {
        classification: 'EMPIRICAL_PREDICTION_MISS',
        guardedPrediction: 'TRUE',
        comparability: 'SUPPORTED_FEATURE_SCENARIO',
      },
    });
    expect((await f.ask()).answers[0]).toMatchObject({ state: 'QUARANTINED', outcome: 'UNKNOWN' });
    const p = await f.prepareCorrection(),
      worker = vi.spyOn(p.worker, 'run'),
      read = vi.spyOn(p.dataset, 'read'),
      r = await p.run();
    expect(r).toMatchObject({
      status: 'PUBLISHED',
      regression: { total: 41, correct: 41, unknown: 0 },
      receipt: { correct: 16, total: 16, unknown: 0 },
    });
    const state = await f.state();
    expect(state.candidate.expression).not.toEqual(base.candidate.expression);
    expect(state.cases.slice(0, 40)).toEqual(base.cases);
    expect(chainNovelValues(base.cases, state.cases)).toEqual([]);
    expect((await f.ask()).answers[0]).toMatchObject({ state: 'ACTIVE', outcome: 'FALSE' });
    expect(await p.run()).toMatchObject({ replayed: true });
    expect(worker).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledTimes(1);
    const other = new Pool({ connectionString: target, max: 2, statement_timeout: 10000 });
    try {
      const memory = new SurferScopedRuleMemoryService(
        new ShotgunSurferScopedRuleMemorySession(new PostgresSurferSourceSession(other)),
      );
      expect(
        (
          await memory.ask(f.actual.request, {
            ...f.question,
            memoryId: f.current().artifact.artifactId,
            features: f.challenge.features,
          })
        ).answers[0]?.outcome,
      ).toBe('FALSE');
    } finally {
      await other.end();
    }
  });
  it('preserves quarantine on publication rollback and resumes completed correction without reevaluation', async () => {
    const f = await setup();
    await f.reviewChallenge();
    const old = f.current(),
      p = await f.prepareCorrection(),
      worker = vi.spyOn(p.worker, 'run'),
      read = vi.spyOn(p.dataset, 'read'),
      sessions: SurferScopedRuleMemorySessionPort = {
        withSession: (a, apply) =>
          f.sessions.withSession(a, (s) =>
            apply({
              ...s,
              commit: async (e) => {
                if (e.command.action === 'PUBLISH_SNAPSHOT')
                  throw Error('empirical publication failed');
                return s.commit(e);
              },
            }),
          ),
      };
    await expect(
      new SurferRuleChainTrial({ ...p.options, sessions }).run(f.actual.request, p.command),
    ).rejects.toThrow('publication failed');
    expect(f.current()).toEqual(old);
    expect((await f.ask()).answers[0]).toMatchObject({ state: 'QUARANTINED', outcome: 'UNKNOWN' });
    expect((await f.state()).qualifications).toHaveLength(0);
    expect(await p.run()).toMatchObject({ status: 'PUBLISHED' });
    expect(worker).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledTimes(1);
    await f.actual.source('revised empirical Source', { sourceId: f.stored.sourceId });
    expect((await f.ask()).answers).toEqual([]);
  });
});
