import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  SURFER_MEANING_VERIFIER_REVISION_V10 as V10,
  SURFER_MEANING_VERIFIER_REVISION_V11 as V11,
  groundSurferMeaningVerificationV11,
  type SurferMeaningVerificationWork,
} from '../../packages/contracts/src/surfer-meaning-verification.js';
import type { SurferCognitiveView } from '../../packages/contracts/src/surfer-cognition.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { SurferMeaningVerificationCodec } from '../../adapters/surfer-structure-extraction/src/meaning-verification.js';
import { meaningVerifierFixture } from '../helpers/surfer-meaning-verifier-fixture.js';

const base = new URL('../../docs/implementation/surfer-2026-10-27/execution/', import.meta.url);
const live = 'r2-08-meaning-v10-paired-scope-live-evidence/live/';
const read = (file: string) => JSON.parse(readFileSync(new URL(file, base), 'utf8'));
const cases = read('r2-08-meaning-v10-paired-scope-holdout/inputs.json') as {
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

function fixture(
  index: number,
  revision = V11,
  changeOrigin = (text: string) => text,
  changeWitness = (text: string) => text,
) {
  const {
    id,
    passages,
    target: { label, ...target },
  } = cases[index]!;
  const f = meaningVerifierFixture({
    revision,
    origin: changeOrigin(passages[0].text),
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
    ground: (raw = JSON.parse(rawText)) =>
      groundSurferMeaningVerificationV11(raw, f.view, target, label),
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

describe('v11 value statements and scope qualifiers', () => {
  it('preserves the three archived v10 generation digests', () => {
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
        surferDigest(new SurferMeaningVerificationCodec(entry.work, V10).generation(view, profile)),
      ).toBe(entry.generationDigest);
    }
  });

  it.each([0, 1])('preserves the grounded result of archived case %i', (index) => {
    const f = fixture(index);
    const old = f.decode(f.rawText, V10);
    const current = f.decode();
    if (old?.revision !== 'surfer.meaning-cross-review.v2') throw new Error('Missing v10 review.');
    expect(current).toMatchObject({
      assessment: old.assessment,
      findings: old.findings,
      scopeEvidence: old.scopeEvidence,
      interpretationLimits: old.interpretationLimits,
      responseDigest: old.responseDigest,
    });
  });

  it('recovers the archived exception and the unique value statement for the repeated unit', () => {
    const f = fixture(2);
    expect(f.decode(f.rawText, V10)).toBeNull();
    f.ground();
    const result = f.decode();
    if (result?.revision !== 'surfer.meaning-cross-review.v2')
      throw new Error('Missing v11 review.');
    const origin = f.view.anchors[0]!;
    const statement = '작업 유량은 41 L/min이다';
    const start =
      origin.position.start +
      Array.from(origin.rawLiteral.slice(0, origin.rawLiteral.indexOf(statement))).length;
    expect(result).toMatchObject({
      assessment: 'MODEL_UNRESOLVED',
      responseDigest: surferDigest(f.rawText),
      effect: 'NO_RULE_OR_KNOWLEDGE_CHANGE',
      findings: {
        unitAssessment: 'MATCH',
        unitCitations: [
          { quote: statement, anchorDigest: origin.digest, start, end: start + statement.length },
          { quote: '12 L/min' },
        ],
        counterKinds: ['SCOPE_LIMITATION', 'SCOPE_LIMITATION'],
      },
      scopeEvidence: {
        state: 'DIFFERENT_SCOPE',
        basis: 'MODEL_CITATIONS',
        quotes: [
          { quote: '저속 단계에서', anchorDigest: origin.digest },
          { quote: '배출 밸브가 닫혀 있으면' },
          { quote: '단, 유량 센서 확인 중에는 41 L/min을 적용하지 않는다.' },
          { quote: '저속 단계에서', anchorDigest: f.view.anchors[1]!.digest },
          { quote: '배출 밸브가 닫혀 있고 유량 센서 확인 중일 때에만' },
        ],
      },
    });
    expect(result.interpretationLimits).not.toContain('UNIT_CITATION_UNGROUNDED');
    expect(f.codec.generation(f.view, f.profile).systemInstruction).toContain(
      'Keep numeric value statements out of scopeComparison quotes.',
    );
  });

  it('withholds a different ambiguous unit quote even when the scope is recoverable', () => {
    const f = fixture(2);
    const raw = JSON.parse(f.rawText);
    raw.unitCitations[0].quote = 'L/min';
    expect(f.decode(JSON.stringify(raw))).toMatchObject({
      findings: { unitAssessment: 'UNRESOLVED', unitCitations: [] },
      scopeEvidence: { state: 'DIFFERENT_SCOPE' },
      interpretationLimits: expect.arrayContaining(['UNIT_CITATION_UNGROUNDED']),
    });
  });

  it('does not infer a scope difference from different values under identical qualifiers', () => {
    const first = '저속 단계에서 배출 밸브가 닫혀 있으면 작업 유량은 41 L/min이다.';
    const second = '저속 단계에서 배출 밸브가 닫혀 있으면 작업 유량을 12 L/min으로 유지한다.';
    const f = fixture(
      2,
      V11,
      () => first,
      () => second,
    );
    const raw = JSON.parse(f.rawText);
    raw.facets.subject = { state: 'UNSTATED', reason: 'No subject.', quotes: [] };
    raw.facets.exception = { state: 'UNSTATED', reason: 'No exception.', quotes: [] };
    raw.facets.condition.quotes[1].quote = '배출 밸브가 닫혀 있으면';
    raw.scopeComparison.quotes[0].quote = first;
    raw.scopeComparison.quotes[1].quote = second;
    raw.counter = [
      {
        passageRef: 'P2',
        quote: '작업 유량을 12 L/min으로 유지한다',
        kind: 'SEMANTIC_CONTRADICTION',
      },
    ];
    expect(() => f.ground(raw)).toThrow('Different scopes need a distinguishing qualifier.');
  });

  it.each(['unquoted qualifier', 'different role evidence', 'same scope'] as const)(
    'rejects mixed scope with %s',
    (scenario) => {
      const change = (text: string) => text.replace('작업 유량은', '정비 승인 후 작업 유량은');
      const f = fixture(2, V11, scenario === 'unquoted qualifier' ? change : undefined);
      const raw = JSON.parse(f.rawText);
      if (scenario === 'unquoted qualifier')
        raw.scopeComparison.quotes[0].quote = change(raw.scopeComparison.quotes[0].quote);
      if (scenario === 'different role evidence') raw.roleCitations[0].quote = '41 L/min이다';
      if (scenario === 'same scope') raw.scopeComparison.state = 'SAME_SCOPE';
      expect(() => f.ground(raw)).toThrow(
        'Scope comparison citation does not belong to a stated facet.',
      );
    },
  );
});
