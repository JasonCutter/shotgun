import { ShotgunError } from '../../../packages/contracts/src/errors.js';
import {
  assertSurferJson,
  decodeSurferLearningCase,
  decodeSurferRuleCandidate,
  surferDigest,
  surferFailure,
  type SurferScope,
  type SurferLearningCase,
} from '../../../packages/contracts/src/surfer-learning.js';
import {
  decodeSurferAccessContext,
  decodeSurferExperimentSpec,
  SURFER_GUARDED_RULE_VALIDATOR,
  SURFER_BRACKETED_RULE_VALIDATOR,
  type SurferGuardedRuleValidator,
  type SurferAccessContext,
  type SurferExperimentDatasetPort,
  type SurferExperimentReceipt,
  type SurferExperimentStorePort,
} from '../../../packages/contracts/src/surfer-experiment.js';
import { applySurferIntegerBracket } from './bracketed-rule-application.js';
import { evaluateSurferRule } from './rule-interpreter.js';
import { applySurferRuleForQuestion } from './scoped-rule-application.js';

const sensitivity = { public: 0, internal: 1, private: 2, restricted: 3 };
export function authorizeSurferExperimentScope(
  context: SurferAccessContext,
  scope: SurferScope,
): void {
  if (
    context.spaceId !== scope.spaceId ||
    !scope.accessScope.every((s) => context.accessScope.includes(s)) ||
    sensitivity[context.clearance] < sensitivity[scope.sensitivity]
  ) {
    throw new ShotgunError({
      code: 'POLICY_DENIED',
      safeMessage: 'Surfer experiment scope is not authorized.',
      module: 'surfer',
      operation: 'authorize-experiment',
    });
  }
}
const scopeDigest = (scope: SurferScope): string =>
  surferDigest({ ...scope, accessScope: [...scope.accessScope].sort() });

export class SurferExperimentService {
  constructor(
    private readonly dataset: SurferExperimentDatasetPort,
    private readonly store: SurferExperimentStorePort,
    private readonly guarded?: {
      development: readonly SurferLearningCase[];
      cohortIdentity: string;
      revision?: SurferGuardedRuleValidator;
    },
  ) {}

  async evaluate(
    candidateInput: unknown,
    specInput: unknown,
    contextInput: unknown,
  ): Promise<{ readonly receipt: SurferExperimentReceipt; readonly replayed: boolean }> {
    const candidate = decodeSurferRuleCandidate(candidateInput);
    const spec = decodeSurferExperimentSpec(specInput);
    const context = decodeSurferAccessContext(contextInput);
    authorizeSurferExperimentScope(context, candidate.scope);
    const descriptorInput = await this.dataset.describe(context);
    assertSurferJson(descriptorInput);
    const descriptor = structuredClone(descriptorInput);
    authorizeSurferExperimentScope(context, descriptor.scope);
    if (
      descriptor.datasetId !== spec.datasetId ||
      descriptor.revision !== spec.datasetRevision ||
      descriptor.domain !== candidate.domain ||
      scopeDigest(descriptor.scope) !== scopeDigest(candidate.scope)
    ) {
      throw surferFailure('Experiment/candidate/dataset binding mismatch.');
    }
    const candidateDigest = surferDigest(candidate);
    const guarded = this.guarded;
    if (
      spec.selectedCandidateDigest !== candidateDigest ||
      candidate.developmentCaseIds.some((id) => !descriptor.developmentCaseIds.includes(id)) ||
      spec.validatorRevision !== (guarded
        ? guarded.revision ?? SURFER_GUARDED_RULE_VALIDATOR
        : 'surfer-typed-rule-validator-v1') ||
      (guarded && (
        spec.policy.minimumCorrect !== 16 || spec.policy.minimumCoverage !== 1 || spec.policy.maxOperationsPerCase !== 512 ||
        surferDigest(guarded.development.map((row) => row.caseId)) !== surferDigest(candidate.developmentCaseIds)
      ))
    ) {
      throw surferFailure('Candidate is not bound to the selected development data.');
    }
    const certifyBrackets = guarded?.revision === SURFER_BRACKETED_RULE_VALIDATOR;
    const partition = descriptor.partitions[spec.partition];
    if (certifyBrackets && (spec.partition !== 'locked' || partition.count !== 16))
      throw surferFailure('Numeric brackets require 16 separate locked cases.');
    const reservation = {
      experimentId: spec.experimentId,
      selectionKey: guarded ? surferDigest({ cohort: guarded.cohortIdentity, scopeDigest: scopeDigest(descriptor.scope) }) : surferDigest({
        datasetId: spec.datasetId,
        partition: spec.partition,
        partitionDigest: partition.digest,
        scopeDigest: scopeDigest(descriptor.scope),
      }),
      meaningDigest: surferDigest({ spec, candidateDigest, partition, scope: descriptor.scope }),
    };
    const claim = await this.store.claim(reservation);
    if (claim.state === 'COMPLETED')
      return { receipt: structuredClone(claim.receipt), replayed: true };
    if (claim.state !== 'CLAIMED') {
      throw new ShotgunError({
        code: claim.state === 'OUTCOME_UNKNOWN' ? 'OUTCOME_UNKNOWN' : 'CONFLICT',
        safeMessage:
          'Experiment is already running or terminal; a holdout cannot be silently reused.',
        module: 'surfer',
        operation: 'claim-experiment',
      });
    }
    let receipt: SurferExperimentReceipt;
    try {
      const rawInput = await this.dataset.read(context, spec.partition);
      assertSurferJson(rawInput);
      const raw = structuredClone(rawInput);
      const inputIds = raw.inputs.map((item) => item.caseId),
        expectedIds = raw.expected.map((item) => item.caseId);
      const groups = raw.inputs.map((item) => item.eventGroup);
      if (
        raw.inputs.length !== partition.count ||
        new Set(inputIds).size !== inputIds.length ||
        new Set(expectedIds).size !== expectedIds.length ||
        new Set(groups).size !== groups.length ||
        inputIds.length !== expectedIds.length ||
        inputIds.some(
          (id) => !expectedIds.includes(id) || descriptor.developmentCaseIds.includes(id),
        ) ||
        groups.some((g) => descriptor.developmentEventGroups.includes(g))
      ) {
        throw surferFailure(
          'Evaluation data overlaps development, duplicates events, or is incomplete.',
        );
      }
      const cases = raw.inputs.map((input) =>
        decodeSurferLearningCase({
          ...input,
          observedOutcome: raw.expected.find((item) => item.caseId === input.caseId)?.outcome,
        }),
      );
      for (const row of cases) {
        authorizeSurferExperimentScope(context, row.scope);
        if (
          row.domain !== candidate.domain ||
          scopeDigest(row.scope) !== scopeDigest(descriptor.scope)
        )
          throw surferFailure('Evaluation row is outside the bound domain/scope.');
      }
      if (surferDigest(cases) !== partition.digest)
        throw surferFailure('Evaluation dataset digest changed.');
      let totalOperations = 0;
      const caseResults = cases.map((row) => {
        const bracketed = certifyBrackets
          ? applySurferIntegerBracket(candidate, guarded!.development, row.features)
          : undefined;
        const result = bracketed ?? (guarded
          ? applySurferRuleForQuestion(candidate, guarded.development, row.features)
          : evaluateSurferRule(candidate.expression, row.features, {
              maxOperations: spec.policy.maxOperationsPerCase,
            }));
        totalOperations += result.operations;
        const correct = result.outcome !== 'UNKNOWN' && (result.outcome === 'TRUE') === row.observedOutcome;
        return {
          caseId: row.caseId,
          prediction: result.outcome,
          correct,
          reasons: result.reasons,
          ...(correct && bracketed?.bracket ? {
            verifiedBracket: {
              lowerCaseId: bracketed.bracket.lower.caseId,
              upperCaseId: bracketed.bracket.upper.caseId,
            },
          } : {}),
        };
      });
      const total = cases.length,
        unknown = caseResults.filter((row) => row.prediction === 'UNKNOWN').length;
      const correct = caseResults.filter((row) => row.correct).length;
      const coverage = total ? (total - unknown) / total : null;
      const bracketOutcomes = new Set(caseResults.filter((r) => r.verifiedBracket).map((r) => r.prediction));
      const status =
        (certifyBrackets && bracketOutcomes.size !== 2) || !total || !coverage || coverage < spec.policy.minimumCoverage
          ? 'INSUFFICIENT'
          : correct >= spec.policy.minimumCorrect
            ? 'SCOPE_VALIDATED'
            : 'REFUTED';
      receipt = {
        experimentId: spec.experimentId,
        candidateDigest,
        specDigest: surferDigest(spec),
        datasetDigest: partition.digest,
        validatorRevision: spec.validatorRevision,
        scope: structuredClone(descriptor.scope),
        status,
        total,
        correct,
        unknown,
        accuracy: total ? correct / total : null,
        coverage,
        totalOperations,
        evidenceLevel: 'CONTROLLED_DATASET_ONLY',
        semanticAssessment: 'NOT_EVALUATED',
        caseResults,
      };
    } catch (error) {
      await this.store.fail(reservation, 'FAILED');
      throw error;
    }
    try {
      await this.store.complete(reservation, receipt);
    } catch (error) {
      await this.store.fail(reservation, 'OUTCOME_UNKNOWN');
      throw new ShotgunError({
        code: 'OUTCOME_UNKNOWN',
        safeMessage:
          'Experiment completion could not be confirmed; do not re-evaluate the holdout.',
        module: 'surfer',
        operation: 'complete-experiment',
        cause: error,
      });
    }
    return { receipt: structuredClone(receipt), replayed: false };
  }
}
