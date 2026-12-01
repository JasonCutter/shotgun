import { randomUUID } from 'node:crypto';
import path from 'node:path';
import type { Pool } from 'pg';
import { replacementFixture } from './surfer-replacement-fixture.js';
import { chainWorkerUrl } from './surfer-chain-fixture.js';
import { createSurferEmpiricalMiss } from '../../adapters/surfer-reference-corpus/src/empirical-miss.js';
import { SurferRuleChainTrial } from '../../adapters/surfer-document-memory/src/rule-chain.js';
import {
  readSurferChainState,
  chainDevelopment,
} from '../../modules/surfer-learning/src/rule-chain-state.js';
import { SurferContinuationLocalProposer } from '../../adapters/surfer-symbolic-proposer/src/continuation.js';
import { SurferWorkerThreads } from '../../adapters/surfer-worker-threads/src/index.js';
import { SurferExecutionLedger } from '../../modules/surfer-execution/src/index.js';
import { PostgresSurferExecutionStore } from '../../adapters/surfer-execution-postgres/src/index.js';
import { LocalSurferExperimentStore } from '../../adapters/surfer-experiment-local/src/index.js';
import {
  surferDigest,
  type SurferLearningCase,
} from '../../packages/contracts/src/surfer-learning.js';
import type { SurferExperimentDatasetPort } from '../../packages/contracts/src/surfer-experiment.js';
export async function empiricalMissFixture(
  pool: Pool,
  principalId: string,
  root: string,
  seed: string = randomUUID(),
  firstSeed: string = randomUUID(),
  actual?: NonNullable<Parameters<typeof replacementFixture>[6]>['actual'],
  corpusFactory: typeof createSurferEmpiricalMiss = createSurferEmpiricalMiss,
) {
  const started = performance.now();
  let corpus!: ReturnType<typeof createSurferEmpiricalMiss>,
    firstData: Awaited<ReturnType<SurferExperimentDatasetPort['read']>> | undefined,
    firstReads = 0;
  const f = await replacementFixture(pool, principalId, root, seed, firstSeed, false, {
      actual,
      corpusFactory: (seed, scope) => {
        corpus = corpusFactory(seed, scope);
        return corpus;
      },
      future: (_seed, generation, dev) => {
        const p = corpus.future(dev, generation, 'COMMISSIONING');
        return {
          ...p,
          read: async (...a) => {
            firstReads++;
            firstData = await p.read(...a);
            return firstData;
          },
        };
      },
    }),
    first = await f.replacement().run(f.actual.request, f.replacementCommand);
  f.proposer.close();
  if (first.status !== 'PUBLISHED') throw Error('Commissioning replacement failed.');
  let current = { artifact: first.artifact, snapshotId: first.snapshotId };
  const closers: { close(): void }[] = [];
  const state = () =>
    f.sessions.withSession(f.actual.request, async (s) =>
      readSurferChainState(s, f.actual.request, await s.readArtifact(current.artifact)),
    );
  const challenge = corpus.challenge(f.context),
    ask = (features = challenge.features) =>
      f.memory.ask(f.actual.request, {
        ...f.question,
        memoryId: current.artifact.artifactId,
        features,
      });
  const review = async (row: SurferLearningCase = challenge) => {
    const before = await state(),
      ground = await f.ground(
        f.observation({
          datasetId: before.datasetId,
          domain: row.domain,
          eventId: row.caseId,
          eventGroup: row.eventGroup,
          features: row.features,
          observedOutcome: row.observedOutcome,
        }),
      ),
      command = f.command(ground, current),
      result = await f.review.review(f.actual.request, command);
    current = result;
    return { before, ground, command, result };
  };
  const prepare = async (generation: string = randomUUID()) => {
    const before = await state(),
      datasetId = 'miss-corrected:' + surferDigest(generation).slice(7, 31),
      development = chainDevelopment(before.baseline, before.observations, before.views, datasetId),
      dataset = corpus.future(development, generation, 'DISCRIMINATING', before.history.features),
      runId = randomUUID(),
      policy = {
        ...f.repairPolicy,
        budgetId: randomUUID(),
        generation: 'miss-' + runId,
        executionIdentity: 'local-deterministic-chain-v1',
        modelRevision: 'local-symbolic/continuation-v1',
        deadlineAtMs: Date.now() + 60000,
      },
      execution = new SurferExecutionLedger(new PostgresSurferExecutionStore(pool), policy),
      worker = new SurferWorkerThreads(chainWorkerUrl()),
      proposer = new SurferContinuationLocalProposer(execution, worker),
      journal = path.join(root, 'miss-' + runId),
      experiments = new LocalSurferExperimentStore(journal),
      command = {
        schemaVersion: '1.0.0',
        contract: 'surfer.rule-chain-requalify.v1',
        runId,
        operationId: 'semantic:' + runId + ':chain',
        expectedArtifact: current.artifact,
        expectedActiveSnapshotId: current.snapshotId,
        successorId: 'miss:' + randomUUID(),
      },
      options = {
        sessions: f.sessions,
        context: f.context,
        execution,
        proposer,
        dataset,
        experiments,
      };
    closers.push(proposer);
    return {
      before,
      development,
      dataset,
      policy,
      execution,
      worker,
      proposer,
      journal,
      experiments,
      command,
      options,
      run: async () => {
        const r = await new SurferRuleChainTrial(options).run(f.actual.request, command);
        if (r.status === 'PUBLISHED') current = r;
        return r;
      },
    };
  };
  return {
    ...f,
    seed,
    first,
    challenge,
    firstData: () => structuredClone(firstData),
    firstReads: () => firstReads,
    setupMs: performance.now() - started,
    state,
    ask,
    reviewChallenge: review,
    prepareCorrection: prepare,
    current: () => current,
    close: () => {
      for (const p of closers) p.close();
    },
  };
}
