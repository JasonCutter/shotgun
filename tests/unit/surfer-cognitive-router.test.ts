import { describe, it, expect } from 'vitest';
import { SurferCognitiveRouter } from '../../modules/surfer-execution/src/cognitive-router.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import {
  cognitiveFixture,
  cognitiveRoutingPolicy,
  cognitiveBudget,
  fixtureCognitiveValidation,
} from '../helpers/surfer-cognitive-fixture.js';
import type { SurferCognitiveValidationPort } from '../../packages/contracts/src/surfer-cognition.js';

describe('Surfer minimum-interpretation routing contract', () => {
  function setup(policy = cognitiveRoutingPolicy(), validation?: SurferCognitiveValidationPort) {
    const f = cognitiveFixture(),
      budget = cognitiveBudget(),
      router = new SurferCognitiveRouter(
        f.source,
        { read: async () => budget },
        policy,
        validation,
      );
    return { ...f, budget, router };
  }
  it('uses current source authority before budget or cancellation and returns no private payload', async () => {
    const f = setup(),
      signal = new AbortController();
    signal.abort();
    f.budget.status = 'UNAVAILABLE';
    const d = await f.router.plan('deny', f.request, signal.signal);
    expect(d.path).toBe('BLOCKED_ACCESS_OR_REVOKED');
    expect(d.sourceReceipt).toBeNull();
    expect(JSON.stringify(d)).not.toContain('3000');
  });
  it('cannot turn stale Source state into a deep interpretation path', async () => {
    const f = setup();
    expect((await f.router.plan('stale', f.request)).path).toBe(
      'SOURCE_OR_CURRENTNESS_UNAVAILABLE',
    );
  });
  it('keeps complete-looking model fields off a fast rule path without independent validation', async () => {
    const f = setup();
    const d = await f.router.plan('allow', f.request);
    expect(d.path).toBe('DEEP_INTERPRETATION');
    expect(d.validationLevel).toBe('NOT_EVALUATED');
    expect(d.learningScheduled).toBe(false);
    expect(d.executionAuthority).toBe('PLAN_ONLY_NO_DISPATCH_PERMISSION');
  });
  it('quotes only bound raw source without pretending a literal has interpreted sentence meaning', async () => {
    const f = setup();
    const d = await f.router.plan('allow', { ...f.request, intent: 'SOURCE_QUOTE', frame: null });
    expect(d.path).toBe('DIRECT_SOURCE');
    expect(d.conclusionMode).toBe('SOURCE_QUOTE_ONLY');
  });
  it('requires a first interpretation before asking the user to fill every semantic field', async () => {
    const f = setup();
    expect((await f.router.plan('allow', { ...f.request, frame: null })).path).toBe(
      'DEEP_INTERPRETATION',
    );
  });
  it('handles a missing premise through an internal-search-first inquiry plan', async () => {
    const f = setup();
    f.frame.fields[0] = { name: 'SUBJECT', state: 'MISSING', reason: 'unknown', anchorRefs: [] };
    const d = await f.router.plan('allow', f.request);
    expect(d.path).toBe('ACTIVE_INQUIRY');
    expect(d.minimum.missing).toEqual(['SUBJECT']);
    expect(d.inquiry).toBe('INTERNAL_SEARCH_THEN_COMPUTE_THEN_NECESSARY_USER_QUESTION');
  });
  it('sends genuine alternatives to deep interpretation even if a validator claims success', async () => {
    const f = setup(
        cognitiveRoutingPolicy({ mode: 'ISOLATED_CONTRACT' }),
        fixtureCognitiveValidation,
      ),
      ref = f.frame.anchorRefs[0]!;
    f.frame.fields[0] = {
      name: 'SUBJECT',
      state: 'AMBIGUOUS',
      candidates: [
        { value: 'a', anchorRefs: [ref] },
        { value: 'b', anchorRefs: [ref] },
      ],
    };
    const d = await f.router.plan('allow', f.request);
    expect(d.path).toBe('DEEP_INTERPRETATION');
    expect(d.minimum.ambiguous).toEqual(['SUBJECT']);
  });
  it('keeps an explicitly unsupported semantic dimension partial instead of completing it', async () => {
    const f = setup();
    f.frame.fields[0] = {
      name: 'SUBJECT',
      state: 'UNMODELED',
      reason: 'outside supported representation',
      anchorRefs: f.frame.anchorRefs,
    };
    expect((await f.router.plan('allow', f.request)).path).toBe('UNMODELED_OR_PARTIAL');
  });
  it('keeps unresolved normalization out of inference while retaining a raw quote path', async () => {
    const f = cognitiveFixture('길이는 1 m이다.', '1 m', 'kg'),
      router = new SurferCognitiveRouter(
        f.source,
        { read: async () => cognitiveBudget() },
        cognitiveRoutingPolicy(),
      );
    expect((await router.plan('allow', f.request)).path).toBe('UNMODELED_OR_PARTIAL');
    expect((await router.plan('allow', { ...f.request, intent: 'SOURCE_QUOTE' })).path).toBe(
      'DIRECT_SOURCE',
    );
  });
  it('permits fixture rule planning only in an explicit isolated-contract mode', async () => {
    const product = setup(cognitiveRoutingPolicy(), fixtureCognitiveValidation);
    expect((await product.router.plan('allow', product.request)).path).toBe('DEEP_INTERPRETATION');
    const isolated = setup(
      cognitiveRoutingPolicy({ mode: 'ISOLATED_CONTRACT' }),
      fixtureCognitiveValidation,
    );
    const d = await isolated.router.plan('allow', isolated.request);
    expect(d.path).toBe('VALIDATED_RULE_APPLY');
    expect(d.validationLevel).toBe('ISOLATED_FIXTURE');
    expect(d.mode).toBe('ISOLATED_CONTRACT');
  });
  it('rejects replayed validation for another frame/view and a missing applicability receipt', async () => {
    const bad: SurferCognitiveValidationPort = {
      inspect: (v, f, i) => ({
        ...fixtureCognitiveValidation.inspect(v, f, i),
        viewDigest: surferDigest('other'),
      }),
    };
    const f = setup(cognitiveRoutingPolicy({ mode: 'ISOLATED_CONTRACT' }), bad);
    expect((await f.router.plan('allow', f.request)).path).toBe('DEEP_INTERPRETATION');
    const noRef: SurferCognitiveValidationPort = {
      inspect: (v, f, i) => {
        const r = fixtureCognitiveValidation.inspect(v, f, i);
        r.rule.validationRef = null;
        return r;
      },
    };
    const g = setup(cognitiveRoutingPolicy({ mode: 'ISOLATED_CONTRACT' }), noRef);
    expect((await g.router.plan('allow', g.request)).path).toBe('DEEP_INTERPRETATION');
  });
  it('distinguishes rule conflict from out-of-scope execution without forcing learning', async () => {
    for (const status of ['CONFLICT', 'OUT_OF_SCOPE'] as const) {
      const validator: SurferCognitiveValidationPort = {
        inspect: (v, f, i) => {
          const r = fixtureCognitiveValidation.inspect(v, f, i);
          r.rule.status = status;
          return r;
        },
      };
      const f = setup(cognitiveRoutingPolicy({ mode: 'ISOLATED_CONTRACT' }), validator),
        d = await f.router.plan('allow', f.request);
      expect(d.path).toBe(status === 'CONFLICT' ? 'DEEP_INTERPRETATION' : 'UNMODELED_OR_PARTIAL');
      expect(d.learningScheduled).toBe(false);
    }
  });
  it('yields on exhausted/unknown budget while a zero-provider quote can remain local', async () => {
    const f = setup();
    f.budget.limits.calls = 0;
    expect((await f.router.plan('allow', f.request)).path).toBe('YIELDED_OR_CANCELLED');
    expect((await f.router.plan('allow', { ...f.request, intent: 'SOURCE_QUOTE' })).path).toBe(
      'DIRECT_SOURCE',
    );
    f.budget.status = 'UNAVAILABLE';
    expect((await f.router.plan('allow', { ...f.request, intent: 'SOURCE_QUOTE' })).path).toBe(
      'YIELDED_OR_CANCELLED',
    );
  });
  it('preserves cancellation and checks a shared active/unknown concurrency ceiling', async () => {
    const f = setup(),
      c = new AbortController();
    c.abort();
    expect((await f.router.plan('allow', f.request, c.signal)).reasons).toEqual(['CANCELLED']);
    f.budget.active = f.budget.maxConcurrent;
    expect((await f.router.plan('allow', f.request)).path).toBe('YIELDED_OR_CANCELLED');
  });
  it('samples reproducibly with a sealed generation without exposing its seed', async () => {
    const p = cognitiveRoutingPolicy();
    p.audit.rateBasisPoints = 5000;
    const f = setup(p);
    const req = { ...f.request, intent: 'SOURCE_QUOTE' as const };
    const a = await f.router.plan('allow', req),
      b = await f.router.plan('allow', req);
    expect(a).toEqual(b);
    expect(JSON.stringify(a)).not.toContain(p.audit.seed);
    expect(a.audit.seedDigest).toBe(surferDigest(p.audit.seed));
  });
  it('marks selected and mandatory audits pending an independent check, never completed by deep agreement', async () => {
    const p = cognitiveRoutingPolicy();
    p.audit.rateBasisPoints = 10000;
    const f = setup(p);
    expect(
      (await f.router.plan('allow', { ...f.request, intent: 'SOURCE_QUOTE' })).audit.status,
    ).toBe('PENDING_INDEPENDENT_CHECK');
    const high: SurferCognitiveValidationPort = {
      inspect: (v, f, i) => {
        const r = fixtureCognitiveValidation.inspect(v, f, i);
        r.rule.impact = 'HIGH';
        return r;
      },
    };
    const g = setup(cognitiveRoutingPolicy({ mode: 'ISOLATED_CONTRACT' }), high);
    const d = await g.router.plan('allow', g.request);
    expect(d.audit).toMatchObject({
      mandatory: true,
      selected: true,
      status: 'PENDING_INDEPENDENT_CHECK',
    });
  });
  it('rejects overlapping audit/heldout namespaces and client-injected rule/authority flags', async () => {
    const f = cognitiveFixture(),
      p = cognitiveRoutingPolicy();
    p.audit.namespace = p.audit.heldoutNamespace;
    expect(
      () => new SurferCognitiveRouter(f.source, { read: async () => cognitiveBudget() }, p),
    ).toThrow('namespace');
    const g = setup();
    await expect(g.router.plan('allow', { ...g.request, validatedRule: true })).rejects.toThrow();
  });
  it('fails closed on unavailable semantic validators without converting them into a fast result', async () => {
    const f = setup(cognitiveRoutingPolicy(), {
      inspect: () => {
        throw new Error('validator unavailable');
      },
    });
    expect((await f.router.plan('allow', f.request)).path).toBe('DEEP_INTERPRETATION');
  });
});
