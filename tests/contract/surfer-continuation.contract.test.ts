import { describe, it, expect } from 'vitest';
import { createSurferInductionF1 } from '../../adapters/surfer-reference-corpus/src/induction-f1-v2.js';
import { createSurferChainFuture } from '../../adapters/surfer-reference-corpus/src/chain-future.js';
import {
  decodeSurferContinuationRequest,
  decodeSurferContinuationDevelopment,
  decodeSurferContinuationProposal,
} from '../../packages/contracts/src/surfer-rule-continuation.js';
import { proposeSurferContinuation } from '../../modules/surfer-learning/src/continuation-proposer.js';
import {
  surferDigest,
  decodeSurferRuleCandidate,
} from '../../packages/contracts/src/surfer-learning.js';
import { applySurferObservedRule } from '../../modules/surfer-learning/src/scoped-rule-application.js';
import {
  decodeChainCommand,
  chainNovelValues,
} from '../../modules/surfer-learning/src/rule-chain-state.js';
const seed = 'replacement-contract-original-seed',
  scope = {
    spaceId: 'replacement-contract',
    accessScope: ['owner'],
    sensitivity: 'private' as const,
  },
  context = {
    spaceId: scope.spaceId,
    accessScope: scope.accessScope,
    clearance: scope.sensitivity,
  };
const history = { datasets: [], partitions: [], caseIds: [], features: [], groups: [] };
function fixture() {
  const c = createSurferInductionF1(seed, scope),
    development = {
      contract: 'surfer.continuation-development.v1',
      datasetId: 'replacement:contract',
      cases: [
        ...c.development.read(context).cases,
        ...c.counterexamples.read(context),
        {
          ...c.counterexamples.read(context)[0]!,
          caseId: 'new-C',
          eventGroup: 'new-C',
          features: {
            ...c.counterexamples.read(context)[0]!.features,
            materialGrade: { value: 'C' },
          },
          observedOutcome: false,
        },
      ],
    },
    request = decodeSurferContinuationRequest({
      contract: 'surfer.continuation-request.v1',
      runId: 'repair-contract',
      operationId: 'semantic:repair-contract:chain:propose',
      spaceId: scope.spaceId,
      sourceDigest: surferDigest('source-bound-contract-only'),
      development,
    });
  return { request, development: request.development };
}
describe('Versioned bounded continuation generation', () => {
  it('rejects self replacement and cross-run operation identity', () => {
    const ref = { artifactId: 'parent', revision: 1, digest: surferDigest('parent') },
      r = {
        schemaVersion: '1.0.0',
        contract: 'surfer.rule-chain-requalify.v1',
        runId: 'run',
        operationId: 'semantic:run:chain',
        expectedArtifact: ref,
        expectedActiveSnapshotId: 'snapshot',
        successorId: 'new',
      };
    expect(decodeChainCommand(r)).toEqual(r);
    expect(() => decodeChainCommand({ ...r, successorId: 'parent' })).toThrow();
    expect(() => decodeChainCommand({ ...r, operationId: 'semantic:other:chain' })).toThrow();
  });
  it('tracks exact newly admitted feature values without changing numeric units', () => {
    const { development } = fixture();
    const novel = chainNovelValues(development.cases.slice(0, 40), development.cases);
    expect(novel).toHaveLength(1);
    expect(novel[0]).toMatchObject({ name: 'materialGrade', value: { value: 'C' } });
  });
  it('learns from all original40 and new review1 without erasing old cases', () => {
    const { request, development } = fixture(),
      p = proposeSurferContinuation(request);
    expect(p.status).toBe('PROPOSED');
    expect(decodeSurferContinuationProposal(p, request)).toEqual(p);
    expect(p.statistics.selectedClauses).toBe(3);
    expect(p.statistics.primitiveEvaluations).toBeLessThanOrEqual(8192);
    const candidate = decodeSurferRuleCandidate({
      schemaVersion: '1.0.0',
      candidateId: 'test',
      domain: development.cases[0]!.domain,
      scope,
      origin: 'INDUCTION',
      description: 'contract',
      conclusionKey: 'observedOutcome',
      expression: p.expression,
      developmentCaseIds: development.cases.map((c) => c.caseId),
      assumptions: [],
      proposer: { provider: 'local-symbolic', model: p.revision, executionId: 'contract' },
    });
    for (const c of development.cases)
      expect(applySurferObservedRule(candidate, development.cases, { ...c.features }).outcome).toBe(
        c.observedOutcome ? 'TRUE' : 'FALSE',
      );
  });
  for (const count of [40, 57])
    it('rejects unsupported case count ' + count, () => {
      const { development } = fixture();
      development.cases =
        count === 40
          ? development.cases.slice(0, 40)
          : [...development.cases, ...Array.from({ length: 16 }, () => development.cases[0]!)];
      expect(() => decodeSurferContinuationDevelopment(development)).toThrow();
    });
  for (const key of ['caseId', 'eventGroup'] as const)
    it('rejects duplicate ' + key, () => {
      const { development } = fixture();
      (development.cases[39] as unknown as Record<string, unknown>)[key] =
        development.cases[0]![key];
      expect(() => decodeSurferContinuationDevelopment(development)).toThrow();
    });
  it('rejects different Source scope and feature catalogs', () => {
    const { development } = fixture();
    Object.assign(development.cases[39]!.scope, { sensitivity: 'public' });
    expect(() => decodeSurferContinuationDevelopment(development)).toThrow();
    const d = fixture().development;
    Object.assign(d.cases[39]!.features, { extra: { value: true } });
    expect(() => decodeSurferContinuationDevelopment(d)).toThrow();
  });
  it('refuses opposite labels for identical features instead of case-ID exclusions', () => {
    const { request } = fixture();
    request.development.cases[39] = {
      ...request.development.cases[39]!,
      features: request.development.cases[0]!.features,
      observedOutcome: !request.development.cases[0]!.observedOutcome,
    };
    expect(proposeSurferContinuation(request)).toMatchObject({
      status: 'CONTRADICTORY_DATA',
      expression: null,
    });
  });
  it('does not accept a proposal for another request or expanded limits', () => {
    const { request } = fixture(),
      p = proposeSurferContinuation(request);
    expect(() =>
      decodeSurferContinuationProposal({ ...p, requestDigest: surferDigest('other') }, request),
    ).toThrow();
    expect(() =>
      decodeSurferContinuationProposal(
        { ...p, statistics: { ...p.statistics, primitiveEvaluations: 8193 } },
        request,
      ),
    ).toThrow();
  });
  it('does not accept arbitrary fields or worker operation IDs', () => {
    const { request } = fixture();
    expect(() => decodeSurferContinuationRequest({ ...request, futureLabels: [] })).toThrow();
    expect(() => decodeSurferContinuationRequest({ ...request, operationId: 'other' })).toThrow();
  });
  it('exposes only a fresh future capability,with disjoint groups and supported novel combinations', async () => {
    const { development } = fixture(),
      future = createSurferChainFuture(
        seed,
        'fresh-contract-generation',
        development,
        history,
        development.cases.slice(0, 40),
      ),
      d = await future.describe(context),
      data = await future.read(context, 'future');
    expect(data.inputs).toHaveLength(16);
    expect(d.partitions.future.count).toBe(16);
    expect(d.partitions.locked.count).toBe(0);
    const prior = new Set(development.cases.map((c) => surferDigest(c.features)));
    expect(data.inputs.every((c) => !prior.has(surferDigest(c.features)))).toBe(true);
    expect(
      data.inputs.every(
        (c) =>
          !development.cases.some((x) => x.eventGroup === c.eventGroup || x.caseId === c.caseId),
      ),
    ).toBe(true);
    await expect(future.read(context, 'locked')).rejects.toThrow();
  });
  it('guards the future capability by scope', async () => {
    const d = createSurferChainFuture(
      seed,
      'fresh-contract-generation',
      fixture().development,
      history,
      fixture().development.cases.slice(0, 40),
    );
    await expect(d.read({ ...context, spaceId: 'other' }, 'future')).rejects.toThrow();
  });
  it('constructs a disjoint subsequent future while covering the newly supported category', async () => {
    const d = fixture().development,
      first = createSurferChainFuture(
        seed,
        'continuation-future-generation-one',
        d,
        history,
        d.cases.slice(0, 40),
      ),
      one = await first.read(context, 'future'),
      prior = {
        ...history,
        features: one.inputs.map((x) => surferDigest(x.features)),
        caseIds: one.inputs.map((x) => x.caseId),
        groups: one.inputs.map((x) => x.eventGroup),
      };
    const second = createSurferChainFuture(
        seed,
        'continuation-future-generation-two',
        d,
        prior,
        d.cases.slice(0, 40),
      ),
      two = await second.read(context, 'future');
    expect(two.inputs.every((x) => !prior.features.includes(surferDigest(x.features)))).toBe(true);
    expect(two.inputs.some((x) => x.features.materialGrade?.value === 'C')).toBe(true);
  });
  it('preserves the complete56-case bound without widening the search budgets', () => {
    const d = fixture().development;
    for (let i = 41; i < 56; i++)
      d.cases.push({ ...d.cases[40]!, caseId: 'extra:' + i, eventGroup: 'extra:' + i });
    expect(decodeSurferContinuationDevelopment(d).cases).toHaveLength(56);
    const request = decodeSurferContinuationRequest({ ...fixture().request, development: d }),
      p = proposeSurferContinuation(request);
    expect(p.status).toBe('PROPOSED');
    expect(p.statistics.primitiveEvaluations).toBeLessThanOrEqual(8192);
  });
});
