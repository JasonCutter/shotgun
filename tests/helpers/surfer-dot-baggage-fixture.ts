import { decodeSurferAccessContext } from '../../packages/contracts/src/surfer-experiment.js';
import {
  decodeSurferInductionDevelopment,
  type SurferInductionDatasetPort,
} from '../../packages/contracts/src/surfer-induction.js';
import {
  decodeSurferLearningCase,
  surferDigest,
  type SurferLearningCase,
  type SurferScope,
} from '../../packages/contracts/src/surfer-learning.js';

/** Authored cases restricted to a charged domestic bag, one carrier, with all exemptions ruled out. */
export function dotBaggageCorpus(
  witnesses: SurferLearningCase['witnesses'],
  singleCondition: boolean,
  thresholdMinutes = 720,
  domain = 'dot.single-carrier-domestic-bag-fee',
) {
  return (seed: string, scope: SurferScope) => {
    const datasetId = 'dot-checked-bag:' + surferDigest(seed).slice(7, 23);
    const row = (partition: string, i: number, delayMinutes: number, reportFiled: boolean) =>
      decodeSurferLearningCase({
        schemaVersion: '1.0.0',
        caseId: `${datasetId}:${partition}:${i}`,
        eventGroup: `${datasetId}:${partition}:event-${i}`,
        domain,
        scope,
        features: {
          delayMinutes: { value: delayMinutes + thresholdMinutes - 720 },
          reportFiled: { value: reportFiled },
        },
        observedOutcome: delayMinutes > 720 && reportFiled,
        witnesses,
      });
    const development = Array.from({ length: 32 }, (_, i) =>
      row(
        'development',
        i,
        !singleCondition && thresholdMinutes > 720 && i === 23
          ? 720 - (thresholdMinutes - 721)
          : i < 16
            ? 721 + i
            : singleCondition || i < 24
              ? 736 - i
              : 721 + (i - 24),
        singleCondition || i < 24,
      ),
    );
    const locked = Array.from({ length: 16 }, (_, i) => {
      const prompt = i < 8;
      const reportFiled = singleCondition ? i !== 15 : i < 12;
      return row(
        'locked',
        i,
        prompt ? 800 + i : i < 12 ? 700 - i : 900 + i,
        reportFiled || (singleCondition && i < 15),
      );
    });
    // The baseline's only conflicting held-out case is the unreported delayed bag.
    if (singleCondition) for (let i = 12; i < 15; i++) locked[i] = row('locked', i, 700 - i, true);
    const authorize = (raw: unknown) => {
      const c = decodeSurferAccessContext(raw);
      if (
        c.spaceId !== scope.spaceId ||
        !c.accessScope.includes('owner') ||
        c.clearance !== 'private'
      )
        throw Error('DOT authored case scope denied.');
    };
    const partitions = {
      locked: { count: locked.length, digest: surferDigest(locked) },
      future: { count: 0, digest: surferDigest([]) },
    };
    const evaluation: SurferInductionDatasetPort = {
      async describeDevelopment(c) {
        authorize(c);
        return { datasetId, revision: 2, developmentDigest: surferDigest(development) };
      },
      async describe(c) {
        authorize(c);
        return {
          datasetId,
          revision: 2,
          domain,
          scope,
          developmentCaseIds: development.map((item) => item.caseId),
          developmentEventGroups: development.map((item) => item.eventGroup),
          partitions,
        };
      },
      async read(c, partition) {
        authorize(c);
        if (partition !== 'locked') throw Error('DOT trial is locked-only.');
        return {
          inputs: locked.map(({ observedOutcome: _label, ...item }) => structuredClone(item)),
          expected: locked.map((item) => ({ caseId: item.caseId, outcome: item.observedOutcome })),
        };
      },
    };
    return {
      manifest: {
        schema: 'dot-baggage-authored-scenarios-v1',
        datasetId,
        revision: 2,
        domain,
        scope,
        kind: 'AUTHORED_POLICY_CASES',
        partitions,
      },
      development: {
        read(c: unknown) {
          authorize(c);
          return decodeSurferInductionDevelopment({
            contract: 'surfer.induction-development.v1',
            datasetId,
            cases: structuredClone(development),
          });
        },
      },
      evaluation,
      counterexamples: { read: (_c: unknown): SurferLearningCase[] => [] },
    };
  };
}
