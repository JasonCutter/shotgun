import { meaningVerifierFixture } from '../helpers/surfer-meaning-verifier-fixture.js';
import { assertAutomaticMeaningView } from '../../adapters/surfer-ask-memory-postgres/src/meaning-auto.js';
import { describe, it, expect } from 'vitest';
import {
  pinSurferAskMemory,
  type SurferAskRule,
} from '../../packages/contracts/src/surfer-ask-memory.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { buildAskMeaningProposalReceipt } from '../../adapters/surfer-memory-query/src/ask-meaning-discovery.js';
import { selectAutomaticMeaningInputs } from '../../adapters/surfer-ask-memory-postgres/src/meaning-auto.js';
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
function saved(witness = '별도 지침에서 온도라는 명칭은 temperature이다.') {
  const f = fixture(),
    p = structuredClone(f.context.packet!);
  p.rules![0]!.citations = [
    {
      ...p.rules![0]!.citations[0]!,
      sourceId: 'training-source',
      sourceVersionId: 'proof-version',
      revisionId: 'proof-revision',
    },
  ];
  p.discovery!.evidence.push({
    evidenceId: 'witness',
    sourceId: 'witness-source',
    sourceVersionId: 'witness-version',
    revisionId: 'witness-revision',
    quoteDigest: surferDigest(witness),
  });
  p.discovery!.evidence.push({
    evidenceId: 'proof',
    sourceId: 'training-source',
    sourceVersionId: 'proof-version',
    revisionId: 'proof-revision',
    quoteDigest: surferDigest('training'),
  });
  p.sources.push(
    {
      sourceId: 'training-source',
      sourceVersionId: 'proof-version',
      revisionId: 'proof-revision',
      indexingResultId: 'proof-index',
    },
    {
      sourceId: 'witness-source',
      sourceVersionId: 'witness-version',
      revisionId: 'witness-revision',
      indexingResultId: 'witness-index',
    },
  );
  const context = pinSurferAskMemory('base', p),
    evidence = [
      ...f.evidence,
      {
        evidenceId: 'witness',
        sourceId: 'witness-source',
        sourceVersionId: 'witness-version',
        revisionId: 'witness-revision',
        exactQuote: witness,
      },
      {
        evidenceId: 'proof',
        sourceId: 'training-source',
        sourceVersionId: 'proof-version',
        revisionId: 'proof-revision',
        exactQuote: 'training',
      },
    ];
  const receipt = buildAskMeaningProposalReceipt({ ...f, context, evidence });
  return {
    attemptId: 'attempt',
    context,
    receipt,
    evidence: evidence.map((e) => ({ ...e, sensitivity: 'private' })),
  };
}
describe('automatic meaning registration original Ask evidence scope', () => {
  it('includes all original non-proof passages and uses Unicode lengths', () => {
    const x = saved('😀 다른 문서'),
      r = selectAutomaticMeaningInputs(x);
    expect(r.code).toBe('READY');
    if (r.code === 'READY') {
      expect(r.inputs[0]!.selections).toHaveLength(2);
      expect(r.inputs[0]!.selections[1]!.end).toBe(7);
    }
  });
  it('does not filter counter passages by proposed label', () => {
    const x = saved('서로 다른 개념이며 해당 명칭의 대응은 성립하지 않는다.');
    expect(selectAutomaticMeaningInputs(x).code).toBe('READY');
  });
  it('refuses duplicated content despite separate Source IDs', () => {
    expect(selectAutomaticMeaningInputs(saved(quote)).code).toBe('NO_SEPARATE_EVIDENCE');
  });
  it('refuses oversized prose instead of truncating it', () => {
    expect(selectAutomaticMeaningInputs(saved('가'.repeat(2049))).code).toBe('OUTSIDE_BOUNDS');
  });
  it('does not treat proof passages as a witness', () => {
    const x = saved();
    x.context.packet!.discovery!.evidence = x.context.packet!.discovery!.evidence.filter(
      (p) => p.evidenceId !== 'witness',
    );
    x.context = pinSurferAskMemory('base', x.context.packet);
    x.receipt = buildAskMeaningProposalReceipt({
      ...fixture(),
      context: x.context,
      evidence: x.evidence,
    });
    expect(selectAutomaticMeaningInputs(x).code).toBe('NO_SEPARATE_EVIDENCE');
  });
  it('rejects tampered original quote', () => {
    const x = saved();
    x.evidence[1]!.exactQuote += '변조';
    expect(() => selectAutomaticMeaningInputs(x)).toThrow();
  });
  it('rejects a different pinned context', () => {
    const x = saved();
    x.receipt.contextDigest = surferDigest('other');
    expect(() => selectAutomaticMeaningInputs(x)).toThrow();
  });
});

describe('automatic meaning exact current Source recheck', () => {
  it.each(['version', 'revision', 'quote', 'classification', 'non-root'])(
    'rejects changed %s before queue persistence',
    (kind) => {
      const f = meaningVerifierFixture(),
        view = structuredClone(f.view),
        passages = f.view.anchors.map((a) => ({
          evidenceId: a.source.evidenceId,
          sourceId: a.source.sourceId,
          sourceVersionId: a.source.sourceVersionId,
          revisionId: a.source.revisionId,
          exactQuote: a.rawLiteral,
          sensitivity: a.scope.sensitivity,
        }));
      const a = view.anchors[1]!;
      if (kind === 'version') a.source.sourceVersionId = 'changed';
      if (kind === 'revision') a.source.revisionId = 'changed';
      if (kind === 'quote') a.rawLiteral += 'changed';
      if (kind === 'classification')
        a.scope = {
          ...a.scope,
          sensitivity: a.scope.sensitivity === 'restricted' ? 'public' : 'restricted',
        };
      if (kind === 'non-root') a.source.pointer = '/other';
      expect(() => assertAutomaticMeaningView(view, passages)).toThrow();
    },
  );
});
