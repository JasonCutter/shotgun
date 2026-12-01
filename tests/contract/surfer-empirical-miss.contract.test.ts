import { describe, it, expect } from 'vitest';
import { createSurferEmpiricalMiss } from '../../adapters/surfer-reference-corpus/src/empirical-miss.js';
import { proposeSurferReplacement } from '../../modules/surfer-learning/src/replacement-proposer.js';
import { proposeSurferContinuation } from '../../modules/surfer-learning/src/continuation-proposer.js';
import { decodeSurferRepairRequest } from '../../packages/contracts/src/surfer-rule-replacement.js';
import { decodeSurferContinuationRequest } from '../../packages/contracts/src/surfer-rule-continuation.js';
import {
  decodeSurferRuleCandidate,
  surferDigest,
  type SurferExpression,
} from '../../packages/contracts/src/surfer-learning.js';
import { applySurferObservedRule } from '../../modules/surfer-learning/src/scoped-rule-application.js';
import { chainNovelValues } from '../../modules/surfer-learning/src/rule-chain-state.js';
const seed = 'empirical-miss-contract-seed-v1',
  scope = { spaceId: 'miss-contract', accessScope: ['owner'], sensitivity: 'private' as const },
  context = {
    spaceId: scope.spaceId,
    accessScope: scope.accessScope,
    clearance: scope.sensitivity,
  };
function fixture() {
  const corpus = createSurferEmpiricalMiss(seed, scope),
    cases = [...corpus.development.read(context).cases, ...corpus.counterexamples.read(context)],
    development = {
      contract: 'surfer.repair-development.v1',
      datasetId: 'miss-first:contract',
      cases,
    },
    request = decodeSurferRepairRequest({
      contract: 'surfer.replacement-request.v1',
      runId: 'first',
      operationId: 'semantic:first:replacement:propose',
      spaceId: scope.spaceId,
      sourceDigest: surferDigest('Source-contract'),
      development,
    }),
    first = proposeSurferReplacement(request),
    challenge = corpus.challenge(context),
    next = {
      contract: 'surfer.continuation-development.v1',
      datasetId: 'miss-next:contract',
      cases: [...cases, challenge],
    },
    continuation = decodeSurferContinuationRequest({
      contract: 'surfer.continuation-request.v1',
      runId: 'next',
      operationId: 'semantic:next:chain:propose',
      spaceId: scope.spaceId,
      sourceDigest: surferDigest('current-Source-contract'),
      development: next,
    }),
    corrected = proposeSurferContinuation(continuation);
  const candidate = (expression: SurferExpression, ids: string[]) =>
    decodeSurferRuleCandidate({
      schemaVersion: '1.0.0',
      candidateId: 'contract',
      domain: cases[0]!.domain,
      scope,
      origin: 'INDUCTION',
      description: 'contract',
      conclusionKey: 'observedOutcome',
      expression,
      developmentCaseIds: ids,
      assumptions: [],
      proposer: { provider: 'local-symbolic', model: 'contract', executionId: 'contract' },
    });
  if (!first.expression || !corrected.expression) throw Error('No contract expression');
  return {
    corpus,
    cases,
    development,
    challenge,
    next,
    first,
    corrected,
    old: candidate(
      first.expression,
      cases.map((x) => x.caseId),
    ),
    changed: candidate(
      corrected.expression,
      next.cases.map((x) => x.caseId),
    ),
  };
}
describe('Supported-scope empirical miss authored corpus', () => {
  it('retains all40 labels but changes the one-condition expression to two conditions', () => {
    const f = fixture();
    expect(f.first.status).toBe('PROPOSED');
    expect(f.first.statistics.selectedClauses).toBe(1);
    expect(f.corrected.status).toBe('PROPOSED');
    expect(f.corrected.statistics.selectedClauses).toBe(2);
    expect(f.corrected.expression).not.toEqual(f.first.expression);
    expect(f.next.cases.slice(0, 40)).toEqual(f.cases);
    expect(
      f.next.cases.every(
        (c) =>
          applySurferObservedRule(f.changed, f.next.cases, c.features).outcome ===
          (c.observedOutcome ? 'TRUE' : 'FALSE'),
      ),
    ).toBe(true);
  });
  it('uses a supported fresh combination without adding any feature value or changing unit', () => {
    const f = fixture();
    expect(chainNovelValues(f.cases, f.next.cases)).toEqual([]);
    expect(
      f.cases.some((c) => surferDigest(c.features) === surferDigest(f.challenge.features)),
    ).toBe(false);
    expect(applySurferObservedRule(f.old, f.cases, f.challenge.features).outcome).toBe('TRUE');
    expect(f.challenge.observedOutcome).toBe(false);
    expect(applySurferObservedRule(f.changed, f.next.cases, f.challenge.features).outcome).toBe(
      'FALSE',
    );
  });
  it('keeps primitive generation within the existing8192 budget', () => {
    const f = fixture();
    expect(f.corrected.statistics.generatedAtoms).toBeLessThanOrEqual(194);
    expect(f.corrected.statistics.primitiveEvaluations).toBeLessThanOrEqual(7954);
  });
  it('exposes the commissioning sampling gap and a disjoint discriminating future', async () => {
    const f = fixture(),
      first = f.corpus.future(f.development, 'commissioning-generation-contract', 'COMMISSIONING'),
      one = await first.read(context, 'future'),
      prior = one.inputs.map((x) => surferDigest(x.features)),
      second = f.corpus.future(
        f.next,
        'discriminating-generation-contract',
        'DISCRIMINATING',
        prior,
      ),
      two = await second.read(context, 'future');
    expect(
      one.inputs.every(
        (x) =>
          applySurferObservedRule(f.old, f.cases, x.features).outcome ===
          (one.expected.find((y) => y.caseId === x.caseId)!.outcome ? 'TRUE' : 'FALSE'),
      ),
    ).toBe(true);
    expect(
      two.inputs.filter(
        (x) =>
          applySurferObservedRule(f.old, f.cases, x.features).outcome ===
          (two.expected.find((y) => y.caseId === x.caseId)!.outcome ? 'TRUE' : 'FALSE'),
      ),
    ).toHaveLength(8);
    expect(
      two.inputs.every(
        (x) =>
          applySurferObservedRule(f.changed, f.next.cases, x.features).outcome ===
          (two.expected.find((y) => y.caseId === x.caseId)!.outcome ? 'TRUE' : 'FALSE'),
      ),
    ).toBe(true);
    expect(
      two.inputs.every(
        (x) =>
          !prior.includes(surferDigest(x.features)) &&
          !f.next.cases.some((y) => surferDigest(y.features) === surferDigest(x.features)),
      ),
    ).toBe(true);
  });
  it('guards both observations and future capabilities by current scope', async () => {
    const f = fixture(),
      port = f.corpus.future(f.next, 'discriminating-scope-contract', 'DISCRIMINATING');
    expect(() => f.corpus.challenge({ ...context, spaceId: 'other' })).toThrow();
    await expect(port.read({ ...context, accessScope: [] }, 'future')).rejects.toThrow();
  });
  it('never exposes an old or alternate partition through the new future Port', async () => {
    const f = fixture(),
      port = f.corpus.future(f.next, 'discriminating-partition-contract', 'DISCRIMINATING');
    await expect(port.read(context, 'locked')).rejects.toThrow();
    await expect(f.corpus.evaluation.read(context, 'future')).rejects.toThrow();
  });
  it('refuses a relabeled original observation when constructing the oracle-bound reference', () => {
    const f = fixture(),
      bad = structuredClone(f.development);
    bad.cases[0] = { ...bad.cases[0]!, observedOutcome: !bad.cases[0]!.observedOutcome };
    expect(() =>
      f.corpus.future(bad, 'invalid-label-generation-contract', 'COMMISSIONING'),
    ).toThrow('unchanged authored');
  });
});
