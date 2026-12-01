import { describe, expect, it } from 'vitest';
import { groundSurferRailJourney } from '../../adapters/surfer-memory-query/src/ask-rail-journey.js';
import { assertSurferDatedPolicy } from '../../adapters/surfer-memory-query/src/ask-dated-policy.js';
import { railPolicyEdition } from '../../adapters/surfer-memory-query/src/rail-delay-policy.js';
import type { SurferAskRule } from '../../packages/contracts/src/surfer-ask-memory.js';

const domain = 'gwr.delay-repay.single';
const valid =
  '🚆 On 1 April 2019 I took GWR with a single ticket and arrived at Bristol 15 minutes late. Do I qualify?';
const citation = (quote: string, sourceVersionId = 'revision-2') => ({
  quote,
  sourceId: 'gwr',
  sourceVersionId,
  evidenceId: 'text',
  revisionId: 'index',
});
const change =
  'Since Monday 1 April 2019, Greater Anglia and Greater Western Railway customers have been able to apply for Delay Repay 15';
const revised = [citation(change), citation('15 to 29 minutes')];
const angliaDomain = 'greater-anglia.delay-repay.single';
const angliaRevised = [
  citation('Greater Anglia to help us launch Delay Repay 15.'),
  citation(
    'From now on, customers delayed for 15 minutes and over will be able to claim compensation.',
  ),
].map((entry) => ({ ...entry, sourceId: 'anglia' }));

describe('rail policy profiles', () => {
  it('does not fall back to caller fields for a different named operator', () => {
    const question =
      'On 2019-04-01 I took Greater Anglia with a single ticket and arrived 15 minutes late.';
    expect(groundSurferRailJourney(question, angliaDomain)?.grounding.revision).toBe(
      'surfer.ask-rail-journey.v1',
    );
    expect(
      groundSurferRailJourney(question + '\ndelayMinutes=15\nticketInScope=true', domain)
        ?.matchesRule,
    ).toBe(false);
    const ambiguous = question.replace('Greater Anglia', 'GWR or Greater Anglia');
    for (const candidate of [domain, angliaDomain])
      expect(groundSurferRailJourney(ambiguous, candidate)?.matchesRule).toBe(false);
  });

  it('requires every recognised clause to belong to the same indexed edition', () => {
    const question =
      '2019년 4월 10일 그레이터 앵글리아 편도 승차권으로 여행했고 15분 늦게 도착했습니다.';
    const date = groundSurferRailJourney(question, angliaDomain)!.grounding.journey.date;
    expect(date?.isoDate).toBe('2019-04-10');
    expect(railPolicyEdition(angliaDomain, date, angliaRevised).reasons).toEqual([]);
    expect(railPolicyEdition(angliaDomain, date, revised).reasons).toEqual([
      'RAIL_POLICY_EDITION_UNVERIFIED',
    ]);
    const mixed = [angliaRevised[0]!, { ...angliaRevised[1]!, revisionId: 'other-index' }];
    expect(railPolicyEdition(angliaDomain, date, mixed).reasons).toEqual([
      'RAIL_POLICY_EDITION_UNVERIFIED',
    ]);
  });
});

describe('bounded GWR journey grounding', () => {
  it('rejects another operator, fractional minutes, and a nonexistent travel date', () => {
    for (const [question, reason] of [
      [
        valid
          .replace('took GWR', 'took LNER')
          .replace('Do I qualify?', 'Does GWR offer the same compensation?'),
        'AMBIGUOUS_OR_UNSUPPORTED_GWR_JOURNEY',
      ],
      [
        valid.replace('15 minutes late', '14.5 minutes late'),
        'MISSING_OR_UNSUPPORTED_GWR_ARRIVAL_DELAY',
      ],
      [
        valid.replace('1 April 2019', '29 February 2019'),
        'MISSING_OR_UNSUPPORTED_GWR_JOURNEY_DATE',
      ],
      [
        valid.replace('a single ticket', 'a single or return ticket'),
        'AMBIGUOUS_OR_UNSUPPORTED_GWR_JOURNEY',
      ],
    ])
      expect(groundSurferRailJourney(question!, domain)?.reasons).toContain(reason);
  });

  it('reproduces question spans and rejects a changed policy date or mixed Source versions at dispatch', () => {
    const grounded = groundSurferRailJourney(valid, domain)!;
    expect(grounded.reasons).toEqual([]);
    grounded.grounding.journey.policyCitationIndexes = [0, 1];
    const digest = grounded.grounding.questionDigest;
    const rule: SurferAskRule = {
      domain,
      memory: { artifactId: 'gwr:single', revision: 2, digest },
      description: 'GWR delay compensation threshold',
      state: 'ACTIVE',
      qualification: {
        proofId: digest,
        receiptDigest: digest,
        reviewDigest: digest,
        generationDigest: digest,
        status: 'SCOPE_VALIDATED',
      },
      fields: [
        { name: 'ticketInScope', type: 'BOOLEAN', unit: null },
        { name: 'delayMinutes', type: 'NUMBER', unit: null },
      ],
      grounding: grounded.grounding,
      citations: revised,
      reasons: [],
      outcome: 'TRUE',
      premises: [
        { name: 'ticketInScope', value: true, unit: null },
        { name: 'delayMinutes', value: 15, unit: null },
      ],
    };
    expect(() => assertSurferDatedPolicy(valid, rule)).not.toThrow();
    expect(() =>
      assertSurferDatedPolicy(valid, { ...rule, premises: rule.premises.slice(0, 1) }),
    ).toThrow('values or policy edition');
    expect(() =>
      assertSurferDatedPolicy(valid, {
        ...rule,
        citations: [citation(change), citation('15 to 29 minutes', 'revision-1')],
      }),
    ).toThrow('values or policy edition');
    const wrongDate = structuredClone(rule);
    wrongDate.grounding!.journey!.date!.isoDate = '2019-03-31';
    expect(() => assertSurferDatedPolicy(valid, wrongDate)).toThrow('values or policy edition');
    expect(railPolicyEdition(domain, grounded.grounding.journey.date, []).reasons).toEqual([
      'GWR_POLICY_EDITION_UNVERIFIED',
    ]);
  });
});
