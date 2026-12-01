import { describe, it, expect } from 'vitest';
import corpus from '../fixtures/surfer-meaning-review-v2.json';
import distinct from '../fixtures/surfer-meaning-v3-distinct.json';
import {
  meaningVerifierFixture,
  meaningReviewWireV2,
  meaningOrigin,
  meaningWitness,
} from '../helpers/surfer-meaning-verifier-fixture.js';
import {
  SURFER_MEANING_VERIFIER_REVISION_V2 as V2,
  SURFER_MEANING_VERIFIER_REVISION_V3 as V3,
} from '../../packages/contracts/src/surfer-meaning-verification.js';
import { SurferMeaningVerificationCodec } from '../../adapters/surfer-structure-extraction/src/meaning-verification.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';

const typed = ' temperature는 NUMBER이고 단위는 Cel이다.';
function fixture() {
  const first = meaningOrigin + typed,
    second = meaningWitness + ' 해당 항목은 수치 NUMBER/Cel로 기록한다.';
  const f = meaningVerifierFixture({ revision: V2, origin: first, witness: second });
  const wire = meaningReviewWireV2(first, second);
  wire.typeAssessment = wire.unitAssessment = 'MATCH';
  wire.typeCitations = [{ passageRef: 'P1', quote: 'temperature는 NUMBER이고 단위는 Cel이다.' }];
  wire.unitCitations = structuredClone(wire.typeCitations);
  return { ...f, wire };
}
describe('Surfer meaning v2 evidence categories and legacy replay', () => {
  it('requires the archived DISTINCT response to quote non-equivalence in counter on v3', () => {
    const f = meaningVerifierFixture({
      revision: V3,
      origin: distinct.origin,
      witness: distinct.witness,
    });
    const rawText = JSON.stringify(distinct.response);
    expect(f.codec.generation(f.view, f.profile).systemInstruction).toContain(
      'For DISTINCT, put at least one exact Source quote',
    );
    expect(f.codec.decode({ ...f.response, rawText }, f.view, 'exec', f.profile)).toBeNull();
    const corrected = {
      ...distinct.response,
      counter: [{ ...distinct.response.support[0], kind: 'SEMANTIC_CONTRADICTION' }],
    };
    expect(
      f.codec.decode(
        { ...f.response, rawText: JSON.stringify(corrected) },
        f.view,
        'exec',
        f.profile,
      ),
    ).toMatchObject({
      assessment: 'MODEL_CONTRADICTED_UNVERIFIED',
      producer: { promptRevision: V3 },
    });
  });
  it.each(['OBSERVATION', 'EXAMPLE'])(
    'does not promote an explicit-relation claim with a %s role',
    (role) => {
      const f = fixture();
      f.wire.documentRole = role;
      f.response.rawText = JSON.stringify(f.wire);
      const r = f.codec.decode(f.response, f.view, 'exec', f.profile)!;
      expect(r.assessment).toBe('MODEL_UNRESOLVED');
      if (r.revision === 'surfer.meaning-cross-review.v2')
        expect(r.interpretationLimits).toContain('ROLE_NOT_TERM_AUTHORITY');
    },
  );
  it('does not turn a DISTINCT claim backed only by a scope restriction into a semantic contradiction', () => {
    const f = fixture();
    f.wire.relation = 'DISTINCT';
    f.wire.counter = [{ ...f.wire.facets.exception.quotes[0]!, kind: 'SCOPE_LIMITATION' }];
    f.response.rawText = JSON.stringify(f.wire);
    const r = f.codec.decode(f.response, f.view, 'exec', f.profile)!;
    expect(r.assessment).toBe('MODEL_UNRESOLVED');
    expect(r.findings.relation).toBe('DISTINCT');
  });
  it('keeps semantic counterevidence ahead of an unresolved role and scope', () => {
    const f = fixture();
    f.wire.documentRole = 'UNRESOLVED';
    f.wire.facets.subject.state = 'AMBIGUOUS';
    f.wire.counter = [{ passageRef: 'P2', quote: meaningWitness, kind: 'SEMANTIC_CONTRADICTION' }];
    f.response.rawText = JSON.stringify(f.wire);
    expect(f.codec.decode(f.response, f.view, 'exec', f.profile)!.assessment).toBe(
      'MODEL_CONTRADICTED_UNVERIFIED',
    );
  });
  it.each(corpus.cases)('preserves evidence limits for $id', ({ change, assessment }) => {
    const f = fixture(),
      w = f.wire;
    const scope = () => {
      w.counter = [{ ...w.facets.exception.quotes[0]!, kind: 'SCOPE_LIMITATION' }];
    };
    if (change === 'observation') {
      w.documentRole = 'OBSERVATION';
      w.relationBasis = 'OBSERVATION_ONLY';
    }
    if (change === 'cooccurrence') w.relationBasis = 'COOCCURRENCE_ONLY';
    if (change === 'name-inference') w.relationBasis = 'NAME_INFERENCE_ONLY';
    if (change === 'example') w.documentRole = 'EXAMPLE';
    if (['scope-counter', 'type-counter', 'unbound-scope'].includes(change)) scope();
    if (change === 'unbound-scope') w.facets.exception.state = 'AMBIGUOUS';
    if (change === 'unclear-counter')
      w.counter = [{ passageRef: 'P2', quote: '정비 때는 제외한다', kind: 'UNRESOLVED' }];
    if (change === 'semantic-counter') {
      w.relation = 'DISTINCT';
      w.counter = [{ passageRef: 'P2', quote: meaningWitness, kind: 'SEMANTIC_CONTRADICTION' }];
    }
    if (change === 'type-counter') w.typeAssessment = 'MISMATCH';
    if (change === 'unit-counter') {
      w.documentRole = 'OBSERVATION';
      w.relationBasis = 'OBSERVATION_ONLY';
      w.unitAssessment = 'MISMATCH';
    }
    if (change === 'unstated-type-unit') {
      w.typeAssessment = w.unitAssessment = 'UNRESOLVED';
      w.typeCitations = w.unitCitations = [];
    }
    f.response.rawText = JSON.stringify(w);
    const result = f.codec.decode(f.response, f.view, 'exec', f.profile)!;
    expect(result).not.toBeNull();
    expect(result.assessment).toBe(assessment);
    expect(result.revision).toBe('surfer.meaning-cross-review.v2');
    expect(result.findings.relation).toBe(w.relation);
    expect(result.findings.counter).toHaveLength(w.counter.length);
    expect(result.effect).toBe('NO_RULE_OR_KNOWLEDGE_CHANGE');
    expect(result.semanticAssessment).toBe('MODEL_REVIEW_NOT_TRUTH_VALIDATED');
  });
  it.each([
    'missing-type',
    'missing-unit',
    'outside-type',
    'counter-kind',
    'legacy-counter',
    'extra-authority',
    'missing-basis',
    'extra-citation-key',
  ])('rejects invalid v2 evidence: %s', (kind) => {
    const f = fixture(),
      w = f.wire;
    if (kind === 'missing-type') w.typeCitations = [];
    if (kind === 'missing-unit') w.unitCitations = [];
    if (kind === 'outside-type')
      w.typeCitations[0]!.quote = 'NUMBER is inferred from the target, not Source';
    if (kind === 'counter-kind')
      w.counter = [{ passageRef: 'P1', quote: '장치A', kind: 'CONFIRMED_TRUTH' }];
    if (kind === 'legacy-counter') w.counter = [{ passageRef: 'P1', quote: '장치A' } as never];
    if (kind === 'extra-authority') Object.assign(w, { adopt: true });
    if (kind === 'missing-basis') Reflect.deleteProperty(w, 'relationBasis');
    if (kind === 'extra-citation-key') Object.assign(w.typeCitations[0]!, { authority: true });
    f.response.rawText = JSON.stringify(w);
    expect(f.codec.decode(f.response, f.view, 'exec', f.profile)).toBeNull();
  });
  it('keeps the v1 generation, decoded result and checkpoint digest byte compatible with its pinned source', async () => {
    const f = meaningVerifierFixture();
    const old =
      await import('../../docs/implementation/surfer-2026-10-27/execution/r2-08-meaning-v2-evidence/legacy-codec.js');
    const c = new old.SurferMeaningVerificationCodec(f.work);
    expect(JSON.stringify(f.codec.generation(f.view, f.profile))).toBe(
      JSON.stringify(c.generation(f.view, f.profile)),
    );
    expect(JSON.stringify(f.codec.decode(f.response, f.view, 'exec', f.profile))).toBe(
      JSON.stringify(c.decode(f.response, f.view, 'exec', f.profile)),
    );
  });
  it('requires a newly pinned profile/work and does not reinterpret v1 wire as v2', () => {
    const f = fixture();
    expect(() =>
      f.codec.generation(f.view, {
        ...f.profile,
        promptRevision: 'surfer-meaning-cross-review-v1',
      }),
    ).toThrow();
    const old = meaningVerifierFixture();
    expect(f.codec.decode(old.response, f.view, 'exec', f.profile)).toBeNull();
    expect(
      old.codec.decode(
        { ...old.response, rawText: JSON.stringify(f.wire) },
        old.view,
        'exec',
        old.profile,
      ),
    ).toBeNull();
    expect(() => new SurferMeaningVerificationCodec(f.work, 'unrecognized')).toThrow();
  });
  it('pins richer v2 instructions and schema while retaining blinded inputs', () => {
    const f = fixture(),
      g = f.codec.generation(f.view, f.profile);
    expect(g.systemInstruction).toContain('equal observed values');
    expect(g.systemInstruction).toContain('target field type/unit is a question');
    expect(g.systemInstruction).toContain('SCOPE_LIMITATION');
    expect(JSON.stringify(g.responseSchema)).toContain('relationBasis');
    expect(g.prompt).not.toContain(f.work.candidate.rule.artifactId);
  });
  it('recovers a v2 checkpoint without another provider call', async () => {
    const f = fixture();
    f.response.rawText = JSON.stringify(f.wire);
    f.control.failSettleOnce = true;
    expect((await f.executor().interpret('allow', f.task)).status).toBe('OUTCOME_UNKNOWN');
    const next = await f.executor().interpret('allow', f.task);
    expect(next.frame!.revision).toBe('surfer.meaning-cross-review.v2');
    expect((await f.executor().interpret('allow', f.task)).frame).toEqual(next.frame);
    expect(f.control.sends).toBe(1);
    expect(next.frame!.digest).toBe(surferDigest((({ digest: _, ...rest }) => rest)(next.frame!)));
  });
});
