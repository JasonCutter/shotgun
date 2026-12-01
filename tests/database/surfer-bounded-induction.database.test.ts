import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import { Pool } from 'pg';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PostgresAuthRepository } from '../../adapters/postgres-auth/src/index.js';
import {
  migrateSurferSourceDatabase,
  createSurferSourceFixture,
} from '../helpers/surfer-source-database.js';
import { boundedSourceFixture } from '../helpers/surfer-bounded-source-fixture.js';
import { buildBoundedWorker } from '../helpers/surfer-bounded-induction-fixture.js';
import { SurferBoundedLocalProposer } from '../../adapters/surfer-symbolic-proposer/src/index.js';
import { SurferBoundedInductionTrial } from '../../adapters/surfer-document-memory/src/bounded-induction-trial.js';
import { PostgresSurferExecutionStore } from '../../adapters/surfer-execution-postgres/src/index.js';
import { SurferExecutionLedger } from '../../modules/surfer-execution/src/index.js';
import { LocalSurferExperimentStore } from '../../adapters/surfer-experiment-local/src/index.js';
import {
  ShotgunSurferCognitiveSource,
  ShotgunSurferSourceBridgeV2,
} from '../../adapters/surfer-shotgun-bridge/src/index.js';
import type { SurferSourceSessionPortV2 } from '../../packages/contracts/src/surfer-source-binding-v2.js';
import { PostgresSurferSourceSession } from '../../adapters/surfer-shotgun-source-postgres/src/index.js';
import { ShotgunSurferScopedRuleMemorySession } from '../../adapters/surfer-shotgun-bridge/src/rule-memory.js';
import { SurferScopedRuleMemoryService } from '../../modules/surfer-learning/src/rule-memory.js';
import { inspectionProseFixture } from '../helpers/surfer-inspection-prose-fixture.js';
import { SurferBoundedRuleProofReader } from '../../adapters/surfer-document-memory/src/bounded-rule-proof.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL;
describe.skipIf(!target)('Bounded local induction actual Source/execution PostgreSQL', () => {
  let pool: Pool, principalId: string, root: string;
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
        accountId: 'bounded-local-contract',
      })
    ).principalId;
    root = await mkdtemp(path.join(os.tmpdir(), 'surfer-bounded-'));
  }, 60000);
  afterAll(async () => {
    await pool?.end();
    if (root) {
      if (
        path.dirname(path.resolve(root)) !== path.resolve(os.tmpdir()) ||
        !path.basename(root).startsWith('surfer-bounded-')
      )
        throw Error('Unexpected bounded cleanup.');
      await rm(root, { recursive: true, force: true });
    }
  });
  for (const { format, name } of [
    {
      format: 'paired',
      name: 'learns from inspection prose, evaluates a separated cohort, and reopens the stored rule',
    },
    {
      format: 'split',
      name: 'learns from interleaved inspection sections by matching explicit event identifiers',
    },
  ] as const) {
    it(
      name,
      async () => {
        const f = await boundedSourceFixture(pool, principalId, root);
        try {
          const {
            stored,
            text,
            selections,
            task,
            trial,
            dataset,
            proof,
            heldOut,
            bindPassages,
            passages,
          } = await inspectionProseFixture(f, format);
          // Short source excerpts are substituted at the same position as an eligible observation.
          const unrelatedRecords = [
            // EAC, TR-PR162131 Rev 0, p.18. Equipment deviation, not the unit's verdict.
            'Chamber 59 lost humidity control after 8 cycles.',
            // EAC, T58722.01 Rev D, Appendix C p.43. Planned conditions, not observations.
            'Temperature: 25°C ± 10°C (77°F ± 18°F)',
            // EAC, TR-PR171950-00 Rev 2, p.12. Overall verdict without matching observations.
            'The EUT passed all defined requirements after the test was completed.',
            // An authored exception which this extraction profile cannot interpret.
            '검사 B0의 판정은 불합격이었다. 재료 등급 A, 습도 60 %, 온도 49 °C로 기록했다. 재검사 제외.',
          ];
          for (const line of unrelatedRecords) {
            const replacement = [...passages];
            replacement[0] =
              format === 'split'
                ? passages[0] + '\n' + line
                : passages[0]!.split('\n')[0] + '\n' + line;
            const invalid = await bindPassages(replacement);
            await expect(
              trial.run(f.actual.request, {
                ...task,
                basis: invalid.view.basis,
                selections: invalid.selections,
              }),
            ).rejects.toThrow('Unsupported inspection observation wording or unit');
          }
          if (format === 'split') {
            const variants = [
              [passages[0]!.replace(/^.*검사 A0의 실측값은.*\n?/mu, ''), 'Missing measured values'],
              [
                passages[0]!.replace('검사 A0의 실측값은', '검사 B0의 실측값은'),
                'Duplicate inspection observation role',
              ],
              [
                passages[0]!.replace('검사 A0에서는', '검사 ORPHAN에서는'),
                'Missing measured values',
              ],
              [
                passages[0] + '\n검사 A15의 판정은 불합격으로 기록했다.',
                'Duplicate inspection observation role',
              ],
            ] as const;
            for (const [passage, message] of variants) {
              const invalid = await bindPassages([passage, ...passages.slice(1)]);
              await expect(
                trial.run(f.actual.request, {
                  ...task,
                  basis: invalid.view.basis,
                  selections: invalid.selections,
                }),
              ).rejects.toThrow(message);
            }
          }
          const incompleteSelections = selections.map((selection, i) =>
            i === 15 ? { ...selection, end: selection.end - 1 } : selection,
          );
          await expect(
            trial.run(f.actual.request, { ...task, selections: incompleteSelections }),
          ).rejects.toThrow('complete current Source');
          expect((await f.ledger.snapshot()).state.records).toHaveLength(0);
          expect(dataset.read).not.toHaveBeenCalled();
          const result = await trial.run(f.actual.request, task);
          expect(result.assessment?.correct).toBe(32);
          expect(result.evaluation?.receipt).toMatchObject({
            status: 'SCOPE_VALIDATED',
            correct: 16,
            total: 16,
            unknown: 0,
          });
          expect(dataset.read).toHaveBeenCalledTimes(1);
          const other = new Pool({ connectionString: target, max: 2 });
          try {
            const sessions = new ShotgunSurferScopedRuleMemorySession(
              new PostgresSurferSourceSession(other),
            );
            const memory = new SurferScopedRuleMemoryService(sessions, proof);
            const saved = await memory.remember(f.actual.request, {
              schemaVersion: '1.0.0',
              contract: 'surfer.scoped-rule-memory.v1',
              operationId: 'remember:' + f.task.runId,
              memoryId: 'inspection-rule:' + f.task.runId,
              proofId: proof.proofId,
              expectedRevision: null,
              expectedActiveSnapshotId: null,
            });
            if (format === 'split') {
              const recall = await memory.ask(f.actual.request, {
                schemaVersion: '1.0.0',
                contract: 'surfer.scoped-rule-question.v1',
                snapshotId: null,
                memoryId: saved.artifact.artifactId,
                kind: 'RECALL',
                features: {},
              });
              expect(recall.answers[0]?.citations.map(({ quote }) => quote)).toEqual(passages);
            }
            const question = {
              schemaVersion: '1.0.0',
              contract: 'surfer.scoped-rule-question.v1',
              snapshotId: null,
              memoryId: saved.artifact.artifactId,
              kind: 'APPLY',
              features: heldOut[0]!.features,
            };
            expect(
              (await new SurferScopedRuleMemoryService(sessions).ask(f.actual.request, question))
                .answers[0],
            ).toMatchObject({ state: 'ACTIVE', outcome: 'TRUE' });
            await f.actual.source(text.replace('판정은 합격', '판정은 불합격'), {
              sourceId: stored.sourceId,
            });
            expect((await memory.ask(f.actual.request, question)).answers).toEqual([]);
          } finally {
            await other.end();
          }
        } finally {
          f.proposer.close();
        }
      },
      90000,
    );
  }
  it('persists a true local worker candidate then claims before one locked read', async () => {
    const f = await boundedSourceFixture(pool, principalId, root),
      claim = vi.spyOn(f.experiments, 'claim'),
      read = vi.spyOn(f.corpus.evaluation, 'read');
    try {
      const r = await f.trial().run(f.actual.request, f.task);
      expect(r.assessment?.correct).toBe(32);
      expect(r.evaluation?.receipt.correct).toBe(16);
      expect(claim.mock.invocationCallOrder[0]).toBeLessThan(read.mock.invocationCallOrder[0]!);
      expect(read).toHaveBeenCalledTimes(1);
      const snapshot = await f.ledger.snapshot();
      expect(snapshot.state.records[0]?.state).toBe('SETTLED');
      expect(snapshot.accounted.calls).toBe(0);
      expect(r.candidate?.proposer.provider).toBe('local-symbolic');
    } finally {
      f.proposer.close();
    }
  });
  it('replays the empirical candidate and locked qualification without admitting it through the exact proof path', async () => {
    const f = await boundedSourceFixture(pool, principalId, root);
    try {
      const trial = new SurferBoundedInductionTrial({ ...f.options, selection: 'EMPIRICAL_V1' });
      const read = vi.spyOn(f.corpus.evaluation, 'read');
      const first = await trial.run(f.actual.request, f.task);
      expect(first).toMatchObject({
        status: 'LOCKED_EVALUATED',
        qualification: 'EMPIRICAL_QUALIFIED',
      });
      const second = await trial.run(f.actual.request, f.task);
      expect(second).toMatchObject({
        qualification: 'EMPIRICAL_QUALIFIED',
        evaluation: { replayed: true },
      });
      expect(read).toHaveBeenCalledTimes(1);
      const proof = new SurferBoundedRuleProofReader(
        {
          task: f.task,
          development: f.development,
          descriptor: await f.corpus.evaluation.describe(f.context),
        },
        f.ledger,
        f.experiments,
      );
      await expect(proof.read(proof.proofId, f.view)).rejects.toThrow('no settled local execution');
    } finally {
      f.proposer.close();
    }
  });
  it('reopens actual execution rows and experiment journal with no new worker or evaluation', async () => {
    const f = await boundedSourceFixture(pool, principalId, root),
      read = vi.spyOn(f.corpus.evaluation, 'read');
    try {
      const first = await f.trial().run(f.actual.request, f.task);
      f.proposer.close();
      let calls = 0;
      const proposer = new SurferBoundedLocalProposer(
        new SurferExecutionLedger(new PostgresSurferExecutionStore(pool), f.policy),
        {
          run: async () => {
            calls++;
            throw Error('Replay started worker');
          },
        },
      );
      try {
        const r = await new SurferBoundedInductionTrial({
          ...f.options,
          proposer,
          experiments: new LocalSurferExperimentStore(f.journal),
        }).run(f.actual.request, f.task);
        expect(r.candidate).toEqual(first.candidate);
        expect(r.evaluation?.replayed).toBe(true);
        expect(calls).toBe(0);
        expect(read).toHaveBeenCalledTimes(1);
      } finally {
        proposer.close();
      }
    } finally {
      f.proposer.close();
    }
  });
  it('refuses changed Source before creating a local execution reservation', async () => {
    const f = await boundedSourceFixture(pool, principalId, root),
      read = vi.spyOn(f.corpus.evaluation, 'read');
    try {
      await f.actual.source('replacement', { sourceId: f.stored.sourceId });
      await expect(f.trial().run(f.actual.request, f.task)).rejects.toThrow();
      expect((await f.ledger.snapshot()).state.records).toHaveLength(0);
      expect(read).not.toHaveBeenCalled();
    } finally {
      f.proposer.close();
    }
  });
  it('rejects another project and revoked membership without a worker', async () => {
    const f = await boundedSourceFixture(pool, principalId, root),
      other = await createSurferSourceFixture(pool, principalId);
    try {
      await expect(f.trial().run(other.request, f.task)).rejects.toThrow('fixed run');
      await pool.query(
        'DELETE FROM auth.project_memberships WHERE project_id=$1 AND principal_id=$2',
        [f.actual.projectId, principalId],
      );
      await expect(f.trial().run(f.actual.request, f.task)).rejects.toThrow();
      expect((await f.ledger.snapshot()).state.records).toHaveLength(0);
    } finally {
      f.proposer.close();
    }
  });
  it('rejects training label substitution even when Source IDs are unchanged', async () => {
    const f = await boundedSourceFixture(pool, principalId, root);
    f.options.development.cases[0] = {
      ...f.options.development.cases[0]!,
      observedOutcome: !f.options.development.cases[0]!.observedOutcome,
    };
    // The real dataset proof remains the original cohort.
    f.options.dataset = f.corpus.evaluation;
    try {
      await expect(f.trial().run(f.actual.request, f.task)).rejects.toThrow('cohort');
      expect((await f.ledger.snapshot()).state.records).toHaveLength(0);
    } finally {
      f.proposer.close();
    }
  });
  it('holds no Source transaction while the trusted worker runs', async () => {
    const f = await boundedSourceFixture(pool, principalId, root);
    let active = 0;
    const sessions: SurferSourceSessionPortV2 = {
        withSnapshotV2: async (r, apply) => {
          active++;
          try {
            return await f.sessions.withSnapshotV2(r, apply);
          } finally {
            active--;
          }
        },
      },
      proposer = new SurferBoundedLocalProposer(f.ledger, {
        run: async (...args) => {
          expect(active).toBe(0);
          return f.worker.run(...args);
        },
      }),
      source = new ShotgunSurferCognitiveSource(new ShotgunSurferSourceBridgeV2(sessions));
    try {
      expect(
        (
          await new SurferBoundedInductionTrial({ ...f.options, source, proposer }).run(
            f.actual.request,
            f.task,
          )
        ).evaluation?.receipt.correct,
      ).toBe(16);
    } finally {
      proposer.close();
      f.proposer.close();
    }
  });
  it('checks Source again after durable worker completion', async () => {
    const f = await boundedSourceFixture(pool, principalId, root),
      read = vi.spyOn(f.corpus.evaluation, 'read');
    f.options.proposer = {
      propose: async (r, s) => {
        const v = await f.proposer.propose(r, s);
        await f.actual.source('changed during work', { sourceId: f.stored.sourceId });
        return v;
      },
    };
    try {
      await expect(f.trial().run(f.actual.request, f.task)).rejects.toThrow();
      expect(read).not.toHaveBeenCalled();
      expect((await f.ledger.snapshot()).state.records[0]?.state).toBe('SETTLED');
    } finally {
      f.proposer.close();
    }
  });
  it('leaves locked data untouched for an unsupported XOR grammar', async () => {
    const f = await boundedSourceFixture(pool, principalId, root, undefined, (rows) =>
        rows.map((c, i) => ({
          ...c,
          features: { a: { value: !!(i & 1) }, b: { value: !!(i & 2) } },
          observedOutcome: !!(i & 1) !== !!(i & 2),
        })),
      ),
      read = vi.spyOn(f.corpus.evaluation, 'read'),
      claim = vi.spyOn(f.experiments, 'claim');
    try {
      const r = await f.trial().run(f.actual.request, f.task);
      expect(r.status).toBe('NO_CANDIDATE');
      expect(r.result.proposal?.status).toBe('NO_FIT');
      expect(read).not.toHaveBeenCalled();
      expect(claim).not.toHaveBeenCalled();
    } finally {
      f.proposer.close();
    }
  });
  it('never rereads heldout labels after an uncertain durable receipt', async () => {
    const f = await boundedSourceFixture(pool, principalId, root),
      read = vi.spyOn(f.corpus.evaluation, 'read');
    vi.spyOn(f.experiments, 'complete').mockRejectedValue(Error('uncertain experiment receipt'));
    try {
      await expect(f.trial().run(f.actual.request, f.task)).rejects.toThrow();
      await expect(f.trial().run(f.actual.request, f.task)).rejects.toThrow();
      expect(read).toHaveBeenCalledTimes(1);
      expect((await f.ledger.snapshot()).state.records).toHaveLength(1);
    } finally {
      f.proposer.close();
    }
  });
});
