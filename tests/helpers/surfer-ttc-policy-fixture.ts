import {
  decodeSurferAccessContext,
  type SurferExperimentDatasetPort,
} from '../../packages/contracts/src/surfer-experiment.js';
import { decodeSurferInductionDevelopment } from '../../packages/contracts/src/surfer-induction.js';
import {
  decodeSurferLearningCase,
  surferDigest,
  type SurferLearningCase,
  type SurferScope,
} from '../../packages/contracts/src/surfer-learning.js';
import type { createSurferEmpiricalMiss } from '../../adapters/surfer-reference-corpus/src/empirical-miss.js';

export const ttcDocuments = {
  former: {
    url: 'https://www.ttc.ca/news/2023/November/TTC-recommends-joining-Ontario-One-Fare-program-and-eliminating-double-fares-in-2024',
    text: 'Today, customers pay a double fare when taking the TTC and GO Transit or another transit agency in the same trip.',
  },
  activation: {
    url: 'https://news.ontario.ca/en/release/1004151/on',
    text: 'Beginning February 26, 2024, riders will pay only once',
  },
  transfer: {
    url: 'https://www.ttc.ca/Fares-and-passes/Regional-travel-and-One-Fare',
    text: 'York Region Transit\nwithin two hours of your first tap on the TTC\ntap using the same payment method',
  },
} as const;

export function readTtcPolicy(sources: { [K in keyof typeof ttcDocuments]: string }) {
  const date = /^Beginning (February \d{1,2}, \d{4}), riders will pay only once$/u.exec(
    sources.activation,
  );
  const terms =
    /^York Region Transit\nwithin (two) hours of your first tap on the TTC\ntap using the same payment method$/u.exec(
      sources.transfer,
    );
  if (
    !date ||
    !terms ||
    !/^Today, customers pay a double fare when taking the TTC\b/u.test(sources.former)
  )
    throw Error('Unrecognized fare evidence');
  const activeDay = Date.parse(date[1]! + ' 00:00:00 UTC') / 86400000;
  if (!Number.isInteger(activeDay)) throw Error('Unrecognized effective date');
  return { activeDay, minutes: 2 * 60 };
}

type Witness = SurferLearningCase['witnesses'][number];

/** Fixture strategy for policy-derived cases. The source text and oracle are not learned from the outcomes. */
export function ttcPolicyCorpus(
  policy: ReturnType<typeof readTtcPolicy>,
  documents: Record<keyof typeof ttcDocuments, Witness>,
): typeof createSurferEmpiricalMiss {
  return (seed, scope: SurferScope) => {
    const datasetId = 'ttc-policy:' + surferDigest(seed).slice(7, 23);
    const domain = 'transit.ttc-yrt.adult-presto';
    const { activeDay, minutes } = policy;
    const row = (part: string, index: number, day: number, delay: number): SurferLearningCase => {
      // The exact expiration instant is excluded from this benchmark.
      if (delay === minutes) throw Error('Ambiguous transfer boundary');
      const timely = day >= activeDay && delay < minutes;
      return decodeSurferLearningCase({
        schemaVersion: '1.0.0',
        caseId: `${datasetId}:${part}:${index}`,
        eventGroup: `${datasetId}:${part}:event:${index}`,
        domain,
        scope,
        features: { effectiveTravelDay: { value: day }, transferMinutes: { value: delay } },
        observedOutcome: timely,
        witnesses:
          day < activeDay
            ? [documents.former, documents.activation]
            : [documents.activation, documents.transfer],
      });
    };
    const development = Array.from({ length: 32 }, (_, index) => {
      const v = index % 16;
      const positive = index < 16;
      const dayDelta = (v * 3 + Math.floor(v / 8)) % 8;
      return row(
        'development',
        index,
        activeDay + (positive ? dayDelta : -1 - dayDelta),
        minutes + (positive ? -1 - (v % 8) : 1 + (v % 8)),
      );
    });
    const reviews = Array.from({ length: 8 }, (_, index) =>
      row('review', index, activeDay + index, minutes + 1 + index),
    );
    const locked = Array.from({ length: 16 }, (_, index) =>
      row(
        'locked',
        index,
        activeDay + (index < 8 ? 20 + index : -20 - index),
        minutes + (index < 8 ? -20 - index : 20 + index),
      ),
    );
    const challenge = row('challenge', 0, activeDay - 1, minutes - 1);

    const authorize = (raw: unknown) => {
      const identity = decodeSurferAccessContext(raw);
      if (
        identity.spaceId !== scope.spaceId ||
        !identity.accessScope.includes('owner') ||
        identity.clearance !== 'private'
      )
        throw Error('Policy fixture scope denied');
    };
    const split = (
      cases: SurferLearningCase[],
      key: string,
      observations: SurferLearningCase[],
      role: 'locked' | 'future',
    ): SurferExperimentDatasetPort => ({
      describe: async (actor) => {
        authorize(actor);
        const blank = { count: 0, digest: surferDigest([]) };
        return {
          datasetId: key,
          revision: role === 'locked' ? 2 : 1,
          domain,
          scope,
          developmentCaseIds: observations.map((r) => r.caseId),
          developmentEventGroups: observations.map((r) => r.eventGroup),
          partitions: {
            locked: blank,
            future: blank,
            [role]: { count: cases.length, digest: surferDigest(cases) },
          },
        };
      },
      read: async (actor, partition) => {
        authorize(actor);
        if (partition !== role) throw Error('Unexpected policy evaluation split');
        return {
          inputs: cases.map(({ observedOutcome: _outcome, ...r }) => structuredClone(r)),
          expected: cases.map((r) => ({ caseId: r.caseId, outcome: r.observedOutcome })),
        };
      },
    });
    const evaluation = {
      ...split(locked, datasetId, development, 'locked'),
      describeDevelopment: async (actor: unknown) => {
        authorize(actor);
        return { datasetId, revision: 2, developmentDigest: surferDigest(development) };
      },
    };
    return {
      manifest: {
        schema: 'ttc-policy-fixture-v1',
        datasetId,
        revision: 2,
        domain,
        scope,
        kind: 'FROZEN_AUTHORED_SCENARIOS_WITH_PUBLIC_POLICY_ORACLE',
        partitions: { locked: { count: locked.length, digest: surferDigest(locked) } },
      },
      evaluation,
      development: {
        read: (actor: unknown) => {
          authorize(actor);
          return decodeSurferInductionDevelopment({
            contract: 'surfer.induction-development.v1',
            datasetId,
            cases: structuredClone(development),
          });
        },
      },
      counterexamples: {
        read: (actor: unknown) => {
          authorize(actor);
          return structuredClone(reviews);
        },
      },
      challenge: (actor: unknown) => {
        authorize(actor);
        return structuredClone(challenge);
      },
      future: (data, generation, stage, priorFeatures = []) => {
        const d = data as { datasetId: string; cases: SurferLearningCase[] };
        const previous = new Set([
          ...priorFeatures,
          ...d.cases.map((r) => surferDigest(r.features)),
        ]);
        const days = new Set(d.cases.map((r) => Number(r.features.effectiveTravelDay!.value)));
        const times = new Set(d.cases.map((r) => Number(r.features.transferMinutes!.value)));
        const unseen: SurferLearningCase[] = [];
        for (const day of days)
          for (const time of times) {
            const example = row(
              'future:' + surferDigest(generation).slice(7, 23),
              unseen.length,
              day,
              time,
            );
            if (previous.has(surferDigest(example.features))) continue;
            if (
              example.observedOutcome ||
              (stage === 'COMMISSIONING' ? time > minutes : day < activeDay && time < minutes)
            )
              unseen.push(example);
          }
        unseen.sort((a, b) =>
          surferDigest([generation, a.features]).localeCompare(
            surferDigest([generation, b.features]),
          ),
        );
        const cases = [true, false].flatMap((label) =>
          unseen.filter((r) => r.observedOutcome === label).slice(0, 8),
        );
        if (cases.length !== 16) throw Error('Insufficient disjoint fare scenarios');
        return split(cases, d.datasetId, d.cases, 'future');
      },
    };
  };
}
