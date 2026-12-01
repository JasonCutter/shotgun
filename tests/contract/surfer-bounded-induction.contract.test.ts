import { beforeAll, describe, it, expect, vi } from 'vitest';
import { proposeSurferBoundedComparison } from '../../modules/surfer-learning/src/bounded-proposer.js';
import { searchSurferFiniteComparison } from '../../modules/surfer-learning/src/finite-comparison.js';
import {
  SURFER_BOUNDED_LIMITS as limits,
  decodeSurferBoundedRequest,
  decodeSurferBoundedLimits,
  decodeSurferBoundedProposal,
} from '../../packages/contracts/src/surfer-bounded-induction.js';
import {
  boundedFixture,
  boundedRequest,
  buildBoundedWorker,
} from '../helpers/surfer-bounded-induction-fixture.js';
import { inductionFixture } from '../helpers/surfer-induction-fixture.js';
import { evaluateSurferRule } from '../../modules/surfer-learning/src/rule-interpreter.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import type { SurferObservation } from '../../packages/contracts/src/surfer-learning.js';
import { SurferWorkerThreads } from '../../adapters/surfer-worker-threads/src/index.js';
import { surferBoundedCandidate } from '../../modules/surfer-learning/src/bounded-candidate.js';
import { assessSurferInductionDevelopment } from '../../modules/surfer-learning/src/development-assessment.js';
import {
  qualifiesSurferEmpiricalDevelopment,
  qualifiesSurferEmpiricalHoldout,
} from '../../modules/surfer-learning/src/empirical-policy.js';

beforeAll(() => buildBoundedWorker(), 60000);
function mixedCases() {
  return boundedRequest().development.cases.map((row, index) => {
    const a = (index & 1) !== 0;
    const b = (index & 2) !== 0;
    const c = (index & 4) !== 0;
    return {
      ...row,
      features: { a: { value: a }, b: { value: b }, c: { value: c } },
      observedOutcome: (a && b) || c,
    };
  });
}
describe('Bounded development-only symbolic induction', () => {
  it('retains flat and mixed three-atom forms in ranked mode within the same budget', () => {
    const mixed = mixedCases();
    const flat = mixed.map((row) => ({
      ...row,
      observedOutcome: Object.values(row.features).some((feature) => feature.value),
    }));
    for (const rows of [flat, mixed]) {
      const proposed = searchSurferFiniteComparison(
        rows,
        limits,
        'EMPIRICAL_V1',
        'ranked-flat-and-mixed',
      );
      expect(proposed).toMatchObject({ status: 'PROPOSED', statistics: { selectedClauses: 3 } });
      expect(proposed.statistics.expressionsChecked).toBeLessThanOrEqual(limits.maxExpressions);
      expect(
        rows.every(
          (row) =>
            evaluateSurferRule(proposed.expression, row.features).outcome ===
            (row.observedOutcome ? 'TRUE' : 'FALSE'),
        ),
      ).toBe(true);
    }
  });
  it('checks caller eligibility before accepting a pooled match', () => {
    const rows = mixedCases();
    const eligible = vi.fn(() => false);
    const result = searchSurferFiniteComparison(
      rows,
      { ...limits, maxExpressions: 40 },
      'EMPIRICAL_V1',
      'ranked-flat-and-mixed',
      eligible,
    );
    expect(eligible).toHaveBeenCalled();
    expect(result).toMatchObject({
      status: 'LIMIT_REACHED',
      expression: null,
      statistics: { expressionsChecked: 40 },
    });
  });
  it('can opt into a mixed three-clause candidate while retaining the v1 flat search', () => {
    const rows = mixedCases();
    const mixed = searchSurferFiniteComparison(rows, limits, 'EMPIRICAL_V1', true);
    const legacy = searchSurferFiniteComparison(rows, limits, 'EMPIRICAL_V1');
    const fitsAll = (expression: typeof mixed.expression) =>
      rows.every((row) => {
        const vote = evaluateSurferRule(expression, row.features).outcome;
        return vote !== 'UNKNOWN' && (vote === 'TRUE') === row.observedOutcome;
      });
    expect(mixed).toMatchObject({ status: 'PROPOSED', statistics: { selectedClauses: 3 } });
    expect(fitsAll(mixed.expression)).toBe(true);
    expect(fitsAll(legacy.expression)).toBe(false);
    expect(mixed).toEqual(searchSurferFiniteComparison(rows, limits, 'EMPIRICAL_V1', true));
  });
  it('charges mixed clauses to the same expression limit and honors the existing clause cap', () => {
    const rows = mixedCases();
    const two = searchSurferFiniteComparison(
      rows,
      { ...limits, maxClauses: 2 },
      'EMPIRICAL_V1',
      true,
    );
    const cap = two.statistics.expressionsChecked + 1;
    const result = searchSurferFiniteComparison(
      rows,
      { ...limits, maxExpressions: cap },
      'EMPIRICAL_V1',
      true,
    );
    expect(two.statistics.selectedClauses).toBeLessThanOrEqual(2);
    expect(result.statistics.expressionsChecked).toBe(cap);
    expect(result.statistics.primitiveEvaluations).toBe(two.statistics.primitiveEvaluations);
  });
  it('keeps the exact conflict decision and independently verifies a noisy empirical candidate', () => {
    const request = boundedRequest();
    request.development.cases = request.development.cases.map((row, i) => ({
      ...row,
      features: { measured: { value: i % 2 } },
      observedOutcome: (i % 2 === 1) !== i < 4,
    }));
    expect(proposeSurferBoundedComparison(request, limits).status).toBe('CONTRADICTORY_DATA');
    const empirical = { ...request, selection: 'EMPIRICAL_V1' as const };
    const proposal = proposeSurferBoundedComparison(empirical, limits);
    expect(proposal).toMatchObject({
      status: 'PROPOSED',
      reason: 'EMPIRICAL_DEVELOPMENT_CANDIDATE',
    });
    const candidate = surferBoundedCandidate(
      request.development,
      request.operationId,
      proposal,
      'test-run',
      empirical.selection,
    );
    const assessment = assessSurferInductionDevelopment(request.development, candidate);
    expect(assessment).toMatchObject({ correct: 28, eligible: false });
    expect(qualifiesSurferEmpiricalDevelopment(request.development, assessment)).toBe(true);
  });
  it('requires performance in both classes even when total holdout accuracy is sufficient', () => {
    const cases = Array.from({ length: 16 }, (_, i) => ({
      caseId: String(i),
      prediction: 'TRUE' as const,
      correct: i < 14,
      reasons: [],
    }));
    expect(
      qualifiesSurferEmpiricalHoldout({
        status: 'SCOPE_VALIDATED',
        total: 16,
        correct: 14,
        unknown: 0,
        caseResults: cases,
      }),
    ).toBe(false);
  });
  it('infers a unit-preserving candidate from observations without evaluator access', () => {
    const r = boundedRequest(),
      p = proposeSurferBoundedComparison(r, limits);
    expect(p.status).toBe('PROPOSED');
    expect(decodeSurferBoundedProposal(p, r, limits)).toEqual(p);
    expect(p.statistics.selectedClauses).toBe(2);
    expect(
      r.development.cases.every(
        (c) =>
          (evaluateSurferRule(p.expression, c.features).outcome === 'TRUE') === c.observedOutcome,
      ),
    ).toBe(true);
    expect(JSON.stringify(p.expression)).toContain('Cel');
    expect(JSON.stringify(p.expression)).toContain('%');
    expect(p.statistics.primitiveEvaluations).toBeLessThanOrEqual(8192);
    expect(proposeSurferBoundedComparison(structuredClone(r), limits)).toEqual(p);
  });
  const scenarios = [
    ['lower-direction AND', (a: boolean, b: boolean, c: boolean) => !a && b && c],
    ['numeric OR', (a: boolean, b: boolean, _c: boolean) => a || b],
    ['three-way AND', (a: boolean, b: boolean, c: boolean) => a && b && c],
    ['three-way OR', (a: boolean, b: boolean, c: boolean) => a || b || c],
    ['category', (a: boolean, _b: boolean, _c: boolean) => a],
    ['Boolean', (a: boolean, _b: boolean, _c: boolean) => !a],
  ] as const;
  for (const [name, label] of scenarios)
    it('learns generic ' + name + ' with renamed fields/units', () => {
      const d = inductionFixture().development;
      for (let i = 0; i < 32; i++) {
        const a = !!(i & 1),
          b = !!(i & 2),
          c = !!(i & 4);
        let features: Record<string, SurferObservation>;
        if (name === 'category')
          features = {
            region: { value: a ? 'north' : 'south' },
            switch: { value: b },
            quantity: { value: c ? 12.5 : -2.5, unit: 'kg' },
          };
        else if (name === 'Boolean')
          features = {
            enabled: { value: a },
            switch: { value: b },
            category: { value: c ? 'x' : 'y' },
          };
        else
          features = {
            flow: { value: a ? 12.5 : -2.5, unit: 'l/s' },
            load: { value: b ? 0.75 : 0.25, unit: 'kg' },
            switch: { value: c },
          };
        d.cases[i] = { ...d.cases[i]!, features, observedOutcome: label(a, b, c) };
      }
      const p = proposeSurferBoundedComparison(boundedRequest(d), limits);
      expect(p.status).toBe('PROPOSED');
      expect(
        d.cases.every(
          (r) =>
            evaluateSurferRule(p.expression, r.features).outcome ===
            (r.observedOutcome ? 'TRUE' : 'FALSE'),
        ),
      ).toBe(true);
      expect(JSON.stringify(p.expression)).not.toMatch(/temperature|humidity|materialGrade/);
    });
  for (const value of [true, false])
    it('handles constant observed outcome ' + value, () => {
      const r = boundedRequest();
      r.development.cases = r.development.cases.map((c) => ({ ...c, observedOutcome: value }));
      const p = proposeSurferBoundedComparison(r, limits);
      expect(p.expression).toEqual({ op: 'literal', value });
      expect(p.statistics.primitiveEvaluations).toBe(0);
    });
  it('rejects opposite labels for identical complete features before search', () => {
    const r = boundedRequest();
    r.development.cases[1] = {
      ...r.development.cases[1]!,
      features: structuredClone(r.development.cases[0]!.features),
    };
    const p = proposeSurferBoundedComparison(r, limits);
    expect(p.status).toBe('CONTRADICTORY_DATA');
    expect(p.expression).toBeNull();
    expect(p.statistics.expressionsChecked).toBe(0);
  });
  for (const mode of ['null', 'type', 'unit', 'string-unit'] as const)
    it('refuses ' + mode + ' instead of converting data', () => {
      const r = boundedRequest();
      r.development.cases[0] = {
        ...r.development.cases[0]!,
        features: {
          ...r.development.cases[0]!.features,
          temperature:
            mode === 'null'
              ? { value: null }
              : mode === 'type'
                ? { value: '57', unit: 'Cel' }
                : mode === 'unit'
                  ? { value: 57, unit: 'K' }
                  : { value: 's', unit: 'Cel' },
        },
      };
      expect(proposeSurferBoundedComparison(r, limits).status).toBe('UNSUPPORTED_DATA');
    });
  for (const cap of [
    { maxFeatures: 1 },
    { maxAtoms: 1 },
    { maxPrimitiveEvaluations: 1 },
    { maxExpressions: 1 },
  ])
    it('returns no expression on limit ' + Object.keys(cap)[0], () => {
      const p = proposeSurferBoundedComparison(boundedRequest(), { ...limits, ...cap });
      expect(p.status).toBe('LIMIT_REACHED');
      expect(p.expression).toBeNull();
    });
  it('reports no fit for XOR outside the homogeneous conjunction/disjunction grammar', () => {
    const r = boundedRequest();
    r.development.cases = r.development.cases.map((c, i) => ({
      ...c,
      features: { a: { value: !!(i & 1) }, b: { value: !!(i & 2) } },
      observedOutcome: !!(i & 1) !== !!(i & 2),
    }));
    const p = proposeSurferBoundedComparison(r, limits);
    expect(p.status).toBe('NO_FIT');
    expect(p.expression).toBeNull();
  });
  for (const extra of ['oracle', 'locked', 'expected', 'authority'])
    it('rejects injected ' + extra + ' capability', () => {
      expect(() => decodeSurferBoundedRequest({ ...boundedRequest(), [extra]: {} })).toThrow();
    });
  it('rejects out-of-policy budgets and proposal receipt tampering', () => {
    const r = boundedRequest(),
      p = proposeSurferBoundedComparison(r, limits);
    for (const x of [
      { ...limits, maxExpressions: 20001 },
      { ...limits, maxClauses: 0 },
      { ...limits, authority: true },
    ])
      expect(() => decodeSurferBoundedLimits(x)).toThrow();
    for (const x of [
      { ...p, requestDigest: surferDigest('different') },
      { ...p, validated: true },
      { ...p, statistics: { ...p.statistics, expressionsChecked: 20001 } },
      { ...p, status: 'NO_FIT' },
    ])
      expect(() => decodeSurferBoundedProposal(x, r, limits)).toThrow();
  });
  it('runs the real isolated worker and replays one fixed candidate/locked receipt without rerunning', async () => {
    const f = boundedFixture(),
      read = vi.spyOn(f.corpus.evaluation, 'read'),
      call = vi.spyOn(f.proposer, 'propose');
    try {
      const r = await f.trial().run(f.actor, f.task);
      expect(r.status).toBe('LOCKED_EVALUATED');
      expect(r.assessment?.correct).toBe(32);
      expect(r.evaluation?.receipt.correct).toBe(16);
      expect(r.candidate?.proposer.provider).toBe('local-symbolic');
      const again = await f.trial().run(f.actor, f.task);
      expect(again.candidate).toEqual(r.candidate);
      expect(again.evaluation?.replayed).toBe(true);
      expect(read).toHaveBeenCalledTimes(1);
      expect(call).toHaveBeenCalledTimes(2);
      expect((await f.ledger.snapshot()).state.records).toHaveLength(1);
      expect((await f.ledger.snapshot()).accounted.calls).toBe(0);
    } finally {
      f.proposer.close();
    }
  });
  it('cancels before dispatch and leaves holdout untouched', async () => {
    const f = boundedFixture(),
      read = vi.spyOn(f.corpus.evaluation, 'read'),
      controller = new AbortController();
    controller.abort();
    try {
      expect((await f.trial().run(f.actor, f.task, controller.signal)).status).toBe(
        'EXECUTION_INCOMPLETE',
      );
      expect(read).not.toHaveBeenCalled();
      expect((await f.ledger.snapshot()).state.records[0]?.state).toBe('CANCELLED_BEFORE_DISPATCH');
    } finally {
      f.proposer.close();
    }
  });
  it('enforces worker timeout and does not restart a failed execution', async () => {
    const actual = new SurferWorkerThreads(
      new URL('../fixtures/surfer-bounded-worker.mjs', import.meta.url),
    );
    let calls = 0;
    const f = boundedFixture({
        run: async (_input, _cp, signal, profile) => {
          calls++;
          return actual.run({ mode: 'spin' }, null, signal, { ...profile, unitMaxMs: 60 });
        },
      }),
      read = vi.spyOn(f.corpus.evaluation, 'read');
    try {
      expect((await f.trial().run(f.actor, f.task)).status).toBe('EXECUTION_INCOMPLETE');
      await f.trial().run(f.actor, f.task);
      expect(calls).toBe(1);
      expect(read).not.toHaveBeenCalled();
    } finally {
      f.proposer.close();
    }
  });
  it('retains ambiguous worker failures as UNKNOWN without restarting', async () => {
    let calls = 0;
    const f = boundedFixture({
      run: async () => {
        calls++;
        throw Error('lost worker completion');
      },
    });
    try {
      await expect(f.trial().run(f.actor, f.task)).rejects.toThrow();
      expect((await f.trial().run(f.actor, f.task)).status).toBe('EXECUTION_INCOMPLETE');
      expect(calls).toBe(1);
      expect((await f.ledger.snapshot()).state.records[0]?.state).toBe('OUTCOME_UNKNOWN');
    } finally {
      f.proposer.close();
    }
  });
  it('does not trust a replacement proposer development fit declaration', async () => {
    const f = boundedFixture(),
      read = vi.spyOn(f.corpus.evaluation, 'read'),
      base = f.proposer;
    f.options.proposer = {
      propose: async (r, s) => {
        const v = await base.propose(r, s);
        v.proposal!.expression = { op: 'literal', value: true };
        v.execution.resultRef = surferDigest(v.proposal);
        return v;
      },
    };
    try {
      const r = await f.trial().run(f.actor, f.task);
      expect(r.status).toBe('DEVELOPMENT_REJECTED');
      expect(r.assessment?.correct).toBe(16);
      expect(read).not.toHaveBeenCalled();
    } finally {
      base.close();
    }
  });
  it('checks Source and training bindings before dispatch', async () => {
    const f = boundedFixture();
    f.options.development.cases[0] = { ...f.options.development.cases[0]!, observedOutcome: false };
    try {
      await expect(f.trial().run(f.actor, f.task)).rejects.toThrow('cohort');
      expect((await f.ledger.snapshot()).state.records).toHaveLength(0);
    } finally {
      f.proposer.close();
    }
  });
  it('rejects Source loss during work without evaluating holdout', async () => {
    const f = boundedFixture(),
      base = f.proposer,
      read = vi.spyOn(f.corpus.evaluation, 'read');
    f.options.proposer = {
      propose: async (r, s) => {
        const v = await base.propose(r, s);
        f.p.control.allowSource = false;
        return v;
      },
    };
    try {
      await expect(f.trial().run(f.actor, f.task)).rejects.toThrow('Source');
      expect(read).not.toHaveBeenCalled();
      expect((await f.ledger.snapshot()).accounted.calls).toBe(0);
    } finally {
      base.close();
    }
  });
  it('retains an uncertain evaluation claim and never silently reads holdout twice', async () => {
    const f = boundedFixture(),
      read = vi.spyOn(f.corpus.evaluation, 'read');
    vi.spyOn(f.experiments, 'complete').mockRejectedValue(Error('lost receipt'));
    try {
      await expect(f.trial().run(f.actor, f.task)).rejects.toThrow();
      await expect(f.trial().run(f.actor, f.task)).rejects.toThrow();
      expect(read).toHaveBeenCalledTimes(1);
    } finally {
      f.proposer.close();
    }
  });
});
