import { describe, it, expect } from 'vitest';
import { readSurferAskRulePremises } from '../../modules/surfer-learning/src/ask-rule-premises.js';
import {
  pinSurferAskMemory,
  decodeSurferAskMemoryContext,
  type SurferAskRule,
} from '../../packages/contracts/src/surfer-ask-memory.js';
import { StructuredAskAnswerProviderAdapter } from '../../adapters/ai-provider-ask/src/index.js';
import type { AskAnswerProviderRequest } from '../../modules/frontend-ask-execution/src/index.js';
const fields = [
  { name: 'temperature', type: 'NUMBER' as const, unit: 'Cel', values: [18, 19] },
  { name: 'approved', type: 'BOOLEAN' as const, unit: null, values: [true, false] },
  { name: 'grade', type: 'TEXT' as const, unit: null, values: ['A'] },
];
const hash = 'sha256:' + 'a'.repeat(64);
function rule(): SurferAskRule {
  return {
    memory: { artifactId: 'private-rule', revision: 2, digest: hash },
    description: 'Scoped learned relation',
    domain: 'test',
    state: 'ACTIVE',
    qualification: {
      proofId: hash,
      receiptDigest: hash,
      reviewDigest: hash,
      generationDigest: hash,
      status: 'SCOPE_VALIDATED',
    },
    outcome: 'TRUE',
    reasons: [],
    fields: fields.map(({ values: _, ...f }) => f),
    premises: [
      { name: 'temperature', value: 18, unit: 'Cel' },
      { name: 'approved', value: false, unit: null },
      { name: 'grade', value: 'A', unit: null },
    ],
    citations: [
      {
        sourceId: 's',
        sourceVersionId: 'v',
        evidenceId: 'e',
        revisionId: 'r',
        quote: 'observed examples',
      },
    ],
  };
}
function memory(r = rule()) {
  return pinSurferAskMemory('base', {
    storage: 'ROWS',
    snapshot: { snapshotId: 'private-snapshot', digest: hash },
    sources: [{ sourceId: 's', sourceVersionId: 'v', revisionId: 'r', indexingResultId: 'i' }],
    items: [],
    rules: [r],
  });
}
function request(): AskAnswerProviderRequest {
  return {
    answerRunId: 'run',
    question: 'Evaluate this scenario.',
    mode: 'AUTO_PROJECT_KNOWLEDGE',
    context: [
      {
        kind: 'EVIDENCE',
        sourceId: 's',
        sourceVersionId: 'v',
        evidenceId: 'e',
        exactQuote: 'observed examples',
        sensitivity: 'public',
      },
    ],
    resolvedContextDigest: 'base',
    queryPlanRevision: 'ask-query-plan-vp5',
    dataPolicyVersion: 'test',
    effectiveProviderPolicy: { eligible: true, policyFingerprint: 'test' },
    signal: new AbortController().signal,
    onPartial: async () => {},
    surferMemory: memory(),
  };
}
describe('Ordinary Ask scoped rule context and literal premises', () => {
  it('reads explicit standalone typed scenario values and preserves Boolean false', () => {
    expect(
      readSurferAskRulePremises('판정해줘\ntemperature=18 Cel\napproved=false\ngrade="A"', fields),
    ).toEqual({
      features: {
        temperature: { value: 18, unit: 'Cel' },
        approved: { value: false },
        grade: { value: 'A' },
      },
      reasons: [],
    });
  });
  it.each([
    'temperature=18 °C',
    'temperature=20 Cel',
    'temperature="18" Cel',
    'temperature=1e999 Cel',
    'temperature=18 Cel\ntemperature=19 Cel',
  ])('keeps mismatched,unseen,nonfinite or ambiguous values UNKNOWN: %s', (s) => {
    const r = readSurferAskRulePremises(s + '\napproved=false\ngrade="A"', fields);
    expect(r.reasons).toHaveLength(1);
    expect(r.features.temperature).toBeUndefined();
  });
  it.each([
    '온도가18이면?',
    '> temperature=18 Cel',
    '```\ntemperature=18 Cel\n```',
    '그는 temperature=18 Cel 이라고 말했다',
  ])('does not infer a premise from prose or quotation: %s', (s) => {
    expect(readSurferAskRulePremises(s, fields).reasons).toContain('MISSING_PREMISE:temperature');
  });
  it('preserves v1 absence and pins rule generation/review in a separate v2 digest', () => {
    expect(pinSurferAskMemory('base', null).revision).toBe('surfer.ask-memory.v1');
    const p = memory();
    expect(p.revision).toBe('surfer.ask-memory.v2');
    expect(decodeSurferAskMemoryContext(p)).toEqual(p);
    const changed = structuredClone(p);
    changed.packet!.rules![0]!.qualification.reviewDigest = 'sha256:' + 'b'.repeat(64);
    expect(() => decodeSurferAskMemoryContext(changed)).toThrow();
    expect(() => memory({ ...rule(), state: 'QUARANTINED' })).toThrow();
    expect(() => memory({ ...rule(), premises: [] })).toThrow();
    expect(() =>
      memory({ ...rule(), premises: [{ name: 'foreign', value: 1, unit: null }] }),
    ).toThrow();
  });
  it('projects scoped outcome and E references without proof,expression or internal memory IDs', async () => {
    let prompt = '',
      system = '';
    const adapter = new StructuredAskAnswerProviderAdapter({
      identity: { provider: 'fake', model: 'fake', adapterVersion: '1', dataPolicyVersion: 'test' },
      generateStructured: async (r) => {
        prompt = r.prompt;
        system = r.systemInstruction ?? '';
        return {
          rawText: JSON.stringify({
            answer: 'Under the explicit scenario.',
            citations: [{ citationRef: 'E1' }],
          }),
        };
      },
    });
    expect((await adapter.execute(request())).citations).toEqual([{ evidenceId: 'e' }]);
    const p = JSON.parse(prompt).interpretationMemory.learnedRules[0];
    expect(p.outcome).toBe('TRUE');
    expect(p.sourceClauses[0].citationRef).toBe('E1');
    expect(system).toContain('never infer, repair or override');
    expect(prompt).not.toContain('private-rule');
    expect(prompt).not.toContain('proofId');
    expect(prompt).not.toContain('expression');
  });
  it('rejects unauthorized rule citations and does not repair malformed rule enhanced output', async () => {
    let calls = 0;
    const adapter = new StructuredAskAnswerProviderAdapter({
      identity: { provider: 'fake', model: 'fake', adapterVersion: '1', dataPolicyVersion: 'test' },
      generateStructured: async () => {
        calls++;
        return { rawText: '{bad' };
      },
    });
    await expect(adapter.execute({ ...request(), context: [] })).rejects.toMatchObject({
      code: 'POLICY_DENIED',
    });
    expect(calls).toBe(0);
    await expect(adapter.execute(request())).rejects.toThrow();
    expect(calls).toBe(1);
  });
});
