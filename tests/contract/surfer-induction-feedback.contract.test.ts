import { describe, it, expect, vi } from 'vitest';
import { inductionFixture, inductionWire } from '../helpers/surfer-induction-fixture.js';
import { SurferExecutionLedger } from '../../modules/surfer-execution/src/index.js';
import { SurferInductionFeedbackTrial } from '../../adapters/surfer-document-memory/src/induction-feedback-trial.js';
import { SurferInductionFeedbackCodec } from '../../adapters/surfer-structure-extraction/src/induction-feedback.js';
import { assessSurferInductionDevelopment } from '../../modules/surfer-learning/src/development-assessment.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';

const bad = JSON.stringify({
  description: 'Constant proposer DOUBLE',
  assumptions: [],
  expression: { op: 'literal', value: true },
});
function fixture() {
  const f = inductionFixture();
  f.p.profile.promptRevision = 'surfer-induction-development-feedback-v1';
  const ledger = new SurferExecutionLedger(f.p.store, {
    ...f.p.policy,
    limits: { ...f.p.policy.limits, calls: 3 },
    backgroundLimits: { ...f.p.policy.backgroundLimits, calls: 0 },
    maxConcurrent: 1,
  });
  const task = { ...f.task, operationId: 'semantic:' + f.task.runId + ':induction-feedback' },
    options = { ...f.options, ledger };
  return { ...f, task, ledger, options, trial: () => new SurferInductionFeedbackTrial(options) };
}
describe('Development-only feedback and first eligible selection', () => {
  it('feeds only development contradictions then atomically claims before a single locked read', async () => {
    const f = fixture(),
      read = vi.spyOn(f.corpus.evaluation, 'read'),
      claim = vi.spyOn(f.experiments, 'claim'),
      prepare = vi.spyOn(f.p.gateway, 'prepare');
    f.p.control.onGenerate = () => {
      f.p.response.rawText =
        f.p.control.sends === 1 ? bad : JSON.stringify(inductionWire(f.development.cases));
    };
    const r = await f.trial().run(f.actor, f.task);
    expect(r.steps.map((s) => s.assessment?.correct)).toEqual([16, 32]);
    expect(r.selection?.index).toBe(1);
    expect(r.evaluation?.receipt.correct).toBe(16);
    expect(f.p.control.sends).toBe(2);
    expect(read).toHaveBeenCalledTimes(1);
    expect(claim.mock.invocationCallOrder[0]).toBeLessThan(read.mock.invocationCallOrder[0]!);
    const prompt = JSON.parse(prepare.mock.calls[1]![1].prompt);
    expect(prompt.feedback.correct).toBe(16);
    expect(prompt.feedback.mismatches).toHaveLength(16);
    expect(
      prompt.feedback.mismatches.every((x: { caseId: string }) =>
        x.caseId.includes(':development:'),
      ),
    ).toBe(true);
    expect(JSON.stringify(prompt)).not.toMatch(
      /:locked:|:counterexample:|:future:|contract-seed-not-live-generation/,
    );
    expect(prompt.feedback.candidateDigest).toBe(surferDigest(r.steps[0]!.execution.frame));
    const again = await f.trial().run(f.actor, f.task);
    expect(again.evaluation?.replayed).toBe(true);
    expect(again.selection).toEqual(r.selection);
    expect(again.steps.every((s) => s.execution.replayed)).toBe(true);
    expect(f.p.control.sends).toBe(2);
    expect(read).toHaveBeenCalledTimes(1);
  });
  it('stops at the first development-consistent checkpoint', async () => {
    const f = fixture(),
      r = await f.trial().run(f.actor, f.task);
    expect(r.selection?.index).toBe(0);
    expect(r.steps).toHaveLength(1);
    expect(r.steps[0]?.assessment?.eligible).toBe(true);
    expect(r.steps[0]?.assessment?.evidenceLevel).toBe('DEVELOPMENT_CONSISTENCY_ONLY');
    expect(f.p.control.sends).toBe(1);
  });
  it('exhausts three valid failures without consuming holdout and replays without sends', async () => {
    const f = fixture(),
      read = vi.spyOn(f.corpus.evaluation, 'read'),
      claim = vi.spyOn(f.experiments, 'claim');
    f.p.response.rawText = bad;
    const r = await f.trial().run(f.actor, f.task);
    expect(r.status).toBe('DEVELOPMENT_REJECTED');
    expect(r.steps).toHaveLength(3);
    expect(r.selection).toBeNull();
    expect(r.evaluation).toBeNull();
    expect(f.p.control.sends).toBe(3);
    expect(read).not.toHaveBeenCalled();
    expect(claim).not.toHaveBeenCalled();
    await f.trial().run(f.actor, f.task);
    expect(f.p.control.sends).toBe(3);
  });
  for (const kind of ['malformed', 'unknown', 'notSent', 'source', 'settlement'] as const)
    it('stops ' + kind + ' without automatically proposing another candidate', async () => {
      const f = fixture(),
        read = vi.spyOn(f.corpus.evaluation, 'read');
      if (kind === 'malformed') f.p.response.rawText = '{bad';
      if (kind === 'unknown') f.p.control.generateError = true;
      if (kind === 'notSent') f.p.control.notSent = true;
      if (kind === 'source') f.p.control.allowSource = false;
      if (kind === 'settlement') f.p.control.failSettleOnce = true;
      const r = await f.trial().run(f.actor, f.task);
      expect(r.status).toBe('PROPOSAL_INCOMPLETE');
      expect(r.steps).toHaveLength(1);
      expect(read).not.toHaveBeenCalled();
      const sends = f.p.control.sends;
      await f.trial().run(f.actor, f.task);
      expect(f.p.control.sends).toBe(sends);
    });
  it('stops an invalid second proposal without format repair', async () => {
    const f = fixture(),
      read = vi.spyOn(f.corpus.evaluation, 'read');
    f.p.control.onGenerate = () => {
      f.p.response.rawText = f.p.control.sends === 1 ? bad : 'invalid';
    };
    const r = await f.trial().run(f.actor, f.task);
    expect(r.status).toBe('PROPOSAL_INCOMPLETE');
    expect(r.steps).toHaveLength(2);
    expect(f.p.control.sends).toBe(2);
    expect(read).not.toHaveBeenCalled();
  });
  it('fences concurrent callers to one send and one locked read', async () => {
    const f = fixture(),
      read = vi.spyOn(f.corpus.evaluation, 'read');
    const r = await Promise.all([f.trial().run(f.actor, f.task), f.trial().run(f.actor, f.task)]);
    expect(r.some((x) => x.status === 'LOCKED_EVALUATED')).toBe(true);
    expect(f.p.control.sends).toBe(1);
    expect(read).toHaveBeenCalledTimes(1);
  });
  for (const change of ['labels', 'revision', 'ids'] as const)
    it('rejects substituted ' + change + ' before dispatch', async () => {
      const f = fixture();
      if (change === 'labels')
        f.options.development.cases[0] = {
          ...f.options.development.cases[0]!,
          observedOutcome: !f.options.development.cases[0]!.observedOutcome,
        };
      if (change === 'revision') {
        const describe = f.options.dataset.describe.bind(f.options.dataset);
        f.options.dataset = {
          ...f.options.dataset,
          describe: async (c) => ({ ...(await describe(c)), revision: 3 }),
        };
      }
      if (change === 'ids') f.options.development.cases.reverse();
      await expect(f.trial().run(f.actor, f.task)).rejects.toThrow('cohort');
      expect(f.p.control.sends).toBe(0);
    });
  for (const change of ['operation', 'run', 'attempt', 'priority', 'actor'] as const)
    it('rejects changed ' + change + ' binding before dispatch', async () => {
      const f = fixture(),
        task = { ...f.task },
        actor = { ...f.actor };
      if (change === 'operation') task.operationId += 'x';
      if (change === 'run') task.runId += 'x';
      if (change === 'attempt') task.attempt = 2;
      if (change === 'priority') task.priority = 'BACKGROUND' as typeof task.priority;
      if (change === 'actor') actor.projectId = 'other';
      await expect(f.trial().run(actor, task)).rejects.toThrow('fixed run');
      expect(f.p.control.sends).toBe(0);
    });
  it('rejects a different profile or a multi-worker/more-call policy', () => {
    const f = fixture();
    expect(
      () =>
        new SurferInductionFeedbackTrial({
          ...f.options,
          profile: { ...f.p.profile, promptRevision: 'other' },
        }),
    ).toThrow();
    for (const policy of [
      { ...f.ledger.policy, maxConcurrent: 2 },
      { ...f.ledger.policy, limits: { ...f.ledger.policy.limits, calls: 4 } },
    ])
      expect(
        () =>
          new SurferInductionFeedbackTrial({
            ...f.options,
            ledger: new SurferExecutionLedger(f.p.store, policy),
          }),
      ).toThrow();
  });
  it('never rereads or reselects after uncertain experiment completion', async () => {
    const f = fixture(),
      read = vi.spyOn(f.corpus.evaluation, 'read');
    vi.spyOn(f.experiments, 'complete').mockRejectedValue(Error('lost completion'));
    await expect(f.trial().run(f.actor, f.task)).rejects.toThrow();
    await expect(f.trial().run(f.actor, f.task)).rejects.toThrow();
    expect(f.p.control.sends).toBe(1);
    expect(read).toHaveBeenCalledTimes(1);
  });
  it('rejects evaluator label corruption rather than silently replacing the score', async () => {
    const f = fixture(),
      read = f.corpus.evaluation.read.bind(f.corpus.evaluation);
    f.options.dataset = {
      ...f.corpus.evaluation,
      read: async (c, p) => {
        const r = await read(c, p);
        return { ...r, expected: r.expected.map((e) => ({ ...e, outcome: !e.outcome })) };
      },
    };
    await expect(f.trial().run(f.actor, f.task)).rejects.toThrow('digest');
    expect(f.p.control.sends).toBe(1);
  });
  it('preserves a development-perfect overfit candidate refuted on the locked split', async () => {
    const f = fixture(),
      wire = inductionWire(f.development.cases),
      max = Math.max(...f.development.cases.map((c) => Number(c.features.temperature!.value)));
    wire.expression = {
      op: 'all',
      args: [
        wire.expression,
        {
          op: 'lte',
          left: { op: 'field', name: 'temperature' },
          right: { op: 'literal', value: max, unit: 'Cel' },
        },
      ],
    };
    f.p.response.rawText = JSON.stringify(wire);
    const r = await f.trial().run(f.actor, f.task);
    expect(r.steps[0]?.assessment?.correct).toBe(32);
    expect(r.evaluation?.receipt.status).toBe('REFUTED');
    const again = await f.trial().run(f.actor, f.task);
    expect(again.evaluation?.receipt).toEqual(r.evaluation?.receipt);
    expect(f.p.control.sends).toBe(1);
  });
  it('treats unit/type UNKNOWN as inadmissible and rejects a foreign candidate', () => {
    const f = fixture(),
      codec = new SurferInductionFeedbackCodec(f.development, null),
      c = codec.decode(f.p.response, f.view, 'r', f.p.profile)!;
    expect(assessSurferInductionDevelopment(f.development, c).correct).toBe(32);
    const a = assessSurferInductionDevelopment(f.development, {
      ...c,
      expression: {
        op: 'gte',
        left: { op: 'field', name: 'temperature' },
        right: { op: 'literal', value: 0, unit: 'm' },
      },
    });
    expect(a.unknown).toBe(32);
    expect(a.eligible).toBe(false);
    expect(() =>
      assessSurferInductionDevelopment(f.development, { ...c, domain: 'other' }),
    ).toThrow('cohort');
  });
  it('isolates caller mutations and rejects forged model scores or authority', () => {
    const f = fixture(),
      base = new SurferInductionFeedbackCodec(f.development, null),
      c = base.decode({ ...f.p.response, rawText: bad }, f.view, 'r', f.p.profile)!;
    const codec = new SurferInductionFeedbackCodec(f.development, c);
    (c as { expression: unknown }).expression = { op: 'literal', value: false };
    f.development.cases.reverse();
    const prompt = JSON.parse(codec.generation(f.view, f.p.profile).prompt);
    expect(prompt.feedback.correct).toBe(16);
    expect(prompt.feedback.expression.value).toBe(true);
    for (const key of ['correct', 'eligible', 'selection', 'authority'])
      expect(
        base.decode(
          {
            ...f.p.response,
            rawText: JSON.stringify({ ...inductionWire(f.development.cases), [key]: true }),
          },
          f.view,
          'r',
          f.p.profile,
        ),
      ).toBeNull();
  });
});
