import { describe, it, expect } from 'vitest';
import {
  groundSurferAskRulePremises,
  assertSurferAskGroundedRule,
} from '../../adapters/surfer-memory-query/src/ask-rule-grounding.js';
import { readSurferAskRulePremises } from '../../modules/surfer-learning/src/ask-rule-premises.js';
import {
  pinSurferAskMemory,
  decodeSurferAskMemoryContext,
  type SurferAskRule,
} from '../../packages/contracts/src/surfer-ask-memory.js';
import { unicodeSlice } from '../../packages/contracts/src/document-evidence.js';
import { StructuredAskAnswerProviderAdapter } from '../../adapters/ai-provider-ask/src/index.js';
import type { AskAnswerProviderRequest } from '../../modules/frontend-ask-execution/src/index.js';
const fields = [
  { name: 'temperature', type: 'NUMBER' as const, unit: 'Cel', values: [18, 19] },
  { name: 'approved', type: 'BOOLEAN' as const, unit: null, values: [true, false] },
  { name: 'grade', type: 'TEXT' as const, unit: null, values: ['A'] },
];
const hash = 'sha256:' + 'a'.repeat(64);
const sentence = '😀\ntemperature는 18 Cel이고 approved는 false이며 grade는 A입니다. 판정해줘.';
function request(question = sentence): AskAnswerProviderRequest {
  const parsed = groundSurferAskRulePremises(question, fields);
  const rule: SurferAskRule = {
    memory: { artifactId: 'private-rule', revision: 1, digest: hash },
    description: 'Scoped relation',
    domain: 'test',
    state: 'ACTIVE',
    qualification: {
      proofId: hash,
      receiptDigest: hash,
      reviewDigest: hash,
      generationDigest: hash,
      status: 'SCOPE_VALIDATED',
    },
    fields: fields.map(({ values: _, ...f }) => f),
    premises: Object.entries(parsed.features).map(([name, v]) => ({
      name,
      value: v.value as string | number | boolean,
      unit: v.unit ?? null,
    })),
    outcome: parsed.reasons.length ? 'UNKNOWN' : 'TRUE',
    reasons: parsed.reasons,
    grounding: parsed.grounding,
    citations: [
      {
        sourceId: 's',
        sourceVersionId: 'v',
        evidenceId: 'e',
        revisionId: 'r',
        quote: 'Observed examples',
      },
    ],
  };
  return {
    answerRunId: 'run',
    question,
    mode: 'AUTO_PROJECT_KNOWLEDGE',
    context: [
      {
        kind: 'EVIDENCE',
        sourceId: 's',
        sourceVersionId: 'v',
        evidenceId: 'e',
        exactQuote: 'Observed examples',
        sensitivity: 'public',
      },
    ],
    resolvedContextDigest: 'base',
    queryPlanRevision: 'ask-query-plan-vp5',
    dataPolicyVersion: 'test',
    effectiveProviderPolicy: { eligible: true, policyFingerprint: 'test' },
    signal: new AbortController().signal,
    onPartial: async () => {},
    surferMemory: pinSurferAskMemory('base', {
      storage: 'ROWS',
      snapshot: { snapshotId: 'private-snapshot', digest: hash },
      sources: [{ sourceId: 's', sourceVersionId: 'v', revisionId: 'r', indexingResultId: 'i' }],
      items: [],
      rules: [rule],
    }),
  };
}
describe('Declared-field clause premises with exact question provenance', () => {
  it.each([
    sentence,
    'temperature is 18 Cel, approved is false, grade is A. Apply this rule?',
    '판정해줘\ntemperature=18 Cel\napproved=false\ngrade="A"',
  ])('grounds supported clauses and literal false: %s', (question) => {
    const p = groundSurferAskRulePremises(question, fields);
    expect(p.reasons).toEqual([]);
    expect(p.features).toEqual({
      temperature: { value: 18, unit: 'Cel' },
      approved: { value: false },
      grade: { value: 'A' },
    });
    expect(p.grounding.bindings).toHaveLength(3);
    for (const b of p.grounding.bindings) {
      expect(unicodeSlice(question, b.start, b.end)).toBe(b.quote);
      expect(unicodeSlice(question, b.literal.start, b.literal.end)).toBe(b.literal.quote);
    }
  });
  it.each([
    'temperature는 18 Cel이 아니다.',
    'temperature is 18 Cel, but not now.',
    '"temperature is 18 Cel"',
    '`temperature is 18 Cel`',
    '```\ntemperature is 18 Cel\n```',
    'temperature는 18 Cel 이상이다.',
    'temperature는 18 Cel 또는 19 Cel이다.',
    'temperature는 18 Cel이었다.',
    '그는 temperature는 18 Cel이라고 말했다.',
    'temperature는 18 Cel, temperature는 19 Cel',
    '온도는 18 Cel',
    'temperature는 18 °C',
    'temperature는 20 Cel',
    'temperature is 1,000 Cel',
  ])('does not certify unsupported or ambiguous temperature clauses: %s', (question) => {
    const p = groundSurferAskRulePremises(question, fields);
    expect(p.features.temperature).toBeUndefined();
    expect(p.reasons.length).toBeGreaterThan(0);
    expect(p.grounding.bindings.some((b) => b.name === 'temperature')).toBe(false);
  });
  it('rejects a rounded integer rather than binding an unsafe JS numeric conversion', () => {
    const p = groundSurferAskRulePremises('temperature is 9007199254740993 Cel', [
      { ...fields[0]!, values: [9007199254740992] },
    ]);
    expect(p.features).toEqual({});
  });
  it('keeps the immutable old explicit-only reader and v2 schema unchanged', () => {
    expect(readSurferAskRulePremises(sentence, fields).features).toEqual({});
    const r = request(),
      old = structuredClone(r.surferMemory!.packet!);
    delete old.rules![0]!.grounding;
    const pinned = pinSurferAskMemory('base', old);
    expect(pinned.revision).toBe('surfer.ask-memory.v2');
    expect(decodeSurferAskMemoryContext(pinned)).toEqual(pinned);
  });
  it('pins v3 caller spans separately from Source E citations in one provider call', async () => {
    let prompt = '',
      calls = 0;
    const adapter = new StructuredAskAnswerProviderAdapter({
      identity: { provider: 'fake', model: 'fake', adapterVersion: '1', dataPolicyVersion: 'test' },
      generateStructured: async (r) => {
        calls++;
        prompt = r.prompt;
        return {
          rawText: JSON.stringify({
            answer: '한정 시나리오의 계산입니다.',
            citations: [{ citationRef: 'E1' }],
          }),
        };
      },
    });
    const r = request();
    expect(r.surferMemory!.revision).toBe('surfer.ask-memory.v3');
    expect((await adapter.execute(r)).citations).toEqual([{ evidenceId: 'e' }]);
    const rule = JSON.parse(prompt).interpretationMemory.learnedRules[0];
    expect(rule.scenario.origin).toBe('CALLER_SUPPLIED_BOUNDED_FIELD_CLAUSES');
    expect(rule.scenario.grounding.bindings[1].literal.quote).toBe('false');
    expect(rule.sourceClauses[0].citationRef).toBe('E1');
    expect(prompt).not.toContain('private-rule');
    expect(calls).toBe(1);
  });
  it.each(['question', 'value', 'offset'])(
    'rejects altered grounded %s even after a new public digest',
    async (kind) => {
      let calls = 0;
      const adapter = new StructuredAskAnswerProviderAdapter({
        identity: {
          provider: 'fake',
          model: 'fake',
          adapterVersion: '1',
          dataPolicyVersion: 'test',
        },
        generateStructured: async () => {
          calls++;
          return { rawText: '{}' };
        },
      });
      let r = request();
      if (kind === 'question') r = { ...r, question: r.question + ' Different question.' };
      else if (kind === 'value') {
        r.surferMemory!.packet!.rules![0]!.premises.find((p) => p.name === 'approved')!.value =
          true;
        r = { ...r, surferMemory: pinSurferAskMemory('base', r.surferMemory!.packet!) };
      } else {
        const rule = r.surferMemory!.packet!.rules![0]!;
        rule.grounding!.bindings[0]!.start++;
        expect(() => pinSurferAskMemory('base', r.surferMemory!.packet!)).toThrow();
        expect(() => assertSurferAskGroundedRule(r.question, rule)).toThrow();
        return;
      }
      await expect(adapter.execute(r)).rejects.toThrow();
      expect(calls).toBe(0);
    },
  );
});

it('lets the certified integer consumer handle a newly grounded value without relaxing unit checks', () => {
  const [numeric] = fields;
  expect(groundSurferAskRulePremises('temperature is 20 Cel.', [numeric!]).features).toEqual({});
  for (const question of ['temperature is 20 Cel.', 'temperature = 20 Cel']) {
    const parsed = groundSurferAskRulePremises(question, [numeric!], true);
    expect(parsed.features).toEqual({ temperature: { value: 20, unit: 'Cel' } });
    expect(parsed.grounding.bindings).toHaveLength(1);
  }
  for (const question of [
    'temperature is 20.5 Cel.',
    'temperature is 20 K.',
    'temperature is not 20 Cel.',
  ])
    expect(groundSurferAskRulePremises(question, [numeric!], true).features).toEqual({});
});
