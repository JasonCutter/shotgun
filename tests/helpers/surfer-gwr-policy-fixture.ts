import { authoredPolicyCorpus } from './surfer-policy-corpus.js';
import {
  decodeSurferLearningCase,
  surferDigest,
  type SurferLearningCase,
  type SurferScope,
} from '../../packages/contracts/src/surfer-learning.js';

type Cohort = { qualified: number[]; shortDelay: number[]; outsideTicketScope: number[] };
export type GwrPolicyEdition = {
  asOf: string;
  passages: string[];
  development: Cohort;
  locked: Cohort;
};

/** Labels are documentary recommendations for authored cases. Actual claims are outside this fixture. */
export function gwrDelayCorpus(
  edition: GwrPolicyEdition,
  ticket: 'single' | 'return',
  witness: SurferLearningCase['witnesses'][number],
  operator: 'gwr' | 'greater-anglia' = 'gwr',
) {
  return (seed: string, scope: SurferScope) => {
    const domain = `${operator}.delay-repay.${ticket}`;
    const datasetId =
      operator + '-delay:' + surferDigest({ seed, edition: edition.asOf, domain }).slice(7, 39);
    const cases = (partition: 'development' | 'locked') => {
      const cohort = edition[partition];
      const authored = [
        ...cohort.qualified.map((delay) => ({ delay, inScope: true, outcome: true })),
        ...cohort.shortDelay.map((delay) => ({ delay, inScope: true, outcome: false })),
        ...cohort.outsideTicketScope.map((delay) => ({ delay, inScope: false, outcome: false })),
      ];
      return authored.map(({ delay, inScope, outcome }, index) =>
        decodeSurferLearningCase({
          schemaVersion: '1.0.0',
          caseId: `${datasetId}:${partition}:${index}`,
          eventGroup: `${datasetId}:${partition}:scenario-${index}`,
          domain,
          scope,
          features: { delayMinutes: { value: delay }, ticketInScope: { value: inScope } },
          observedOutcome: outcome,
          witnesses: [witness],
        }),
      );
    };
    const development = cases('development');
    const locked = cases('locked');
    return authoredPolicyCorpus(
      'gwr-delay-repay-authored-v1',
      datasetId,
      domain,
      scope,
      development,
      locked,
    );
  };
}
