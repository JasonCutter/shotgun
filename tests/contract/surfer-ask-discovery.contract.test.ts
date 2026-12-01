import { describe, it, expect } from 'vitest';
import {
  pinSurferAskMemory,
  decodeSurferAskMemoryContext,
  type SurferAskRule,
} from '../../packages/contracts/src/surfer-ask-memory.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import {
  buildAskMeaningProposalReceipt,
  assertAskMeaningProposalReceipt,
} from '../../adapters/surfer-memory-query/src/ask-meaning-discovery.js';
import { StructuredAskAnswerProviderAdapter } from '../../adapters/ai-provider-ask/src/index.js';
import type { AskAnswerProviderRequest } from '../../modules/frontend-ask-execution/src/index.js';
const hash = surferDigest('test'),
  question = '😀 온도는 18 Cel입니다.',
  quote = '이 문서에서 온도는 temperature를 가리킨다.';
function fixture() {
  const citation = { evidenceId: 'e', sourceId: 's', sourceVersionId: 'v', revisionId: 'r', quote };
  const rule: SurferAskRule = {
    memory: { artifactId: 'rule', revision: 1, digest: hash },
    description: 'Observed relation',
    domain: 'test',
    state: 'ACTIVE',
    qualification: {
      proofId: hash,
      receiptDigest: hash,
      reviewDigest: hash,
      generationDigest: hash,
      status: 'SCOPE_VALIDATED',
    },
    outcome: 'UNKNOWN',
    reasons: ['MISSING_PREMISE:temperature'],
    fields: [{ name: 'temperature', type: 'NUMBER', unit: 'Cel' }],
    premises: [],
    citations: [citation],
    grounding: {
      revision: 'surfer.ask-declared-field-clauses.v1',
      questionDigest: surferDigest(question),
      bindings: [],
    },
  };
  const context = pinSurferAskMemory('base', {
    storage: 'ROWS',
    snapshot: { snapshotId: 'snap', digest: hash },
    sources: [{ sourceId: 's', sourceVersionId: 'v', revisionId: 'r', indexingResultId: 'i' }],
    items: [],
    rules: [rule],
    discovery: {
      revision: 'surfer.ask-meaning-discovery.v1',
      evidence: [
        {
          evidenceId: 'e',
          sourceId: 's',
          sourceVersionId: 'v',
          revisionId: 'r',
          quoteDigest: surferDigest(quote),
        },
      ],
    },
  });
  const candidate = {
    ruleRef: 'R1',
    field: 'temperature',
    label: '온도',
    evidenceRef: 'E1',
    sourceQuote: quote,
    questionQuote: '온도',
    scope: 'UNVERIFIED',
  };
  return {
    context,
    question,
    evidence: [{ ...citation, exactQuote: quote }],
    producer: { provider: 'test', model: 'test', adapterVersion: '1' },
    responseDigest: hash,
    wire: { state: 'PROPOSED', reason: 'possible definition', candidates: [candidate] },
  };
}
function request(f = fixture()): AskAnswerProviderRequest {
  return {
    answerRunId: 'run',
    question: f.question,
    mode: 'AUTO_PROJECT_KNOWLEDGE',
    context: f.evidence.map((e) => ({ ...e, kind: 'EVIDENCE', sensitivity: 'public' })),
    resolvedContextDigest: 'base',
    queryPlanRevision: 'test',
    dataPolicyVersion: 'test',
    effectiveProviderPolicy: { eligible: true, policyFingerprint: 'test' },
    surferMemory: f.context,
    signal: new AbortController().signal,
    onPartial: async () => {},
  };
}
describe('Ask meaning discovery proposals, never semantic authority', () => {
  it('anchors ordinary prose and Unicode question spans while preserving UNKNOWN and uncertainty', () => {
    const f = fixture(),
      r = buildAskMeaningProposalReceipt(f);
    expect(r.assessment).toBe('ANCHORED_CANDIDATES_UNVERIFIED');
    expect(r.candidates[0]!.questionSpan).toEqual({ start: 2, end: 4, quote: '온도' });
    expect(r.candidates[0]!.uncertainties).toContain('SEMANTIC_EQUIVALENCE_UNVERIFIED');
    expect(r.effect).toBe('NO_RULE_OR_KNOWLEDGE_CHANGE');
    expect(f.context.packet!.rules![0]!.outcome).toBe('UNKNOWN');
    assertAskMeaningProposalReceipt(f, r);
  });
  it.each([
    'rule',
    'field',
    'evidence',
    'source-quote',
    'question-quote',
    'confidence',
    'scope',
    'duplicate',
  ])('rejects %s without adopting a mapping', (kind) => {
    const f = fixture(),
      c = f.wire.candidates[0]!;
    if (kind === 'rule') c.ruleRef = 'R2';
    if (kind === 'field') c.field = 'humidity';
    if (kind === 'evidence') c.evidenceRef = 'E2';
    if (kind === 'source-quote') c.sourceQuote = 'invented';
    if (kind === 'question-quote') c.questionQuote = c.label = '기온';
    if (kind === 'confidence') Object.assign(c, { confidence: 1 });
    if (kind === 'scope') c.scope = 'VERIFIED';
    if (kind === 'duplicate') f.wire.candidates.push({ ...c });
    const r = buildAskMeaningProposalReceipt(f);
    expect(r.rejected.length).toBe(1);
    expect(r.candidates.length).toBe(kind === 'duplicate' ? 1 : 0);
    expect(r.semanticAssessment).toBe('NOT_EVALUATED');
  });
  it.each([
    null,
    {},
    { state: 'PROPOSED', reason: 'x', candidates: [] },
    { state: 'MISSING', reason: 'x', candidates: [{}] },
    { state: 'MISSING', reason: 'x'.repeat(257), candidates: [] },
    'x'.repeat(17000),
  ])('records malformed metadata as INVALID_OUTPUT: %#', (wire) => {
    expect(buildAskMeaningProposalReceipt({ ...fixture(), wire }).assessment).toBe(
      'INVALID_OUTPUT',
    );
  });
  it.each(['MISSING', 'AMBIGUOUS', 'UNMODELED'])('records %s abstention', (state) => {
    expect(
      buildAskMeaningProposalReceipt({
        ...fixture(),
        wire: { state, reason: 'uncertain', candidates: [] },
      }).assessment,
    ).toBe('NO_CANDIDATE');
  });
  it('bounds structurally deep malformed metadata without losing an otherwise valid answer', () => {
    let wire: unknown = {};
    for (let i = 0; i < 40; i++) wire = { nested: wire };
    expect(buildAskMeaningProposalReceipt({ ...fixture(), wire }).assessment).toBe(
      'INVALID_OUTPUT',
    );
  });
  it('does not prove equivalence from negated cooccurrence or scoped wording', () => {
    const f = fixture();
    f.evidence[0]!.exactQuote = '온도는 temperature와 같지 않다.';
    f.context.packet!.discovery!.evidence[0]!.quoteDigest = surferDigest(f.evidence[0]!.exactQuote);
    f.context = pinSurferAskMemory('base', f.context.packet);
    f.wire.candidates[0]!.sourceQuote = f.evidence[0]!.exactQuote;
    expect(buildAskMeaningProposalReceipt(f).candidates[0]!.assessment).toBe('ANCHORED_UNVERIFIED');
  });
  it('rejects repeated question anchors and changed Source digests', () => {
    const f = fixture();
    expect(
      buildAskMeaningProposalReceipt({ ...f, question: f.question + ' 온도' }).assessment,
    ).toBe('EVIDENCE_REJECTED');
    f.evidence[0]!.exactQuote += ' changed';
    expect(buildAskMeaningProposalReceipt(f).assessment).toBe('EVIDENCE_REJECTED');
  });
  it('recomputes normalized receipt and producer identity instead of trusting caller flags', () => {
    const f = fixture(),
      r = buildAskMeaningProposalReceipt(f);
    const { digest: _, ...body } = r;
    body.candidates[0]!.label = 'forged';
    expect(() =>
      assertAskMeaningProposalReceipt(f, { ...body, digest: surferDigest(body) }),
    ).toThrow();
    expect(() =>
      assertAskMeaningProposalReceipt(
        { ...f, producer: { provider: 'foreign', model: 'test' } },
        r,
      ),
    ).toThrow();
  });
  it('rejects discovery without an eligible rule or matching Source revision', () => {
    const f = fixture(),
      p = structuredClone(f.context.packet!);
    p.rules![0]!.state = 'QUARANTINED';
    expect(() => pinSurferAskMemory('base', p)).toThrow();
    p.rules![0]!.state = 'ACTIVE';
    p.discovery!.evidence[0]!.revisionId = 'foreign';
    expect(() => pinSurferAskMemory('base', p)).toThrow();
  });
  it('uses one existing provider call with R/E aliases, no internal IDs, and retains a receipt', async () => {
    const f = fixture();
    let calls = 0,
      prompt = '';
    const provider = new StructuredAskAnswerProviderAdapter({
      identity: { ...f.producer, dataPolicyVersion: 'test' },
      generateStructured: async (g) => {
        calls++;
        prompt = g.prompt;
        expect((g.responseSchema as { required: string[] }).required).toContain('meaningDiscovery');
        return {
          rawText: JSON.stringify({
            answer: '판정은 UNKNOWN입니다.',
            citations: [{ citationRef: 'E1' }],
            meaningDiscovery: f.wire,
          }),
        };
      },
    });
    const r = await provider.execute(request(f));
    expect(calls).toBe(1);
    expect(JSON.parse(prompt).meaningDiscovery.rules[0].ruleRef).toBe('R1');
    expect(prompt).not.toContain('artifactId');
    expect(r.meaningProposal?.assessment).toBe('ANCHORED_CANDIDATES_UNVERIFIED');
    expect(r.citations).toEqual([{ evidenceId: 'e' }]);
  });
  it('keeps a valid answer when proposal metadata is absent, and never retries malformed enhanced JSON', async () => {
    let calls = 0,
      bad = false;
    const f = fixture(),
      p = new StructuredAskAnswerProviderAdapter({
        identity: { ...f.producer, dataPolicyVersion: 'test' },
        generateStructured: async () => {
          calls++;
          return {
            rawText: bad
              ? '{bad'
              : JSON.stringify({ answer: '원문 답변', citations: [{ citationRef: 'E1' }] }),
          };
        },
      });
    expect((await p.execute(request(f))).meaningProposal?.assessment).toBe('INVALID_OUTPUT');
    bad = true;
    await expect(p.execute(request(f))).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(calls).toBe(2);
  });
  it('preserves historical v3 metadata shape without a proposal or retroactive request', async () => {
    const f = fixture(),
      p = structuredClone(f.context.packet!);
    delete p.discovery;
    const old = pinSurferAskMemory('base', p);
    expect(old.revision).toBe('surfer.ask-memory.v3');
    expect(decodeSurferAskMemoryContext(old)).toEqual(old);
    const provider = new StructuredAskAnswerProviderAdapter({
      identity: { ...f.producer, dataPolicyVersion: 'test' },
      generateStructured: async (g) => {
        expect(g.prompt).not.toContain('meaningDiscovery');
        return {
          rawText: JSON.stringify({ answer: 'legacy', citations: [], meaningDiscovery: f.wire }),
        };
      },
    });
    expect(
      (await provider.execute({ ...request(f), surferMemory: old })).meaningProposal,
    ).toBeUndefined();
  });
  it('rejects private egress and tampered discovery before a provider call', async () => {
    const f = fixture();
    let calls = 0;
    const p = new StructuredAskAnswerProviderAdapter({
      identity: { ...f.producer, dataPolicyVersion: 'test' },
      generateStructured: async () => {
        calls++;
        return { rawText: '{}' };
      },
    });
    const r = request(f);
    await expect(
      p.execute({ ...r, context: r.context.map((e) => ({ ...e, sensitivity: 'private' })) }),
    ).rejects.toMatchObject({ code: 'POLICY_DENIED' });
    const pin = structuredClone(f.context.packet!);
    pin.discovery!.evidence[0]!.quoteDigest = surferDigest('changed');
    await expect(
      p.execute({ ...r, surferMemory: pinSurferAskMemory('base', pin) }),
    ).rejects.toMatchObject({ code: 'POLICY_DENIED' });
    expect(calls).toBe(0);
  });
});
