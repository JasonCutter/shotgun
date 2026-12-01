import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  scopedTableObservations,
  SURFER_MEANING_VERIFIER_REVISION_V5 as V5,
  SURFER_MEANING_VERIFIER_REVISION_V6 as V6,
  type SurferMeaningVerificationWork,
} from '../../packages/contracts/src/surfer-meaning-verification.js';
import type { SurferCognitiveView } from '../../packages/contracts/src/surfer-cognition.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { SurferMeaningVerificationCodec } from '../../adapters/surfer-structure-extraction/src/meaning-verification.js';
import { meaningVerifierFixture } from '../helpers/surfer-meaning-verifier-fixture.js';

const base = new URL('../../docs/implementation/surfer-2026-10-27/execution/', import.meta.url);
const live = 'r2-08-meaning-v5-scope-live-evidence/live/';
const read = (file: string) => JSON.parse(readFileSync(new URL(file, base), 'utf8'));
const inputs = read('r2-08-meaning-v5-scope-holdout/inputs.json') as {
  id: string;
  target: SurferMeaningVerificationWork['target'] & { label: string };
  passages: [{ text: string }, { text: string }];
}[];
const events = readFileSync(new URL(live + 'transport.jsonl', base), 'utf8')
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line));
const archive = (id: string) => {
  const event = events.find((item) => item.caseId === id && item.event === 'BODY_ARCHIVED');
  return read(live + 'provider-responses/' + event.callId + '.json').choices[0].message
    .content as string;
};

function fixture(index: number, revision = V6, texts?: [string, string]) {
  const {
    target: { label, ...target },
    passages,
    id,
  } = inputs[index]!;
  const [origin, witness] = texts ?? [passages[0].text, passages[1].text];
  const f = meaningVerifierFixture({ revision, origin, witness });
  const { digest: _digest, ...work } = f.work;
  const next = {
    ...work,
    target,
    candidate: {
      ...work.candidate,
      field: target.field.name,
      label,
      questionSpan: { start: 0, end: label.length, quote: label },
    },
  };
  const codec = new SurferMeaningVerificationCodec(
    { ...next, digest: surferDigest(next) },
    revision,
  );
  const rawText = archive(id);
  return {
    ...f,
    codec,
    target,
    label,
    rawText,
    decode: (raw = rawText) =>
      codec.decode({ ...f.response, rawText: raw }, f.view, 'exec', f.profile),
  };
}

describe('v6 composite scope and exact facility setpoints', () => {
  it('preserves all three frozen v5 request digests', () => {
    const profile = read(live + 'profile.json');
    for (const entry of read(live + 'sealed-works.json')) {
      const input = inputs.find((item) => item.id === entry.caseId)!;
      const view = {
        viewDigest: entry.work.viewDigest,
        anchors: entry.work.selections.map((selection: { sourceId: string }, i: number) => ({
          source: { sourceId: selection.sourceId },
          rawLiteral: input.passages[i]!.text,
        })),
      } as SurferCognitiveView;
      expect(
        surferDigest(new SurferMeaningVerificationCodec(entry.work, V5).generation(view, profile)),
      ).toBe(entry.generationDigest);
    }
  });

  it('preserves both exact CSV rows and their values from the unmodified v5 archive', () => {
    const f = fixture(0);
    expect(f.decode()).toMatchObject({
      responseDigest: surferDigest(f.rawText),
      assessment: 'MODEL_UNRESOLVED',
      effect: 'NO_RULE_OR_KNOWLEDGE_CHANGE',
      scopeEvidence: { state: 'DIFFERENT_SCOPE', basis: 'EXACT_TABLE_ROWS' },
      scopedTableObservations: [
        {
          scopeLiteral: 'East depot',
          valueLiteral: '4.0',
          unit: '°C',
          rowCitation: { quote: 'East depot,Storage temperature,4.0,°C' },
        },
        {
          scopeLiteral: 'West depot',
          valueLiteral: '8.5',
          unit: '°C',
          rowCitation: { quote: 'West depot,Storage temperature,8.5,°C' },
        },
      ],
    });
    expect(JSON.parse(f.codec.generation(f.view, f.profile).prompt).facilitySetpoints).toHaveLength(
      2,
    );
    expect(fixture(0, V5).decode()).not.toHaveProperty('scopeEvidence');
  });

  it('combines the exact time and condition of different scopes without asserting contradiction', () => {
    expect(fixture(1, V5).decode()).toBeNull();
    const f = fixture(1);
    expect(f.decode()).toMatchObject({
      responseDigest: surferDigest(f.rawText),
      assessment: 'MODEL_UNRESOLVED',
      interpretationLimits: expect.arrayContaining(['DIFFERENT_SOURCE_SCOPES']),
      findings: {
        unitCitations: [
          { quote: 'the pump outlet pressure limit is 120 kPa' },
          { quote: 'the pump outlet pressure limit is 185 kPa' },
        ],
      },
      scopeEvidence: {
        state: 'DIFFERENT_SCOPE',
        basis: 'MODEL_CITATIONS',
        quotes: [
          { quote: 'During start-up with the bypass valve open' },
          { quote: 'During steady operation with the bypass valve closed' },
        ],
      },
    });
  });

  it('preserves the real same-scope conflict when entity, temperature and revision are covered', () => {
    expect(fixture(2, V5).decode()).toBeNull();
    const f = fixture(2);
    expect(f.decode()).toMatchObject({
      responseDigest: surferDigest(f.rawText),
      assessment: 'MODEL_CONTRADICTED_UNVERIFIED',
      scopeEvidence: {
        state: 'SAME_SCOPE',
        quotes: [
          { quote: 'Unit T-7 at 20 °C (revision R4)' },
          { quote: 'Unit T-7 at 20 °C (revision R4)' },
        ],
      },
      findings: {
        counterKinds: ['SEMANTIC_CONTRADICTION'],
        support: [
          { quote: 'maximum operating pressure is exactly 240 kPa' },
          { quote: 'maximum operating pressure is exactly 275 kPa' },
        ],
        counter: [{ quote: 'maximum operating pressure is exactly 275 kPa' }],
      },
    });
  });

  it('withholds a same-scope contradiction if the shared substring leaves other stated facets out', () => {
    const f = fixture(2);
    const raw = JSON.parse(f.rawText);
    raw.scopeComparison.quotes = ['P1', 'P2'].map((passageRef) => ({
      passageRef,
      quote: 'Unit T-7',
    }));
    expect(f.decode(JSON.stringify(raw))).toMatchObject({
      assessment: 'MODEL_UNRESOLVED',
      scopeEvidence: { state: 'NOT_ESTABLISHED', quotes: [] },
    });
  });

  it('rejects uncovered scope words and citations from the wrong Source', () => {
    const f = fixture(1);
    const raw = JSON.parse(f.rawText);
    raw.facets.condition.quotes[0].quote = 'the bypass valve open';
    expect(f.decode(JSON.stringify(raw))).toBeNull();
    raw.facets.condition.quotes[0].quote = 'with the bypass valve open';
    raw.scopeComparison.quotes[0].passageRef = 'P2';
    expect(f.decode(JSON.stringify(raw))).toBeNull();
  });

  it.each([
    ['same facility', 'east depot,Storage temperature,8.5,°C'],
    ['wrong unit', 'West depot,Storage temperature,8.5,°F'],
    ['wrong parameter', 'West depot,Air humidity,8.5,°C'],
    [
      'multiple rows',
      'West depot,Storage temperature,8.5,°C\nSouth depot,Storage temperature,6.0,°C',
    ],
  ])('withholds structural CSV evidence for %s', (_case, row) => {
    const texts: [string, string] = [
      inputs[0]!.passages[0].text,
      'Facility,Parameter,Setpoint,Unit\n' + row,
    ];
    const f = fixture(0, V6, texts);
    expect(scopedTableObservations(f.view, f.target, f.label)).toEqual([]);
  });
});
