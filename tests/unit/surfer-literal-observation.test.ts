import { describe, it, expect } from 'vitest';
import {
  ExactSurferLiteralNormalization,
  parseSurferLiteral,
  buildSurferObservationAnchor,
} from '../../modules/surfer-core/src/cognition.js';
import { cognitiveFixture } from '../helpers/surfer-cognitive-fixture.js';

describe('Surfer literal observation and exact normalization', () => {
  it('preserves raw 3000 g separately from exact normalized 3 kg', () => {
    const f = cognitiveFixture();
    expect(f.anchor.rawLiteral).toBe('3000 g');
    expect(f.anchor.observed).toMatchObject({
      kind: 'NUMBER',
      decimal: '3000',
      unit: 'g',
      precision: { digits: 4, scale: 0, interpretation: 'LEXICAL_ONLY' },
    });
    expect(f.anchor.normalization).toMatchObject({
      state: 'RESOLVED',
      normalizedValue: '3',
      normalizedUnit: 'kg',
      conversion: { numerator: '1', denominator: '1000', rounding: 'EXACT' },
    });
  });
  it('round-trips Unicode positions across emoji and rejects UTF-16 offsets or foreign Evidence', () => {
    const f = cognitiveFixture();
    expect(f.anchor.position.start).toBe(6);
    expect(() =>
      buildSurferObservationAnchor(f.material, f.basis, { ...f.selection, end: 9999 }),
    ).toThrow('Unicode');
    expect(() =>
      buildSurferObservationAnchor(f.material, f.basis, { ...f.selection, evidenceId: 'other' }),
    ).toThrow('lineage');
  });
  it('performs decimal conversion without binary floating rounding and preserves original precision', () => {
    const n = new ExactSurferLiteralNormalization();
    expect(n.normalize(parseSurferLiteral('0.10 g'), 'mg').normalizedValue).toBe('100');
    expect(n.normalize(parseSurferLiteral('12345678901234567890 g'), 'kg').normalizedValue).toBe(
      '12345678901234567.89',
    );
    expect(parseSurferLiteral('-0.20 g')).toMatchObject({
      decimal: '-0.20',
      precision: { digits: 3, scale: 2 },
    });
    const observed = parseSurferLiteral('1.20 g');
    if (observed.kind !== 'NUMBER') throw new Error('Numeric fixture expected');
    expect(() =>
      n.normalize({ ...observed, precision: { ...observed.precision, scale: 1 } }, 'mg'),
    ).toThrow('precision');
  });
  it('keeps dimension, missing-unit, offset and nonterminating conversions unresolved', () => {
    const n = new ExactSurferLiteralNormalization();
    expect(n.normalize(parseSurferLiteral('1 m'), 'kg').reason).toBe('DIMENSION_MISMATCH');
    expect(n.normalize(parseSurferLiteral('1'), 'kg').reason).toBe('MISSING_SOURCE_UNIT');
    expect(n.normalize(parseSurferLiteral('20 Cel'), 'K').reason).toBe('UNSUPPORTED_UNIT');
    expect(n.normalize(parseSurferLiteral('1 s'), 'min').state).toBe('UNRESOLVED');
    expect(n.normalize(parseSurferLiteral('60 s'), 'min').normalizedValue).toBe('1');
  });
  it('does not confuse a negative number with sentence polarity or a condition with a scalar', () => {
    expect(parseSurferLiteral('-1')).toMatchObject({ kind: 'NUMBER', decimal: '-1' });
    expect(parseSurferLiteral('-1')).not.toHaveProperty('polarity');
    expect(parseSurferLiteral('not 1')).toMatchObject({ kind: 'UNMODELED' });
    expect(parseSurferLiteral('if x then true')).toMatchObject({ kind: 'UNMODELED' });
  });
  it('handles only explicit boolean/string/date literals and validates calendar dates', () => {
    expect(parseSurferLiteral('false')).toEqual({ kind: 'BOOLEAN', value: false });
    expect(parseSurferLiteral('"hello"')).toEqual({ kind: 'TEXT', value: 'hello' });
    expect(parseSurferLiteral('2024-02-29')).toMatchObject({ kind: 'DATE' });
    expect(parseSurferLiteral('2023-02-29')).toMatchObject({
      kind: 'UNMODELED',
      reason: 'INVALID_CALENDAR_DATE',
    });
  });
  it('rejects locale/exponent/oversized precision rather than silently changing the observed number', () => {
    expect(parseSurferLiteral('3,000 g')).toMatchObject({
      kind: 'UNMODELED',
      reason: 'AMBIGUOUS_NUMBER_FORMAT',
    });
    expect(parseSurferLiteral('1e3 g')).toMatchObject({ kind: 'UNMODELED' });
    expect(parseSurferLiteral('1'.repeat(39))).toMatchObject({ kind: 'UNMODELED' });
    expect(() => parseSurferLiteral('1'.repeat(2049))).toThrow('bounded');
  });
  it('detects modified SourceMap or Evidence instead of trusting matching IDs', () => {
    const f = cognitiveFixture(),
      m = structuredClone(f.material);
    (m.evidence[0]!.quote as { exact: string }).exact = m.evidence[0]!.quote.exact.replace(
      '3000',
      '4000',
    );
    expect(() => buildSurferObservationAnchor(m, f.basis, f.selection)).toThrow('mismatch');
    const normalizer = new ExactSurferLiteralNormalization();
    // A replacement must preserve the requested target, not just return a valid envelope.
    expect(() =>
      buildSurferObservationAnchor(f.material, f.basis, f.selection, {
        revision: normalizer.revision,
        normalize: (o) => normalizer.normalize(o, 'mg'),
      }),
    ).toThrow('unit/revision');
  });
});
