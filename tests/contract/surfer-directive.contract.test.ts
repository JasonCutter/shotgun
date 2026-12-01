import { describe, it, expect } from 'vitest';
import { directiveData, directiveFixture } from '../helpers/surfer-directive-fixture.js';
import { SurferProviderExecutor } from '../../modules/surfer-execution/src/provider-executor.js';
import { groundSurferDirective } from '../../modules/surfer-core/src/directive.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
describe('Directive operation/modality and antecedent common codec contracts', () => {
  for (const c of directiveData.cases)
    it(c.id + ' projects authored operation/state without a live model', () => {
      const f = directiveFixture(c),
        d = f.decode();
      expect(d).not.toBeNull();
      expect(d?.meaning?.action.mode).toBe(c.mode);
      expect(d?.clauses.frame.producer.promptRevision).toBe(f.codec.revision);
      expect(d?.clauses.proposal.parentFrame.digest).toBe(surferDigest(d?.clauses.frame));
      expect(
        f.suite.evaluate([{ caseId: c.id, frame: d }]).cases.find((x) => x.caseId === c.id)?.solved,
      ).toBe(true);
      expect(Object.keys(f.suite.input(c.id)).sort()).toEqual(['text', 'textDigest']);
    });
  it('distinguishes required stop from prohibited stop using named modality', () => {
    for (const index of [0, 1]) {
      const f = directiveFixture(directiveData.cases[index]!),
        d = f.decode()!;
      if (d.clauses.proposal.interpretation.state !== 'RESOLVED') throw new Error('Fixture');
      const target = d.clauses.proposal.interpretation.structure.predicates.find(
        (p) => p.id === 'action',
      )!;
      expect(target.operand).toEqual({ type: 'BOOLEAN', value: index === 0 });
    }
  });
  it('does not negate an exception antecedent because its consequence exempts an action', () => {
    const f = directiveFixture(directiveData.cases[2]!),
      d = f.decode()!;
    expect(d.meaning?.exceptionTruth).toBe('TRUE');
    if (d.clauses.proposal.interpretation.state !== 'RESOLVED') throw new Error('Fixture');
    expect(
      d.clauses.proposal.interpretation.structure.predicates.find((p) => p.id === 'exception1')!
        .operand,
    ).toEqual({ type: 'BOOLEAN', value: true });
  });
  it('preserves a negative antecedent value separately from the exemption effect', () => {
    const f = directiveFixture(directiveData.cases[2]!),
      w = structuredClone(f.wire);
    if (w.interpretation.state === 'RESOLVED') w.interpretation.exception!.when.truth = 'FALSE';
    const d = f.decode(w)!;
    expect(d.meaning?.exceptionTruth).toBe('FALSE');
  });
  it('names Korean two-term OR and mixed-number OR as supported rather than a reason to abstain', () => {
    const f = directiveFixture(directiveData.cases[5]!);
    expect(f.codec.generation(f.view, f.p.profile).systemInstruction).toContain('또는/거나/or');
    const d = f.decode()!;
    if (d.clauses.proposal.interpretation.state !== 'RESOLVED') throw new Error('Fixture');
    expect(d.clauses.proposal.interpretation.structure.assertion.condition?.op).toBe('any');
  });
  it('rejects non-source or out-of-action operation names without repairing text', () => {
    const f = directiveFixture();
    for (const q of ['없는 동작', '압력이 17 bar 이상이면', '송풍...중단']) {
      const w = structuredClone(f.wire);
      if (w.interpretation.state === 'RESOLVED') w.interpretation.action.operationQuote = q;
      expect(f.decode(w)).toBeNull();
    }
  });
  it('rejects old unlabeled truth/effect/authority fields in the new wire', () => {
    const f = directiveFixture(directiveData.cases[2]!);
    for (const extra of [{ value: false }, { effect: 'PROHIBITED' }, { authority: 'FACT' }]) {
      const w = structuredClone(f.wire);
      if (w.interpretation.state === 'RESOLVED') Object.assign(w.interpretation.action, extra);
      expect(f.decode(w)).toBeNull();
    }
  });
  it('rejects inconsistent published mode/Source operation/parent and document role', () => {
    const f = directiveFixture();
    for (const mutate of [
      (d: NonNullable<ReturnType<typeof f.decode>>) => (d.meaning!.action.mode = 'PROHIBITED'),
      (d: NonNullable<ReturnType<typeof f.decode>>) => d.meaning!.action.operation.end++,
      (d: NonNullable<ReturnType<typeof f.decode>>) =>
        (d.clauses.proposal.parentFrame.digest = surferDigest('forged')),
      (d: NonNullable<ReturnType<typeof f.decode>>) => {
        if (d.clauses.proposal.interpretation.state === 'RESOLVED')
          d.clauses.proposal.interpretation.structure.assertion.documentRole = 'OBSERVATION';
      },
    ]) {
      const d = f.decode()!;
      mutate(d);
      expect(() => groundSurferDirective(d, f.view)).toThrow();
    }
  });
  it('counts an excessive abstention against the whole eight-task denominator', () => {
    const f = directiveFixture(),
      d = f.decode({ interpretation: { state: 'UNMODELED', reason: 'overly cautious' } })!;
    expect(d.meaning).toBeNull();
    const r = f.suite.evaluate([{ caseId: 'J01', frame: d }]);
    expect(r.total).toBe(8);
    expect(r.abstained).toBe(1);
    expect(r.solved).toBe(0);
  });
  it('records the actual raw wire and replays the same projected candidate without another send', async () => {
    const f = directiveFixture();
    f.p.response.rawText = JSON.stringify(f.wire);
    const task = { ...f.p.task, basis: f.basis, selections: [f.selection] },
      make = () =>
        new SurferProviderExecutor(f.source, f.p.ledger, f.p.gateway, f.p.profile, f.codec);
    const a = await make().interpret('allow', task),
      b = await make().interpret('allow', task);
    expect(a.status).toBe('CANDIDATE_NOT_SEMANTICALLY_VALIDATED');
    expect(b.replayed).toBe(true);
    expect(b.frame).toEqual(a.frame);
    expect(f.p.control.sends).toBe(1);
    const record = await f.p.ledger.read(a.reservationId!, f.basis.authority.projectId);
    expect(record.checkpoint).toMatchObject({ response: { rawText: JSON.stringify(f.wire) } });
  });
  it('keeps invalid JSON known and uncertain transport unknown without a second request', async () => {
    for (const unknown of [false, true]) {
      const f = directiveFixture();
      f.p.response.rawText = '{}';
      f.p.control.generateError = unknown;
      const task = { ...f.p.task, basis: f.basis, selections: [f.selection] },
        make = () =>
          new SurferProviderExecutor(f.source, f.p.ledger, f.p.gateway, f.p.profile, f.codec);
      expect((await make().interpret('allow', task)).status).toBe(
        unknown ? 'OUTCOME_UNKNOWN' : 'INVALID_OUTPUT',
      );
      await make().interpret('allow', task);
      expect(f.p.control.sends).toBe(1);
    }
  });
});
