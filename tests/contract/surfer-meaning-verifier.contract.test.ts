import { SurferMeaningVerificationCodec } from '../../adapters/surfer-structure-extraction/src/meaning-verification.js';
import { describe, it, expect } from 'vitest';
import { meaningVerifierFixture } from '../helpers/surfer-meaning-verifier-fixture.js';
import { decodeSurferMeaningVerificationWork } from '../../packages/contracts/src/surfer-meaning-verification.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';

describe('Surfer separate meaning cross-review without truth authority', () => {
  it('blinds the reviewer to the original answer, proposal relation, scopes and private identifiers', () => {
    const f = meaningVerifierFixture(),
      g = f.codec.generation(f.view, f.profile),
      p = JSON.parse(g.prompt);
    expect(p.passages).toHaveLength(2);
    expect(p.target.label).toBe('온도');
    for (const text of [
      f.work.proposal.attemptId,
      f.work.proposal.receiptDigest,
      f.work.candidate.rule.artifactId,
      'ANCHORED_UNVERIFIED',
      'semanticScopes',
      'questionSpan',
    ])
      expect(g.prompt).not.toContain(text);
    expect(g.systemInstruction).toContain('never universal');
    expect(p.passages[0].text).toContain('정비');
  });
  it('records the separate model finding with Source positions while leaving knowledge unchanged', async () => {
    const f = meaningVerifierFixture(),
      out = await f.executor().interpret('allow', f.task);
    expect(out.status).toBe('CANDIDATE_NOT_SEMANTICALLY_VALIDATED');
    expect(out.frame).toMatchObject({
      assessment: 'MODEL_SUPPORTED_UNVERIFIED',
      semanticAssessment: 'MODEL_REVIEW_NOT_TRUTH_VALIDATED',
      effect: 'NO_RULE_OR_KNOWLEDGE_CHANGE',
      evidenceCoverage: 'SELECTED_PASSAGES_ONLY',
      ruleCurrentness: 'NOT_ASSESSED_NO_APPLICATION',
      reviewerSeparation: 'SAME_CONFIGURED_MODEL',
    });
    expect(out.frame!.findings.facets.subject.quotes[0]!.start).toBe(2);
    expect(out.frame!.producer.executionRef).toBe(out.reservationId);
    expect(f.control.sends).toBe(1);
  });
  it('does not certify a different configured model as independent truth', () => {
    const f = meaningVerifierFixture(),
      body = { ...f.work, proposer: { provider: 'other', model: 'other' } };
    const { digest: _, ...rest } = body;
    const work = decodeSurferMeaningVerificationWork({ ...rest, digest: surferDigest(rest) });
    const c = new SurferMeaningVerificationCodec(work),
      r = c.decode(f.response, f.view, 'exec', f.profile)!;
    expect(r.reviewerSeparation).toBe('DIFFERENT_CONFIGURED_MODEL');
    expect(r.semanticAssessment).toBe('MODEL_REVIEW_NOT_TRUTH_VALIDATED');
  });
  it.each(['subject', 'time', 'condition', 'exception'] as const)(
    'retains anchored %s for a later independent scope decision',
    (facet) => {
      const f = meaningVerifierFixture(),
        r = f.codec.decode(f.response, f.view, 'exec', f.profile)!;
      expect(r.findings.facets[facet].state).toBe('STATED');
      expect(r.findings.facets[facet].quotes).toHaveLength(1);
      expect(r.effect).toBe('NO_RULE_OR_KNOWLEDGE_CHANGE');
    },
  );
  it('keeps UNSTATED distinct from a universal scope', () => {
    const f = meaningVerifierFixture();
    f.wire.facets.subject = {
      state: 'UNSTATED',
      reason: 'not observed in selected passages',
      quotes: [],
    };
    f.response.rawText = JSON.stringify(f.wire);
    expect(f.codec.decode(f.response, f.view, 'exec', f.profile)!.findings.facets.subject).toEqual(
      f.wire.facets.subject,
    );
  });
  it.each(['negative-relation', 'counter', 'type-mismatch', 'unit-mismatch'])(
    'preserves model counter-findings: %s',
    (kind) => {
      const f = meaningVerifierFixture();
      if (kind === 'negative-relation') {
        f.wire.relation = 'DISTINCT';
        f.wire.counter = [{ passageRef: 'P2', quote: f.view.anchors[1]!.rawLiteral }];
      }
      if (kind === 'counter') f.wire.counter = [{ passageRef: 'P2', quote: '정비 때는 제외한다' }];
      if (kind === 'type-mismatch') f.wire.typeAssessment = 'MISMATCH';
      if (kind === 'unit-mismatch') f.wire.unitAssessment = 'MISMATCH';
      f.response.rawText = JSON.stringify(f.wire);
      expect(f.codec.decode(f.response, f.view, 'exec', f.profile)!.assessment).toBe(
        'MODEL_CONTRADICTED_UNVERIFIED',
      );
    },
  );
  it.each(['relation', 'type', 'unit', 'role', 'scope'])(
    'retains unresolved %s without qualifying a rule',
    (kind) => {
      const f = meaningVerifierFixture();
      if (kind === 'relation') f.wire.relation = 'UNRESOLVED';
      if (kind === 'type') f.wire.typeAssessment = 'UNRESOLVED';
      if (kind === 'unit') f.wire.unitAssessment = 'UNRESOLVED';
      if (kind === 'role') f.wire.documentRole = 'UNRESOLVED';
      if (kind === 'scope') f.wire.facets.time.state = 'AMBIGUOUS';
      f.response.rawText = JSON.stringify(f.wire);
      expect(f.codec.decode(f.response, f.view, 'exec', f.profile)!.assessment).toBe(
        'MODEL_UNRESOLVED',
      );
    },
  );
  it.each([
    'outside-quote',
    'unknown-passage',
    'duplicate-quote',
    'missing-support',
    'same-source-support',
    'missing-role',
    'missing-counter',
    'unstated-quote',
    'stated-without-quote',
    'authority',
    'nul',
    'half-surrogate',
    'oversize',
    'malformed',
    'unallowed-model',
  ])('rejects invalid review output: %s', (kind) => {
    const f = meaningVerifierFixture();
    if (kind === 'outside-quote') f.wire.support[0]!.quote = 'not in Source';
    if (kind === 'unknown-passage') f.wire.support[0]!.passageRef = 'P8';
    if (kind === 'duplicate-quote') f.wire.support.push(f.wire.support[0]!);
    if (kind === 'missing-support') f.wire.support = [];
    if (kind === 'same-source-support') f.wire.support[1] = { passageRef: 'P1', quote: '장치A' };
    if (kind === 'missing-role') f.wire.roleCitations = [];
    if (kind === 'missing-counter') f.wire.relation = 'DISTINCT';
    if (kind === 'unstated-quote') f.wire.facets.time.state = 'UNSTATED';
    if (kind === 'stated-without-quote') f.wire.facets.time.quotes = [];
    if (kind === 'authority') Object.assign(f.wire, { adopt: true });
    if (kind === 'nul') f.wire.support[0]!.quote = '\u0000';
    if (kind === 'half-surrogate') f.wire.support[0]!.quote = '\uD83D';
    if (kind === 'oversize') f.wire.reason = 'x'.repeat(12001);
    f.response.rawText = kind === 'malformed' ? 'broken' : JSON.stringify(f.wire);
    if (kind === 'unallowed-model') f.response.modelVersion = 'other';
    expect(f.codec.decode(f.response, f.view, 'exec', f.profile)).toBeNull();
  });
  it('rejects a changed work, view or provider profile before generation', () => {
    const f = meaningVerifierFixture();
    expect(() =>
      decodeSurferMeaningVerificationWork({ ...f.work, viewDigest: surferDigest('changed') }),
    ).toThrow();
    expect(() =>
      f.codec.generation({ ...f.view, viewDigest: surferDigest('changed') }, f.profile),
    ).toThrow();
    expect(() => f.codec.generation(f.view, { ...f.profile, promptRevision: 'other' })).toThrow();
  });
  it('replays a checkpoint and recovers account settlement without another send', async () => {
    const f = meaningVerifierFixture();
    f.control.failSettleOnce = true;
    const first = await f.executor().interpret('allow', f.task);
    expect(first.status).toBe('OUTCOME_UNKNOWN');
    const next = await f.executor().interpret('allow', f.task);
    expect(next.frame!.effect).toBe('NO_RULE_OR_KNOWLEDGE_CHANGE');
    expect(f.control.sends).toBe(1);
    expect((await f.executor().interpret('allow', f.task)).frame).toEqual(next.frame);
  });
  it('never resends an uncertain review without a checkpoint', async () => {
    const f = meaningVerifierFixture();
    f.control.generateError = true;
    expect((await f.executor().interpret('allow', f.task)).status).toBe('OUTCOME_UNKNOWN');
    expect((await f.executor().interpret('allow', f.task)).status).toBe('OUTCOME_UNKNOWN');
    expect(f.control.sends).toBe(1);
  });
  it('withholds an observed review after source authority changes during dispatch', async () => {
    const f = meaningVerifierFixture();
    f.control.onGenerate = () => {
      f.control.allowSource = false;
    };
    expect((await f.executor().interpret('allow', f.task)).status).toBe('SOURCE_UNAVAILABLE');
    expect(f.control.sends).toBe(1);
    expect((await f.ledger.snapshot()).accounted.calls).toBe(1);
  });
  it.each([
    'candidate-authority',
    'producer-authority',
    'wrong-field',
    'wrong-span',
    'missing-uncertainty',
    'single-source',
  ] as const)('rejects a recomputed preparation with %s', (kind) => {
    const f = meaningVerifierFixture(),
      w = structuredClone(f.work);
    if (kind === 'candidate-authority') Object.assign(w.candidate, { adopt: true });
    if (kind === 'producer-authority') Object.assign(w.proposer, { authority: 'untrusted' });
    if (kind === 'wrong-field') w.candidate.field = 'other';
    if (kind === 'wrong-span') w.candidate.sourceSpan.end++;
    if (kind === 'missing-uncertainty')
      w.candidate.uncertainties = [] as unknown as typeof w.candidate.uncertainties;
    if (kind === 'single-source') w.selections[1]!.sourceId = w.selections[0]!.sourceId;
    const { digest: _, ...body } = w;
    expect(() =>
      decodeSurferMeaningVerificationWork({ ...body, digest: surferDigest(body) }),
    ).toThrow();
  });
  it('rejects an ambiguous quote even when it occurs in an authorized selected passage', () => {
    const f = meaningVerifierFixture();
    f.view.anchors[0]!.rawLiteral += ' 장치A';
    expect(f.codec.decode(f.response, f.view, 'exec', f.profile)).toBeNull();
  });
});
