import replay from '../fixtures/surfer-meaning-v10-replay.json';
import { expectArchivedMeaningPrompts } from '../helpers/surfer-meaning-replay-fixture.js';
import { describe, expect, it } from 'vitest';
import {
  SURFER_MEANING_VERIFIER_REVISION_V9 as V9,
  SURFER_MEANING_VERIFIER_REVISION_V10 as V10,
  type SurferMeaningVerificationWork,
} from '../../packages/contracts/src/surfer-meaning-verification.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { SurferMeaningVerificationCodec } from '../../adapters/surfer-structure-extraction/src/meaning-verification.js';
import { meaningVerifierFixture } from '../helpers/surfer-meaning-verifier-fixture.js';

const cases = replay.cases as {
  id: string;
  target: SurferMeaningVerificationWork['target'] & { label: string };
  passages: [{ text: string }, { text: string }];
}[];
const rawResponse = (id: string) => replay.responses[id as keyof typeof replay.responses];

function fixture(index: number, revision = V10, changeWitness = (text: string) => text) {
  const {
    id,
    passages,
    target: { label, ...target },
  } = cases[index]!;
  const f = meaningVerifierFixture({
    revision,
    origin: passages[0].text,
    witness: changeWitness(passages[1].text),
  });
  const { digest: _digest, ...body } = f.work;
  const work = {
    ...body,
    target,
    candidate: {
      ...body.candidate,
      label,
      field: target.field.name,
      questionSpan: { start: 0, end: label.length, quote: label },
    },
  };
  const codec = new SurferMeaningVerificationCodec(
    { ...work, digest: surferDigest(work) },
    revision,
  );
  const rawText = rawResponse(id);
  return {
    ...f,
    codec,
    rawText,
    decode: (raw = rawText, selectedRevision = revision) => {
      const profile = { ...f.profile, promptRevision: selectedRevision };
      const replayWork = { ...work, profileDigest: surferDigest(profile) };
      const replayCodec = new SurferMeaningVerificationCodec(
        { ...replayWork, digest: surferDigest(replayWork) },
        selectedRevision,
      );
      return replayCodec.decode({ ...f.response, rawText: raw }, f.view, 'exec', profile);
    },
  };
}

const commonTime = '야간 교대 기록';
const commonException = '온도계 검정 중에는 적용하지 않는다';

describe('v10 paired time and exception for same scope', () => {
  it('preserves the archived v9 generation with a test binding', () => {
    expectArchivedMeaningPrompts(V9, cases, replay.sealed);
  });

  it('restores the shared shift and exception and retains the archived 14 versus 22 conflict', () => {
    const f = fixture(1);
    const old = f.decode(f.rawText, V9);
    expect(old).toMatchObject({
      assessment: 'MODEL_UNRESOLVED',
      scopeEvidence: { state: 'NOT_ESTABLISHED' },
    });
    const result = f.decode();
    expect(result).toMatchObject({
      responseDigest: surferDigest(f.rawText),
      assessment: 'MODEL_CONTRADICTED_UNVERIFIED',
      effect: 'NO_RULE_OR_KNOWLEDGE_CHANGE',
      findings: {
        counterKinds: ['SEMANTIC_CONTRADICTION'],
        unitCitations: [{ quote: '14 L/min' }, { quote: '22 L/min' }],
      },
      scopeEvidence: {
        state: 'SAME_SCOPE',
        basis: 'MODEL_CITATIONS',
        quotes: [
          { quote: '냉각조 C-4, 안정 냉각 단계, 예비 밸브 폐쇄, 배수 경보가 없는 경우' },
          { quote: '냉각조 C-4, 안정 냉각 단계, 예비 밸브 폐쇄, 배수 경보가 없는 경우' },
          { quote: commonTime, sourceId: f.view.anchors[0]!.source.sourceId },
          { quote: commonTime, sourceId: f.view.anchors[1]!.source.sourceId },
          { quote: commonException, sourceId: f.view.anchors[0]!.source.sourceId },
          { quote: commonException, sourceId: f.view.anchors[1]!.source.sourceId },
        ],
      },
    });
    expect(result).not.toHaveProperty('reportedCounterKinds');
    expect(f.codec.generation(f.view, f.profile).systemInstruction).toContain(
      'include all relevant scope qualifiers',
    );
  });

  it('keeps the asymmetric service exception unresolved and preserves the original model counter', () => {
    const f = fixture(2);
    const old = f.decode(f.rawText, V9);
    expect(f.decode()).toMatchObject({
      responseDigest: surferDigest(f.rawText),
      assessment: 'MODEL_UNRESOLVED',
      scopeEvidence: { state: 'NOT_ESTABLISHED', quotes: [] },
      findings: {
        counterKinds: ['UNRESOLVED'],
        facets: { exception: old!.findings.facets.exception },
        unitAssessment: 'UNRESOLVED',
      },
      reportedCounterKinds: ['SEMANTIC_CONTRADICTION'],
    });
  });

  it('preserves the archived different-scope meeting decision and common qualifiers', () => {
    const f = fixture(0);
    const old = f.decode(f.rawText, V9);
    const current = f.decode();
    expect(old?.revision).toBe('surfer.meaning-cross-review.v2');
    expect(current?.revision).toBe('surfer.meaning-cross-review.v2');
    if (old?.revision === 'surfer.meaning-cross-review.v2' && current?.revision === old.revision) {
      expect(current.scopeEvidence).toEqual(old.scopeEvidence);
      expect(current.findings).toEqual(old.findings);
      expect(current.assessment).toBe(old.assessment);
    }
  });

  it.each(['time', 'exception'] as const)('does not borrow a one-sided %s citation', (facet) => {
    const f = fixture(1);
    const raw = JSON.parse(f.rawText);
    raw.facets[facet].quotes.pop();
    expect(f.decode(JSON.stringify(raw))).toMatchObject({
      assessment: 'MODEL_UNRESOLVED',
      scopeEvidence: { state: 'NOT_ESTABLISHED', quotes: [] },
      findings: { counterKinds: ['UNRESOLVED'] },
    });
  });

  it('withholds a same-scope claim when an exception facet is ambiguous', () => {
    const f = fixture(1);
    const raw = JSON.parse(f.rawText);
    raw.facets.exception.state = 'AMBIGUOUS';
    expect(f.decode(JSON.stringify(raw))).toMatchObject({
      assessment: 'MODEL_UNRESOLVED',
      scopeEvidence: { state: 'NOT_ESTABLISHED', quotes: [] },
    });
  });

  it('does not merge two different exact exception quotes', () => {
    const change = (text: string) => text.replaceAll('온도계 검정', '압력계 검정');
    const f = fixture(1, V10, change);
    const raw = JSON.parse(f.rawText, (_key, value) =>
      value?.passageRef === 'P2' && typeof value.quote === 'string'
        ? { ...value, quote: change(value.quote) }
        : value,
    );
    expect(f.decode(JSON.stringify(raw))).toMatchObject({
      assessment: 'MODEL_UNRESOLVED',
      scopeEvidence: { state: 'NOT_ESTABLISHED', quotes: [] },
    });
  });

  it('still requires the comparison to cover the subject and operating condition', () => {
    const f = fixture(1);
    const raw = JSON.parse(f.rawText);
    raw.scopeComparison.quotes = raw.facets.condition.quotes;
    expect(f.decode(JSON.stringify(raw))).toMatchObject({
      assessment: 'MODEL_UNRESOLVED',
      scopeEvidence: { state: 'NOT_ESTABLISHED', quotes: [] },
    });
  });
});
