import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  SURFER_MEANING_VERIFIER_REVISION_V6 as V6,
  SURFER_MEANING_VERIFIER_REVISION_V7 as V7,
  type SurferMeaningVerificationWork,
} from '../../packages/contracts/src/surfer-meaning-verification.js';
import type { SurferCognitiveView } from '../../packages/contracts/src/surfer-cognition.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { SurferMeaningVerificationCodec } from '../../adapters/surfer-structure-extraction/src/meaning-verification.js';
import { meaningVerifierFixture } from '../helpers/surfer-meaning-verifier-fixture.js';

const base = new URL('../../docs/implementation/surfer-2026-10-27/execution/', import.meta.url);
const live = 'r2-08-meaning-v6-scope-live-evidence/live/';
const read = (file: string) => JSON.parse(readFileSync(new URL(file, base), 'utf8'));
const cases = read('r2-08-meaning-v6-scope-holdout/inputs.json') as {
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

function fixture(index: number, revision = V7, replaceWitness?: (text: string) => string) {
  const {
    id,
    passages,
    target: { label, ...target },
  } = cases[index]!;
  const witness = passages[1].text;
  const f = meaningVerifierFixture({
    revision,
    origin: passages[0].text,
    witness: replaceWitness?.(witness) ?? witness,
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

describe('v7 Korean operating-phase citations', () => {
  it('preserves all three frozen v6 request digests', () => {
    const profile = read(live + 'profile.json');
    for (const entry of read(live + 'sealed-works.json')) {
      const c = cases.find((item) => item.id === entry.caseId)!;
      const view = {
        viewDigest: entry.work.viewDigest,
        anchors: entry.work.selections.map((s: { sourceId: string }, i: number) => ({
          source: { sourceId: s.sourceId },
          anchorId: s.sourceId,
          position: { start: 0 },
          rawLiteral: c.passages[i]!.text,
        })),
      } as SurferCognitiveView;
      expect(
        surferDigest(new SurferMeaningVerificationCodec(entry.work, V6).generation(view, profile)),
      ).toBe(entry.generationDigest);
    }
  });

  it('restores both exact phases on the unchanged live Korean response', () => {
    const f = fixture(1);
    const old = f.decode(f.rawText, V6);
    const result = f.decode();
    expect(old).toMatchObject({
      scopeEvidence: {
        quotes: [{ quote: '우회 밸브가 열린 경우' }, { quote: '우회 밸브가 닫힌 경우' }],
      },
    });
    expect(result).toMatchObject({
      assessment: 'MODEL_UNRESOLVED',
      effect: 'NO_RULE_OR_KNOWLEDGE_CHANGE',
      responseDigest: surferDigest(f.rawText),
      interpretationLimits: expect.arrayContaining(['OPERATING_PHASE_FROM_SOURCE']),
      scopeEvidence: {
        state: 'DIFFERENT_SCOPE',
        basis: 'EXACT_OPERATING_CLAUSES',
        quotes: [
          { quote: '세정 단계에서 우회 밸브가 열린 경우', start: 0 },
          { quote: '정상 운전 단계에서 우회 밸브가 닫힌 경우', start: 0 },
        ],
      },
      findings: old!.findings,
    });
    expect(f.codec.generation(f.view, f.profile).systemInstruction).toContain(
      'quote both for each passage',
    );
  });

  it.each([
    [0, 'EXACT_TABLE_ROWS', 'MODEL_UNRESOLVED'],
    [2, 'MODEL_CITATIONS', 'MODEL_CONTRADICTED_UNVERIFIED'],
  ] as const)(
    'preserves archived case %s with basis %s and assessment %s',
    (index, basis, assessment) => {
      const f = fixture(index);
      const old = f.decode(f.rawText, V6);
      const next = f.decode();
      expect(next).toMatchObject({ assessment, findings: old!.findings, scopeEvidence: { basis } });
      expect(next?.findings).toEqual(old?.findings);
      if (old?.revision === 'surfer.meaning-cross-review.v2' && next?.revision === old.revision) {
        expect(next.scopeEvidence).toEqual(old.scopeEvidence);
        expect(next.scopedTableObservations).toEqual(old.scopedTableObservations);
      }
    },
  );

  it.each([
    ['same phase', (text: string) => text.replace('정상 운전', '세정')],
    ['different pump', (text: string) => text.replace('M-9', 'M-10')],
    ['different unit', (text: string) => text.replace('L/min', 'mL/min')],
    ['extra exception', (text: string) => text + ' 다만 점검 중에는 적용하지 않는다.'],
  ] as const)('withholds structural expansion for %s', (_case, replace) => {
    const f = fixture(1, V7, replace);
    const raw = JSON.parse(f.rawText, (_key, value) =>
      value?.passageRef === 'P2' && typeof value.quote === 'string' && _case !== 'extra exception'
        ? { ...value, quote: replace(value.quote) }
        : value,
    );
    expect(f.decode(JSON.stringify(raw))).toMatchObject({
      scopeEvidence: { basis: 'MODEL_CITATIONS' },
    });
  });

  it('withholds structural expansion when both passages cite the same valve state', () => {
    const f = fixture(1, V7, (text) => text.replace('닫힌 경우', '열린 경우'));
    expect(f.decode(f.rawText.replaceAll('닫힌 경우', '열린 경우'))).toMatchObject({
      scopeEvidence: { basis: 'MODEL_CITATIONS' },
    });
  });

  it('rejects an invented valve quote before expanding the scope', () => {
    const f = fixture(1);
    expect(
      f.decode(f.rawText.replaceAll('우회 밸브가 열린 경우', '우회 밸브가 파손된 경우')),
    ).toBeNull();
  });
});
