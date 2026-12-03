import { SURFER_BRACKETED_RULE_VALIDATOR, SURFER_GUARDED_RULE_VALIDATOR } from '../../../packages/contracts/src/surfer-experiment.js';
import type { SurferCognitiveSourcePort } from '../../../packages/contracts/src/surfer-cognition.js';
import type {
  SurferProviderGatewayPort,
  SurferProviderProfile,
} from '../../../packages/contracts/src/surfer-provider.js';
import type { SurferScopedRuleMemorySessionPort } from '../../../packages/contracts/src/surfer-rule-memory.js';
import { readSurferRuleMemorySession } from '../../../packages/contracts/src/surfer-rule-memory.js';
import { surferDigest, surferFailure } from '../../../packages/contracts/src/surfer-learning.js';
import { decodeSurferSourceRequest } from '../../../packages/contracts/src/surfer-source.js';
import { SurferProviderExecutor } from '../../../modules/surfer-execution/src/provider-executor.js';
import type { SurferExecutionLedger } from '../../../modules/surfer-execution/src/index.js';
import { surferBoundedExperimentSpec } from '../../../modules/surfer-learning/src/bounded-candidate.js';
import { assessSurferInductionDevelopment } from '../../../modules/surfer-learning/src/development-assessment.js';
import { SurferExperimentService } from '../../../modules/surfer-learning/src/experiment-service.js';
import { SurferScopedRuleMemoryService } from '../../../modules/surfer-learning/src/rule-memory.js';
import {
  surferScopedRuleSourceMatches,
  validateSurferScopedRuleProof,
} from '../../../modules/surfer-learning/src/scoped-rule-proof.js';
import { SurferInductionCodec } from '../../surfer-structure-extraction/src/induction.js';
import type { SurferBoundedActivationRegistration } from './bounded-rule-activation.js';

export type SurferProviderRuleExecution = {
  profile: SurferProviderProfile;
  gateway: SurferProviderGatewayPort;
  ledger: SurferExecutionLedger;
  ensureCurrent?: (actor: unknown) => Promise<void>;
};

export function createSurferProviderRuleActivation(
  registration: SurferBoundedActivationRegistration,
  execution: SurferProviderRuleExecution,
  source: SurferCognitiveSourcePort,
  sessions: SurferScopedRuleMemorySessionPort,
  assertOwner: (actor: unknown) => Promise<unknown>,
) {
  const { dataset, experiments, assertApprovalCurrent } = registration;
  const {
    context,
    development,
    descriptor,
    evaluationSource,
    guardedEvaluationIdentity,
    expectedActiveSnapshotId,
    task: prepared,
  } = structuredClone({
    context: registration.context,
    development: registration.development,
    descriptor: registration.descriptor,
    evaluationSource: registration.evaluationSource,
    guardedEvaluationIdentity: registration.guardedEvaluationIdentity,
    expectedActiveSnapshotId: registration.expectedActiveSnapshotId,
    task: registration.task,
  });
  if (
    !evaluationSource ||
    !guardedEvaluationIdentity ||
    !registration.lockEvaluationBeforeProposal ||
    !assertApprovalCurrent ||
    registration.temporal ||
    execution.profile.identity.providerId !== 'deepseek' ||
    execution.profile.mode !== 'LIVE'
  ) {
    throw surferFailure(
      'Model induction requires an approved, independently sealed inspection cohort.',
    );
  }

  const validator = registration.certifyIntegerBrackets
    ? SURFER_BRACKETED_RULE_VALIDATOR
    : SURFER_GUARDED_RULE_VALIDATOR;
  const profile = structuredClone(execution.profile);
  const profileDigest = surferDigest(profile);
  const task = {
    ...prepared,
    operationId: `semantic:${prepared.runId}:model-induction`,
    // The reservation is unique per run. Swapping approved materials changes the
    // request and is rejected by the ledger, even after a process restart.
    stepId:
      'propose:' +
      surferDigest({
        evaluationSource, descriptor, guardedEvaluationIdentity,
        ...(registration.certifyIntegerBrackets ? { validator } : {}),
      }).slice(7),
  };
  const interpreter = new SurferProviderExecutor(
    source,
    execution.ledger,
    execution.gateway,
    profile,
    new SurferInductionCodec(development, surferScopedRuleSourceMatches),
  );
  const evaluator = new SurferExperimentService(dataset, experiments, {
    development: development.cases,
    cohortIdentity: guardedEvaluationIdentity,
    revision: validator,
  });
  const operationId = `model-activation:${prepared.runId}`;
  const proofId = surferDigest({ task, descriptor, profileDigest });
  const memory = new SurferScopedRuleMemoryService(sessions, {
    prepared(id) {
      if (id !== proofId) throw surferFailure('Unknown model rule proof.');
      return structuredClone({ basis: task.basis, selections: task.selections, evaluationSource });
    },
    async read(id, view) {
      if (id !== proofId) throw surferFailure('Unknown model rule proof.');
      await assertApprovalCurrent();
      const { execution: settled, candidate } = await interpreter.readSettled(view, task);
      const spec = surferBoundedExperimentSpec(
        development,
        task.operationId,
        descriptor.revision,
        candidate,
        validator,
      );
      const receipt = await experiments.readCompleted(spec.experimentId);
      if (
        !receipt ||
        receipt.specDigest !== surferDigest(spec) ||
        receipt.datasetDigest !== descriptor.partitions.locked.digest
      )
        throw surferFailure('Model rule requires the original independent evaluation receipt.');
      await assertApprovalCurrent();
      return validateSurferScopedRuleProof(
        {
          contract: 'surfer.scoped-rule-proof.v1',
          proofId,
          basis: task.basis,
          selections: task.selections,
          development,
          evaluationSource,
          candidate,
          receipt,
          modelProfileDigest: profileDigest,
          proposalDigest: surferDigest(candidate),
          executionRequestDigest: settled.requestDigest,
        },
        view,
      );
    },
  });

  let finished = false;
  return {
    async cycle(actor: unknown): Promise<{ status: 'EMPTY' | 'BLOCKED' | 'COMPLETED' }> {
      const request = decodeSurferSourceRequest(actor);
      if (request.projectId !== context.spaceId)
        throw surferFailure('Model rule activation belongs to another project.');
      if (finished) return { status: 'EMPTY' };
      await assertOwner(request);
      await execution.ensureCurrent?.(request);
      await assertApprovalCurrent();
      const prior = await readSurferRuleMemorySession(sessions, request, (session) =>
        session.findCommit(operationId + ':publish'),
      );
      if (prior) {
        finished = true;
        return { status: 'EMPTY' };
      }
      const proposed = await interpreter.interpret(request, task);
      if (proposed.status !== 'CANDIDATE_NOT_SEMANTICALLY_VALIDATED' || !proposed.frame)
        return { status: 'BLOCKED' };
      const candidate = proposed.frame;
      if (!assessSurferInductionDevelopment(development, candidate).eligible) {
        finished = true;
        return { status: 'EMPTY' };
      }
      await assertApprovalCurrent();
      const spec = surferBoundedExperimentSpec(
        development,
        task.operationId,
        descriptor.revision,
        candidate,
        validator,
      );
      const { receipt } = await evaluator.evaluate(candidate, spec, context);
      if (
        receipt.status !== 'SCOPE_VALIDATED' ||
        receipt.correct !== receipt.total ||
        receipt.unknown !== 0
      ) {
        finished = true;
        return { status: 'EMPTY' };
      }
      await execution.ensureCurrent?.(request);
      await memory.remember(request, {
        schemaVersion: '1.0.0',
        contract: 'surfer.scoped-rule-memory.v1',
        operationId,
        memoryId: `model-rule:${prepared.runId}`,
        proofId,
        expectedRevision: null,
        expectedActiveSnapshotId,
      });
      finished = true;
      return { status: 'COMPLETED' };
    },
  };
}
