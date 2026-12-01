import { describe, it, expect } from 'vitest';
import { memoryFixture, memoryData } from '../helpers/surfer-memory-fixture.js';
import { SurferMemoryQuestionCodecV2 } from '../../adapters/surfer-structure-extraction/src/memory-question-v2.js';
import { SchemaRegistry } from '../../packages/contracts/src/schema-registry.js';
import { surferMemoryLanguageContextDigest } from '../../packages/contracts/src/surfer-memory-language.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
function fixture() {
  const a = memoryFixture(),
    b = memoryFixture(memoryData.cases[1]!);
  const content = {
    schemaVersion: '1.0.0' as const,
    request: {
      schemaVersion: '1.0.0' as const,
      requestId: 'v2-contract',
      snapshotId: 'snapshot',
      question: 'Q46은 승인이 거짓인 상태다. 흡입 중단 금지가 적용되나?',
    },
    snapshot: { snapshotId: 'snapshot', digest: surferDigest('snapshot') },
    basis: a.basis,
    selections: [a.selection],
    candidates: [a, b].map((f, i) => ({
      candidateId: 'C' + i,
      memory: { artifactId: 'memory-' + i, revision: 1, digest: surferDigest(i) },
      subject: f.item.entity,
      operation: f.item.operation,
      packet: f.packet,
    })),
  };
  const context = { ...content, digest: surferMemoryLanguageContextDigest(content) },
    codec = new SurferMemoryQuestionCodecV2(context),
    profile = { ...a.p.profile, promptRevision: codec.revision };
  const wire = {
    interpretation: {
      state: 'RESOLVED',
      candidate: 'C1',
      kind: 'APPLY',
      observations: [
        { predicate: 'condition1', type: 'BOOLEAN', truth: 'FALSE', quote: '승인이 거짓인 상태다' },
      ],
      dateQuote: null,
    },
  };
  const registry = new SchemaRegistry();
  registry.register({
    name: 'question-generation',
    version: '1.0.0',
    kind: 'query',
    inputSchema: codec.generation(a.view, profile).responseSchema,
  });
  const validate = (w: unknown) => registry.validateInput('question-generation', '1.0.0', w);
  const decode = (w: unknown) =>
    codec.decode({ ...a.response, rawText: JSON.stringify(w) }, a.view, 'OWNER_V2', profile);
  return { a, b, context, codec, profile, wire, validate, decode };
}
describe('Post-diagnostic opt-in question role catalog v2, not fresh model performance', () => {
  it('constrains the selected candidate and its predicate IDs together at generation', () => {
    const f = fixture();
    expect(() => f.validate(f.wire)).not.toThrow();
    const bad = structuredClone(f.wire);
    bad.interpretation.candidate = 'C0';
    expect(() => f.validate(bad)).toThrow();
  });
  it('forbids natural language predicate IDs rather than repairing them after a response', () => {
    const f = fixture(),
      bad = structuredClone(f.wire);
    bad.interpretation.observations[0]!.predicate = '승인 상태가 거짓임';
    expect(() => f.validate(bad)).toThrow();
    expect(f.decode(bad)).toBeNull();
  });
  it('preserves underlying FALSE and the real v2 producer revision', () => {
    const f = fixture(),
      r = f.decode(f.wire)!;
    expect(r.producer.promptRevision).toBe(f.codec.revision);
    expect(r.producer.executionRef).toBe('OWNER_V2');
    if (r.interpretation.state !== 'RESOLVED') throw Error('fixture');
    expect(r.interpretation.question.observations[0]!.value).toEqual({
      type: 'BOOLEAN',
      value: false,
    });
  });
  it('keeps unsupported and recall routes in the closed schema', () => {
    const f = fixture();
    expect(() =>
      f.validate({ interpretation: { state: 'UNMODELED', reason: 'Permission not stated.' } }),
    ).not.toThrow();
    expect(() =>
      f.validate({
        interpretation: {
          state: 'RESOLVED',
          candidate: 'C0',
          kind: 'RECALL',
          observations: [],
          dateQuote: null,
        },
      }),
    ).not.toThrow();
  });
  it('does not submit case answers, storage identifiers or production authority to the model', () => {
    const f = fixture(),
      g = f.codec.generation(f.a.view, f.profile);
    expect(g.prompt).not.toContain('artifactId');
    expect(g.prompt).not.toContain('expected');
    expect(g.systemInstruction).toContain('truth="FALSE"');
    expect(g.systemInstruction).toContain(f.codec.revision);
  });
  it('rejects a profile revision mismatch without owner provenance rewriting', () => {
    const f = fixture();
    expect(
      f.codec.decode(f.a.response, f.a.view, 'OWNER_V2', { ...f.profile, promptRevision: 'wrong' }),
    ).toBeNull();
  });
});
