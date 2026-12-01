import {
  decodeSurferInductionDevelopment,
  surferInductionPages,
  type SurferInductionDatasetPort,
} from '../../../packages/contracts/src/surfer-induction.js';
import {
  decodeSurferAccessContext,
  type SurferAccessContext,
  type SurferExperimentStorePort,
} from '../../../packages/contracts/src/surfer-experiment.js';
import {
  assertSurferJson,
  surferDigest,
  surferFailure,
} from '../../../packages/contracts/src/surfer-learning.js';
import type {
  SurferBoundedProposerPort,
  SurferBoundedRequest,
} from '../../../packages/contracts/src/surfer-bounded-induction.js';
import { decodeSurferSourceRequest } from '../../../packages/contracts/src/surfer-source.js';
import type { SurferCognitiveSourcePort } from '../../../packages/contracts/src/surfer-cognition.js';
import type { SurferInterpretationTask } from '../../../modules/surfer-execution/src/provider-executor.js';
import { assessSurferInductionDevelopment } from '../../../modules/surfer-learning/src/development-assessment.js';
import {
  surferBoundedCandidate,
  surferBoundedExperimentSpec,
  surferBoundedSourceDigest,
} from '../../../modules/surfer-learning/src/bounded-candidate.js';
import { SurferExperimentService } from '../../../modules/surfer-learning/src/experiment-service.js';
import { readSurferInspectionDevelopment } from '../../../modules/surfer-learning/src/inspection-development.js';
import {
  qualifiesSurferEmpiricalDevelopment,
  qualifiesSurferEmpiricalHoldout,
} from '../../../modules/surfer-learning/src/empirical-policy.js';
import { evaluateSurferEmpiricalTemporal } from '../../../modules/surfer-learning/src/empirical-temporal-evaluation.js';

type EvaluationPorts = {
  dataset: SurferInductionDatasetPort;
  experiments: SurferExperimentStorePort;
};
type TemporalEvaluation = Pick<
  Parameters<typeof evaluateSurferEmpiricalTemporal>[0],
  'windows' | 'clock'
> & {
  scenario: string;
};
type Options = {
  runId: string;
  context: SurferAccessContext;
  source: SurferCognitiveSourcePort;
  proposer: SurferBoundedProposerPort;
  selection?: 'EMPIRICAL_V1';
  lockedSourceDigest?: string;
  guardedEvaluationIdentity?: string;
  assertApprovalCurrent?: () => Promise<void>;
} & (EvaluationPorts | { dataset?: never; experiments?: never }) &
  (
    | { development: unknown; inspectionDatasetId?: never }
    | { development?: never; inspectionDatasetId: string }
  );
/** Source-bound local algorithm induction; never masquerades as a model response. */
export class SurferBoundedInductionTrial {
  private readonly o: Options;
  private readonly development;
  private readonly context;
  constructor(options: Options) {
    if (
      !/^[A-Za-z0-9-]{1,40}$/.test(options.runId) ||
      (options.lockedSourceDigest !== undefined &&
        !/^sha256:[a-f0-9]{64}$/u.test(options.lockedSourceDigest))
    )
      throw surferFailure('Invalid local induction run.');
    this.o = { ...options };
    this.development =
      options.inspectionDatasetId === undefined
        ? decodeSurferInductionDevelopment(options.development)
        : undefined;
    this.context = decodeSurferAccessContext(options.context);
  }
  /** Prepare and persist the proposal without passing any evaluator capability. */
  proposeDevelopment(actor: unknown, input: SurferInterpretationTask, signal?: AbortSignal) {
    return this.execute(actor, input, signal);
  }
  async run(
    actor: unknown,
    input: SurferInterpretationTask,
    signal?: AbortSignal,
    temporal?: TemporalEvaluation,
  ) {
    const { dataset, experiments } = this.o;
    if (!dataset || !experiments)
      throw surferFailure('Local evaluation requires fixed evaluation ports.');
    return this.execute(actor, input, signal, { dataset, experiments, temporal });
  }
  private async execute(
    actor: unknown,
    input: SurferInterpretationTask,
    signal?: AbortSignal,
    validation?: EvaluationPorts & { temporal?: TemporalEvaluation },
  ) {
    assertSurferJson(input);
    const task = structuredClone(input),
      request = decodeSurferSourceRequest(actor),
      o = this.o;
    if (
      task.runId !== o.runId ||
      task.operationId !== 'semantic:' + o.runId + ':bounded-induction' ||
      task.attempt !== 1 ||
      task.priority !== 'FOREGROUND' ||
      (validation?.temporal !== undefined && o.selection !== 'EMPIRICAL_V1') ||
      request.projectId !== this.context.spaceId
    )
      throw surferFailure('Local induction task does not bind the fixed run.');
    const capture = () =>
      o.source.withCurrent(request, task.basis, task.selections, (view) => {
        const development =
          this.development ?? readSurferInspectionDevelopment(o.inspectionDatasetId!, view);
        if (
          this.development &&
          surferDigest(view.anchors.map((a) => a.rawLiteral)) !==
            surferDigest(surferInductionPages(development))
        )
          throw surferFailure('Local induction Source differs from development.');
        return {
          development,
          binding: surferBoundedSourceDigest(
            task.basis,
            task.selections,
            view.viewDigest,
            o.lockedSourceDigest,
          ),
        };
      });
    const inspection = this.development === undefined ? await capture() : undefined;
    const development = this.development ?? inspection!.development;
    const descriptor = validation && (await this.describeDataset(validation.dataset, development));
    const binding = inspection?.binding ?? (await capture()).binding;
    const proposalRequest: SurferBoundedRequest = {
      contract: 'surfer.bounded-induction-request.v1',
      runId: task.runId,
      operationId: task.operationId + ':propose',
      spaceId: request.projectId,
      sourceDigest: binding,
      development: structuredClone(development),
      ...(o.selection ? { selection: o.selection } : {}),
    };
    const rawResult = await o.proposer.propose(proposalRequest, signal);
    assertSurferJson(rawResult);
    const result = structuredClone(rawResult);
    if (
      result.execution.request.executionKind !== 'LOCAL_DETERMINISTIC' ||
      result.execution.request.kind !== 'PROPOSE' ||
      result.execution.request.operationId !== proposalRequest.operationId ||
      result.execution.request.spaceId !== request.projectId ||
      (result.execution.usage &&
        ['calls', 'inputTokens', 'outputTokens', 'moneyMicros'].some(
          (k) => result.execution.usage![k as 'calls'] !== 0,
        ))
    )
      throw surferFailure('Local proposal execution binding differs.');
    if (!result.proposal)
      return {
        status: 'EXECUTION_INCOMPLETE' as const,
        result,
        candidate: null,
        assessment: null,
        evaluation: null,
      };
    const p = result.proposal;
    if (
      result.execution.state !== 'SETTLED' ||
      result.execution.outcome !== 'SUCCEEDED' ||
      result.execution.resultRef !== surferDigest(p)
    )
      throw surferFailure('Local proposal was not durably completed.');
    if (
      p.requestDigest !== surferDigest(proposalRequest) ||
      p.developmentDigest !== surferDigest(development)
    )
      throw surferFailure('Local proposal belongs to another input.');
    await o.source.withCurrent(request, task.basis, task.selections, () => true);
    if (p.status !== 'PROPOSED' || !p.expression)
      return {
        status: 'NO_CANDIDATE' as const,
        result,
        candidate: null,
        assessment: null,
        evaluation: null,
      };
    const candidate = surferBoundedCandidate(
      development,
      task.operationId,
      p,
      result.execution.reservationId,
      o.selection,
    );
    const assessment = assessSurferInductionDevelopment(development, candidate);
    if (
      !(o.selection
        ? qualifiesSurferEmpiricalDevelopment(development, assessment)
        : assessment.eligible)
    )
      return {
        status: 'DEVELOPMENT_REJECTED' as const,
        result,
        candidate,
        assessment,
        evaluation: null,
      };
    if (!validation || !descriptor)
      return {
        status: 'PROPOSED_FOR_LOCKED_EVALUATION' as const,
        result,
        candidate,
        assessment,
        evaluation: null,
      };
    if (validation.temporal) {
      const resultOfEvaluation = await evaluateSurferEmpiricalTemporal({
        ...validation.temporal,
        development,
        candidate,
        context: this.context,
        store: validation.experiments,
      });
      return {
        status: 'TEMPORAL_EVALUATED' as const,
        result,
        candidate,
        assessment,
        evaluation: null,
        temporal: resultOfEvaluation,
      };
    }
    await o.assertApprovalCurrent?.();
    const evaluation = await new SurferExperimentService(
      validation.dataset,
      validation.experiments,
      o.guardedEvaluationIdentity ? { development: development.cases, cohortIdentity: o.guardedEvaluationIdentity } : undefined,
    ).evaluate(
      candidate,
      surferBoundedExperimentSpec(development, task.operationId, descriptor.revision, candidate, Boolean(o.guardedEvaluationIdentity)),
      this.context,
    );
    if (o.selection)
      return {
        status: 'LOCKED_EVALUATED' as const,
        result,
        candidate,
        assessment,
        evaluation,
        qualification: qualifiesSurferEmpiricalHoldout(evaluation.receipt)
          ? ('EMPIRICAL_QUALIFIED' as const)
          : ('EMPIRICAL_REJECTED' as const),
      };
    return { status: 'LOCKED_EVALUATED' as const, result, candidate, assessment, evaluation };
  }
  private async describeDataset(
    dataset: SurferInductionDatasetPort,
    development: ReturnType<typeof decodeSurferInductionDevelopment>,
  ) {
    const raw = await dataset.describe(structuredClone(this.context));
    assertSurferJson(raw);
    const d = structuredClone(raw),
      proof = await dataset.describeDevelopment(structuredClone(this.context)),
      first = development.cases[0]!;
    assertSurferJson(proof);
    if (
      !Number.isSafeInteger(d.revision) ||
      d.revision < 1 ||
      d.datasetId !== development.datasetId ||
      d.domain !== first.domain ||
      surferDigest(d.scope) !== surferDigest(first.scope) ||
      proof.datasetId !== d.datasetId ||
      proof.revision !== d.revision ||
      proof.developmentDigest !== surferDigest(development.cases) ||
      d.partitions.locked.count !== 16 ||
      surferDigest(d.developmentCaseIds) !== surferDigest(development.cases.map((c) => c.caseId)) ||
      surferDigest(d.developmentEventGroups) !==
        surferDigest(development.cases.map((c) => c.eventGroup))
    )
      throw surferFailure('Local evaluator cohort differs.');
    return d;
  }
}
