import { describe, expect, it } from 'vitest';
import {
  applyDatedPolicyCalculation,
  assertSurferDatedPolicy,
  datedPolicyEdition,
  groundSurferDatedPolicy,
} from '../../adapters/surfer-memory-query/src/ask-dated-policy.js';
import { farMicroPurchaseDomain } from '../../adapters/surfer-memory-query/src/far-micro-purchase.js';
import {
  pinSurferAskMemory,
  type SurferAskRule,
} from '../../packages/contracts/src/surfer-ask-memory.js';

const fields: SurferAskRule['fields'] = [{ name: 'aggregateAmount', type: 'NUMBER', unit: 'USD' }];
const question =
  'As of 2025-10-01, under FAR 2.101, an ordinary domestic supply purchase with no special threshold has an aggregate amount of USD 15,000.01. Is it within the micro-purchase threshold?';
const citations = [
  'Effective: October 1, 2025.',
  'Micro-purchase threshold means $15,000, except it means',
].map((quote) => ({
  quote,
  sourceId: 'far',
  sourceVersionId: 'current',
  evidenceId: 'root',
  revisionId: 'indexed',
}));
const comparatorCitation = {
  ...citations[1]!,
  quote:
    'the aggregate amount of which does not exceed the micro-purchase threshold. ' +
    'Micro-purchase threshold means $15,000, except it means',
};
const unobserved = ['UNOBSERVED_VALUE:aggregateAmount'];

function calculatedRule(): SurferAskRule {
  const accepted = groundSurferDatedPolicy(question, farMicroPurchaseDomain, fields)!;
  accepted.policy.policyCitationIndexes = [0];
  accepted.policy.calculation = applyDatedPolicyCalculation(
    farMicroPurchaseDomain,
    accepted,
    [comparatorCitation],
    unobserved,
  )!.calculation;
  const digest = accepted.grounding.questionDigest;
  return {
    domain: farMicroPurchaseDomain,
    description: 'FAR base micro-purchase threshold',
    memory: { artifactId: 'far', revision: 2, digest },
    state: 'ACTIVE',
    fields,
    citations: [comparatorCitation],
    qualification: {
      proofId: digest,
      receiptDigest: digest,
      reviewDigest: digest,
      generationDigest: digest,
      status: 'SCOPE_VALIDATED',
    },
    grounding: accepted.grounding,
    outcome: 'FALSE',
    reasons: [],
    premises: [{ name: 'aggregateAmount', value: 15000.01, unit: 'USD' }],
  };
}

describe('FAR dated policy evidence', () => {
  it('binds the stated reference date and USD total, and withholds a mismatched field or scope', () => {
    const accepted = groundSurferDatedPolicy(question, farMicroPurchaseDomain, fields);
    expect(accepted?.features).toEqual({ aggregateAmount: { value: 15000.01, unit: 'USD' } });
    expect(accepted?.policy.date?.isoDate).toBe('2025-10-01');
    expect(groundSurferDatedPolicy(question, farMicroPurchaseDomain, [])?.matchesRule).toBe(false);
    for (const unsupported of [
      question.replace('As of 2025-10-01', 'As of 2025-09-31'),
      question.replace('USD', 'CAD'),
      question.replace('15,000.01', '15,00.01'),
      question.replace('aggregate amount', 'line-item amount'),
      question.replace('with no special threshold', 'under an emergency exception'),
      question.replace('As of 2025-10-01', 'Quoted 2025-10-01 and ordered 2025-09-30'),
    ]) {
      const rejected = groundSurferDatedPolicy(unsupported, farMicroPurchaseDomain, fields);
      expect(rejected?.policy.date).toBeNull();
      expect(rejected?.features).toEqual({});
      expect(rejected?.reasons).toEqual(['FAR_POLICY_QUESTION_UNRESOLVED']);
    }
  });

  it('verifies the amount and policy edition again before provider dispatch', () => {
    const accepted = groundSurferDatedPolicy(question, farMicroPurchaseDomain, fields)!;
    accepted.policy.policyCitationIndexes = [0, 1];
    const digest = accepted.grounding.questionDigest;
    const rule: SurferAskRule = {
      domain: farMicroPurchaseDomain,
      description: 'FAR base micro-purchase threshold',
      memory: { artifactId: 'far', revision: 2, digest },
      state: 'ACTIVE',
      fields,
      citations,
      qualification: {
        proofId: digest,
        receiptDigest: digest,
        reviewDigest: digest,
        generationDigest: digest,
        status: 'SCOPE_VALIDATED',
      },
      grounding: accepted.grounding,
      outcome: 'FALSE',
      reasons: [],
      premises: [{ name: 'aggregateAmount', value: 15000.01, unit: 'USD' }],
    };
    expect(() => assertSurferDatedPolicy(question, rule)).not.toThrow();
    const altered = structuredClone(rule);
    altered.premises[0]!.value = 15000;
    expect(() => assertSurferDatedPolicy(question, altered)).toThrow('values or policy edition');
    const mixed = [citations[0]!, { ...citations[1]!, sourceVersionId: 'other' }];
    expect(datedPolicyEdition(farMicroPurchaseDomain, accepted.policy.date, mixed).reasons).toEqual(
      ['FAR_POLICY_EDITION_UNVERIFIED'],
    );
    const wrongDate = { ...accepted.policy.date!, isoDate: '2025-09-30' };
    expect(datedPolicyEdition(farMicroPurchaseDomain, wrongDate, citations).outsideDate).toBe(true);
  });

  it('uses integer cents for the exact boundary and the first cent beyond it', () => {
    for (const [value, outcome, cents] of [
      ['14,999.99', 'TRUE', 1_499_999],
      ['15,000', 'TRUE', 1_500_000],
      ['15,000.01', 'FALSE', 1_500_001],
    ] as const) {
      const caller = question.replace('15,000.01', value);
      const scenario = groundSurferDatedPolicy(caller, farMicroPurchaseDomain, fields)!;
      expect(
        applyDatedPolicyCalculation(
          farMicroPurchaseDomain,
          scenario,
          [comparatorCitation],
          unobserved,
        ),
      ).toEqual({
        outcome,
        reasons: [],
        calculation: { operator: 'LTE', unit: 'USD', amountCents: cents, limitCents: 1_500_000 },
      });
    }
  });

  it('requires both clauses from the correct edition and preserves other abstention reasons', () => {
    const standard = groundSurferDatedPolicy(question, farMicroPurchaseDomain, fields)!;
    const wrongEdition = groundSurferDatedPolicy(
      question.replace('2025-10-01', '2025-09-30'),
      farMicroPurchaseDomain,
      fields,
    )!;
    const exception = groundSurferDatedPolicy(
      question.replace('with no special threshold', 'for emergency response'),
      farMicroPurchaseDomain,
      fields,
    )!;
    expect(
      applyDatedPolicyCalculation(farMicroPurchaseDomain, standard, citations, unobserved),
    ).toBeNull();
    expect(
      applyDatedPolicyCalculation(
        farMicroPurchaseDomain,
        wrongEdition,
        [comparatorCitation],
        unobserved,
      ),
    ).toBeNull();
    expect(
      applyDatedPolicyCalculation(
        farMicroPurchaseDomain,
        exception,
        [comparatorCitation],
        unobserved,
      ),
    ).toBeNull();
    expect(
      applyDatedPolicyCalculation(
        farMicroPurchaseDomain,
        standard,
        [comparatorCitation],
        [...unobserved, 'RULE_QUARANTINED'],
      ),
    ).toBeNull();
  });

  it('rejects a tampered calculation or an outcome that disagrees with the cited clause', () => {
    const rule = calculatedRule();
    expect(() => assertSurferDatedPolicy(question, rule)).not.toThrow();
    expect(() => assertSurferDatedPolicy(question, { ...rule, outcome: 'TRUE' })).toThrow(
      'verified calculation',
    );
    const forged = structuredClone(rule);
    forged.grounding!.datedPolicy!.calculation!.limitCents = 1_499_999;
    expect(() => assertSurferDatedPolicy(question, forged)).toThrow('values or policy edition');
  });

  it('requires a separate pinned development source and the selected current policy head', () => {
    const rule = calculatedRule();
    rule.grounding!.datedPolicy!.developmentSourceId = 'development';
    const policySource = {
      sourceId: comparatorCitation.sourceId,
      sourceVersionId: comparatorCitation.sourceVersionId,
      revisionId: comparatorCitation.revisionId,
      indexingResultId: 'indexed-policy',
    };
    const developmentSource = {
      sourceId: 'development',
      sourceVersionId: 'development-v1',
      revisionId: 'development-r1',
      indexingResultId: 'indexed-development',
    };
    const packet = {
      storage: 'LEGACY' as const,
      snapshot: { snapshotId: 'current', digest: rule.memory.digest },
      sources: [policySource, developmentSource],
      items: [],
      rules: [rule],
    };
    const selected = [
      { sourceId: policySource.sourceId, latestSourceVersionId: policySource.sourceVersionId },
    ];
    expect(() => assertSurferDatedPolicy(question, rule)).not.toThrow();
    expect(() => pinSurferAskMemory('base', packet, undefined, selected)).not.toThrow();
    expect(() =>
      pinSurferAskMemory('base', { ...packet, sources: [policySource] }, undefined, selected),
    ).toThrow('verified development source');
    expect(() =>
      pinSurferAskMemory('base', { ...packet, sources: [developmentSource] }, undefined, selected),
    ).toThrow('verified development source');
    expect(() =>
      pinSurferAskMemory('base', packet, undefined, [
        { ...selected[0]!, latestSourceVersionId: 'different' },
      ]),
    ).toThrow('selected edition');
  });
});
