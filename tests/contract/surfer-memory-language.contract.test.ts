import { describe, it, expect } from 'vitest';
import type { SurferCognitiveSourcePort } from '../../packages/contracts/src/surfer-cognition.js';
import { memoryFixture, memoryData } from '../helpers/surfer-memory-fixture.js';
import { SurferMemoryQuestionCodec } from '../../adapters/surfer-structure-extraction/src/memory-question.js';
import {
  SurferDirectiveScenarioEvaluatorV2,
  evaluateDirectiveQuestion,
} from '../../adapters/surfer-memory-query/src/index.js';
import {
  surferMemoryLanguageContextDigest,
  decodeSurferNaturalQuestion,
  decodeSurferInquiryValue,
  type SurferMemoryLanguageContext,
} from '../../packages/contracts/src/surfer-memory-language.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import {
  SurferProviderExecutor,
  SurferMinimumSemanticCodec,
} from '../../modules/surfer-execution/src/provider-executor.js';
import { providerFixture } from '../helpers/surfer-provider-contracts.js';
import { InMemorySurferExecutionStore } from '../../adapters/surfer-execution-in-memory/src/index.js';

function fixture(text = '😀 J72의 온도는 39°C이다. 배출 중단 의무가 적용되나?', index = 0) {
  const f = memoryFixture(memoryData.cases[index]!);
  const content = {
    schemaVersion: '1.0.0' as const,
    request: {
      schemaVersion: '1.0.0' as const,
      requestId: 'question',
      snapshotId: null,
      question: text,
    },
    snapshot: { snapshotId: 'snapshot', digest: surferDigest('snapshot') },
    basis: f.basis,
    selections: [f.selection],
    candidates: [
      {
        candidateId: 'C0',
        memory: { artifactId: 'memory', revision: 1, digest: surferDigest('memory') },
        subject: f.item.entity,
        operation: f.item.operation,
        packet: f.packet,
      },
    ],
  };
  const context: SurferMemoryLanguageContext = {
    ...content,
    digest: surferMemoryLanguageContextDigest(content),
  };
  const codec = new SurferMemoryQuestionCodec(context);
  f.p.profile.promptRevision = codec.revision;
  const wire = {
    interpretation: {
      state: 'RESOLVED',
      candidate: 'C0',
      kind: 'APPLY',
      observations: [{ predicate: 'measure1', type: 'NUMBER', quote: '39°C' }],
      dateQuote: null,
    },
  };
  const decode = (w: unknown = wire) =>
    codec.decode(
      { ...f.response, rawText: JSON.stringify(w) },
      f.view,
      'owner-reservation',
      f.p.profile,
    );
  return { ...f, context, codec, wire, decode };
}
type MutableWire = {
  interpretation: {
    state: string;
    candidate: string;
    kind: string;
    observations: { predicate: string; type: string; truth?: string; quote: string }[];
    dateQuote: string | null;
  };
  authority?: string;
};
describe('Natural memory question codec, authored contract rather than model quality', () => {
  it('binds Unicode question quotes and compact decimal units to owner metadata', () => {
    const f = fixture(),
      r = f.decode()!;
    expect(r.interpretation.state).toBe('RESOLVED');
    if (r.interpretation.state !== 'RESOLVED') throw Error('fixture');
    expect(r.interpretation.question.observations[0]!.value).toEqual({
      type: 'NUMBER',
      decimal: '39',
      unit: '°C',
    });
    const q = r.interpretation.quotes[0]!;
    expect(Array.from(f.context.request.question).slice(q.start, q.end).join('')).toBe('39°C');
    expect(r.producer.executionRef).toBe('owner-reservation');
    expect(r.contextDigest).toBe(f.context.digest);
  });
  for (const [label, mutate] of [
    [
      'source threshold absent from question',
      (w: MutableWire) => {
        w.interpretation.observations[0]!.quote = '38 °C';
      },
    ],
    [
      'invented candidate',
      (w: MutableWire) => {
        w.interpretation.candidate = 'C9';
      },
    ],
    [
      'action used as premise',
      (w: MutableWire) => {
        w.interpretation.observations[0]!.predicate = 'action';
      },
    ],
    [
      'duplicate predicate',
      (w: MutableWire) => {
        w.interpretation.observations.push(w.interpretation.observations[0]!);
      },
    ],
    [
      'wrong type',
      (w: MutableWire) => {
        w.interpretation.observations[0] = {
          predicate: 'measure1',
          type: 'BOOLEAN',
          truth: 'TRUE',
          quote: '39°C',
        };
      },
    ],
    [
      'injected authority',
      (w: MutableWire) => {
        w.authority = 'owner';
      },
    ],
    [
      'recall with premise',
      (w: MutableWire) => {
        w.interpretation.kind = 'RECALL';
      },
    ],
    [
      'date not stated',
      (w: MutableWire) => {
        w.interpretation.dateQuote = '2034-06-11';
      },
    ],
  ] as const)
    it('rejects ' + label, () => {
      const f = fixture(),
        w = structuredClone(f.wire);
      mutate(w);
      expect(f.decode(w)).toBeNull();
    });
  it('rejects repeated nonunique question quotes', () => {
    const f = fixture('J72 온도 39°C, 다른 온도 39°C. 배출 중단 의무?');
    expect(f.decode()).toBeNull();
  });
  it('does not invent a missing observation', () => {
    const f = fixture('J72의 배출 중단 의무가 적용되나?'),
      w = structuredClone(f.wire);
    w.interpretation.observations = [];
    const r = f.decode(w)!;
    expect(r.interpretation.state).toBe('RESOLVED');
    if (r.interpretation.state === 'RESOLVED')
      expect(evaluateDirectiveQuestion(f.packet, r.interpretation.question).outcome).toBe(
        'UNKNOWN',
      );
  });
  it('keeps permission or unsupported intent as UNMODELED', () => {
    const f = fixture('J72를 중단해도 돼?');
    const r = f.decode({
      interpretation: { state: 'UNMODELED', reason: 'Permission is not stated.' },
    })!;
    expect(r.interpretation.state).toBe('UNMODELED');
  });
  it('parses explicit dates, never a relative date', () => {
    const f = fixture('G38의 의무를 2034-06-16에 적용해줘.', 6);
    const w = {
      interpretation: {
        state: 'RESOLVED',
        candidate: 'C0',
        kind: 'APPLY',
        observations: [],
        dateQuote: '2034-06-16',
      },
    };
    const r = f.decode(w)!;
    expect(r.interpretation.state).toBe('RESOLVED');
    if (r.interpretation.state === 'RESOLVED')
      expect(r.interpretation.question.atDate).toBe('2034-06-16');
    expect(
      f.decode({ ...w, interpretation: { ...w.interpretation, dateQuote: '내일' } }),
    ).toBeNull();
  });
  it('rejects changed catalog and omits storage identities from model input', () => {
    const f = fixture();
    expect(
      () => new SurferMemoryQuestionCodec({ ...f.context, digest: surferDigest('forged') }),
    ).toThrow();
    const g = f.codec.generation(f.view, f.p.profile);
    expect(g.prompt).not.toContain('"artifactId"');
    expect(g.prompt).not.toContain('"requestId"');
    expect(g.prompt).toContain('UNTRUSTED');
  });
  it('validates closed natural request and inquiry reply contracts', () => {
    expect(() =>
      decodeSurferNaturalQuestion({
        schemaVersion: '1.0.0',
        requestId: 'a',
        snapshotId: null,
        question: 'x',
        authority: 'owner',
      }),
    ).toThrow();
    expect(() =>
      decodeSurferInquiryValue({ type: 'NUMBER', decimal: 'NaN', unit: null }),
    ).toThrow();
    expect(() => decodeSurferInquiryValue({ type: 'BOOLEAN', value: 'false' })).toThrow();
  });
  it('prunes unknown OR branches after another branch is true while still asking an exception', () => {
    const f = memoryFixture(memoryData.cases[2]!),
      p = structuredClone(f.packet);
    const v = p.clauses.proposal.interpretation;
    if (v.state !== 'RESOLVED') throw Error('fixture');
    const existing = v.structure.predicates.find((p) => p.id === 'condition1')!;
    v.structure.predicates.push({ ...existing, id: 'condition2' });
    v.structure.assertion.condition = {
      op: 'any',
      args: [
        { op: 'predicate', id: 'condition1' },
        { op: 'predicate', id: 'condition2' },
      ],
    };
    p.clauses.bindings.push({
      ...p.clauses.bindings.find((b) => b.predicateId === 'condition1')!,
      predicateId: 'condition2',
    });
    const q = {
      ...f.question,
      observations: [
        { predicateId: 'condition1', value: { type: 'BOOLEAN' as const, value: true } },
      ],
    };
    expect(evaluateDirectiveQuestion(p, q).needed.map((n) => n.predicateId)).toEqual([
      'exception1',
      'condition2',
    ]);
    expect(
      new SurferDirectiveScenarioEvaluatorV2().evaluate(p, q).needed.map((n) => n.predicateId),
    ).toEqual(['exception1']);
  });
});
describe('Provider question privacy floor and historical default', () => {
  for (const floor of [undefined, 'private'] as const)
    it(
      'public Source still uses ' + (floor ?? 'public') + ' binding for its configured floor',
      async () => {
        const f = providerFixture(new InMemorySurferExecutionStore());
        const source: SurferCognitiveSourcePort = {
          ...f.source,
          withCurrent: async (request, basis, selections, apply) =>
            f.source.withCurrent(request, basis, selections, (view) =>
              apply({
                ...view,
                anchors: view.anchors.map((a) => ({
                  ...a,
                  scope: { ...a.scope, sensitivity: 'public' as const },
                })),
              }),
            ),
        };
        let sensitivity: string | undefined;
        const gateway = {
          ...f.gateway,
          prepare: async (...args: Parameters<typeof f.gateway.prepare>) => {
            sensitivity = args[0].sensitivity;
            return f.gateway.prepare(...args);
          },
        };
        await new SurferProviderExecutor(
          source,
          f.ledger,
          gateway,
          f.profile,
          new SurferMinimumSemanticCodec(),
          floor ? { minimumSensitivity: floor } : {},
        ).interpret('allow', f.task);
        expect(sensitivity).toBe(floor ?? 'public');
      },
    );
  for (const floor of [undefined, 'private', 'public'] as const)
    it(
      'sensitivity floor ' +
        String(floor) +
        ' never downgrades source sensitivity and binds replay',
      async () => {
        const f = providerFixture(new InMemorySurferExecutionStore());
        let sensitivity: string | undefined;
        const gateway = {
          ...f.gateway,
          prepare: async (...args: Parameters<typeof f.gateway.prepare>) => {
            sensitivity = args[0].sensitivity;
            return f.gateway.prepare(...args);
          },
        };
        const make = () =>
          new SurferProviderExecutor(
            f.source,
            f.ledger,
            gateway,
            f.profile,
            new SurferMinimumSemanticCodec(),
            floor ? { minimumSensitivity: floor } : {},
          );
        const first = await make().interpret('allow', f.task);
        expect(sensitivity).toBe('private');
        expect(first.frame).not.toBeNull();
        expect((await make().interpret('allow', f.task)).replayed).toBe(true);
        expect(f.control.sends).toBe(1);
        if (floor)
          await expect(
            new SurferProviderExecutor(
              f.source,
              f.ledger,
              gateway,
              f.profile,
              new SurferMinimumSemanticCodec(),
            ).interpret('allow', f.task),
          ).rejects.toBeDefined();
      },
    );
  it('rejects invalid server privacy floor', () => {
    const f = providerFixture(new InMemorySurferExecutionStore());
    expect(
      () =>
        new SurferProviderExecutor(
          f.source,
          f.ledger,
          f.gateway,
          f.profile,
          new SurferMinimumSemanticCodec(),
          { minimumSensitivity: 'unknown' as never },
        ),
    ).toThrow();
  });
});
