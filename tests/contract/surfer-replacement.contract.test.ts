import { describe, it, expect } from 'vitest';
import { createSurferInductionF1 } from '../../adapters/surfer-reference-corpus/src/induction-f1-v2.js';
import { createSurferReplacementFuture } from '../../adapters/surfer-reference-corpus/src/replacement-future.js';
import {
  decodeSurferRepairRequest,
  decodeSurferRepairDevelopment,
  decodeSurferRepairProposal,
} from '../../packages/contracts/src/surfer-rule-replacement.js';
import { proposeSurferReplacement } from '../../modules/surfer-learning/src/replacement-proposer.js';
import {
  surferDigest,
  decodeSurferRuleCandidate,
} from '../../packages/contracts/src/surfer-learning.js';
import { applySurferObservedRule } from '../../modules/surfer-learning/src/scoped-rule-application.js';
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
function fixture() {
  const c = createSurferInductionF1(seed, scope),
    development = {
      contract: 'surfer.repair-development.v1',
      datasetId: 'replacement:contract',
      cases: [...c.development.read(context).cases, ...c.counterexamples.read(context)],
    },
    request = decodeSurferRepairRequest({
      contract: 'surfer.replacement-request.v1',
      runId: 'repair-contract',
      operationId: 'semantic:repair-contract:replacement:propose',
      spaceId: scope.spaceId,
      sourceDigest: surferDigest('source-bound-contract-only'),
      development,
    });
  return { request, development: request.development };
}
describe('Versioned bounded replacement generation', () => {
  it('learns from all original32 and review8 without erasing old cases', () => {
    const { request, development } = fixture(),
      p = proposeSurferReplacement(request);
    expect(p.status).toBe('PROPOSED');
    expect(decodeSurferRepairProposal(p, request)).toEqual(p);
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
  for (const count of [32, 41])
    it('rejects unsupported case count ' + count, () => {
      const { development } = fixture();
      development.cases =
        count === 32
          ? development.cases.slice(0, 32)
          : [...development.cases, development.cases[0]!];
      expect(() => decodeSurferRepairDevelopment(development)).toThrow();
    });
  for (const key of ['caseId', 'eventGroup'] as const)
    it('rejects duplicate ' + key, () => {
      const { development } = fixture();
      (development.cases[39] as unknown as Record<string, unknown>)[key] =
        development.cases[0]![key];
      expect(() => decodeSurferRepairDevelopment(development)).toThrow();
    });
  it('rejects different Source scope and feature catalogs', () => {
    const { development } = fixture();
    Object.assign(development.cases[39]!.scope, { sensitivity: 'public' });
    expect(() => decodeSurferRepairDevelopment(development)).toThrow();
    const d = fixture().development;
    Object.assign(d.cases[39]!.features, { extra: { value: true } });
    expect(() => decodeSurferRepairDevelopment(d)).toThrow();
  });
  it('refuses opposite labels for identical features instead of case-ID exclusions', () => {
    const { request } = fixture();
    request.development.cases[39] = {
      ...request.development.cases[39]!,
      features: request.development.cases[0]!.features,
      observedOutcome: !request.development.cases[0]!.observedOutcome,
    };
    expect(proposeSurferReplacement(request)).toMatchObject({
      status: 'CONTRADICTORY_DATA',
      expression: null,
    });
  });
  it('does not accept a proposal for another request or expanded limits', () => {
    const { request } = fixture(),
      p = proposeSurferReplacement(request);
    expect(() =>
      decodeSurferRepairProposal({ ...p, requestDigest: surferDigest('other') }, request),
    ).toThrow();
    expect(() =>
      decodeSurferRepairProposal(
        { ...p, statistics: { ...p.statistics, primitiveEvaluations: 8193 } },
        request,
      ),
    ).toThrow();
  });
  it('does not accept arbitrary fields or worker operation IDs', () => {
    const { request } = fixture();
    expect(() => decodeSurferRepairRequest({ ...request, futureLabels: [] })).toThrow();
    expect(() => decodeSurferRepairRequest({ ...request, operationId: 'other' })).toThrow();
  });
  it('exposes only a fresh future capability,with disjoint groups and supported novel combinations', async () => {
    const { development } = fixture(),
      future = createSurferReplacementFuture(seed, 'fresh-contract-generation', development),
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
    const d = createSurferReplacementFuture(
      seed,
      'fresh-contract-generation',
      fixture().development,
    );
    await expect(d.read({ ...context, spaceId: 'other' }, 'future')).rejects.toThrow();
  });
});
