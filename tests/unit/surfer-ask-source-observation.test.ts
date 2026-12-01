import { describe, expect, it } from 'vitest';
import { groundSurferSourceObservation } from '../../adapters/surfer-memory-query/src/ask-source-observation.js';
import type { SurferAskRule } from '../../packages/contracts/src/surfer-ask-memory.js';
import { SURFER_ENVIRONMENT_EXPOSURE_DOMAIN } from '../../packages/contracts/src/surfer-ask-observation.js';

const fields: SurferAskRule['fields'] = [
  { name: 'scenario', type: 'TEXT', unit: null },
  { name: 'pressure', type: 'NUMBER', unit: 'bar' },
];
const source = (id: string, body: string) => ({
  evidenceId: id,
  sourceId: id,
  sourceVersionId: id + '-v1',
  revisionId: id + '-revision',
  quote: [`Observation: ${id}`, 'Rule domain: hydraulic.pressure', body].join('\n'),
});
const ground = (question: string, ...records: ReturnType<typeof source>[]) =>
  groundSurferSourceObservation(question, 'hydraulic.pressure', fields, records);

describe('Ask Source observation grounding', () => {
  it('extracts the selected record without combining values from different records', () => {
    const day = source('shift-a', 'scenario: "day"\npressure: 11.50 bar');
    const night = source('shift-b', 'scenario: "night"\npressure: 8 bar');
    expect(ground('기록 shift-b의 적용 여부를 판단해줘.', day, night)).toMatchObject({
      features: { scenario: { value: 'night' }, pressure: { value: 8, unit: 'bar' } },
      reasons: [],
      observation: { records: [{ recordId: 'shift-b', evidenceId: 'shift-b' }] },
    });
    expect(ground('이 관측의 조건을 판단해줘.', day, night)).toMatchObject({
      features: {},
      reasons: ['AMBIGUOUS_SOURCE_OBSERVATION'],
    });
    expect(ground('이 원문에 나온 내용을 요약해줘.', day)).toBeUndefined();
  });

  it('withholds duplicate, wrong-unit and inexact values', () => {
    expect(
      ground(
        '이 관측의 적용 여부를 판정해줘.',
        source('a', 'scenario: "day"\npressure: 2 bar\npressure: 3 bar'),
      ),
    ).toMatchObject({
      features: { scenario: { value: 'day' } },
      reasons: ['CONFLICTING_SOURCE_PREMISE:pressure'],
    });
    for (const literal of ['2 kPa', '2.00000000000000001 bar'])
      expect(
        ground('이 관측을 판정해줘.', source('a', `scenario: "day"\npressure: ${literal}`)),
      ).toMatchObject({
        features: { scenario: { value: 'day' } },
        reasons: ['SOURCE_PREMISE_TYPE_OR_UNIT_MISMATCH:pressure'],
      });
  });

  it('reads report measurements using the requested operating mode and test kind', () => {
    const nonOperating = {
      ...source('storage', ''),
      quote: [
        '4.6.1 Non-Operating Environmental Tests',
        'Low Temperature Test',
        'The chamber temperature was lowered to -4°F and allowed to stabilize.',
        'High Temperature Test',
        'The chamber temperature was raised to 140°F and allowed to stabilize.',
      ].join('\n'),
    };
    const operating = {
      ...source('operating', ''),
      quote: [
        '4.6.2 Operating Environmental Tests',
        'Temperature/Power Variation Test',
        'The temperature inside the chamber and the voltage supplied to the hardware varied from 40°F to 100°F.',
      ].join('\n'),
    };
    const measuredFields = [
      { name: 'operatingMode', type: 'TEXT', unit: null },
      { name: 'testKind', type: 'TEXT', unit: null },
      { name: 'maximumTemperature', type: 'NUMBER', unit: 'degF' },
    ] satisfies SurferAskRule['fields'];
    const evaluate = (question: string, ...reports: ReturnType<typeof source>[]) =>
      groundSurferSourceObservation(
        question,
        SURFER_ENVIRONMENT_EXPOSURE_DOMAIN,
        measuredFields,
        reports,
      );
    expect(
      evaluate('등록 온도 규칙으로 비가동 고온 시험을 판정해줘.', operating, nonOperating),
    ).toMatchObject({
      features: {
        operatingMode: { value: 'NON_OPERATING' },
        testKind: { value: 'high-temperature' },
        maximumTemperature: { value: 140, unit: 'degF' },
      },
      reasons: [],
      observation: { records: [{ evidenceId: 'storage' }] },
    });
    expect(evaluate('등록 온도 규칙으로 가동 저온 시험을 판정해줘.', nonOperating)).toMatchObject({
      features: {},
      reasons: expect.arrayContaining(['ENVIRONMENTAL_SCOPE_NOT_FOUND']),
    });
    expect(
      evaluate('등록 온도 규칙으로 비가동 고온 시험의 180°F 이상 여부를 판정해줘.', nonOperating),
    ).toMatchObject({
      features: {},
      reasons: expect.arrayContaining(['ENVIRONMENTAL_QUESTION_CONDITIONS_UNRESOLVED']),
    });
    expect(evaluate('비가동 고온 시험을 판정해줘.', nonOperating)).toBeUndefined();
    const rounded = {
      ...nonOperating,
      quote: nonOperating.quote.replace('140°F', '140.00000000000000001°F'),
    };
    expect(evaluate('등록 온도 규칙으로 비가동 고온 시험을 판정해줘.', rounded)).toMatchObject({
      reasons: expect.arrayContaining(['SOURCE_PREMISE_TYPE_OR_UNIT_MISMATCH:maximumTemperature']),
    });
  });
});
