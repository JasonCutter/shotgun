import type { SurferCognitiveSourcePort } from '../../../packages/contracts/src/surfer-cognition.js';
import type {
  SurferAccessContext,
  SurferDatasetDescriptor,
  SurferExperimentDatasetPort,
  SurferExperimentStorePort,
} from '../../../packages/contracts/src/surfer-experiment.js';
import type { SurferBoundedProposerPort } from '../../../packages/contracts/src/surfer-bounded-induction.js';
import type {
  SurferInductionDatasetPort,
  SurferInductionDevelopment,
} from '../../../packages/contracts/src/surfer-induction.js';
import type {
  SurferCompletedExperimentPort,
  SurferRuleEvaluationSource,
  SurferScopedRuleMemorySessionPort,
  SurferTemporalWindowSeal,
} from '../../../packages/contracts/src/surfer-rule-memory.js';
import { readSurferRuleMemorySession } from '../../../packages/contracts/src/surfer-rule-memory.js';
import { surferDigest, surferFailure } from '../../../packages/contracts/src/surfer-learning.js';
import { decodeSurferSourceRequest } from '../../../packages/contracts/src/surfer-source.js';
import { SurferScopedRuleMemoryService } from '../../../modules/surfer-learning/src/rule-memory.js';
import type { SurferInterpretationTask } from '../../../modules/surfer-execution/src/provider-executor.js';
import type { SurferExecutionLedger } from '../../../modules/surfer-execution/src/index.js';
import { SurferBoundedInductionTrial } from './bounded-induction-trial.js';
import { SurferBoundedRuleProofReader } from './bounded-rule-proof.js';

type ActivationWindow = SurferTemporalWindowSeal & {
  readonly dataset: SurferExperimentDatasetPort;
};

export type SurferBoundedActivationRegistration = {
  readonly task: SurferInterpretationTask;
  readonly descriptor: SurferDatasetDescriptor;
  readonly expectedActiveSnapshotId: string | null;
  readonly ledger: Pick<SurferExecutionLedger, 'read'>;
  readonly dataset: SurferInductionDatasetPort;
  readonly experiments: SurferExperimentStorePort & SurferCompletedExperimentPort;
  readonly proposer: SurferBoundedProposerPort;
  readonly context: SurferAccessContext;
  readonly development: SurferInductionDevelopment;
  readonly evaluationSource?: SurferRuleEvaluationSource;
  readonly lockEvaluationBeforeProposal?: true;
  readonly assertApprovalCurrent?: () => Promise<void>;
  readonly guardedEvaluationIdentity?: string;
  readonly certifyIntegerBrackets?: true;
  readonly empiricalDiagnostic?: true;
  readonly temporal?: {
    readonly scenario: string;
    readonly clock: 'TIMESTAMP' | 'CYCLE_INDEX';
    readonly windows: readonly [ActivationWindow, ActivationWindow, ActivationWindow];
  };
};

/** A startup registration grants one server-prepared cohort an initial publication attempt. */
export function createSurferBoundedRuleActivation(
  registration: SurferBoundedActivationRegistration,
  source: SurferCognitiveSourcePort,
  sessions: SurferScopedRuleMemorySessionPort,
  assertOwner: (actor: unknown) => Promise<unknown>,
) {
  const {
    dataset: registeredDataset,
    experiments,
    ledger,
    proposer,
    expectedActiveSnapshotId,
  } = registration;
  const { task, descriptor, context, development } = structuredClone({
    task: registration.task,
    descriptor: registration.descriptor,
    context: registration.context,
    development: registration.development,
  });
  const schedule = registration.temporal;
  const lockedSourceDigest =
    registration.lockEvaluationBeforeProposal && registration.evaluationSource
      ? surferDigest({
          viewDigest: registration.evaluationSource.viewDigest,
          partition: descriptor.partitions.locked,
        })
      : undefined;
  const dataset: SurferInductionDatasetPort = {
    async describe(access) {
      const current = await registeredDataset.describe(access);
      if (surferDigest(current) !== surferDigest(descriptor))
        throw surferFailure('The registered evaluation cohort changed.');
      return current;
    },
    describeDevelopment: (access) => registeredDataset.describeDevelopment(access),
    read: (access, partition) => registeredDataset.read(access, partition),
  };
  const temporal = schedule && {
    ...schedule,
    windows: [
      { ...schedule.windows[0] },
      { ...schedule.windows[1] },
      { ...schedule.windows[2] },
    ] as const,
  };
  const seal = ({ start, end, digest, revision }: ActivationWindow) => ({
    start,
    end,
    digest,
    revision,
  });
  const proof = new SurferBoundedRuleProofReader(
    {
      task,
      development,
      descriptor,
      ...(registration.evaluationSource ? { evaluationSource: registration.evaluationSource } : {}),
      ...(lockedSourceDigest ? { lockedSourceDigest } : {}),
      ...(registration.guardedEvaluationIdentity ? { requireAllLockedCases: true as const, guardedEvaluation: true as const } : {}),
      ...(temporal
        ? {
            empirical: {
              scenario: temporal.scenario,
              clock: temporal.clock,
              windows: [
                seal(temporal.windows[0]),
                seal(temporal.windows[1]),
                seal(temporal.windows[2]),
              ],
            },
          }
        : {}),
    },
    ledger,
    experiments,
  );
  const memory = new SurferScopedRuleMemoryService(sessions, {
    prepared: (id) => proof.prepared(id),
    async read(id, view) {
      await registration.assertApprovalCurrent?.();
      const result = await proof.read(id, view);
      await registration.assertApprovalCurrent?.();
      return result;
    },
  });
  const trial = new SurferBoundedInductionTrial({
    runId: task.runId,
    ...(registration.evaluationSource
      ? { inspectionDatasetId: development.datasetId }
      : { development }),
    ...(lockedSourceDigest ? { lockedSourceDigest } : {}),
    ...(registration.guardedEvaluationIdentity ? { guardedEvaluationIdentity: registration.guardedEvaluationIdentity } : {}),
    ...(registration.assertApprovalCurrent ? { assertApprovalCurrent: registration.assertApprovalCurrent } : {}),
    context,
    source,
    proposer,
    dataset,
    experiments,
    ...(temporal || registration.empiricalDiagnostic ? { selection: 'EMPIRICAL_V1' } : {}),
  });
  const operationId = `bounded-activation:${task.runId}`;
  let finished = false;
  return {
    async cycle(actor: unknown): Promise<{ status: 'EMPTY' | 'COMPLETED' | 'BLOCKED' }> {
      const request = decodeSurferSourceRequest(actor);
      if (request.projectId !== context.spaceId)
        throw surferFailure('Rule activation belongs to another project.');
      if (finished) return { status: 'EMPTY' };
      await assertOwner(request);
      await registration.assertApprovalCurrent?.();
      const prior = await readSurferRuleMemorySession(sessions, request, (session) =>
        session.findCommit(operationId + ':publish'),
      );
      if (prior) {
        finished = true;
        return { status: 'EMPTY' };
      }
      const result = await trial.run(request, task, undefined, temporal);
      if (result.status === 'EXECUTION_INCOMPLETE') return { status: 'BLOCKED' };
      const qualified =
        result.status === 'TEMPORAL_EVALUATED'
          ? result.temporal?.status === 'QUALIFIED'
          : result.status === 'LOCKED_EVALUATED' &&
            result.evaluation.receipt.status === 'SCOPE_VALIDATED';
      if (!qualified || registration.empiricalDiagnostic) {
        finished = true;
        return { status: 'EMPTY' };
      }
      await memory.remember(request, {
        schemaVersion: '1.0.0',
        contract: 'surfer.scoped-rule-memory.v1',
        operationId,
        memoryId: `bounded-rule:${task.runId}`,
        proofId: proof.proofId,
        expectedRevision: null,
        expectedActiveSnapshotId,
      });
      finished = true;
      return { status: 'COMPLETED' };
    },
  };
}
