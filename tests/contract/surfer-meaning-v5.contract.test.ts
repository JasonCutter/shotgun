import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  decodeSurferMeaningVerificationWork,
  scopedDatumObservations,
  SURFER_MEANING_VERIFIER_REVISION_V4 as V4,
  SURFER_MEANING_VERIFIER_REVISION_V5 as V5,
  type SurferMeaningVerificationWork,
} from '../../packages/contracts/src/surfer-meaning-verification.js';
import type { SurferCognitiveView } from '../../packages/contracts/src/surfer-cognition.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { SurferMeaningVerificationCodec } from '../../adapters/surfer-structure-extraction/src/meaning-verification.js';
import { meaningVerifierFixture } from '../helpers/surfer-meaning-verifier-fixture.js';

const base = new URL('../../docs/implementation/surfer-2026-10-27/execution/', import.meta.url);
const holdout = 'r2-08-meaning-v4-holdout/';
const live = 'r2-08-meaning-v4-live-evidence/live/';
const read = (file: string) => JSON.parse(readFileSync(new URL(file, base), 'utf8'));
const inputs = read(holdout + 'inputs.json');
const archived = inputs.find((item: { id: string }) => item.id === 'V4P03-noaa-station-scope');
const [first, second] = archived.passages.map((item: { text: string }) => item.text) as [
  string,
  string,
];
const events = readFileSync(new URL(live + 'transport.jsonl', base), 'utf8')
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line));
const body = events.find(
  (event) => event.caseId === archived.id && event.event === 'BODY_ARCHIVED',
);
const rawText = read(live + 'provider-responses/' + body.callId + '.json').choices[0].message
  .content as string;
const target = {
  domain: archived.target.domain,
  description: archived.target.description,
  field: archived.target.field,
} as SurferMeaningVerificationWork['target'];
const label = archived.target.label as string;

function fixture(revision = V5, origin = first, witness = second) {
  const f = meaningVerifierFixture({ revision, origin, witness });
  const { digest: _previous, ...work } = f.work;
  const next = {
    ...work,
    target,
    candidate: {
      ...work.candidate,
      label,
      field: target.field.name,
      questionSpan: { start: 0, end: label.length, quote: label },
    },
  };
  const codec = new SurferMeaningVerificationCodec(
    decodeSurferMeaningVerificationWork({ ...next, digest: surferDigest(next) }),
    revision,
  );
  return { ...f, codec };
}

describe('V5 explicit station datum scopes', () => {
  it('preserves the three sealed v4 generation digests', () => {
    const profile = read(live + 'profile.json');
    const works = read(live + 'sealed-works.json') as {
      caseId: string;
      work: SurferMeaningVerificationWork;
      generationDigest: string;
    }[];
    expect(works).toHaveLength(3);
    for (const entry of works) {
      const input = inputs.find((item: { id: string }) => item.id === entry.caseId);
      const view = {
        viewDigest: entry.work.viewDigest,
        anchors: entry.work.selections.map((selection, index) => ({
          source: { sourceId: selection.sourceId },
          rawLiteral: input.passages[index].text,
        })),
      } as SurferCognitiveView;
      expect(
        surferDigest(new SurferMeaningVerificationCodec(entry.work, V4).generation(view, profile)),
      ).toBe(entry.generationDigest);
    }
  });

  it('retains both station values and exact citations when replaying the unmodified archived output', () => {
    const previous = fixture(V4);
    expect(
      previous.codec.decode(
        { ...previous.response, rawText },
        previous.view,
        'exec',
        previous.profile,
      ),
    ).toBeNull();
    const f = fixture();
    const result = f.codec.decode({ ...f.response, rawText }, f.view, 'exec', f.profile);
    expect(result).toMatchObject({
      responseDigest: surferDigest(rawText),
      producer: { promptRevision: V5 },
      assessment: 'MODEL_UNRESOLVED',
      findings: { relation: 'UNRESOLVED' },
      interpretationLimits: expect.arrayContaining(['DISTINCT_STATION_DATUM_SCOPES']),
      scopedDatumComparison: {
        reportedRelation: 'EQUIVALENT',
        observations: [
          {
            stationId: '9414290',
            valueLiteral: '5.98',
            unit: 'feet',
            valueCitation: { quote: '"value": 5.98' },
          },
          {
            stationId: '8518750',
            valueLiteral: '3.29',
            unit: 'feet',
            valueCitation: { quote: '"value": 3.29' },
          },
        ],
      },
    });
  });

  it('provides bounded exact station context, including negative values and trailing zeros', () => {
    const f = fixture(V5, first.replace('5.98', '-0.010'));
    const generation = f.codec.generation(f.view, f.profile);
    expect(JSON.parse(generation.prompt).stationObservations).toEqual([
      { passageRef: 'P1', stationId: '9414290', valueLiteral: '-0.010', unit: 'feet' },
      { passageRef: 'P2', stationId: '8518750', valueLiteral: '3.29', unit: 'feet' },
    ]);
  });

  it.each([
    ['same station ID', second.replace('8518750', '9414290')],
    ['different field description', second.replace('Mean Lower-Low Water', 'Mean Low Water')],
    ['different unit', second.replace('feet', 'meters')],
    [
      'lookalike host',
      second.replace('api.tidesandcurrents.noaa.gov', 'api.tidesandcurrents.noaa.gov.invalid'),
    ],
    ['duplicate value line', second + '\n"value": 4'],
  ])('keeps strict grounding for %s', (_name, witness) => {
    const f = fixture(V5, first, witness);
    expect(scopedDatumObservations(f.view, target, label)).toEqual([]);
    expect(JSON.parse(f.codec.generation(f.view, f.profile).prompt)).not.toHaveProperty(
      'stationObservations',
    );
    expect(f.codec.decode({ ...f.response, rawText }, f.view, 'exec', f.profile)).toBeNull();
  });

  it('rejects fabricated model quotations even when the selected records have valid station identities', () => {
    const f = fixture();
    const forged = JSON.stringify({
      ...JSON.parse(rawText),
      support: [{ passageRef: 'P1', quote: 'No such observation.' }],
    });
    expect(
      f.codec.decode({ ...f.response, rawText: forged }, f.view, 'exec', f.profile),
    ).toBeNull();
  });
});
