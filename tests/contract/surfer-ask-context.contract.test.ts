import { describe, it, expect } from 'vitest';
import { StructuredAskAnswerProviderAdapter } from '../../adapters/ai-provider-ask/src/index.js';
import {
  pinSurferAskMemory,
  decodeSurferAskMemoryContext,
} from '../../packages/contracts/src/surfer-ask-memory.js';
import type { AskAnswerProviderRequest } from '../../modules/frontend-ask-execution/src/index.js';
import type {
  AIProviderAdapterPort,
  StructuredGenerationRequest,
} from '../../modules/ai-provider/src/index.js';
function request(): AskAnswerProviderRequest {
  const memory = pinSurferAskMemory('base-digest', {
    storage: 'LEGACY',
    snapshot: { snapshotId: 'snapshot', digest: 'sha256:' + 'a'.repeat(64) },
    sources: [{ sourceId: 's', sourceVersionId: 'v', revisionId: 'r', indexingResultId: 'i' }],
    items: [
      {
        memory: {
          artifactId: 'memory-private-id',
          revision: 1,
          digest: 'sha256:' + 'b'.repeat(64),
        },
        subject: 'Pump',
        operation: 'stop',
        declaredMode: 'REQUIRED',
        citations: [
          {
            evidenceId: 'e',
            sourceId: 's',
            sourceVersionId: 'v',
            revisionId: 'r',
            quote: 'Pump must stop above 7 bar.',
          },
        ],
      },
    ],
  });
  return {
    answerRunId: 'run',
    question: 'What should the pump do?',
    mode: 'AUTO_PROJECT_KNOWLEDGE',
    context: [
      {
        kind: 'EVIDENCE',
        evidenceId: 'e',
        sourceId: 's',
        sourceVersionId: 'v',
        exactQuote: 'Pump must stop above 7 bar.',
        sensitivity: 'public',
      },
    ],
    resolvedContextDigest: 'base-digest',
    queryPlanRevision: 'ask-query-plan-vp5',
    dataPolicyVersion: 'test',
    effectiveProviderPolicy: { eligible: true, policyFingerprint: 'test' },
    signal: new AbortController().signal,
    onPartial: async () => {},
    surferMemory: memory,
  };
}
function provider(generate: AIProviderAdapterPort['generateStructured']) {
  return new StructuredAskAnswerProviderAdapter({
    identity: { provider: 'fake', model: 'fake', adapterVersion: '1', dataPolicyVersion: 'test' },
    generateStructured: generate,
  });
}
describe('Evidence-subset remembered interpretation in a single Ask provider request', () => {
  it('hashes base and memory separately and rejects tamper or additional fields', () => {
    const r = request().surferMemory!;
    expect(decodeSurferAskMemoryContext(r)).toEqual(r);
    expect(() => decodeSurferAskMemoryContext({ ...r, extra: true })).toThrow();
    expect(() => decodeSurferAskMemoryContext({ ...r, baseContextDigest: 'other' })).toThrow();
  });
  it('passes a bounded unverified interpretation linked to E refs without internal memory or snapshot IDs', async () => {
    let generation!: StructuredGenerationRequest,
      calls = 0;
    const adapter = provider(async (r) => {
      generation = r;
      calls++;
      return {
        rawText: JSON.stringify({
          answer: 'The source says to stop.',
          citations: [{ citationRef: 'E1' }],
        }),
      };
    });
    expect((await adapter.execute(request())).citations).toEqual([{ evidenceId: 'e' }]);
    const p = JSON.parse(generation.prompt);
    expect(p.interpretationMemory.items[0].sourceClauses[0].citationRef).toBe('E1');
    expect(generation.systemInstruction).toContain('not a learned law');
    expect(generation.prompt).not.toContain('memory-private-id');
    expect(generation.prompt).not.toContain('snapshotId');
    expect(calls).toBe(1);
  });
  it('rejects a different base context or Evidence lineage before calling a model', async () => {
    let calls = 0;
    const adapter = provider(async () => {
      calls++;
      return { rawText: '{}' };
    });
    for (const r of [
      { ...request(), resolvedContextDigest: 'other' },
      { ...request(), context: [] },
      { ...request(), context: [{ ...request().context[0]!, sourceVersionId: 'other' }] },
    ])
      await expect(adapter.execute(r as AskAnswerProviderRequest)).rejects.toMatchObject({
        code: 'POLICY_DENIED',
      });
    expect(calls).toBe(0);
  });
  it('does not repair/resend malformed enhanced output or invent a memory citation', async () => {
    let calls = 0;
    const malformed = provider(async () => {
      calls++;
      return { rawText: '{bad' };
    });
    await expect(malformed.execute(request())).rejects.toThrow();
    expect(calls).toBe(1);
    const forged = provider(async () => ({
      rawText: JSON.stringify({ answer: 'x', citations: [{ citationRef: 'M1' }] }),
    }));
    await expect(forged.execute(request())).rejects.toThrow();
  });
  it('keeps empty historical memory pins out of the prompt and preserves base-only behavior', async () => {
    let generation!: StructuredGenerationRequest;
    const adapter = provider(async (r) => {
      generation = r;
      return { rawText: JSON.stringify({ answer: 'x', citations: [] }) };
    });
    await adapter.execute({ ...request(), surferMemory: pinSurferAskMemory('base-digest', null) });
    expect(JSON.parse(generation.prompt).interpretationMemory).toBeUndefined();
  });
  it('preserves privacy denial even with a valid pinned memory packet', async () => {
    let calls = 0;
    const adapter = provider(async () => {
      calls++;
      return { rawText: '{}' };
    });
    await expect(
      adapter.execute({
        ...request(),
        effectiveProviderPolicy: { eligible: false, policyFingerprint: 'denied' },
      }),
    ).rejects.toMatchObject({ code: 'POLICY_DENIED' });
    expect(calls).toBe(0);
  });
});
