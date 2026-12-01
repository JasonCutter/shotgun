import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { cognitiveFixture } from '../helpers/surfer-cognitive-fixture.js';
import { providerFixture } from '../helpers/surfer-provider-contracts.js';
import { InMemorySurferExecutionStore } from '../../adapters/surfer-execution-in-memory/src/index.js';
import { SurferDirectiveExtractionCodecV3 } from '../../adapters/surfer-structure-extraction/src/directive-v3.js';
import { SchemaRegistry } from '../../packages/contracts/src/schema-registry.js';
const base = 'docs/implementation/surfer-2026-10-27/execution/';
const data = JSON.parse(readFileSync(base + 'directive-v2-fresh-evaluation-v1.json', 'utf8'));
type SchemaNode = {
  properties: Record<
    | 'interpretation'
    | 'action'
    | 'subject'
    | 'conditions'
    | 'terms'
    | 'mention'
    | 'subjectScope'
    | 'quantifier'
    | 'domain'
    | 'time'
    | 'from'
    | 'to',
    SchemaNode
  >;
  anyOf: [SchemaNode, SchemaNode];
  enum: string[];
  items: SchemaNode;
};
function fixture(text = data.cases[0].text) {
  const f = cognitiveFixture(text, text, null),
    p = providerFixture(new InMemorySurferExecutionStore()),
    codec = new SurferDirectiveExtractionCodecV3();
  p.profile.promptRevision = codec.revision;
  const g = codec.generation(f.view, p.profile),
    schema = g.responseSchema as unknown as SchemaNode;
  const registry = new SchemaRegistry();
  registry.register({
    name: 'surfer.role-catalog-test',
    version: '1.0.0',
    kind: 'command',
    inputSchema: schema,
  });
  return {
    ...f,
    p,
    codec,
    g,
    schema,
    resolved: schema.properties.interpretation.anyOf[1].properties,
    validate: (wire: unknown) => registry.validateInput('surfer.role-catalog-test', '1.0.0', wire),
  };
}
const savedState = JSON.parse(
  readFileSync(base + 'r2-05-directive-v2-evidence/improved/journal-final.json', 'utf8'),
);
const savedBudget = JSON.parse(
  readFileSync(base + 'r2-05-directive-v2-evidence/improved/budget-final.json', 'utf8'),
);
const bad = JSON.parse(
  savedBudget.state.records.find(
    (r: { reservationId: string; checkpoint: { response: { rawText: string } } }) =>
      r.reservationId ===
      savedState.rows.find((r: { caseId: string; reservationId: string }) => r.caseId === 'K01')
        .reservationId,
  ).checkpoint.response.rawText,
);
const authored = () => {
  const w = structuredClone(bad);
  w.interpretation.conditions.terms[0].subject = w.interpretation.action.subject;
  w.interpretation.action.operationQuote = data.cases[0].operation;
  return w;
};
describe('Source role catalog generation, not measured model improvement', () => {
  it('separates a leading number M0 from the later entity M1', () => {
    const f = fixture();
    expect(f.resolved.action.properties.subject.enum).toEqual(['M1']);
    expect(
      f.resolved.conditions.anyOf[0].properties.terms.items.anyOf[1].properties.mention.enum,
    ).toEqual(['M0']);
    expect(f.resolved.subjectScope.items.enum).toEqual(['M1']);
    expect(f.resolved.quantifier.anyOf[0].properties.domain.enum).toEqual(['M1']);
  });
  it('rejects the observed K01 numeric subject without silently repairing it', () => {
    const f = fixture();
    expect(() => f.validate(bad)).toThrow();
    expect(
      f.codec.decode(
        {
          rawText: JSON.stringify(bad),
          providerResponseId: 'CONTRACT_NOT_PROVIDER',
          modelVersion: 'deepseek-flash',
          inputTokens: 1,
          outputTokens: 1,
        },
        f.view,
        'contract',
        f.p.profile,
      ),
    ).toBeNull();
    expect(bad.interpretation.conditions.terms[0].subject).toBe('M0');
  });
  it('accepts an explicitly authored correctly typed wire and retains the generation revision', () => {
    const f = fixture(),
      w = authored();
    expect(() => f.validate(w)).not.toThrow();
    const out = f.codec.decode(
      {
        rawText: JSON.stringify(w),
        providerResponseId: 'CONTRACT_NOT_PROVIDER',
        modelVersion: 'deepseek-flash',
        inputTokens: 1,
        outputTokens: 1,
      },
      f.view,
      'AUTHORED_CONTRACT_NOT_MODEL',
      f.p.profile,
    );
    expect(out?.clauses.frame.producer.promptRevision).toBe(f.codec.revision);
    expect(out?.meaning?.action.operationQuote).toBe(data.cases[0].operation);
  });
  it('exposes only date aliases as bounds when dates precede an entity', () => {
    const f = fixture(data.cases[6].text);
    expect(f.resolved.action.properties.subject.enum).toEqual(['M2']);
    expect(f.resolved.time.anyOf[0].properties.from.anyOf[0].enum).toEqual(['M0', 'M1']);
    expect(f.resolved.time.anyOf[0].properties.to.anyOf[0].enum).toEqual(['M0', 'M1']);
  });
  it('does not offer entity aliases as a numerical value', () => {
    const f = fixture(),
      w = authored();
    w.interpretation.conditions.terms[0].mention = 'M1';
    expect(() => f.validate(w)).toThrow();
  });
  it('leaves unsupported sources eligible for UNMODELED without inventing an entity', () => {
    const f = fixture('압력이 23 bar 이상이면 멈춰야 한다.');
    expect(f.schema.properties.interpretation.anyOf[1]).toBe(false);
    expect(() =>
      f.validate({
        interpretation: { state: 'UNMODELED', reason: 'No supported entity identifier' },
      }),
    ).not.toThrow();
  });
  it('preserves distinct entity choices for explicitly different participants', () => {
    const f = fixture('규칙: 장치 Z11은 장치 Y22의 승인 상태가 참이면 작업을 시작해야 한다.');
    expect(f.resolved.action.properties.subject.enum).toEqual(['M0', 'M1']);
    expect(
      f.resolved.conditions.anyOf[0].properties.terms.items.anyOf[0].properties.subject.enum,
    ).toEqual(['M0', 'M1']);
  });
  it('publishes lexical partitions without private expected answers or calls', () => {
    const f = fixture(),
      prompt = JSON.parse(f.g.prompt);
    expect(prompt.roleCatalog.entitySubjects).toEqual([
      { alias: 'M1', rawLiteral: 'P73', anchorAlias: 'A0' },
    ]);
    expect(prompt.roleCatalog.numericValues[0].rawLiteral).toBe('23 bar');
    expect(prompt).not.toHaveProperty('expected');
    expect(f.g.systemInstruction).toContain('ROLE');
    expect(f.p.control.sends).toBe(0);
  });
});
