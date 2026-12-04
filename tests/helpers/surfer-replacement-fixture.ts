import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import type { Pool } from 'pg';
import { ruleReviewFixture } from './surfer-rule-review-fixture.js';
import { createSurferReplacementFuture } from '../../adapters/surfer-reference-corpus/src/replacement-future.js';
import { buildSurferRepairDevelopment } from '../../modules/surfer-learning/src/replacement-proof.js';
import {
  readSurferRuleReviewViews,
  type SurferReviewedRuleMemoryPayload,
} from '../../modules/surfer-learning/src/rule-memory-state.js';
import { SurferExecutionLedger } from '../../modules/surfer-execution/src/index.js';
import { PostgresSurferExecutionStore } from '../../adapters/surfer-execution-postgres/src/index.js';
import { SurferWorkerThreads } from '../../adapters/surfer-worker-threads/src/index.js';
import { SurferReplacementLocalProposer } from '../../adapters/surfer-symbolic-proposer/src/replacement.js';
import { SurferRuleReplacementTrial } from '../../adapters/surfer-document-memory/src/rule-replacement.js';
import { LocalSurferExperimentStore } from '../../adapters/surfer-experiment-local/src/index.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import type { SurferExperimentDatasetPort } from '../../packages/contracts/src/surfer-experiment.js';
export const replacementWorkerUrl = () =>
  pathToFileURL(
    path.resolve(
      '.data/surfer-bounded-worker-build/adapters/surfer-symbolic-proposer/src/replacement-worker.js',
    ),
  );
export async function replacementFixture(
  pool: Pool,
  principalId: string,
  root: string,
  seed: string = randomUUID(),
  generation: string = randomUUID(),
  contradictory = false,
  scenario?: {
    corpusFactory: Parameters<typeof ruleReviewFixture>[4];
    future: (seed: string, generation: string, development: unknown) => SurferExperimentDatasetPort;
    actual?: Parameters<typeof ruleReviewFixture>[5];
    beforeReview?: (fixture: Awaited<ReturnType<typeof ruleReviewFixture>>) => Promise<void>;
  },
) {
  const f = await ruleReviewFixture(
    pool,
    principalId,
    root,
    seed,
    scenario?.corpusFactory,
    scenario?.actual,
  );
  let current: { artifact: typeof f.saved.artifact; snapshotId: string } = f.saved;
  await scenario?.beforeReview?.(f);
  const observations = contradictory
    ? [f.observation()]
    : f.corpus.counterexamples.read(f.context).map((c) =>
        f.observation({
          eventId: c.caseId,
          eventGroup: c.eventGroup,
          features: { ...c.features },
          observedOutcome: c.observedOutcome,
        }),
      );
  const reviewedSources = [];
  for (const o of observations) {
    const g = await f.ground(o);
    current = await f.review.review(f.actual.request, f.command(g, current));
    reviewedSources.push(g.stored);
  }
  const datasetId = 'replacement-future:' + surferDigest(generation).slice(7, 31),
    parent = await f.sessions.withSession(f.actual.request, async (s) =>
      s.readArtifact(current.artifact),
    ),
    payload = parent.payload as unknown as SurferReviewedRuleMemoryPayload,
    development = await f.sessions.withSession(f.actual.request, async (s) => {
      const reviews = await readSurferRuleReviewViews(s.source, f.actual.request, payload),
        training = await s.source.withCurrent(
          f.actual.request,
          payload.proof.basis,
          payload.proof.selections,
          (v) => v,
        );
      return buildSurferRepairDevelopment(payload, training, reviews, datasetId);
    }),
    dataset: SurferExperimentDatasetPort = contradictory
      ? {
          describe: async () => ({
            datasetId: development.datasetId,
            revision: 1,
            domain: development.cases[0]!.domain,
            scope: development.cases[0]!.scope,
            developmentCaseIds: development.cases.map((c) => c.caseId),
            developmentEventGroups: development.cases.map((c) => c.eventGroup),
            partitions: {
              locked: { count: 0, digest: surferDigest([]) },
              future: { count: 16, digest: surferDigest('unread-contradiction-test-double') },
            },
          }),
          read: async () => {
            throw Error('Contradiction test must not open its future capability.');
          },
        }
      : (scenario?.future ?? createSurferReplacementFuture)(seed, generation, development),
    runId = randomUUID(),
    policy = {
      ...f.policy,
      executionIdentity: 'local-deterministic-replacement-v1',
      modelRevision: 'local-symbolic/replacement-v1',
      budgetId: randomUUID(),
      generation: 'replacement-' + runId,
      deadlineAtMs: Date.now() + 60000,
    },
    execution = new SurferExecutionLedger(new PostgresSurferExecutionStore(pool), policy),
    worker = new SurferWorkerThreads(replacementWorkerUrl()),
    proposer = new SurferReplacementLocalProposer(execution, worker),
    experiments = new LocalSurferExperimentStore(path.join(root, 'replacement-' + runId)),
    command = {
      schemaVersion: '1.0.0',
      contract: 'surfer.rule-replacement.v1',
      runId,
      operationId: 'semantic:' + runId + ':replacement',
      expectedArtifact: current.artifact,
      expectedActiveSnapshotId: current.snapshotId,
      successorId: 'replacement:' + randomUUID(),
    },
    options = {
      sessions: f.sessions,
      context: f.context,
      proposer,
      execution,
      dataset,
      experiments,
    };
  return {
    ...f,
    current,
    reviewedSources,
    parent,
    development,
    dataset,
    generation,
    seed,
    repairPolicy: policy,
    execution,
    worker,
    proposer,
    experiments,
    replacementCommand: command,
    replacementOptions: options,
    replacement: () => new SurferRuleReplacementTrial(options),
  };
}
