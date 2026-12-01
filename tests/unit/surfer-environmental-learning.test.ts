import { describe, expect, it } from 'vitest';
import type { SurferCognitiveView } from '../../packages/contracts/src/surfer-cognition.js';
import { sha256Text, unicodeLength } from '../../packages/contracts/src/document-evidence.js';
import {
  admitSurferEnvironmentalObservation,
  prepareSurferEnvironmentalDevelopment,
  prepareSurferEnvironmentalEvaluation,
} from '../../modules/surfer-learning/src/environmental-learning.js';
import {
  surferBoundedCandidate,
  surferBoundedExperimentSpec,
} from '../../modules/surfer-learning/src/bounded-candidate.js';
import { proposeSurferBoundedComparison } from '../../modules/surfer-learning/src/bounded-proposer.js';
import { SurferExperimentService } from '../../modules/surfer-learning/src/experiment-service.js';
import { InMemorySurferExperimentStore } from '../../adapters/surfer-experiment-in-memory/src/index.js';
import { SURFER_BOUNDED_LIMITS } from '../../packages/contracts/src/surfer-bounded-induction.js';
import type { SurferAccessContext } from '../../packages/contracts/src/surfer-experiment.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { environmentalLearningTexts } from '../helpers/surfer-environmental-learning-fixture.js';

const datasetId = 'environment-learning-test';
function view(text: string, sourceId: string) {
  return {
    basis: { authority: { projectId: 'project-1' } },
    anchors: [
      {
        rawLiteral: text,
        position: { start: 0, end: unicodeLength(text) },
        scope: { spaceId: 'project-1', accessScope: ['owner'], sensitivity: 'private' },
        source: {
          sourceId,
          evidenceId: sourceId + '-e',
          sourceVersionId: sourceId + '-v1',
          sourceContentHash: sha256Text(text),
        },
      },
    ],
  } as unknown as SurferCognitiveView;
}

describe('Environmental report learning admission', () => {
  const { narrative, executionRecord } = environmentalLearningTexts('JOB-1');
  const admit = (report: string, log: string) =>
    admitSurferEnvironmentalObservation(datasetId, view(report, 'report'), view(log, 'record'));
  it('admits measured temperature and keeps two distinct evidence witnesses', () => {
    expect(admit(narrative, executionRecord)).toMatchObject({
      status: 'ELIGIBLE',
      case: {
        observedOutcome: true,
        features: { chamberMinimum: { value: -4, unit: 'degF' } },
        witnesses: [{ sourceId: 'report' }, { sourceId: 'record' }],
      },
    });
    expect(admit(narrative, narrative)).toEqual({ status: 'WITHHELD', reason: 'SAME_SOURCE' });
  });
  it('withholds a different attempt or specimen before comparing measurements', () => {
    for (const changed of [
      executionRecord.replace('Attempt: 1', 'Attempt: 2'),
      executionRecord.replace('UNIT-2', 'UNIT-3'),
    ])
      expect(admit(narrative, changed)).toEqual({ status: 'WITHHELD', reason: 'EVENT_MISMATCH' });
  });
  it('withholds missing support, mismatched temperatures and outcome disagreements', () => {
    expect(admit(narrative, 'Calibration document')).toEqual({
      status: 'WITHHELD',
      reason: 'UNSUPPORTED_RECORD',
    });
    for (const log of [
      executionRecord.replace('-4 to -4', '-5 to -4'),
      executionRecord.replace('PASS', 'FAIL'),
    ])
      expect(admit(narrative, log)).toEqual({ status: 'WITHHELD', reason: 'OBSERVATION_MISMATCH' });
  });
  it('withholds retests and conflicting verdicts even when the execution record repeats a value', () => {
    for (const addition of [
      'The anomaly required testing to be repeated.',
      'The EUT failed to meet the requirements of the Low Temperature Test.',
    ])
      expect(admit(narrative + '\n' + addition, executionRecord)).toEqual({
        status: 'WITHHELD',
        reason: 'UNRESOLVED_REPORT',
      });
  });
  it('requires unique executions and both outcomes before constructing proposer input', () => {
    const row = admit(narrative, executionRecord);
    expect(prepareSurferEnvironmentalDevelopment(datasetId, [row]).development).toBeNull();
    expect(() => prepareSurferEnvironmentalDevelopment(datasetId, [row, row])).toThrow(
      'cannot reuse',
    );
    const make = (allPass: boolean) =>
      Array.from({ length: 32 }, (_, i) => {
        const pass = allPass || i >= 16;
        const { narrative, executionRecord } = environmentalLearningTexts(
          'JOB-' + i,
          pass ? 'PASS' : 'FAIL',
          i - 20,
        );
        return admitSurferEnvironmentalObservation(
          datasetId,
          view(narrative, 'report-' + i),
          view(executionRecord, 'record-' + i),
        );
      });
    expect(prepareSurferEnvironmentalDevelopment(datasetId, make(true)).development).toBeNull();
    const { development } = prepareSurferEnvironmentalDevelopment(datasetId, make(false));
    expect(development?.cases).toHaveLength(32);
    expect(
      proposeSurferBoundedComparison(
        {
          contract: 'surfer.bounded-induction-request.v1',
          runId: 'environment-diagnostic',
          operationId: 'semantic:environment-diagnostic:bounded-induction:propose',
          spaceId: 'project-1',
          sourceDigest: surferDigest(development),
          development,
        },
        SURFER_BOUNDED_LIMITS,
      ),
    ).toMatchObject({ status: 'PROPOSED' });
  });
});

const context: SurferAccessContext = {
  spaceId: 'project-1',
  accessScope: ['owner'],
  clearance: 'private',
};
function cohort(partition: string, length: number, counterexamples = false) {
  return Array.from({ length }, (_, i) => {
    const positive = i >= length / 2;
    const temperature = partition === 'DEV' ? i - 16 : positive ? 30 + i : -30 - i;
    const id = partition + '-' + i;
    const { narrative, executionRecord } = environmentalLearningTexts(
      id,
      positive !== counterexamples ? 'PASS' : 'FAIL',
      temperature,
      'SPECIMEN-' + id,
    );
    const row = admitSurferEnvironmentalObservation(
      datasetId,
      view(narrative, 'report-' + id),
      view(executionRecord, 'record-' + id),
    );
    if (row.status !== 'ELIGIBLE') throw new Error('Authored cohort failed admission');
    return row;
  });
}

describe('Environmental report locked evaluation', () => {
  it('withholds incomplete and single-outcome locked cohorts', () => {
    const dev = cohort('DEV', 32);
    const locked = cohort('TEST', 16);
    expect(prepareSurferEnvironmentalEvaluation(datasetId, dev, locked.slice(1))).toMatchObject({
      lockedEligible: 15,
      evaluation: null,
    });
    expect(
      prepareSurferEnvironmentalEvaluation(
        datasetId,
        dev,
        locked.map((row) => ({ ...row, case: { ...row.case, observedOutcome: true } })),
      ),
    ).toMatchObject({ lockedEligible: 16, evaluation: null });
  });

  it('rejects reused events, specimens, executions and source identifiers or content', () => {
    const dev = cohort('DEV', 32);
    const locked = cohort('TEST', 16);
    const [previous] = dev;
    const [first, ...remaining] = locked;
    const prepare = (row: (typeof locked)[number]) =>
      prepareSurferEnvironmentalEvaluation(datasetId, dev, [row, ...remaining]);
    expect(() => prepare(previous!)).toThrow('execution or witness');
    expect(() => prepare({ ...first!, specimenId: previous!.specimenId })).toThrow('specimen');
    expect(() => prepare({ ...first!, executionId: previous!.executionId })).toThrow('execution');
    expect(() => prepare({ ...first!, specimenId: remaining[0]!.specimenId })).toThrow(
      'distinct locked',
    );
    expect(() => prepare({ ...first!, executionId: remaining[0]!.executionId })).toThrow(
      'distinct locked',
    );
    for (const field of ['sourceId', 'materialDigest'] as const) {
      expect(() =>
        prepare({
          ...first!,
          case: {
            ...first!.case,
            witnesses: first!.case.witnesses.map((witness) => ({
              ...witness,
              [field]: previous!.case.witnesses[0]![field],
            })),
          },
        }),
      ).toThrow('execution or witness');
    }
  });

  it('freezes the digest, separates labels from inputs and authorizes the evaluation scope', async () => {
    const dev = cohort('DEV', 32);
    const locked = cohort('TEST', 16);
    const prepared = prepareSurferEnvironmentalEvaluation(datasetId, dev, locked);
    const { evaluation } = prepared;
    const before = await evaluation!.describe(context);
    const reordered = prepareSurferEnvironmentalEvaluation(datasetId, dev, [...locked].reverse());
    expect(await reordered.evaluation!.describe(context)).toEqual(before);
    expect(prepared.development?.cases.every((row) => row.caseId.includes(':development:'))).toBe(
      true,
    );
    const data = await evaluation!.read(context, 'locked');
    expect(
      data.inputs.every((row) => row.caseId.includes(':locked:') && !('observedOutcome' in row)),
    ).toBe(true);
    expect(data.expected).toHaveLength(16);
    locked[0]!.case = { ...locked[0]!.case, observedOutcome: !locked[0]!.case.observedOutcome };
    expect(await evaluation!.read(context, 'locked')).toEqual(data);
    await expect(evaluation!.describe({ ...context, spaceId: 'other' })).rejects.toMatchObject({
      code: 'POLICY_DENIED',
    });
    await expect(evaluation!.read(context, 'future')).rejects.toThrow('locked-only');
  });

  it.each([
    { reverse: false, correct: 16, status: 'SCOPE_VALIDATED' },
    { reverse: true, correct: 0, status: 'REFUTED' },
  ])(
    'scores a fixed candidate on a locked cohort with $status',
    async ({ reverse, correct, status }) => {
      const { development, evaluation } = prepareSurferEnvironmentalEvaluation(
        datasetId,
        cohort('DEV', 32),
        cohort('TEST', 16, reverse),
      );
      const operationId = 'semantic:environment-diagnostic:bounded-induction:propose';
      const proposal = proposeSurferBoundedComparison(
        {
          contract: 'surfer.bounded-induction-request.v1',
          runId: 'environment-diagnostic',
          operationId,
          spaceId: 'project-1',
          sourceDigest: surferDigest(development),
          development,
        },
        SURFER_BOUNDED_LIMITS,
      );
      if (proposal.status !== 'PROPOSED') throw new Error('Expected a fixed local candidate');
      const candidate = surferBoundedCandidate(
        development!,
        operationId,
        proposal,
        'authoring-run',
      );
      const { revision } = await evaluation!.describe(context);
      const spec = surferBoundedExperimentSpec(development!, operationId, revision, candidate);
      const service = new SurferExperimentService(evaluation!, new InMemorySurferExperimentStore());
      const { receipt } = await service.evaluate(candidate, spec, context);
      expect(receipt).toMatchObject({
        status,
        correct,
        total: 16,
        unknown: 0,
        evidenceLevel: 'CONTROLLED_DATASET_ONLY',
        semanticAssessment: 'NOT_EVALUATED',
      });
      await expect(service.evaluate(candidate, spec, context)).resolves.toMatchObject({
        replayed: true,
      });
    },
  );
});
