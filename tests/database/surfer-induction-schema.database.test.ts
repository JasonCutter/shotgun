import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { SurferInductionSchemaCodec } from '../../adapters/surfer-structure-extraction/src/induction-schema.js';
import type { SurferRuleCandidate } from '../../packages/contracts/src/surfer-learning.js';
import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import { Pool } from 'pg';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PostgresAuthRepository } from '../../adapters/postgres-auth/src/index.js';
import { PostgresSurferSourceSession } from '../../adapters/surfer-shotgun-source-postgres/src/index.js';
import {
  ShotgunSurferCognitiveSource,
  ShotgunSurferSourceBridgeV2,
} from '../../adapters/surfer-shotgun-bridge/src/index.js';
import {
  createSurferSourceFixture,
  migrateSurferSourceDatabase,
} from '../helpers/surfer-source-database.js';
import { createSurferInductionF1 } from '../../adapters/surfer-reference-corpus/src/induction-f1-v2.js';
import { surferInductionPages } from '../../packages/contracts/src/surfer-induction.js';
import { SurferInductionFeedbackTrial } from '../../adapters/surfer-document-memory/src/induction-feedback-trial.js';
import { LocalSurferExperimentStore } from '../../adapters/surfer-experiment-local/src/index.js';
import { InMemorySurferExecutionStore } from '../../adapters/surfer-execution-in-memory/src/index.js';
import { SurferExecutionLedger } from '../../modules/surfer-execution/src/index.js';
import { providerFixture } from '../helpers/surfer-provider-contracts.js';
import { inductionWire } from '../helpers/surfer-induction-fixture.js';
import { unicodeLength } from '../../packages/contracts/src/document-evidence.js';
import type { SurferSourceSessionPortV2 } from '../../packages/contracts/src/surfer-source-binding-v2.js';

const target = process.env.SURFER_ISOLATED_DATABASE_URL;
describe.skipIf(!target)(
  'Schema codec replacement induction with actual Source/Evidence PostgreSQL',
  () => {
    let pool: Pool, principalId: string, root: string;
    beforeAll(async () => {
      const u = new URL(target!);
      if (
        u.hostname !== '127.0.0.1' ||
        u.username !== 'surfer_test' ||
        u.pathname !== '/shotgun_test_surfer'
      )
        throw Error('Disposable DB only.');
      await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
      pool = new Pool({ connectionString: target, max: 4, statement_timeout: 10000 });
      await migrateSurferSourceDatabase(pool);
      principalId = (
        await new PostgresAuthRepository(pool).bootstrapLocalOwnerPrincipal({
          accountId: 'induction-contract',
        })
      ).principalId;
      root = await mkdtemp(path.join(os.tmpdir(), 'surfer-induction-'));
    }, 60000);
    afterAll(async () => {
      await pool?.end();
      if (root) {
        if (
          path.dirname(path.resolve(root)) !== path.resolve(os.tmpdir()) ||
          !path.basename(root).startsWith('surfer-induction-')
        )
          throw Error('Unexpected test cleanup path.');
        await rm(root, { recursive: true, force: true });
      }
    });
    async function setup() {
      const actual = await createSurferSourceFixture(pool, principalId),
        context = {
          spaceId: actual.projectId,
          accessScope: ['owner'],
          clearance: 'private' as const,
        },
        corpus = createSurferInductionF1(randomUUID(), {
          spaceId: context.spaceId,
          accessScope: context.accessScope,
          sensitivity: 'private',
        }),
        development = corpus.development.read(context),
        pages = surferInductionPages(development),
        text = pages.join('\n'),
        stored = await actual.source(text),
        sessions = new PostgresSurferSourceSession(pool),
        source = new ShotgunSurferCognitiveSource(new ShotgunSurferSourceBridgeV2(sessions));
      const material = await sessions.withSnapshotV2(
          actual.request,
          async (s) => (await s.readMaterialV2(stored.sourceId)).material,
        ),
        evidence = material.evidence.find((e) => e.pointer === '')!;
      expect(evidence.quote.exact).toBe(text);
      let cursor = 0;
      const selections = pages.map((page) => {
          const s = {
            sourceId: stored.sourceId,
            evidenceId: evidence.evidenceId,
            start: cursor,
            end: cursor + unicodeLength(page),
            targetUnit: null,
          };
          cursor = s.end + 1;
          return s;
        }),
        view = await source.observe(actual.request, { schemaVersion: '1.0.0', selections }),
        store = new InMemorySurferExecutionStore(),
        p = providerFixture(store);
      p.profile.promptRevision = 'surfer-induction-schema-feedback-v1';
      p.response.rawText = JSON.stringify(inductionWire(development.cases));
      const runId = randomUUID(),
        task = {
          ...p.task,
          runId,
          operationId: 'semantic:' + runId + ':induction-feedback',
          basis: view.basis,
          selections,
        },
        ledger = new SurferExecutionLedger(store, {
          ...p.policy,
          allowedSpaceIds: [actual.projectId],
          maxConcurrent: 1,
          limits: { ...p.policy.limits, calls: 3 },
          backgroundLimits: { ...p.policy.backgroundLimits, calls: 0 },
        }),
        journal = path.join(root, randomUUID()),
        options = {
          runId,
          development,
          context,
          dataset: corpus.evaluation,
          experiments: new LocalSurferExperimentStore(journal),
          source,
          ledger,
          gateway: p.gateway,
          profile: p.profile,
          proposalCodec: {
            revision: 'surfer-induction-schema-feedback-v1',
            create: (d: unknown, p: SurferRuleCandidate | null) =>
              new SurferInductionSchemaCodec(d, p),
          },
        };
      return {
        actual,
        corpus,
        development,
        pages,
        text,
        stored,
        sessions,
        source,
        view,
        store,
        p,
        task,
        journal,
        options,
        trial: () => new SurferInductionFeedbackTrial(options),
      };
    }
    it('uses actual Source and durable selection for bad-to-good development feedback', async () => {
      const f = await setup(),
        read = vi.spyOn(f.corpus.evaluation, 'read');
      f.p.control.onGenerate = () => {
        f.p.response.rawText =
          f.p.control.sends === 1
            ? JSON.stringify({
                description: 'DOUBLE',
                assumptions: [],
                expression: { op: 'literal', value: true },
              })
            : JSON.stringify(inductionWire(f.development.cases));
      };
      const r = await f.trial().run(f.actual.request, f.task);
      expect(r.steps.map((s) => s.assessment?.correct)).toEqual([16, 32]);
      expect(r.selection?.index).toBe(1);
      expect(r.evaluation?.receipt.correct).toBe(16);
      expect(read).toHaveBeenCalledExactlyOnceWith(f.options.context, 'locked');
      expect(f.p.control.sends).toBe(2);
      const restarted = new SurferInductionFeedbackTrial({
        ...f.options,
        experiments: new LocalSurferExperimentStore(f.journal),
      });
      const again = await restarted.run(f.actual.request, f.task);
      expect(again.evaluation?.replayed).toBe(true);
      expect(again.selection).toEqual(r.selection);
      expect(f.p.control.sends).toBe(2);
      expect(read).toHaveBeenCalledTimes(1);
    });
    it('does not consume any holdout when all three proposals fail development', async () => {
      const f = await setup(),
        read = vi.spyOn(f.corpus.evaluation, 'read'),
        claim = vi.spyOn(f.options.experiments, 'claim');
      f.p.response.rawText = JSON.stringify({
        description: 'DOUBLE',
        assumptions: [],
        expression: { op: 'literal', value: true },
      });
      expect((await f.trial().run(f.actual.request, f.task)).status).toBe('DEVELOPMENT_REJECTED');
      await f.trial().run(f.actual.request, f.task);
      expect(f.p.control.sends).toBe(3);
      expect(read).not.toHaveBeenCalled();
      expect(claim).not.toHaveBeenCalled();
    });
    for (const kind of ['invalid', 'unknown'] as const)
      it('preserves ' + kind + ' without additional proposals', async () => {
        const f = await setup(),
          read = vi.spyOn(f.corpus.evaluation, 'read');
        if (kind === 'invalid') f.p.response.rawText = 'invalid';
        else f.p.control.generateError = true;
        expect((await f.trial().run(f.actual.request, f.task)).status).toBe('PROPOSAL_INCOMPLETE');
        await f.trial().run(f.actual.request, f.task);
        expect(read).not.toHaveBeenCalled();
        expect(f.p.control.sends).toBe(1);
      });
    it('refuses a changed Source before a proposal', async () => {
      const f = await setup(),
        read = vi.spyOn(f.corpus.evaluation, 'read');
      await f.actual.source('replacement', { sourceId: f.stored.sourceId });
      expect((await f.trial().run(f.actual.request, f.task)).status).toBe('PROPOSAL_INCOMPLETE');
      expect(read).not.toHaveBeenCalled();
      expect(f.p.control.sends).toBe(0);
    });
    it('refuses another project and revoked membership', async () => {
      const f = await setup(),
        other = await createSurferSourceFixture(pool, principalId);
      await expect(f.trial().run(other.request, f.task)).rejects.toThrow('fixed run');
      await pool.query(
        'DELETE FROM auth.project_memberships WHERE project_id=$1 AND principal_id=$2',
        [f.actual.projectId, principalId],
      );
      expect((await f.trial().run(f.actual.request, f.task)).status).toBe('PROPOSAL_INCOMPLETE');
      expect(f.p.control.sends).toBe(0);
    });
    it('rechecks Source between failed development and the next proposal', async () => {
      const f = await setup(),
        source = f.options.source,
        read = vi.spyOn(f.corpus.evaluation, 'read');
      let generationFinished = false;
      f.p.response.rawText = JSON.stringify({
        description: 'DOUBLE',
        assumptions: [],
        expression: { op: 'literal', value: true },
      });
      // Revoke after the first candidate has completed its post-response Source checks.
      const prepare = f.options.gateway.prepare.bind(f.options.gateway);
      f.options.gateway = {
        ...f.options.gateway,
        prepare: async (...args) => {
          if (generationFinished)
            await pool.query(
              'DELETE FROM auth.project_memberships WHERE project_id=$1 AND principal_id=$2',
              [f.actual.projectId, principalId],
            );
          generationFinished = true;
          return prepare(...args);
        },
      };
      f.options.source = source;
      const r = await f.trial().run(f.actual.request, f.task);
      expect(r.status).toBe('PROPOSAL_INCOMPLETE');
      expect(r.steps).toHaveLength(2);
      expect(f.p.control.sends).toBe(1);
      expect(read).not.toHaveBeenCalled();
    });
    it('holds no Source transaction during either provider proposal', async () => {
      const f = await setup(),
        base = f.sessions;
      let active = 0;
      const tracking: SurferSourceSessionPortV2 = {
        withSnapshotV2: async (r, apply) => {
          active++;
          try {
            return await base.withSnapshotV2(r, apply);
          } finally {
            active--;
          }
        },
      };
      f.p.control.onGenerate = () => {
        expect(active).toBe(0);
        f.p.response.rawText =
          f.p.control.sends === 1
            ? JSON.stringify({
                description: 'DOUBLE',
                assumptions: [],
                expression: { op: 'literal', value: true },
              })
            : JSON.stringify(inductionWire(f.development.cases));
      };
      const source = new ShotgunSurferCognitiveSource(new ShotgunSurferSourceBridgeV2(tracking));
      const r = await new SurferInductionFeedbackTrial({ ...f.options, source }).run(
        f.actual.request,
        f.task,
      );
      expect(r.status).toBe('LOCKED_EVALUATED');
      expect(f.p.control.sends).toBe(2);
    });
  },
);
