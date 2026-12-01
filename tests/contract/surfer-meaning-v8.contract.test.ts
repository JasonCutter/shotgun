import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  SURFER_MEANING_VERIFIER_REVISION_V7 as V7,
  SURFER_MEANING_VERIFIER_REVISION_V8 as V8,
  type SurferMeaningVerificationWork,
} from '../../packages/contracts/src/surfer-meaning-verification.js';
import type { SurferCognitiveView } from '../../packages/contracts/src/surfer-cognition.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { SurferMeaningVerificationCodec } from '../../adapters/surfer-structure-extraction/src/meaning-verification.js';
import { meaningVerifierFixture } from '../helpers/surfer-meaning-verifier-fixture.js';

const base = new URL('../../docs/implementation/surfer-2026-10-27/execution/', import.meta.url);
const live = 'r2-08-meaning-v7-operating-scope-live-evidence/live/';
const read = (file: string) => JSON.parse(readFileSync(new URL(file, base), 'utf8'));
const cases = read('r2-08-meaning-v7-operating-scope-holdout/inputs.json') as {
  id: string;
  target: SurferMeaningVerificationWork['target'] & { label: string };
  passages: [{ text: string }, { text: string }];
}[];
const events = readFileSync(new URL(live + 'transport.jsonl', base), 'utf8')
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line));
const rawResponse = (id: string) => {
  const event = events.find((row) => row.caseId === id && row.event === 'BODY_ARCHIVED');
  return read(live + 'provider-responses/' + event.callId + '.json').choices[0].message
    .content as string;
};

function fixture(index: number, revision = V8, replaceText = (text: string) => text) {
  const {
    id,
    passages,
    target: { label, ...target },
  } = cases[index]!;
  const f = meaningVerifierFixture({
    revision,
    origin: replaceText(passages[0].text),
    witness: replaceText(passages[1].text),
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

const subject = '배관 B-4의 유량';
const condition = '저부하 순환 단계에서 입구 차단 밸브가 열린 상태일 때';
const sameScope = subject + '은 ' + condition;

describe('v8 Korean topic particles in identical scope citations', () => {
  it('preserves all three frozen v7 request digests', () => {
    const profile = read(live + 'profile.json');
    for (const entry of read(live + 'sealed-works.json')) {
      const c = cases.find((item) => item.id === entry.caseId)!;
      const view = {
        viewDigest: entry.work.viewDigest,
        anchors: entry.work.selections.map((selection: { sourceId: string }, i: number) => ({
          source: { sourceId: selection.sourceId },
          anchorId: selection.sourceId,
          position: { start: 0 },
          rawLiteral: c.passages[i]!.text,
        })),
      } as SurferCognitiveView;
      expect(
        surferDigest(new SurferMeaningVerificationCodec(entry.work, V7).generation(view, profile)),
      ).toBe(entry.generationDigest);
    }
  });

  it('preserves the archived 9 versus 16 L/min conflict under the exact same scope', () => {
    const f = fixture(2);
    expect(f.decode(f.rawText, V7)).toBeNull();
    const result = f.decode();
    expect(result).toMatchObject({
      responseDigest: surferDigest(f.rawText),
      assessment: 'MODEL_CONTRADICTED_UNVERIFIED',
      effect: 'NO_RULE_OR_KNOWLEDGE_CHANGE',
      findings: {
        counterKinds: ['SEMANTIC_CONTRADICTION'],
        unitCitations: [{ quote: '9 L/min' }, { quote: '16 L/min' }],
        facets: { subject: { quotes: [{ quote: subject }, { quote: subject }] } },
      },
      scopeEvidence: {
        state: 'SAME_SCOPE',
        basis: 'MODEL_CITATIONS',
        quotes: [
          { sourceId: f.view.anchors[0]!.source.sourceId, quote: sameScope, start: 0 },
          { sourceId: f.view.anchors[1]!.source.sourceId, quote: sameScope, start: 0 },
        ],
      },
    });
    expect(f.codec.generation(f.view, f.profile).systemInstruction).toContain(
      'include it in the exact subject facet quote',
    );
  });

  it('recognizes 는 after an open Hangul syllable', () => {
    const change = (text: string) =>
      text
        .replaceAll(subject + '은', subject + ' 표시는')
        .replaceAll('"quote":"' + subject + '"', '"quote":"' + subject + ' 표시"');
    const f = fixture(2, V8, change);
    expect(f.decode(change(f.rawText))).toMatchObject({
      assessment: 'MODEL_CONTRADICTED_UNVERIFIED',
      scopeEvidence: {
        state: 'SAME_SCOPE',
        quotes: [
          { quote: subject + ' 표시는 ' + condition },
          { quote: subject + ' 표시는 ' + condition },
        ],
      },
    });
  });

  it.each([0, 1])('preserves the archived different-scope case %s', (index) => {
    const f = fixture(index);
    const previous = f.decode(f.rawText, V7);
    const result = f.decode();
    expect(previous?.revision).toBe('surfer.meaning-cross-review.v2');
    expect(result?.revision).toBe('surfer.meaning-cross-review.v2');
    if (
      previous?.revision === 'surfer.meaning-cross-review.v2' &&
      result?.revision === previous.revision
    ) {
      expect(result.scopeEvidence).toEqual(previous.scopeEvidence);
      expect(result.findings).toEqual(previous.findings);
      expect(result.assessment).toBe('MODEL_UNRESOLVED');
    }
  });

  it.each([
    ['wrong particle', '는 '],
    ['detached particle', ' 은 '],
    ['line break', '은\n'],
    ['uncited condition', '은 정비 중을 제외한 '],
    ['uncited negation', '은 밸브가 열리지 않았거나 '],
  ])('rejects a gap containing %s', (_name, gap) => {
    const change = (text: string) => text.replaceAll(sameScope, subject + gap + condition);
    const f = fixture(2, V8, change);
    const raw = JSON.parse(f.rawText);
    for (const quote of [...raw.support, ...raw.scopeComparison.quotes])
      quote.quote = change(quote.quote);
    expect(f.decode(JSON.stringify(raw))).toBeNull();
  });

  it('requires a stated condition facet on the far side of the particle', () => {
    const f = fixture(2);
    const raw = JSON.parse(f.rawText);
    [raw.facets.time, raw.facets.condition] = [raw.facets.condition, raw.facets.time];
    expect(f.decode(JSON.stringify(raw))).toBeNull();
  });

  it('requires the same-scope claim and identical scope from both sources', () => {
    const f = fixture(2);
    const raw = JSON.parse(f.rawText);
    raw.scopeComparison.state = 'DIFFERENT_SCOPE';
    expect(f.decode(JSON.stringify(raw))).toBeNull();

    const change = (text: string) => text.replaceAll('배관 B-4', '배관 B-5');
    const secondSource = cases[2]!.passages[1].text;
    const differentPipe = fixture(2, V8, (text) => (text === secondSource ? change(text) : text));
    const wrongSameScope = JSON.parse(differentPipe.rawText, (_key, value) =>
      value?.passageRef === 'P2' && typeof value.quote === 'string'
        ? { ...value, quote: change(value.quote) }
        : value,
    );
    expect(differentPipe.decode(JSON.stringify(wrongSameScope))).toMatchObject({
      assessment: 'MODEL_UNRESOLVED',
      scopeEvidence: { state: 'NOT_ESTABLISHED', quotes: [] },
    });
  });
});
