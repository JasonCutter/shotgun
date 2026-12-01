import { describe, it, expect } from 'vitest';
import { directiveData, directiveFixture } from '../helpers/surfer-directive-fixture.js';
import { SurferDirectiveExtractionCodecV2 } from '../../adapters/surfer-structure-extraction/src/directive-v2.js';
import { groundSurferDirectiveV2 } from '../../modules/surfer-core/src/directive-v2.js';
import { SurferProviderExecutor } from '../../modules/surfer-execution/src/provider-executor.js';
describe('Operation atom / broad context contract, post-run development regression', () => {
  it('preserves the observed prompt revision during offline reinterpretation', () => {
    const f = directiveFixture(),
      d = new SurferDirectiveExtractionCodecV2().decode(
        f.response(),
        f.view,
        'contract',
        f.p.profile,
      )!;
    expect(d.clauses.frame.producer.promptRevision).toBe(f.p.profile.promptRevision);
    expect(d.contract).toBe('surfer.directive-meaning.v2');
  });

  const codec = new SurferDirectiveExtractionCodecV2();
  for (const item of directiveData.cases)
    it(item.id + ' preserves context while grounding a separate action atom', () => {
      const f = directiveFixture(item),
        wire = structuredClone(f.wire);
      f.p.profile.promptRevision = codec.revision;
      if (wire.interpretation.state === 'RESOLVED') wire.interpretation.action.quote = item.text;
      const d = codec.decode(f.response(wire), f.view, 'contract-v2', f.p.profile);
      expect(d).not.toBeNull();
      expect(d?.meaning?.action.evidenceQuote).toBe(item.text);
      expect(d?.clauses.bindings.find((b) => b.role === 'ACTION')?.quote).toBe(item.operation);
      expect(
        f.suite
          .evaluate([{ caseId: item.id, frame: d!.clauses }])
          .cases.find((x) => x.caseId === item.id)?.solved,
      ).toBe(true);
    });
  it('rejects fabricated context and an operation outside its stated evidence', () => {
    const f = directiveFixture();
    for (const quote of ['原文にない文', '압력이 17 bar 이상이면']) {
      const w = structuredClone(f.wire);
      if (w.interpretation.state === 'RESOLVED') w.interpretation.action.quote = quote;
      expect(codec.decode(f.response(w), f.view, 'contract', f.p.profile)).toBeNull();
    }
  });
  it('keeps role atoms nonoverlapping and rejects action-as-condition', () => {
    const f = directiveFixture(),
      w = structuredClone(f.wire);
    if (w.interpretation.state === 'RESOLVED')
      w.interpretation.action.operationQuote = '압력이 17 bar 이상이면';
    expect(codec.decode(f.response(w), f.view, 'contract', f.p.profile)).toBeNull();
  });
  it('rejects forged context, modality or parent without treating context overlap as unsafe', () => {
    const f = directiveFixture(),
      w = structuredClone(f.wire);
    if (w.interpretation.state === 'RESOLVED')
      w.interpretation.action.quote = directiveData.cases[0]!.text;
    const make = () => codec.decode(f.response(w), f.view, 'contract', f.p.profile)!;
    for (const mutate of [
      (d: ReturnType<typeof make>) => d.meaning!.action.evidence.end++,
      (d: ReturnType<typeof make>) => (d.meaning!.action.mode = 'PROHIBITED'),
      (d: ReturnType<typeof make>) => (d.clauses.bindings[0]!.quote = '偽'),
    ]) {
      const d = make();
      mutate(d);
      expect(() => groundSurferDirectiveV2(d, f.view)).toThrow();
    }
  });
  it('checkpoints original broad evidence, then replays deterministic projection once', async () => {
    const f = directiveFixture(),
      w = structuredClone(f.wire);
    if (w.interpretation.state === 'RESOLVED')
      w.interpretation.action.quote = directiveData.cases[0]!.text;
    f.p.profile.promptRevision = codec.revision;
    f.p.response.rawText = JSON.stringify(w);
    const task = { ...f.p.task, basis: f.basis, selections: [f.selection] },
      make = () =>
        new SurferProviderExecutor(f.source, f.p.ledger, f.p.gateway, f.p.profile, codec);
    const a = await make().interpret('allow', task),
      b = await make().interpret('allow', task);
    expect(a.status).toBe('CANDIDATE_NOT_SEMANTICALLY_VALIDATED');
    expect(b.frame).toEqual(a.frame);
    expect(f.p.control.sends).toBe(1);
    expect(
      (await f.p.ledger.read(a.reservationId!, f.basis.authority.projectId)).checkpoint,
    ).toMatchObject({ response: { rawText: JSON.stringify(w) } });
  });
});
