import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { randomUUID, createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { expect, it, vi } from 'vitest';
import { PostgresAuthRepository } from '../../adapters/postgres-auth/src/index.js';
import { PostgresSurferExecutionStore } from '../../adapters/surfer-execution-postgres/src/index.js';
import { PostgresSurferSourceSession } from '../../adapters/surfer-shotgun-source-postgres/src/index.js';
import {
  ShotgunSurferCognitiveSource,
  ShotgunSurferSourceBridgeV2,
} from '../../adapters/surfer-shotgun-bridge/src/index.js';
import { SurferBoundedLocalProposer } from '../../adapters/surfer-symbolic-proposer/src/index.js';
import { SurferWorkerThreads } from '../../adapters/surfer-worker-threads/src/index.js';
import { SurferBoundedInductionTrial } from '../../adapters/surfer-document-memory/src/bounded-induction-trial.js';
import { SurferExecutionLedger } from '../../modules/surfer-execution/src/index.js';
import {
  readSurferInspectionDevelopment,
  readSurferRecordedInspectionObservations,
} from '../../modules/surfer-learning/src/inspection-development.js';
import { surferScopedRuleSourceMatches } from '../../modules/surfer-learning/src/scoped-rule-proof.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import {
  decodeSurferExecutionPolicy,
  zeroSurferUsage,
} from '../../packages/contracts/src/surfer-execution.js';
import { unicodeLength, unicodeSlice } from '../../packages/contracts/src/document-evidence.js';
import type { SurferInterpretationTask } from '../../modules/surfer-execution/src/provider-executor.js';
import {
  boundedWorkerUrl,
  buildBoundedWorker,
} from '../helpers/surfer-bounded-induction-fixture.js';
import {
  createSurferSourceFixture,
  migrateSurferSourceDatabase,
} from '../helpers/surfer-source-database.js';

const root = '.data/surfer-turn-01-inspections';
const manifestSha256 = '33d7ff97db512704bdcdbe884d8a9a7e8ce6e759154b8cc174bc416bad9daa2c';
const datasetId = 'nyc-dohmh-inspections:2026-11-21';
const target = process.env.SURFER_ISOLATED_DATABASE_URL;
const enabled = process.env.SHOTGUN_SURFER_TURN_03 === '1';
const restoring = process.env.SHOTGUN_SURFER_TURN_03_RESTORE === '1';
const sum = (value: Buffer) => createHash('sha256').update(value).digest('hex');

async function openDatabase() {
  const identified = new URL(target!);
  if (
    identified.hostname !== '127.0.0.1' ||
    identified.username !== 'surfer_test' ||
    identified.pathname !== '/shotgun_test_surfer'
  )
    throw new Error('Disposable inspection database only.');
  await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
  return new Pool({ connectionString: target, max: 4, statement_timeout: 15000 });
}

it.skipIf(!target || !enabled || restoring)(
  'derives and freezes a grounded inspection candidate without an evaluator port',
  async () => {
    const manifestBytes = await readFile(root + '/freeze-manifest.json');
    expect(sum(manifestBytes)).toBe(manifestSha256);
    const manifest = JSON.parse(manifestBytes.toString('utf8')) as {
      artifactSha256: Record<string, string>;
    };
    const docRef = 'learner/inspection-records.txt';
    const doc = await readFile(root + '/' + docRef);
    expect(sum(doc)).toBe(manifest.artifactSha256[docRef]);
    const sourceText = doc.toString('utf8');
    const expectedBytes = await readFile(root + '/learner/development.json');
    expect(sum(expectedBytes)).toBe(manifest.artifactSha256['learner/development.json']);
    const expected = JSON.parse(expectedBytes.toString('utf8')) as {
      caseId: string;
      score: number;
      inspectionType: string;
      observedGrade: string;
      publisherRowDigest: string;
    }[];

    buildBoundedWorker();
    const pool = await openDatabase();
    try {
      await migrateSurferSourceDatabase(pool);
      const auth = new PostgresAuthRepository(pool);
      const principalId = (
        await auth.bootstrapLocalOwnerPrincipal({ accountId: 'turn-03-public-inspection-owner' })
      ).principalId;
      const fixture = await createSurferSourceFixture(pool, principalId);
      const stored = await fixture.source(sourceText, { sensitivity: 'public' });
      const sessions = new PostgresSurferSourceSession(pool);
      const source = new ShotgunSurferCognitiveSource(new ShotgunSurferSourceBridgeV2(sessions));
      const evidenceId = await sessions.withSnapshotV2(
        fixture.request,
        async (snapshot) =>
          (await snapshot.readMaterialV2(stored.sourceId)).material.rootEvidenceId,
      );
      const paragraphs = sourceText.split('\n\n');
      expect(paragraphs).toHaveLength(32);
      let start = 0;
      const selections = Array.from({ length: 16 }, (_, i) => {
        const quote = paragraphs.slice(i * 2, i * 2 + 2).join('\n\n');
        const selection = {
          sourceId: stored.sourceId,
          evidenceId,
          start,
          end: start + unicodeLength(quote),
          targetUnit: null,
        };
        start = selection.end + 2;
        return selection;
      });
      const view = await source.observe(fixture.request, { schemaVersion: '1.0.0', selections });
      const development = readSurferInspectionDevelopment(datasetId, view);
      const records = readSurferRecordedInspectionObservations(view);
      expect(records).toHaveLength(32);
      const recordsWithPublisher = records.map(({ scope: _scope, ...record }, index) => {
        const published = expected[index]!;
        expect(record).toMatchObject({
          event: published.caseId,
          type: published.inspectionType,
          score: published.score,
          grade: published.observedGrade,
        });
        for (const span of Object.values(record.spans))
          expect(unicodeSlice(sourceText, span.start, span.end)).toBe(span.quote);
        return { ...record, publisherRowDigest: published.publisherRowDigest };
      });
      expect(surferScopedRuleSourceMatches(development, view)).toBe(true);

      const runId = randomUUID();
      const task: SurferInterpretationTask = {
        schemaVersion: '1.0.0',
        runId,
        operationId: 'semantic:' + runId + ':bounded-induction',
        stepId: 'propose',
        attempt: 1,
        priority: 'FOREGROUND',
        basis: view.basis,
        selections,
      };
      const context = {
        spaceId: fixture.projectId,
        accessScope: ['owner'],
        clearance: 'private' as const,
      };
      const policy = decodeSurferExecutionPolicy({
        schemaVersion: '1.0.0',
        budgetId: randomUUID(),
        generation: 'turn-03:' + runId,
        executionIdentity: 'local-deterministic-bounded-v1',
        modelRevision: 'local-symbolic/bounded-v1',
        egressPolicyRevision: 'DENY_NETWORK',
        pricingRevision: 'ZERO_PROVIDER',
        currency: 'USD',
        allowedSpaceIds: [fixture.projectId],
        limits: { ...zeroSurferUsage(), elapsedMs: 15000 },
        backgroundLimits: zeroSurferUsage(),
        maxConcurrent: 1,
        maxBackgroundConcurrent: 0,
        maxQueued: 4,
        unitMaxMs: 5000,
        workerMemoryMb: 64,
        deadlineAtMs: Date.now() + 60000,
      });
      const ledger = new SurferExecutionLedger(new PostgresSurferExecutionStore(pool), policy);
      const worker = new SurferWorkerThreads(boundedWorkerUrl());
      const invoked = vi.spyOn(worker, 'run');
      const proposer = new SurferBoundedLocalProposer(ledger, worker);
      const trial = new SurferBoundedInductionTrial({
        runId,
        context,
        source,
        proposer,
        inspectionDatasetId: datasetId,
      });
      try {
        const truncated = selections.map((selection, i) =>
          i === 15 ? { ...selection, end: selection.end - 1 } : selection,
        );
        await expect(
          trial.proposeDevelopment(fixture.request, { ...task, selections: truncated }),
        ).rejects.toThrow('complete current Source');
        await expect(trial.run(fixture.request, task)).rejects.toThrow(
          'requires fixed evaluation ports',
        );
        expect(invoked).not.toHaveBeenCalled();
        const proposed = await trial.proposeDevelopment(fixture.request, task);
        expect(proposed.status, JSON.stringify(proposed)).toBe('PROPOSED_FOR_LOCKED_EVALUATION');
        expect(proposed.assessment?.correct).toBe(32);
        expect(proposed.evaluation).toBeNull();
        expect(invoked).toHaveBeenCalledTimes(1);
        const resumed = await trial.proposeDevelopment(fixture.request, task);
        expect(resumed).toEqual(proposed);
        expect(invoked).toHaveBeenCalledTimes(1);
        if (!proposed.candidate || !proposed.assessment) throw new Error('No frozen candidate.');
        await writeFile(
          root + '/turn-03-work.json',
          JSON.stringify(
            {
              manifestSha256,
              documentSha256: sum(doc),
              datasetId,
              principalId,
              context,
              policy,
              task,
              candidate: proposed.candidate,
              candidateDigest: surferDigest(proposed.candidate),
              development,
              assessment: proposed.assessment,
              recordsWithPublisher,
              proposalCheckpointDigest: proposed.result.execution.resultRef,
              proposalReservationId: proposed.result.execution.reservationId,
              workerInvocations: invoked.mock.calls.length,
              truncatedSourceRejectedBeforeWorker: true,
              noEvaluatorCapability: true,
              predictionPanelReads: 0,
              published: false,
            },
            null,
            2,
          ) + '\n',
          { flag: 'wx' },
        );
      } finally {
        proposer.close();
      }
    } finally {
      await pool.end();
    }
  },
  90000,
);

it.skipIf(!target || !enabled || !restoring)(
  'restores the pending inspection candidate without invoking the worker or opening an evaluator',
  async () => {
    const frozenBytes = await readFile(root + '/turn-03-work.json');
    const work = JSON.parse(frozenBytes.toString('utf8')) as {
      manifestSha256: string;
      principalId: string;
      context: { spaceId: string; accessScope: string[]; clearance: 'private' };
      policy: unknown;
      task: SurferInterpretationTask;
      candidateDigest: string;
      proposalCheckpointDigest: string;
    };
    expect(work.manifestSha256).toBe(manifestSha256);
    const pool = await openDatabase();
    try {
      const auth = new PostgresAuthRepository(pool);
      const restoredSession = await auth.createSession(
        work.principalId,
        work.context.spaceId,
        new Date(Date.now() + 3600_000).toISOString(),
      );
      const actor = { projectId: work.context.spaceId, sessionToken: restoredSession.sessionToken };
      const sessions = new PostgresSurferSourceSession(pool);
      const source = new ShotgunSurferCognitiveSource(new ShotgunSurferSourceBridgeV2(sessions));
      const ledger = new SurferExecutionLedger(
        new PostgresSurferExecutionStore(pool),
        decodeSurferExecutionPolicy(work.policy),
      );
      const run = vi.fn(async () => {
        throw new Error('A restored candidate must not begin another worker.');
      });
      const proposer = new SurferBoundedLocalProposer(ledger, { run });
      try {
        const trial = new SurferBoundedInductionTrial({
          runId: work.task.runId,
          context: work.context,
          source,
          proposer,
          inspectionDatasetId: datasetId,
        });
        const resumed = await trial.proposeDevelopment(actor, work.task);
        expect(resumed.status).toBe('PROPOSED_FOR_LOCKED_EVALUATION');
        expect(surferDigest(resumed.candidate)).toBe(work.candidateDigest);
        expect(resumed.result.execution.resultRef).toBe(work.proposalCheckpointDigest);
        expect(run).not.toHaveBeenCalled();
        await writeFile(
          root + '/turn-03-restoration.json',
          JSON.stringify(
            {
              frozenWorkSha256: sum(frozenBytes),
              candidateDigest: work.candidateDigest,
              proposalCheckpointDigest: work.proposalCheckpointDigest,
              extraWorkerInvocations: run.mock.calls.length,
              predictionPanelReads: 0,
              published: false,
            },
            null,
            2,
          ) + '\n',
        );
      } finally {
        proposer.close();
      }
    } finally {
      await pool.end();
    }
  },
  60000,
);
