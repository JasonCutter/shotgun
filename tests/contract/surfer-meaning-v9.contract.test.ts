import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  SURFER_MEANING_VERIFIER_REVISION_V8 as V8,
  SURFER_MEANING_VERIFIER_REVISION_V9 as V9,
  type SurferMeaningVerificationWork,
} from '../../packages/contracts/src/surfer-meaning-verification.js';
import type { SurferCognitiveView } from '../../packages/contracts/src/surfer-cognition.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { SurferMeaningVerificationCodec } from '../../adapters/surfer-structure-extraction/src/meaning-verification.js';
import { meaningVerifierFixture } from '../helpers/surfer-meaning-verifier-fixture.js';

const base = new URL('../../docs/implementation/surfer-2026-10-27/execution/', import.meta.url);
const live = 'r2-08-meaning-v8-freeform-live-evidence/live/';
const read = (file: string) => JSON.parse(readFileSync(new URL(file, base), 'utf8'));
const cases = read('r2-08-meaning-v8-freeform-holdout/inputs.json') as {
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

function fixture(index: number, revision = V9) {
  const {
    id,
    passages,
    target: { label, ...target },
  } = cases[index]!;
  const f = meaningVerifierFixture({
    revision,
    origin: passages[0].text,
    witness: passages[1].text,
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

describe('v9 comparison qualifiers and counter classification', () => {
  it('preserves the three frozen v8 freeform request digests', () => {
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
        surferDigest(new SurferMeaningVerificationCodec(entry.work, V8).generation(view, profile)),
      ).toBe(entry.generationDigest);
    }
  });

  it('preserves both common handover qualifiers and the distinguishing conditions from the unchanged archive', () => {
    const f = fixture(0);
    const original = f.decode(f.rawText, V8);
    expect(original).toMatchObject({
      findings: { counterKinds: ['SEMANTIC_CONTRADICTION', 'SEMANTIC_CONTRADICTION'] },
    });
    const replay = f.decode();
    expect(replay).toMatchObject({
      assessment: 'MODEL_UNRESOLVED',
      responseDigest: surferDigest(f.rawText),
      effect: 'NO_RULE_OR_KNOWLEDGE_CHANGE',
      findings: {
        counter: original!.findings.counter,
        counterKinds: ['SCOPE_LIMITATION', 'SCOPE_LIMITATION'],
      },
      reportedCounterKinds: ['SEMANTIC_CONTRADICTION', 'SEMANTIC_CONTRADICTION'],
      scopeEvidence: {
        state: 'DIFFERENT_SCOPE',
        quotes: [
          { sourceId: f.view.anchors[0]!.source.sourceId, quote: '야간 교대에' },
          { sourceId: f.view.anchors[1]!.source.sourceId, quote: '야간 교대에' },
          {
            sourceId: f.view.anchors[0]!.source.sourceId,
            quote: '자동 운전 중이고 수동 전환 요청이 들어오지 않은 경우에만 적용한다',
          },
          {
            sourceId: f.view.anchors[1]!.source.sourceId,
            quote: '자동 운전 중이고 수동 전환 요청이 들어온 경우에만 적용한다',
          },
        ],
      },
    });
    expect(f.codec.generation(f.view, f.profile).systemInstruction).toContain(
      'cite the shared operating time and conditions',
    );
  });

  it('preserves the exception and reports scope limitations in the unchanged exception archive', () => {
    const f = fixture(2);
    const original = f.decode(f.rawText, V8);
    const replay = f.decode();
    expect(replay).toMatchObject({
      assessment: 'MODEL_UNRESOLVED',
      responseDigest: surferDigest(f.rawText),
      findings: {
        counterKinds: ['SCOPE_LIMITATION', 'SCOPE_LIMITATION'],
        counter: original!.findings.counter,
        facets: { exception: original!.findings.facets.exception },
        unitAssessment: 'UNRESOLVED',
      },
      reportedCounterKinds: ['SEMANTIC_CONTRADICTION', 'SEMANTIC_CONTRADICTION'],
    });
  });

  it('retains the exact same-scope conflict from the checklist archive', () => {
    const f = fixture(1);
    const original = f.decode(f.rawText, V8);
    const replay = f.decode();
    expect(replay).toMatchObject({
      assessment: 'MODEL_CONTRADICTED_UNVERIFIED',
      findings: original!.findings,
      scopeEvidence: { state: 'SAME_SCOPE' },
    });
    expect(replay).not.toHaveProperty('reportedCounterKinds');
  });

  it('withholds a value-only counter that has no comparison qualifier', () => {
    const f = fixture(0);
    const raw = JSON.parse(f.rawText);
    raw.counter[0].quote = '16 L/min';
    expect(f.decode(JSON.stringify(raw))).toMatchObject({
      assessment: 'MODEL_UNRESOLVED',
      findings: { counterKinds: ['UNRESOLVED', 'SCOPE_LIMITATION'] },
      reportedCounterKinds: ['SEMANTIC_CONTRADICTION', 'SEMANTIC_CONTRADICTION'],
      interpretationLimits: expect.arrayContaining(['UNRESOLVED_COUNTER_KIND']),
    });
  });

  it('withholds counters when a different-scope claim uses identical comparison wording', () => {
    const f = fixture(1);
    const raw = JSON.parse(f.rawText);
    raw.scopeComparison.state = 'DIFFERENT_SCOPE';
    raw.counter = raw.facets.condition.quotes.map(
      (quote: { passageRef: string; quote: string }) => ({
        ...quote,
        kind: 'SEMANTIC_CONTRADICTION',
      }),
    );
    expect(f.decode(JSON.stringify(raw))).toMatchObject({
      assessment: 'MODEL_UNRESOLVED',
      findings: { counterKinds: ['UNRESOLVED', 'UNRESOLVED'] },
    });
  });

  it('leaves existing scope limitations without a duplicate model classification', () => {
    const f = fixture(0);
    const raw = JSON.parse(f.rawText);
    for (const counter of raw.counter) counter.kind = 'SCOPE_LIMITATION';
    const replay = f.decode(JSON.stringify(raw));
    expect(replay).toMatchObject({
      findings: { counterKinds: ['SCOPE_LIMITATION', 'SCOPE_LIMITATION'] },
      scopeEvidence: { state: 'DIFFERENT_SCOPE' },
    });
    expect(replay).not.toHaveProperty('reportedCounterKinds');
  });

  it('keeps additional exact time citations beyond the four raw comparison entries', () => {
    const f = fixture(0);
    const raw = JSON.parse(f.rawText);
    raw.facets.time.quotes.push(
      { passageRef: 'P1', quote: '야간 인계 메모' },
      { passageRef: 'P2', quote: '야간 인계 메모' },
    );
    const replay = f.decode(JSON.stringify(raw));
    expect(replay?.revision).toBe('surfer.meaning-cross-review.v2');
    if (replay?.revision === 'surfer.meaning-cross-review.v2')
      expect(replay.scopeEvidence?.quotes).toHaveLength(6);
  });
});
