import { decodeSurferAccessContext } from '../../packages/contracts/src/surfer-experiment.js';
import {
  decodeSurferInductionDevelopment,
  type SurferInductionDatasetPort,
} from '../../packages/contracts/src/surfer-induction.js';
import {
  surferDigest,
  type SurferLearningCase,
  type SurferScope,
} from '../../packages/contracts/src/surfer-learning.js';

export function authoredPolicyCorpus(
  schema: string,
  datasetId: string,
  domain: string,
  scope: SurferScope,
  development: SurferLearningCase[],
  locked: SurferLearningCase[],
) {
  const devInputs = new Set(development.map(({ features }) => surferDigest(features)));
  if (
    development.length !== 32 ||
    locked.length !== 16 ||
    locked.some(({ features }) => devInputs.has(surferDigest(features)))
  )
    throw Error('Policy corpus requires separate development and locked inputs.');

  const partitions = {
    locked: { count: locked.length, digest: surferDigest(locked) },
    future: { count: 0, digest: surferDigest([]) },
  };
  const authorize = (raw: unknown) => {
    const access = decodeSurferAccessContext(raw);
    if (
      access.spaceId !== scope.spaceId ||
      !access.accessScope.includes('owner') ||
      access.clearance !== 'private'
    )
      throw Error('Policy corpus evaluation requires its fixture owner.');
  };
  const evaluation: SurferInductionDatasetPort = {
    async describeDevelopment(access) {
      authorize(access);
      return { datasetId, revision: 1, developmentDigest: surferDigest(development) };
    },
    async describe(access) {
      authorize(access);
      return {
        datasetId,
        revision: 1,
        domain,
        scope,
        developmentCaseIds: development.map(({ caseId }) => caseId),
        developmentEventGroups: development.map(({ eventGroup }) => eventGroup),
        partitions,
      };
    },
    async read(access, partition) {
      authorize(access);
      if (partition !== 'locked') throw Error('Policy evaluation is locked-only.');
      return {
        inputs: locked.map(({ observedOutcome: _label, ...item }) => structuredClone(item)),
        expected: locked.map(({ caseId, observedOutcome }) => ({
          caseId,
          outcome: observedOutcome,
        })),
      };
    },
  };
  return {
    manifest: {
      schema,
      datasetId,
      revision: 1,
      domain,
      scope,
      kind: 'AUTHORED_POLICY_CASES',
      partitions,
    },
    development: {
      read(access: unknown) {
        authorize(access);
        return decodeSurferInductionDevelopment({
          contract: 'surfer.induction-development.v1',
          datasetId,
          cases: structuredClone(development),
        });
      },
    },
    evaluation,
    counterexamples: { read: (_access: unknown): SurferLearningCase[] => [] },
  };
}
