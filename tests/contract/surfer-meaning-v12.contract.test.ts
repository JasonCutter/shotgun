import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  SURFER_MEANING_VERIFIER_REVISION_V11 as V11,
  SURFER_MEANING_VERIFIER_REVISION_V12 as V12,
  groundSurferMeaningVerificationV12,
  surferMeaningVerificationSchema,
  type SurferMeaningVerificationWork,
} from '../../packages/contracts/src/surfer-meaning-verification.js';
import type { SurferCognitiveView } from '../../packages/contracts/src/surfer-cognition.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { SurferMeaningVerificationCodec } from '../../adapters/surfer-structure-extraction/src/meaning-verification.js';
import { meaningVerifierFixture } from '../helpers/surfer-meaning-verifier-fixture.js';

const base = new URL('../../docs/implementation/surfer-2026-10-27/execution/', import.meta.url);
const live = 'r2-08-meaning-v11-value-scope-live-evidence/live/';
const read = (file: string) => JSON.parse(readFileSync(new URL(file, base), 'utf8'));
const cases = read('r2-08-meaning-v11-value-scope-holdout/inputs.json') as {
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
  revision = V12,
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
      groundSurferMeaningVerificationV12(raw, f.view, target, label),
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

describe('v12 complete scope evidence', () => {
  it('preserves the three archived v11 generation digests and only expands comparison quotes', () => {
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
        surferDigest(new SurferMeaningVerificationCodec(entry.work, V11).generation(view, profile)),
      ).toBe(entry.generationDigest);
    }
    const v11 = surferMeaningVerificationSchema(V11);
    const v12 = surferMeaningVerificationSchema(V12);
    expect(v11.properties.scopeComparison).toMatchObject({
      properties: { quotes: { maxItems: 4 } },
    });
    expect(v12.properties.scopeComparison).toMatchObject({
      properties: { quotes: { maxItems: 8 } },
    });
    expect(v12.properties.unitCitations).toEqual(v11.properties.unitCitations);
  });

  it.each([
    [0, ['이송 속도는 36 m/min이다', '14 m/min']],
    [1, ['대기 시간은 25 min이다', '대기 시간을 8 min으로 설정한다']],
  ] as const)('grounds repeated unit settings from archived case %i', (index, quotes) => {
    const f = fixture(index);
    expect(f.decode(f.rawText, V11)).toMatchObject({ findings: { unitAssessment: 'UNRESOLVED' } });
    const current = f.decode();
    expect(current).toMatchObject({
      assessment: 'MODEL_UNRESOLVED',
      responseDigest: surferDigest(f.rawText),
      effect: 'NO_RULE_OR_KNOWLEDGE_CHANGE',
      findings: {
        unitAssessment: 'MATCH',
        counterKinds: ['SCOPE_LIMITATION', 'SCOPE_LIMITATION'],
        unitCitations: quotes.map((quote, i) => {
          const anchor = f.view.anchors[i]!;
          const start =
            anchor.position.start +
            Array.from(anchor.rawLiteral.slice(0, anchor.rawLiteral.indexOf(quote))).length;
          return {
            quote,
            anchorDigest: anchor.digest,
            start,
            end: start + Array.from(quote).length,
          };
        }),
      },
      scopeEvidence: { state: 'DIFFERENT_SCOPE' },
    });
    if (index === 1)
      expect(f.ground().scopeEvidence?.quotes.map((citation) => citation.quote)).toEqual(
        expect.arrayContaining([
          '교차 확인 중에는 25 min을 적용하지 않는다',
          '교차 확인이 끝나면 8 min을 적용하지 않는다',
        ]),
      );
  });

  it('grounds six comparison citations and derives the shared subject from the referenced condition', () => {
    const f = fixture(2);
    expect(f.decode(f.rawText, V11)).toBeNull();
    const result = f.decode();
    expect(result).toMatchObject({
      responseDigest: surferDigest(f.rawText),
      assessment: 'MODEL_CONTRADICTED_UNVERIFIED',
      effect: 'NO_RULE_OR_KNOWLEDGE_CHANGE',
      scopeEvidence: { state: 'SAME_SCOPE' },
      interpretationLimits: expect.arrayContaining(['SUBJECT_FROM_SCOPE_REFERENCED_VALUE']),
      findings: {
        counterKinds: ['SEMANTIC_CONTRADICTION', 'SEMANTIC_CONTRADICTION'],
        unitCitations: [{ quote: '48 kg' }, { quote: '57 kg' }],
        facets: { subject: { quotes: [{ quote: '분류대 J-5' }, { quote: '분류대 J-5' }] } },
      },
    });
    expect(f.ground().scopeEvidence?.quotes).toHaveLength(6);
  });

  it('withholds the repeated unit when the value quote is followed by an unquoted negation', () => {
    const f = fixture(0, V12, (text) =>
      text.replace('36 m/min이다.', '36 m/min이다 라고 하지 않는다.'),
    );
    expect(f.ground().findings.unitAssessment).toBe('UNRESOLVED');
  });

  it('withholds the repeated unit when a different condition intervenes before the setting', () => {
    const f = fixture(0, V12, (text) =>
      text.replace('있으면 이송', '있으면 단독 점검 중에만 이송'),
    );
    expect(f.ground().findings.unitAssessment).toBe('UNRESOLVED');
  });

  it('does not infer a shared subject across uncited text', () => {
    const f = fixture(2, V12, (text) =>
      text.replace('- 위 조건의', '- 다른 설비에도 별도 기준이 있다.\n- 위 조건의'),
    );
    const result = f.ground();
    expect(result.assessment).toBe('MODEL_UNRESOLVED');
    expect(result.scopeEvidence?.state).toBe('NOT_ESTABLISHED');
  });

  it('keeps the scope comparison strictly bounded and rejects repeated citations', () => {
    const f = fixture(2);
    const raw = JSON.parse(f.rawText);
    const [first] = raw.scopeComparison.quotes;
    raw.scopeComparison.quotes.push(first);
    expect(() => f.ground(raw)).toThrow('Repeated review quote.');
    raw.scopeComparison.quotes.push(first, first);
    expect(() => f.ground(raw)).toThrow('Invalid bounded review citations.');
  });

  it('preserves recovery when the v10 response mixes value statements into scope citations', () => {
    const prefix = 'r2-08-meaning-v10-paired-scope';
    const original = read(prefix + '-holdout/inputs.json')[2];
    const archived = read(prefix + '-live-evidence/live/scope-diagnosis.json').rows[2];
    const transport = readFileSync(
      new URL(prefix + '-live-evidence/live/transport.jsonl', base),
      'utf8',
    )
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    const record = transport.find(
      (entry) => entry.caseId === original.id && entry.event === 'BODY_ARCHIVED',
    );
    expect(record.bodyDigest).toBe(archived.bodyDigest);
    const raw = JSON.parse(
      read(prefix + '-live-evidence/live/provider-responses/' + record.callId + '.json').choices[0]
        .message.content,
    );
    const f = meaningVerifierFixture({
      revision: V12,
      origin: original.passages[0].text,
      witness: original.passages[1].text,
    });
    const result = groundSurferMeaningVerificationV12(
      raw,
      f.view,
      original.target,
      original.target.label,
    );
    expect(result.findings.unitCitations.map((quote) => quote.quote)).toEqual([
      '작업 유량은 41 L/min이다',
      '12 L/min',
    ]);
    expect(result.scopeEvidence?.state).toBe('DIFFERENT_SCOPE');
  });
});
