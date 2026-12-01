import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import { inductionFixture, inductionWire } from '../helpers/surfer-induction-fixture.js';
import { SchemaRegistry } from '../../packages/contracts/src/schema-registry.js';
import {
  decodeSurferExpression,
  surferExpressionJsonSchema,
  type SurferExpression,
} from '../../packages/contracts/src/surfer-learning.js';
import { SurferInductionSchemaCodec } from '../../adapters/surfer-structure-extraction/src/induction-schema.js';
import { SurferInductionFeedbackCodec } from '../../adapters/surfer-structure-extraction/src/induction-feedback.js';
import {
  SurferInductionFeedbackTrial,
  type SurferInductionProposalCodecRegistration,
} from '../../adapters/surfer-document-memory/src/induction-feedback-trial.js';
import { SurferExecutionLedger } from '../../modules/surfer-execution/src/index.js';

const registration: SurferInductionProposalCodecRegistration = {
  revision: 'surfer-induction-schema-feedback-v1',
  create: (d, p) => new SurferInductionSchemaCodec(d, p),
};
function fixture() {
  const f = inductionFixture();
  f.p.profile.promptRevision = registration.revision;
  const ledger = new SurferExecutionLedger(f.p.store, {
      ...f.p.policy,
      maxConcurrent: 1,
      limits: { ...f.p.policy.limits, calls: 3 },
      backgroundLimits: { ...f.p.policy.backgroundLimits, calls: 0 },
    }),
    task = { ...f.task, operationId: 'semantic:' + f.task.runId + ':induction-feedback' },
    options = { ...f.options, ledger, proposalCodec: { ...registration } };
  return {
    ...f,
    ledger,
    task,
    options,
    codec: () => new SurferInductionSchemaCodec(f.development, null),
    trial: () => new SurferInductionFeedbackTrial(options),
  };
}
const lit = { op: 'literal', value: 1 } as const;
describe('Canonical grammar based induction generation', () => {
  const expressions: SurferExpression[] = [
    { op: 'literal', value: true },
    { op: 'field', name: 'temperature' },
    { op: 'all', args: [{ op: 'literal', value: true }] },
    { op: 'any', args: [{ op: 'literal', value: false }] },
    { op: 'not', arg: { op: 'literal', value: true } },
    ...(['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'add', 'sub', 'mul', 'div'] as const).map((op) => ({
      op,
      left: lit,
      right: lit,
    })),
  ];
  for (const expression of expressions)
    it('keeps existing ' + expression.op + ' syntax supported without grammar expansion', () => {
      const f = fixture(),
        codec = f.codec(),
        g = codec.generation(f.view, f.p.profile),
        r = new SchemaRegistry();
      r.register({
        name: 'proposal',
        version: '1.0.0',
        kind: 'query',
        inputSchema: g.responseSchema,
      });
      const wire = { description: 'Contract DOUBLE', assumptions: [], expression };
      expect(() => r.validateInput('proposal', '1.0.0', wire)).not.toThrow();
      expect(() => decodeSurferExpression(expression)).not.toThrow();
      expect(
        codec.decode(
          { ...f.p.response, rawText: JSON.stringify(wire) },
          f.view,
          'server-reservation',
          f.p.profile,
        )?.expression,
      ).toEqual(expression);
    });
  it('uses a detached canonical schema narrowed to Source features', () => {
    const f = fixture(),
      codec = f.codec(),
      g = codec.generation(f.view, f.p.profile),
      schema = surferExpressionJsonSchema(Object.keys(f.development.cases[0]!.features));
    expect(g.responseSchema.definitions).toEqual(schema.definitions);
    (g.responseSchema.definitions.expression.anyOf[1]!.properties as Record<string, unknown>).name =
      { enum: ['oracle'] };
    expect(codec.generation(f.view, f.p.profile).responseSchema.definitions).toEqual(
      schema.definitions,
    );
    expect(() => decodeSurferExpression({ op: 'field', name: 'foreignFeature' })).not.toThrow();
    expect(
      codec.decode(
        {
          ...f.p.response,
          rawText: JSON.stringify({
            description: 'bad',
            assumptions: [],
            expression: { op: 'field', name: 'oracle' },
          }),
        },
        f.view,
        'r',
        f.p.profile,
      ),
    ).toBeNull();
  });
  for (const names of [
    [],
    ['x', 'x'],
    ['constructor'],
    ['prototype'],
    ['bad-name'],
    Array(129).fill('x'),
  ])
    it('rejects invalid Source feature catalog ' + JSON.stringify(names).slice(0, 40), () => {
      expect(() => surferExpressionJsonSchema(names)).toThrow();
    });
  it('rejects unknown operators,wrong node keys,coercion and injected authority', () => {
    const f = fixture(),
      codec = f.codec(),
      good = inductionWire(f.development.cases);
    for (const expression of [
      { op: 'pow', left: lit, right: lit },
      { op: 'field', name: 'temperature', authority: true },
      { op: 'literal', value: null },
      { op: 'all', args: [] },
      { op: 'not', arg: 'true' },
    ])
      expect(
        codec.decode(
          { ...f.p.response, rawText: JSON.stringify({ ...good, expression }) },
          f.view,
          'r',
          f.p.profile,
        ),
      ).toBeNull();
    for (const key of ['score', 'eligible', 'proposer', 'scope', 'validated'])
      expect(
        codec.decode(
          { ...f.p.response, rawText: JSON.stringify({ ...good, [key]: true }) },
          f.view,
          'r',
          f.p.profile,
        ),
      ).toBeNull();
  });
  it('keeps runtime node/depth bounds beyond the shape schema', () => {
    const f = fixture(),
      codec = f.codec(),
      good = inductionWire(f.development.cases);
    let deep: SurferExpression = { op: 'literal', value: true };
    for (let i = 0; i < 17; i++) deep = { op: 'not', arg: deep };
    for (const expression of [
      deep,
      { op: 'all', args: Array(64).fill({ op: 'literal', value: true }) },
    ])
      expect(
        codec.decode(
          { ...f.p.response, rawText: JSON.stringify({ ...good, expression }) },
          f.view,
          'r',
          f.p.profile,
        ),
      ).toBeNull();
  });
  it('preserves original malformed actual response without repairing or certifying it', async () => {
    const f = fixture(),
      archive = JSON.parse(
        fs.readFileSync(
          'docs/implementation/surfer-2026-10-27/execution/r2-07-feedback-live-evidence/live/budget-final.json',
          'utf8',
        ),
      ),
      raw = archive.state.records[0].checkpoint.response.rawText,
      read = vi.spyOn(f.corpus.evaluation, 'read');
    expect(() => JSON.parse(raw)).toThrow();
    f.p.response.rawText = raw;
    const first = await f.trial().run(f.actor, f.task);
    expect(first.steps[0]?.execution.status).toBe('INVALID_OUTPUT');
    expect(first.evaluation).toBeNull();
    await f.trial().run(f.actor, f.task);
    expect(f.p.control.sends).toBe(1);
    expect(read).not.toHaveBeenCalled();
    expect(f.p.response.rawText).toBe(raw);
  });
  it('binds new schema/JSON example and development-only feedback to the provider request', async () => {
    const f = fixture(),
      prepare = vi.spyOn(f.p.gateway, 'prepare'),
      read = vi.spyOn(f.corpus.evaluation, 'read');
    f.p.control.onGenerate = () => {
      f.p.response.rawText =
        f.p.control.sends === 1
          ? JSON.stringify({
              description: 'DOUBLE',
              assumptions: [],
              expression: { op: 'literal', value: true },
            })
          : JSON.stringify(inductionWire(f.development.cases));
    };
    const r = await f.trial().run(f.actor, f.task);
    expect(r.steps.map((s) => s.assessment?.correct)).toEqual([16, 32]);
    expect(r.evaluation?.receipt.correct).toBe(16);
    const request = prepare.mock.calls[1]![1];
    expect(request.systemInstruction).toContain('Format-only example');
    expect(JSON.parse(request.prompt).feedback.mismatches).toHaveLength(16);
    expect(JSON.stringify(request.responseSchema)).toContain('definitions');
    expect(request.prompt).not.toMatch(
      /:locked:|:counterexample:|:future:|contract-seed-not-live-generation/,
    );
    await f.trial().run(f.actor, f.task);
    expect(f.p.control.sends).toBe(2);
    expect(read).toHaveBeenCalledTimes(1);
  });
  it('rejects stale Source and response identity with the new codec', () => {
    const f = fixture(),
      view = structuredClone(f.view);
    view.anchors.reverse();
    expect(() => f.codec().generation(view, f.p.profile)).toThrow('Source');
    expect(
      f.codec().decode({ ...f.p.response, modelVersion: 'foreign' }, f.view, 'r', f.p.profile),
    ).toBeNull();
  });
  it('fences profile/registration mismatch before provider send', async () => {
    const f = fixture();
    expect(
      () =>
        new SurferInductionFeedbackTrial({
          ...f.options,
          proposalCodec: { ...registration, revision: 'foreign' },
        }),
    ).toThrow();
    f.options.proposalCodec.create = (d, p) => new SurferInductionFeedbackCodec(d, p);
    await expect(f.trial().run(f.actor, f.task)).rejects.toThrow('registration revision');
    expect(f.p.control.sends).toBe(0);
  });
  it('snapshots the server registration and rejects revision changes on a later step', async () => {
    const f = fixture(),
      original = f.options.proposalCodec.create,
      trial = f.trial();
    f.options.proposalCodec.create = () => {
      throw Error('mutated');
    };
    expect((await trial.run(f.actor, f.task)).evaluation?.receipt.correct).toBe(16);
    const g = fixture();
    let n = 0;
    g.options.proposalCodec.create = (d, p) =>
      ++n === 1 ? original(d, p) : new SurferInductionFeedbackCodec(d, p);
    g.p.response.rawText = JSON.stringify({
      description: 'DOUBLE',
      assumptions: [],
      expression: { op: 'literal', value: true },
    });
    await expect(g.trial().run(g.actor, g.task)).rejects.toThrow('registration revision');
    expect(g.p.control.sends).toBe(1);
  });
});
