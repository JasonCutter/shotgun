import replay from '../fixtures/surfer-meaning-v4-replay.json';
import { expectArchivedMeaningPrompts } from '../helpers/surfer-meaning-replay-fixture.js';
import { describe, expect, it } from 'vitest';
import {
  groundSurferMeaningVerificationV4,
  SURFER_MEANING_VERIFIER_REVISION_V3 as V3,
  SURFER_MEANING_VERIFIER_REVISION_V4 as V4,
} from '../../packages/contracts/src/surfer-meaning-verification.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import {
  meaningReviewWireV2,
  meaningVerifierFixture,
} from '../helpers/surfer-meaning-verifier-fixture.js';

const inputs = replay.cases;
const noScope = { state: 'NOT_ESTABLISHED', quotes: [] };
const quote = (passageRef: string, text: string) => ({ passageRef, quote: text });
const unstated = { state: 'UNSTATED', reason: 'Not stated in selected passages.', quotes: [] };

function archived(id: string) {
  const input = inputs.find((item) => item.id === id)!;
  const rawText = replay.responses[id as keyof typeof replay.responses];
  return { passages: input.passages, rawText, raw: JSON.parse(rawText) };
}

describe('V4 exact citations and scope comparison', () => {
  it('preserves the archived v3 generation with a test binding', () => {
    expectArchivedMeaningPrompts(V3, inputs, replay.sealed);
  });

  it('withholds the archived ungrounded unit and cross-scope counter without rewriting other findings', () => {
    const original = archived('PUB05-sector-scope');
    const [first, second] = original.passages.map((p: { text: string }) => p.text);
    const previous = meaningVerifierFixture({ revision: V3, origin: first, witness: second });
    expect(
      previous.codec.decode(
        { ...previous.response, rawText: original.rawText },
        previous.view,
        'exec',
        previous.profile,
      ),
    ).toBeNull();
    const current = meaningVerifierFixture({ revision: V4, origin: first, witness: second });
    const raw = {
      ...original.raw,
      scopeComparison: { state: 'DIFFERENT_SCOPE', quotes: original.raw.facets.subject.quotes },
    };
    const rawText = JSON.stringify(raw);
    const result = current.codec.decode(
      { ...current.response, rawText },
      current.view,
      'exec',
      current.profile,
    );
    expect(result).toMatchObject({
      producer: { promptRevision: V4 },
      responseDigest: surferDigest(rawText),
      assessment: 'MODEL_UNRESOLVED',
      findings: {
        relation: 'DISTINCT',
        unitAssessment: 'UNRESOLVED',
        unitCitations: [],
        counterKinds: ['SEMANTIC_CONTRADICTION', 'SEMANTIC_CONTRADICTION'],
      },
      interpretationLimits: expect.arrayContaining([
        'UNIT_CITATION_UNGROUNDED',
        'DIFFERENT_SOURCE_SCOPES',
      ]),
    });
  });

  it('withholds a same-scope claim that quotes different applicability terms', () => {
    const { passages, raw } = archived('PUB05-sector-scope');
    const f = meaningVerifierFixture({
      revision: V4,
      origin: passages[0]!.text,
      witness: passages[1]!.text,
    });
    const result = groundSurferMeaningVerificationV4(
      {
        ...raw,
        scopeComparison: { state: 'SAME_SCOPE', quotes: raw.facets.subject.quotes },
      },
      f.view,
      '%',
    );
    expect(result.assessment).toBe('MODEL_UNRESOLVED');
    expect(result.interpretationLimits).toContain('COUNTER_SAME_SCOPE_UNESTABLISHED');
  });

  it('keeps a grounded semantic contradiction when both sources cite the same scope', () => {
    const origin = 'Plant A: gauge means ambient temperature.',
      witness = 'Plant A: gauge does not mean ambient temperature.';
    const f = meaningVerifierFixture({ revision: V4, origin, witness });
    const quotes = [quote('P1', 'Plant A'), quote('P2', 'Plant A')];
    const result = groundSurferMeaningVerificationV4(
      {
        ...meaningReviewWireV2(origin, witness),
        relation: 'DISTINCT',
        scopeComparison: { state: 'SAME_SCOPE', quotes },
        facets: {
          subject: { state: 'STATED', reason: 'Same plant', quotes },
          time: unstated,
          condition: unstated,
          exception: unstated,
        },
        counter: [{ ...quote('P2', witness), kind: 'SEMANTIC_CONTRADICTION' }],
      },
      f.view,
      'Cel',
    );
    expect(result.assessment).toBe('MODEL_CONTRADICTED_UNVERIFIED');
    expect(result.interpretationLimits).not.toContain('COUNTER_SAME_SCOPE_UNESTABLISHED');
  });

  it('withholds a null target unit but preserves a valid surrogate unit mismatch', () => {
    const { passages, raw } = archived('PUB02-turbidity-surrogate');
    const f = meaningVerifierFixture({
      revision: V4,
      origin: passages[0]!.text,
      witness: passages[1]!.text,
    });
    const output = {
      ...raw,
      scopeComparison: noScope,
      unitAssessment: 'MISMATCH',
      unitCitations: [quote('P1', 'formazin nephelometric units')],
    };
    expect(groundSurferMeaningVerificationV4(output, f.view, 'mg/L').findings.unitAssessment).toBe(
      'MISMATCH',
    );
    const absent = groundSurferMeaningVerificationV4(output, f.view, null);
    expect(absent.findings.unitAssessment).toBe('UNRESOLVED');
    expect(absent.interpretationLimits).toContain('TARGET_UNIT_UNSPECIFIED');
  });

  it('still rejects forged core quotes and scope citations outside stated facets', () => {
    const { passages, raw } = archived('PUB05-sector-scope');
    const f = meaningVerifierFixture({
      revision: V4,
      origin: passages[0]!.text,
      witness: passages[1]!.text,
    });
    expect(() =>
      groundSurferMeaningVerificationV4(
        {
          ...raw,
          roleCitations: [quote('P1', 'forged')],
          scopeComparison: noScope,
        },
        f.view,
        '%',
      ),
    ).toThrow(/absent or ambiguous/);
    expect(() =>
      groundSurferMeaningVerificationV4(
        {
          ...raw,
          scopeComparison: {
            state: 'DIFFERENT_SCOPE',
            quotes: [quote('P1', '23.5'), quote('P2', '22.0')],
          },
        },
        f.view,
        '%',
      ),
    ).toThrow(/stated facet/);
  });
});

describe('V4 offline transfer on fresh public excerpts', () => {
  const examples = replay.freshInputs;
  const refs = replay.freshOracle;
  const expected = [
    {
      relation: 'DISTINCT',
      unit: 'MISMATCH',
      units: [quote('P1', 'newton (N)')],
      scope: noScope,
      condition: unstated,
      subject: unstated,
      counter: [
        {
          ...quote('P1', 'weight defined in this way (force) is the newton (N).'),
          kind: 'SEMANTIC_CONTRADICTION',
        },
      ],
    },
    {
      relation: 'RELATED',
      unit: 'MATCH',
      units: [quote('P1', 'µS/cm')],
      scope: noScope,
      condition: {
        state: 'STATED',
        reason: 'Reference temperature',
        quotes: [quote('P1', '25 °C'), quote('P2', '25 degrees Celsius')],
      },
      subject: unstated,
      counter: [],
    },
    {
      relation: 'EQUIVALENT',
      unit: 'MATCH',
      units: [quote('P1', 'feet'), quote('P2', 'feet')],
      scope: { state: 'DIFFERENT_SCOPE', quotes: [quote('P1', '9414290'), quote('P2', '8518750')] },
      condition: unstated,
      subject: {
        state: 'STATED',
        reason: 'Different station references',
        quotes: [quote('P1', '9414290'), quote('P2', '8518750')],
      },
      counter: [],
    },
  ];
  it.each(expected)(
    'grounds the authored check for $relation on its fixed fresh sources',
    (response) => {
      const index = expected.indexOf(response);
      const sample = examples[index]!;
      const ref = refs[index]!;
      expect(sample.id).toBe(ref.id);
      const [origin, witness] = sample.passages.map((p: { text: string }) => p.text);
      const f = meaningVerifierFixture({ revision: V4, origin, witness });
      const result = groundSurferMeaningVerificationV4(
        {
          ...meaningReviewWireV2(origin, witness),
          relation: response.relation,
          unitAssessment: response.unit,
          unitCitations: response.units,
          scopeComparison: response.scope,
          facets: {
            subject: response.subject,
            time: unstated,
            condition: response.condition,
            exception: unstated,
          },
          counter: response.counter,
        },
        f.view,
        sample.target.field.unit,
      );
      expect(ref.relation).toContain(result.findings.relation);
      expect(result.findings.unitAssessment).toBe(ref.unit);
      const contains = (
        citations: { anchorDigest: string; quote: string }[],
        marker: { passageRef: string; contains: string },
      ) =>
        citations.some(
          (c) =>
            c.anchorDigest === f.view.anchors[Number(marker.passageRef.slice(1)) - 1]?.digest &&
            c.quote.includes(marker.contains),
        );
      expect(
        ref.unitMarkers.every((m: { passageRef: string; contains: string }) =>
          contains(result.findings.unitCitations, m),
        ),
      ).toBe(true);
      const scopeCitations = Object.values(result.findings.facets).flatMap((facet) => facet.quotes);
      expect(
        ref.scopeMarkers.every((m: { passageRef: string; contains: string }) =>
          contains(scopeCitations, m),
        ),
      ).toBe(true);
      if (response.scope.state === 'DIFFERENT_SCOPE') {
        expect(result.assessment).toBe('MODEL_UNRESOLVED');
        expect(result.interpretationLimits).toContain('DIFFERENT_SOURCE_SCOPES');
      }
    },
  );
});
