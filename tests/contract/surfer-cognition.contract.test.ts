import { describe, it, expect } from 'vitest';
import {
  decodeSurferObservationAnchor,
  decodeSurferObservationSelections,
  decodeSurferSemanticFrameProposal,
  decodeSurferCognitiveRouteRequest,
} from '../../packages/contracts/src/surfer-cognition.js';
import { cognitiveFixture } from '../helpers/surfer-cognitive-fixture.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { prepareSurferObservationAnchor, validateSurferFrameGrounding } from '../../modules/surfer-core/src/cognition.js';

describe('Surfer observation/frame/routing codecs', () => {
  it('round-trips versioned observations and keeps semantic assessment unverified', () => {
    const f = cognitiveFixture();
    expect(decodeSurferObservationAnchor(f.anchor)).toEqual(f.anchor);
    expect(f.anchor.semanticAssessment).toBe('NOT_EVALUATED');
    expect(f.anchor.observed).not.toHaveProperty('polarity');
  });
  it('rejects injected authority/completeness/confidence fields rather than coercing them', () => {
    const f = cognitiveFixture();
    expect(() => decodeSurferObservationAnchor({ ...f.anchor, validated: true })).toThrow();
    expect(() => decodeSurferSemanticFrameProposal({ ...f.frame, complete: true })).toThrow();
    expect(() =>
      decodeSurferCognitiveRouteRequest({ ...f.request, hasValidAccess: true }),
    ).toThrow();
  });
  it('rejects unknown versions, missing units, partial normalization shapes and digest tampering', () => {
    const f = cognitiveFixture();
    expect(() => decodeSurferObservationAnchor({ ...f.anchor, schemaVersion: '2.0.0' })).toThrow();
    expect(() =>
      decodeSurferObservationAnchor({
        ...f.anchor,
        normalization: { state: 'RESOLVED', normalizedUnit: 'kg' },
      }),
    ).toThrow();
    expect(() => decodeSurferObservationAnchor({ ...f.anchor, rawLiteral: '3 kg' })).toThrow(
      'digest',
    );
  });
  it('requires bounded nonempty Unicode selections and denies hidden getters', () => {
    const f = cognitiveFixture();
    expect(() =>
      decodeSurferObservationSelections({
        schemaVersion: '1.0.0',
        selections: [{ ...f.selection, end: f.selection.start }],
      }),
    ).toThrow();
    expect(() =>
      decodeSurferObservationSelections({
        get schemaVersion() {
          throw new Error('getter must not run');
        },
      }),
    ).toThrow('accessors');
  });
  it('reuses verified root evidence across selections without changing Unicode offsets or accepting another evidence ID', () => {
    const f = cognitiveFixture('😀 α 3000 g 𐐷 β', '3000 g');
    const anchor = prepareSurferObservationAnchor(f.material, f.basis);
    expect(anchor(f.selection)).toEqual(f.anchor);
    const literal = anchor({ ...f.selection, start: 11, end: 12, targetUnit: null });
    expect(literal.rawLiteral).toBe('𐐷');
    expect(literal.source.evidenceDigest).toBe(f.anchor.source.evidenceDigest);
    expect(() => anchor({ ...f.selection, evidenceId: 'unavailable' })).toThrow('lineage mismatch');
  });
  it('binds every semantic field to the actual anchors and current source view', () => {
    const f = cognitiveFixture();
    expect(validateSurferFrameGrounding(f.frame, [f.anchor], f.view.viewDigest)).toEqual(f.frame);
    expect(() =>
      validateSurferFrameGrounding(
        { ...f.frame, viewDigest: surferDigest('other') },
        [f.anchor],
        f.view.viewDigest,
      ),
    ).toThrow('current');
    const bad = structuredClone(f.frame);
    bad.fields[0] = {
      name: 'SUBJECT',
      state: 'RESOLVED',
      value: 'forged',
      anchorRefs: [{ anchorId: 'foreign', revision: 1, digest: surferDigest('foreign') }],
    };
    expect(() => validateSurferFrameGrounding(bad, [f.anchor], f.view.viewDigest)).toThrow(
      'outside',
    );
  });
  it('distinguishes missing, genuinely ambiguous and unmodeled fields without inventing values', () => {
    const f = cognitiveFixture(),
      ref = f.frame.anchorRefs[0]!;
    const proposal = {
      ...f.frame,
      fields: [
        { name: 'SUBJECT', state: 'MISSING', reason: 'unknown subject', anchorRefs: [] },
        {
          name: 'POLARITY',
          state: 'AMBIGUOUS',
          candidates: [
            { value: 'POSITIVE', anchorRefs: [ref] },
            { value: 'NEGATIVE', anchorRefs: [ref] },
          ],
        },
        {
          name: 'TIME',
          state: 'UNMODELED',
          reason: 'unsupported temporal expression',
          anchorRefs: [ref],
        },
      ],
    };
    expect(decodeSurferSemanticFrameProposal(proposal).fields).toHaveLength(3);
    const duplicate = { ...f.frame, fields: [f.frame.fields[0], f.frame.fields[0]] };
    expect(() => validateSurferFrameGrounding(duplicate, [f.anchor], f.view.viewDigest)).toThrow();
  });
  it('preserves typed selector families and rejects a page selector missing its page', () => {
    const selectors = [
      { type: 'PageSelector' as const, page: 2 },
      {
        type: 'BoundingBoxSelector' as const,
        page: 2,
        x: 1,
        y: 2,
        width: 3,
        height: 4,
        unit: 'pt' as const,
      },
      { type: 'CellSelector' as const, sheet: 'S', cell: 'A1', row: 1, column: 1 },
      { type: 'ShapeSelector' as const, slide: 1, shapeId: 'shape-1' },
      { type: 'CssSelector' as const, value: '#x' },
      { type: 'MarkdownHeadingContext' as const, value: '조건' },
    ];
    const f = cognitiveFixture(undefined, undefined, undefined, selectors);
    expect(f.anchor.selectors).toEqual(selectors);
    const { digest: _digest, ...content } = f.anchor;
    const bad = { ...content, selectors: [{ type: 'PageSelector' }] };
    expect(() => decodeSurferObservationAnchor({ ...bad, digest: surferDigest(bad) })).toThrow();
  });
});
