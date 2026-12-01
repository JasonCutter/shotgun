import { describe, it, expect, vi } from 'vitest';
import { inductionFixture } from '../helpers/surfer-induction-fixture.js';
import { SurferInductionCodec } from '../../adapters/surfer-structure-extraction/src/induction.js';
import {
  decodeSurferInductionDevelopment,
  surferInductionPages,
} from '../../packages/contracts/src/surfer-induction.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { createSurferInductionF1 } from '../../adapters/surfer-reference-corpus/src/induction-f1-v2.js';

describe('First induction development/evaluator boundaries', () => {
  it('constructs a reproducible64-case generation and exposes only32 development cases', async () => {
    const f = inductionFixture(),
      m = f.corpus.manifest;
    expect(Object.values(m.partitions).reduce((n, p) => n + p.count, 0)).toBe(64);
    expect(f.development.cases).toHaveLength(32);
    expect(Object.keys(f.development).sort()).toEqual(['cases', 'contract', 'datasetId']);
    expect(createSurferInductionF1('contract-seed-not-live-generation', m.scope).manifest).toEqual(
      m,
    );
    expect(f.pages).toHaveLength(16);
    expect(f.pages.every((p) => p.length <= 2048)).toBe(true);
    const locked = await f.corpus.evaluation.read(f.context, 'locked'),
      devGroups = new Set(f.development.cases.map((c) => c.eventGroup)),
      devFeatures = new Set(f.development.cases.map((c) => surferDigest(c.features)));
    expect(locked.inputs).toHaveLength(16);
    expect(
      locked.inputs.some(
        (c) => devGroups.has(c.eventGroup) || devFeatures.has(surferDigest(c.features)),
      ),
    ).toBe(false);
    expect(new Set(locked.inputs.map((c) => surferDigest(c.features))).size).toBe(16);
    expect(f.corpus.counterexamples.read(f.context)).toHaveLength(8);
  });
  for (const extra of ['seed', 'oracle', 'locked', 'expected', 'candidate', 'authority'])
    it('rejects development packet injection ' + extra, () => {
      const f = inductionFixture();
      expect(() => decodeSurferInductionDevelopment({ ...f.development, [extra]: {} })).toThrow();
    });
  it('rejects foreign scope,duplicate groups,wrong partition and oversized pages', () => {
    const f = inductionFixture();
    for (const mutate of [
      (p: typeof f.development) => p.cases.pop(),
      (p: typeof f.development) =>
        (p.cases[1] = { ...p.cases[1]!, eventGroup: p.cases[0]!.eventGroup }),
      (p: typeof f.development) =>
        (p.cases[0] = { ...p.cases[0]!, caseId: p.datasetId + ':locked:0' }),
      (p: typeof f.development) =>
        (p.cases[0] = { ...p.cases[0]!, scope: { ...p.cases[0]!.scope, spaceId: 'foreign' } }),
    ]) {
      const p = structuredClone(f.development);
      mutate(p);
      expect(() => decodeSurferInductionDevelopment(p)).toThrow();
    }
    const p = structuredClone(f.development);
    p.cases[0] = { ...p.cases[0]!, witnesses: Array(30).fill(p.cases[0]!.witnesses[0]) };
    expect(() => surferInductionPages(p)).toThrow('anchor bound');
  });
  it('denies evaluator/development access outside scope', async () => {
    const f = inductionFixture(),
      other = { ...f.context, spaceId: 'foreign' };
    expect(() => f.corpus.development.read(other)).toThrow();
    await expect(f.corpus.evaluation.read(other, 'locked')).rejects.toThrow();
    await expect(
      f.corpus.evaluation.describeDevelopment({ ...f.context, clearance: 'public' }),
    ).rejects.toThrow();
  });
  it('builds a development-only prompt without seed,oracle,heldout examples or target rule', async () => {
    const f = inductionFixture(),
      codec = new SurferInductionCodec(f.development),
      g = codec.generation(f.view, f.p.profile),
      prompt = JSON.parse(g.prompt);
    expect(Object.keys(prompt).sort()).toEqual(['cases', 'contentRole', 'contract', 'datasetId']);
    expect(prompt.cases).toHaveLength(32);
    expect(g.prompt).not.toContain('contract-seed-not-live-generation');
    expect(g.prompt).not.toContain('expression');
    for (const c of (await f.corpus.evaluation.read(f.context, 'locked')).inputs)
      expect(g.prompt).not.toContain(c.caseId);
    const c = codec.decode(f.p.response, f.view, 'server-reservation', f.p.profile)!;
    expect(c.developmentCaseIds).toEqual(f.development.cases.map((c) => c.caseId));
    expect(c.proposer.executionId).toBe('server-reservation');
  });
  for (const field of ['scope', 'proposer', 'status', 'validated', 'candidateId'])
    it('refuses model injected ' + field, () => {
      const f = inductionFixture(),
        wire = JSON.parse(f.p.response.rawText);
      wire[field] = 'injected';
      expect(
        new SurferInductionCodec(f.development).decode(
          { ...f.p.response, rawText: JSON.stringify(wire) },
          f.view,
          'r',
          f.p.profile,
        ),
      ).toBeNull();
    });
  it('rejects altered Source pages,unknown features,executable/non-JSON output,and wrong response models', () => {
    const f = inductionFixture(),
      codec = new SurferInductionCodec(f.development),
      view = structuredClone(f.view);
    view.anchors.reverse();
    expect(() => codec.generation(view, f.p.profile)).toThrow('Source');
    for (const raw of [
      'return true;',
      JSON.stringify({
        description: 'bad',
        assumptions: [],
        expression: { op: 'field', name: 'oracle' },
      }),
    ])
      expect(codec.decode({ ...f.p.response, rawText: raw }, f.view, 'r', f.p.profile)).toBeNull();
    expect(
      codec.decode({ ...f.p.response, modelVersion: 'other' }, f.view, 'r', f.p.profile),
    ).toBeNull();
  });
  it('rejects an over-budget AST and detaches caller packet mutations', () => {
    const f = inductionFixture(),
      codec = new SurferInductionCodec(f.development);
    f.development.cases.reverse();
    expect(() => codec.generation(f.view, f.p.profile)).not.toThrow();
    expect(
      codec.decode(
        {
          ...f.p.response,
          rawText: JSON.stringify({
            description: 'large',
            assumptions: [],
            expression: {
              op: 'all',
              args: Array.from({ length: 64 }, () => ({ op: 'literal', value: true })),
            },
          }),
        },
        f.view,
        'r',
        f.p.profile,
      ),
    ).toBeNull();
  });
  it('checkpoints a single proposal before locked evaluation and replays without resending or rereading holdout', async () => {
    const f = inductionFixture(),
      read = vi.spyOn(f.corpus.evaluation, 'read');
    const first = await f.trial().run(f.actor, f.task);
    expect(first.status).toBe('LOCKED_EVALUATED');
    expect(first.evaluation?.receipt.correct).toBe(16);
    expect(first.evaluation?.receipt.evidenceLevel).toBe('CONTROLLED_DATASET_ONLY');
    expect(f.p.control.sends).toBe(1);
    expect(read).toHaveBeenCalledTimes(1);
    const again = await f.trial().run(f.actor, f.task);
    expect(again.execution.replayed).toBe(true);
    expect(again.evaluation?.replayed).toBe(true);
    expect(f.p.control.sends).toBe(1);
    expect(read).toHaveBeenCalledTimes(1);
  });
  it('preserves failed model outputs without reading locked data or automatic repair', async () => {
    const f = inductionFixture(),
      read = vi.spyOn(f.corpus.evaluation, 'read');
    f.p.response.rawText = 'invalid JSON';
    expect((await f.trial().run(f.actor, f.task)).status).toBe('PROPOSAL_INCOMPLETE');
    expect((await f.trial().run(f.actor, f.task)).status).toBe('PROPOSAL_INCOMPLETE');
    expect(read).not.toHaveBeenCalled();
    expect(f.p.control.sends).toBe(1);
  });
  it('does not read holdout or resend when the provider outcome is UNKNOWN', async () => {
    const f = inductionFixture(),
      read = vi.spyOn(f.corpus.evaluation, 'read');
    f.p.control.generateError = true;
    const r = await f.trial().run(f.actor, f.task);
    expect(r.execution.status).toBe('OUTCOME_UNKNOWN');
    await f.trial().run(f.actor, f.task);
    expect(f.p.control.sends).toBe(1);
    expect(read).not.toHaveBeenCalled();
  });
  it('rejects changed training labels before dispatch despite identical case IDs', async () => {
    const f = inductionFixture();
    f.options.development.cases[0] = {
      ...f.options.development.cases[0]!,
      observedOutcome: !f.options.development.cases[0]!.observedOutcome,
    };
    await expect(f.trial().run(f.actor, f.task)).rejects.toThrow('cohort');
    expect(f.p.control.sends).toBe(0);
  });
  it('rejects candidate reselection on the same locked partition', async () => {
    const f = inductionFixture();
    await f.trial().run(f.actor, f.task);
    f.p.response.rawText = JSON.stringify({
      description: 'another proposal',
      assumptions: [],
      expression: { op: 'literal', value: true },
    });
    await expect(
      f.trial().run(f.actor, { ...f.task, operationId: 'new-operation' }),
    ).rejects.toBeDefined();
    expect(f.p.control.sends).toBe(1);
  });
  it('requires a fixed single-call budget and rejects another run before dispatch', async () => {
    const f = inductionFixture();
    await expect(f.trial().run(f.actor, { ...f.task, runId: 'other-run' })).rejects.toThrow(
      'fixed single-proposal',
    );
    expect(f.p.control.sends).toBe(0);
    f.options.runId = 'unsafe_%';
    expect(() => f.trial()).toThrow('one fixed run');
  });
  it('preserves a refuted constant candidate score instead of treating schema success as learning success', async () => {
    const f = inductionFixture();
    f.p.response.rawText = JSON.stringify({
      description: 'bad control',
      assumptions: [],
      expression: { op: 'literal', value: true },
    });
    const r = await f.trial().run(f.actor, f.task);
    expect(r.evaluation?.receipt.status).toBe('REFUTED');
    expect(r.evaluation?.receipt.correct).toBe(8);
    expect(r.evaluation?.receipt.total).toBe(16);
  });
  it('does not touch holdout after Source revocation during the proposal call', async () => {
    const f = inductionFixture(),
      read = vi.spyOn(f.corpus.evaluation, 'read');
    f.p.control.onGenerate = () => {
      f.p.control.allowSource = false;
    };
    const result = await f.trial().run(f.actor, f.task);
    expect(result.status).toBe('PROPOSAL_INCOMPLETE');
    expect(result.execution.frame).toBeNull();
    expect(read).not.toHaveBeenCalled();
    expect(f.p.control.sends).toBe(1);
  });
});
