import { describe, it, expect } from 'vitest';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import {
  pinSurferAskMemory,
  decodeSurferAskMemoryContext,
  type SurferAskRule,
} from '../../packages/contracts/src/surfer-ask-memory.js';
import {
  buildAskMeaningProposalReceipt,
  assertAskMeaningProposalReceipt,
  askMeaningDiscoverySchema,
} from '../../adapters/surfer-memory-query/src/ask-meaning-discovery.js';
import { StructuredAskAnswerProviderAdapter } from '../../adapters/ai-provider-ask/src/index.js';
import type { AskAnswerProviderRequest } from '../../modules/frontend-ask-execution/src/index.js';
const hash = surferDigest('scope'),
  question = '온도는 18 Cel입니다.',
  quote =
    '😀 2026년 장치A에서 가동 중이면 온도는 temperature를 가리킨다. 단, 정비 중에는 제외한다.';
function fixture() {
  const source = { evidenceId: 'e', sourceId: 's', sourceVersionId: 'v', revisionId: 'r', quote };
  const rule: SurferAskRule = {
    memory: { artifactId: 'rule', revision: 1, digest: hash },
    description: 'relation',
    domain: 'thermal',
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
    grounding: {
      revision: 'surfer.ask-declared-field-clauses.v1',
      questionDigest: surferDigest(question),
      bindings: [],
    },
    citations: [source],
  };
  const context = pinSurferAskMemory('base', {
    storage: 'LEGACY',
    snapshot: { snapshotId: 'snap', digest: hash },
    sources: [{ sourceId: 's', sourceVersionId: 'v', revisionId: 'r', indexingResultId: 'i' }],
    items: [],
    rules: [rule],
    discovery: {
      revision: 'surfer.ask-meaning-discovery.v2',
      scopeProfile: 'surfer.ask-semantic-scopes.v1',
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
  const frame = {
    candidateIndex: 0,
    relation: 'EQUIVALENT',
    documentRole: 'DEFINITION',
    facets: {
      subject: '장치A',
      time: '2026년',
      condition: '가동 중이면',
      exception: '정비 중에는 제외한다',
    },
  };
  return {
    context,
    question,
    evidence: [{ ...source, exactQuote: quote }],
    producer: { provider: 'fake', model: 'fake', adapterVersion: '1' },
    responseDigest: hash,
    wire: {
      state: 'PROPOSED',
      reason: 'Possible scoped meaning',
      candidates: [candidate],
      semanticScopes: [frame],
    },
  };
}
describe('Unverified semantic scope frames in the existing Ask call', () => {
  it('anchors subject,time,condition and exception in ordinary prose with Unicode positions', () => {
    const f = fixture(),
      r = buildAskMeaningProposalReceipt(f);
    expect(f.context.revision).toBe('surfer.ask-memory.v7');
    expect(r.revision).toBe('surfer.ask-meaning-proposal.v2');
    expect(r.semanticScopes!.assessment).toBe('ANCHORED_SCOPES_UNVERIFIED');
    expect(r.semanticScopes!.frames[0]!.facets.time).toEqual({ start: 2, end: 7, quote: '2026년' });
    expect(r.semanticScopes!.frames[0]!.uncertainties).toContain('NULL_FACETS_NOT_UNIVERSAL');
    expect(r.effect).toBe('NO_RULE_OR_KNOWLEDGE_CHANGE');
    expect(f.context.packet!.rules![0]!.outcome).toBe('UNKNOWN');
    assertAskMeaningProposalReceipt(f, r);
  });
  it.each(['EQUIVALENT', 'DISTINCT', 'RELATED', 'UNRESOLVED'])(
    'records %s only as a model-proposed relation',
    (relation) => {
      const f = fixture();
      f.wire.semanticScopes[0]!.relation = relation;
      expect(buildAskMeaningProposalReceipt(f).semanticScopes!.frames[0]!.relation).toBe(relation);
      expect(f.context.packet!.rules![0]!.outcome).toBe('UNKNOWN');
    },
  );
  it.each(['NORMATIVE', 'OBSERVATION', 'DEFINITION', 'EXAMPLE', 'UNRESOLVED'])(
    'preserves the unverified document role %s',
    (documentRole) => {
      const f = fixture();
      f.wire.semanticScopes[0]!.documentRole = documentRole;
      expect(buildAskMeaningProposalReceipt(f).semanticScopes!.frames[0]!.documentRole).toBe(
        documentRole,
      );
    },
  );
  it('does not turn absent facets into universal scope or inferred dates', () => {
    const f = fixture();
    Object.assign(f.wire.semanticScopes[0]!.facets, {
      subject: null,
      time: null,
      condition: null,
      exception: null,
    });
    const r = buildAskMeaningProposalReceipt(f);
    expect(Object.values(r.semanticScopes!.frames[0]!.facets)).toEqual([null, null, null, null]);
    expect(r.semanticAssessment).toBe('NOT_EVALUATED');
  });
  it.each([
    'outside',
    'repeated',
    'bad-index',
    'extra-authority',
    'duplicate-frame',
    'overlong-quote',
  ])('rejects %s while retaining a valid anchored candidate', (kind) => {
    const f = fixture();
    if (kind === 'outside') f.wire.semanticScopes[0]!.facets.subject = '다른 장치';
    if (kind === 'repeated') f.wire.semanticScopes[0]!.facets.subject = '장';
    if (kind === 'bad-index') f.wire.semanticScopes[0]!.candidateIndex = 7;
    if (kind === 'extra-authority') Object.assign(f.wire.semanticScopes[0]!, { verified: true });
    if (kind === 'duplicate-frame')
      f.wire.semanticScopes.push(structuredClone(f.wire.semanticScopes[0]!));
    if (kind === 'overlong-quote') f.wire.semanticScopes[0]!.facets.subject = 'a'.repeat(129);
    if (kind === 'repeated') {
      f.wire.candidates[0]!.sourceQuote += ' 장';
      f.evidence[0]!.exactQuote += ' 장';
      f.context.packet!.discovery!.evidence[0]!.quoteDigest = surferDigest(
        f.evidence[0]!.exactQuote,
      );
      f.context = pinSurferAskMemory('base', f.context.packet);
    }
    const r = buildAskMeaningProposalReceipt(f);
    expect(r.assessment).toBe('ANCHORED_CANDIDATES_UNVERIFIED');
    expect(r.semanticScopes!.rejected).toHaveLength(1);
  });
  it.each([undefined, null, 'invalid', Array.from({ length: 5 }, () => ({}))])(
    'records invalid scope metadata independently: %#',
    (semanticScopes) => {
      const f = fixture(),
        r = buildAskMeaningProposalReceipt({ ...f, wire: { ...f.wire, semanticScopes } });
      expect(r.assessment).toBe('ANCHORED_CANDIDATES_UNVERIFIED');
      expect(r.semanticScopes!.assessment).toBe('INVALID_OUTPUT');
    },
  );
  it('records an empty scope list without inventing a frame', () => {
    const f = fixture();
    f.wire.semanticScopes = [];
    expect(buildAskMeaningProposalReceipt(f).semanticScopes!.assessment).toBe('NO_FRAME');
  });
  it('maps wire candidate positions after another candidate was rejected', () => {
    const f = fixture();
    f.wire.candidates.unshift({ ...f.wire.candidates[0]!, field: 'foreign' });
    f.wire.semanticScopes[0]!.candidateIndex = 1;
    const r = buildAskMeaningProposalReceipt(f);
    expect(r.rejected).toHaveLength(1);
    expect(r.semanticScopes!.frames[0]!.candidateIndex).toBe(0);
  });
  it('does not accept scope quotes outside the actual candidate source quote', () => {
    const f = fixture();
    f.wire.candidates[0]!.sourceQuote = '온도는 temperature를 가리킨다.';
    expect(buildAskMeaningProposalReceipt(f).semanticScopes!.assessment).toBe('EVIDENCE_REJECTED');
    const broken = fixture();
    broken.wire.semanticScopes[0]!.facets.subject = '\ud83d';
    expect(buildAskMeaningProposalReceipt(broken).semanticScopes!.assessment).toBe(
      'INVALID_OUTPUT',
    );
    broken.wire.semanticScopes[0]!.facets.subject = '\u0000';
    expect(buildAskMeaningProposalReceipt(broken).wire).toBeNull();
  });
  it('rejects a digest-repaired frame edit at publication reconstruction', () => {
    const f = fixture(),
      r = buildAskMeaningProposalReceipt(f);
    r.semanticScopes!.frames[0]!.relation = 'DISTINCT';
    const { digest: _, ...body } = r;
    expect(() =>
      assertAskMeaningProposalReceipt(f, { ...body, digest: surferDigest(body) }),
    ).toThrow();
  });
  it('preserves v5 pins and v1 receipts instead of retroactively adding frames', () => {
    const f = fixture(),
      p = structuredClone(f.context.packet!);
    p.discovery = { revision: 'surfer.ask-meaning-discovery.v1', evidence: p.discovery!.evidence };
    const context = pinSurferAskMemory('base', p);
    expect(context.revision).toBe('surfer.ask-memory.v5');
    const { semanticScopes: _, ...wire } = f.wire;
    const r = buildAskMeaningProposalReceipt({ ...f, context, wire });
    expect(r.revision).toBe('surfer.ask-meaning-proposal.v1');
    expect(r.semanticScopes).toBeUndefined();
    expect(decodeSurferAskMemoryContext(context)).toEqual(context);
  });
  it('requests and retains scopes in one existing provider call with no rule override', async () => {
    const f = fixture();
    let calls = 0;
    const provider = new StructuredAskAnswerProviderAdapter({
      identity: { ...f.producer, dataPolicyVersion: 'test' },
      generateStructured: async (g) => {
        calls++;
        expect(g.systemInstruction).toContain('null');
        expect(g.responseSchema).toBeDefined();
        return {
          rawText: JSON.stringify({
            answer: '의미와 범위가 미검증되어 UNKNOWN입니다.',
            citations: [{ citationRef: 'E1' }],
            meaningDiscovery: f.wire,
          }),
        };
      },
    });
    const request: AskAnswerProviderRequest = {
      answerRunId: 'run',
      question,
      mode: 'SOURCE_EXPLORATION',
      context: f.evidence.map((e) => ({ ...e, kind: 'EVIDENCE', sensitivity: 'public' })),
      resolvedContextDigest: 'base',
      queryPlanRevision: 'test',
      dataPolicyVersion: 'test',
      effectiveProviderPolicy: { eligible: true, policyFingerprint: 'test' },
      surferMemory: f.context,
      signal: new AbortController().signal,
      onPartial: async () => {},
    };
    const r = await provider.execute(request);
    expect(calls).toBe(1);
    expect(r.meaningProposal!.semanticScopes!.frames).toHaveLength(1);
    expect(
      askMeaningDiscoverySchema(f.context, [{ evidenceId: 'e', citationRef: 'E1' }]).required,
    ).toContain('semanticScopes');
  });
});
