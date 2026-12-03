import { describe, expect, it } from 'vitest';
import {
  applySurferBracketedRule,
  applySurferProofRuleForQuestion,
} from '../../modules/surfer-learning/src/bracketed-rule-application.js';
import {
  SURFER_BRACKETED_RULE_VALIDATOR,
  SURFER_GUARDED_RULE_VALIDATOR,
} from '../../packages/contracts/src/surfer-experiment.js';
import { applySurferObservedRule } from '../../modules/surfer-learning/src/scoped-rule-application.js';
import {
  decodeSurferLearningCase,
  decodeSurferRuleCandidate,
  surferDigest,
  type SurferExpression,
} from '../../packages/contracts/src/surfer-learning.js';

const scope = { spaceId: 'fixture', accessScope: ['owner'], sensitivity: 'private' as const };
const domain = 'fixture.calibration';
const source = { sourceId: 'meter', sourceVersionId: 'v1' };
const policy = { numericFeature: 'level', source };
const inputs = (level: number, mode = 'test', band = 2) => ({
  level: { value: level, unit: 'mm' },
  mode: { value: mode },
  band: { value: band },
});
const measurement = (level: number, outcome: boolean, mode = 'test', id = String(level)) =>
  decodeSurferLearningCase({
    schemaVersion: '1.0.0',
    caseId: id,
    eventGroup: 'event:' + id,
    domain,
    scope,
    features: inputs(level, mode),
    observedOutcome: outcome,
    witnesses: [
      {
        ...source,
        evidenceId: id,
        materialDigest: surferDigest(id),
      },
    ],
  });
const witness = (sourceId: string, sourceVersionId: string) => ({
  sourceId,
  sourceVersionId,
  evidenceId: 'measurement',
  materialDigest: surferDigest([sourceId, sourceVersionId]),
});
const reading = (
  features: ReturnType<typeof inputs> | Omit<ReturnType<typeof inputs>, 'mode'>,
) => ({
  domain,
  scope,
  features,
  witnesses: [witness(source.sourceId, source.sourceVersionId)],
});
const candidate = (expression: SurferExpression) =>
  decodeSurferRuleCandidate({
    schemaVersion: '1.0.0',
    candidateId: 'calibration',
    domain,
    scope,
    origin: 'INDUCTION',
    description: 'Bracketed test',
    conclusionKey: 'verdict',
    expression,
    developmentCaseIds: ['80', '100'],
    assumptions: ['Fixed calibration fixture'],
    proposer: { provider: 'local', model: 'fixture', executionId: 'calibration' },
  });
const level = { op: 'field', name: 'level' } as const;
const mm = (value: number) => ({ op: 'literal' as const, value, unit: 'mm' });
const comparison = candidate({ op: 'gte', left: level, right: mm(80) });
const agreed = [measurement(80, true), measurement(100, true)];

describe('Independent numeric bracketing diagnostics', () => {
  it('returns the two matching source witnesses and supports an inclusive boundary at an endpoint', () => {
    expect(applySurferBracketedRule(comparison, agreed, reading(inputs(90)), policy)).toMatchObject(
      {
        outcome: 'TRUE',
        bracket: {
          feature: 'level',
          lower: { value: 80, eventGroup: 'event:80', witnesses: agreed[0]!.witnesses },
          upper: { value: 100, eventGroup: 'event:100', witnesses: agreed[1]!.witnesses },
        },
      },
    );
  });
  it('preserves the exact-value outcome and withholds missing, out-of-range or additional unknown inputs', () => {
    expect(applySurferBracketedRule(comparison, agreed, reading(inputs(80)), policy)).toEqual({
      ...applySurferObservedRule(comparison, agreed, inputs(80)),
      bracket: null,
    });
    const { mode: _mode, ...missing } = inputs(90);
    for (const features of [
      missing,
      inputs(110),
      inputs(90, 'test', 3),
      {
        ...inputs(90),
        level: { value: 90, unit: 'cm' },
      },
    ])
      expect(applySurferBracketedRule(comparison, agreed, reading(features), policy)).toMatchObject(
        {
          outcome: 'UNKNOWN',
          bracket: null,
        },
      );
  });
  it('does not join measurements taken under different conditions', () => {
    const observations = [measurement(80, true), measurement(100, true, 'other')];
    expect(
      applySurferBracketedRule(comparison, observations, reading(inputs(90)), policy),
    ).toMatchObject({
      outcome: 'UNKNOWN',
      bracket: null,
    });
  });
  it('withholds when the nearest witness disagrees or a boundary has conflicting labels', () => {
    for (const conflicting of [
      measurement(87, false),
      measurement(100, false, 'test', 'other-100'),
    ])
      expect(
        applySurferBracketedRule(comparison, [...agreed, conflicting], reading(inputs(90)), policy),
      ).toMatchObject({
        outcome: 'UNKNOWN',
        bracket: null,
      });
  });
  it('checks an isolated equality exception even when the requested value and endpoints agree', () => {
    const withException = candidate({
      op: 'not',
      arg: { op: 'eq', left: mm(89), right: level },
    });
    expect(applySurferObservedRule(withException, agreed, inputs(91)).outcome).toBe('UNKNOWN');
    expect(
      applySurferBracketedRule(withException, agreed, reading(inputs(91)), policy),
    ).toMatchObject({
      outcome: 'UNKNOWN',
      bracket: null,
    });
  });
  it('withholds comparisons derived from arithmetic on the interpolated feature', () => {
    const arithmetic = candidate({
      op: 'gte',
      left: { op: 'add', left: level, right: mm(1) },
      right: mm(70),
    });
    expect(applySurferBracketedRule(arithmetic, agreed, reading(inputs(90)), policy)).toMatchObject(
      {
        outcome: 'UNKNOWN',
        bracket: null,
      },
    );
  });
  it('withholds an exact value if the requested observation has no pinned source revision', () => {
    for (const witnesses of [[], [witness('other-meter', 'v1')], [witness('meter', 'v0')]]) {
      const observation = { ...reading(inputs(80)), witnesses };
      expect(applySurferBracketedRule(comparison, agreed, observation, policy)).toMatchObject({
        outcome: 'UNKNOWN',
        operations: 0,
        reasons: ['OBSERVATION_SOURCE_MISMATCH'],
        bracket: null,
      });
    }
  });
  it('prevents a foreign measurement from supplying an exact value or an interpolation endpoint', () => {
    const mixed = [agreed[0]!, { ...agreed[1]!, witnesses: [witness('other-meter', 'v1')] }];
    for (const value of [90, 100]) {
      expect(
        applySurferBracketedRule(comparison, mixed, reading(inputs(value)), policy),
      ).toMatchObject({
        outcome: 'UNKNOWN',
        reasons: ['OUT_OF_OBSERVED_RANGE:level'],
        bracket: null,
      });
    }
  });
  it('withholds when all candidate support belongs to a different source revision', () => {
    const revised = agreed.map((row) => ({ ...row, witnesses: [witness('meter', 'v0')] }));
    expect(
      applySurferBracketedRule(comparison, revised, reading(inputs(90)), policy),
    ).toMatchObject({
      outcome: 'UNKNOWN',
      operations: 0,
      reasons: ['NO_SUPPORT_IN_OBSERVATION_SOURCE'],
    });
  });
  it('checks the observation scope before exact evaluation', () => {
    const observation = { ...reading(inputs(80)), scope: { ...scope, spaceId: 'another-space' } };
    expect(applySurferBracketedRule(comparison, agreed, observation, policy)).toMatchObject({
      outcome: 'UNKNOWN',
      operations: 0,
      reasons: ['OBSERVATION_SCOPE_MISMATCH'],
    });
  });
  it('returns citations only from the pinned revision when an endpoint has additional references', () => {
    const referenced = {
      ...agreed[0]!,
      witnesses: [...agreed[0]!.witnesses, witness('other-meter', 'v1')],
    };
    expect(
      applySurferBracketedRule(comparison, [referenced, agreed[1]!], reading(inputs(90)), policy),
    ).toMatchObject({
      outcome: 'TRUE',
      bracket: { lower: { witnesses: agreed[0]!.witnesses } },
    });
  });
});

it('only uses the nearest pair witnessed in an independent receipt', () => {
  const observations = [80, 90, 100].map((value) => ({
    ...measurement(value, true),
    features: { level: { value, unit: 'mm' } },
  }));
  const proof: Parameters<typeof applySurferProofRuleForQuestion>[0] = {
    candidate: comparison,
    development: { cases: observations },
    receipt: {
      validatorRevision: SURFER_BRACKETED_RULE_VALIDATOR,
      caseResults: [
        {
          correct: true,
          caseId: 'separate-evaluation',
          reasons: [],
          prediction: 'TRUE' as const,
          verifiedBracket: { lowerCaseId: '80', upperCaseId: '90' },
        },
      ],
    },
  };
  const query = (value: number) => ({ level: { value, unit: 'mm' } });
  expect(applySurferProofRuleForQuestion(proof, query(85)).outcome).toBe('TRUE');
  expect(applySurferProofRuleForQuestion(proof, query(95)).outcome).toBe('UNKNOWN');
  expect(applySurferProofRuleForQuestion(proof, query(85.5)).outcome).toBe('UNKNOWN');
  expect(applySurferProofRuleForQuestion(proof, query(101)).outcome).toBe('UNKNOWN');
  expect(
    applySurferProofRuleForQuestion(
      { ...proof, receipt: { ...proof.receipt, validatorRevision: SURFER_GUARDED_RULE_VALIDATOR } },
      query(85),
    ).outcome,
  ).toBe('UNKNOWN');
});
