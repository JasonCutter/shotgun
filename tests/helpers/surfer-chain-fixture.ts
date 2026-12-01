import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Pool } from 'pg';
import { replacementFixture } from './surfer-replacement-fixture.js';
import {
  readSurferChainState,
  chainDevelopment,
  type ChainState,
} from '../../modules/surfer-learning/src/rule-chain-state.js';
import { createSurferChainFuture } from '../../adapters/surfer-reference-corpus/src/chain-future.js';
import { SurferRuleChainTrial } from '../../adapters/surfer-document-memory/src/rule-chain.js';
import { SurferContinuationLocalProposer } from '../../adapters/surfer-symbolic-proposer/src/continuation.js';
import { SurferWorkerThreads } from '../../adapters/surfer-worker-threads/src/index.js';
import { SurferExecutionLedger } from '../../modules/surfer-execution/src/index.js';
import { PostgresSurferExecutionStore } from '../../adapters/surfer-execution-postgres/src/index.js';
import { LocalSurferExperimentStore } from '../../adapters/surfer-experiment-local/src/index.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
export const chainWorkerUrl = () =>
  pathToFileURL(
    path.resolve(
      '.data/surfer-bounded-worker-build/adapters/surfer-symbolic-proposer/src/continuation-worker.js',
    ),
  );
export async function chainFixture(
  pool: Pool,
  principalId: string,
  root: string,
  seed: string = randomUUID(),
  firstFuture: string = randomUUID(),
) {
  const f = await replacementFixture(pool, principalId, root, seed, firstFuture),
    first = await f.replacement().run(f.actual.request, f.replacementCommand);
  f.proposer.close();
  if (first.status !== 'PUBLISHED') throw Error('Chain baseline did not qualify.');
  let current: { artifact: typeof first.artifact; snapshotId: string } = first;
  const closers: { close(): void }[] = [];
  const state = async () =>
    f.sessions.withSession(f.actual.request, async (s) =>
      readSurferChainState(s, f.actual.request, await s.readArtifact(current.artifact)),
    );
  const review = async (grade: string, outcome = false) => {
    const before = await state(),
      o = f.observation({
        datasetId: before.datasetId,
        features: { ...f.question.features, materialGrade: { value: grade } },
        observedOutcome: outcome,
      }),
      g = await f.ground(o),
      command = f.command(g, current),
      result = await f.review.review(f.actual.request, command);
    current = result;
    return { before, ground: g, command, result };
  };
  const prepare = async (generation: string = randomUUID()) => {
    const before = await state(),
      datasetId = 'chain-future:' + surferDigest(generation).slice(7, 31),
      development = chainDevelopment(before.baseline, before.observations, before.views, datasetId),
      dataset = createSurferChainFuture(
        seed,
        generation,
        development,
        before.history,
        before.cases,
      ),
      runId = randomUUID(),
      policy = {
        ...f.repairPolicy,
        budgetId: randomUUID(),
        generation: 'chain-' + runId,
        executionIdentity: 'local-deterministic-chain-v1',
        modelRevision: 'local-symbolic/continuation-v1',
        deadlineAtMs: Date.now() + 60000,
      },
      execution = new SurferExecutionLedger(new PostgresSurferExecutionStore(pool), policy),
      worker = new SurferWorkerThreads(chainWorkerUrl()),
      proposer = new SurferContinuationLocalProposer(execution, worker);
    closers.push(proposer);
    const journal = path.join(root, 'chain-' + runId),
      experiments = new LocalSurferExperimentStore(journal),
      command = {
        schemaVersion: '1.0.0',
        contract: 'surfer.rule-chain-requalify.v1',
        runId,
        operationId: 'semantic:' + runId + ':chain',
        expectedArtifact: current.artifact,
        expectedActiveSnapshotId: current.snapshotId,
        successorId: 'chain:' + randomUUID(),
      },
      options = {
        sessions: f.sessions,
        context: f.context,
        execution,
        proposer,
        dataset,
        experiments,
      };
    const run = async () => {
      const r = await new SurferRuleChainTrial(options).run(f.actual.request, command);
      if (r.status === 'PUBLISHED') current = r;
      return r;
    };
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
      run,
    };
  };
  const ask = async (grade: string) =>
    f.memory.ask(f.actual.request, {
      ...f.question,
      memoryId: current.artifact.artifactId,
      features: { ...f.question.features, materialGrade: { value: grade } },
    });
  const metrics = async () => {
    const r = await pool.query<{ payload: unknown }>(
      'SELECT payload FROM surfer_knowledge.space_state WHERE space_id=$1',
      [f.actual.projectId],
    );
    const value = r.rows[0]!.payload;
    const count = (x: unknown): number =>
      1 +
      (Array.isArray(x)
        ? x.reduce((n, v) => n + count(v), 0)
        : x && typeof x === 'object'
          ? Object.values(x).reduce<number>((n, v) => n + count(v), 0)
          : 0);
    return { entries: count(value), bytes: Buffer.byteLength(JSON.stringify(value)) };
  };
  return {
    ...f,
    first,
    seed,
    firstFuture,
    state,
    reviewNext: review,
    prepareNext: prepare,
    askGrade: ask,
    current: () => current,
    metrics,
    close: () => {
      for (const c of closers) c.close();
    },
  };
}
export type ChainFixture = Awaited<ReturnType<typeof chainFixture>>;
export type ChainLoadedState = ChainState;
