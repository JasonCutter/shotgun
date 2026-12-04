import type {
  SurferExperimentDatasetPort,
  SurferExperimentStorePort,
  SurferExperimentReceipt,
} from '../../../packages/contracts/src/surfer-experiment.js';
import {
  assertSurferJson,
  surferDigest,
  surferFailure,
} from '../../../packages/contracts/src/surfer-learning.js';
import type {
  SurferReplacementPreparation,
  SurferSupportedFutureReceipt,
} from '../../../modules/surfer-learning/src/replacement-proof.js';
import {
  readSurferReplacementEvaluation,
  surferReplacementSpec,
  surferReplacementWindowDescriptor,
  type surferReplacementCandidate,
} from '../../../modules/surfer-learning/src/replacement-proof.js';
import { applySurferObservedRule } from '../../../modules/surfer-learning/src/scoped-rule-application.js';
import { SurferExperimentService } from '../../../modules/surfer-learning/src/experiment-service.js';
import {
  readSurferRuleMemorySession,
  type SurferCompletedExperimentPort,
  type SurferScopedRuleMemorySessionPort,
} from '../../../packages/contracts/src/surfer-rule-memory.js';
import { surferTemporalPosition } from '../../../modules/surfer-learning/src/empirical-temporal-evaluation.js';
import { qualifiesSurferEmpiricalHoldout } from '../../../modules/surfer-learning/src/empirical-policy.js';
/** Evaluator owner only. The proposer receives none of these capabilities. Admission proof uses the same journal completion. */
export async function evaluateSurferReplacementFuture(
  p: SurferReplacementPreparation,
  candidate: ReturnType<typeof surferReplacementCandidate>,
  dataset: SurferExperimentDatasetPort,
  store: SurferExperimentStorePort & SurferCompletedExperimentPort,
  windowIndex = 2,
) {
  let support: SurferSupportedFutureReceipt['applicationSupport'] | null = null;
  const timeline = p.timeline;
  const window = timeline?.windows[windowIndex];
  const descriptor = window
    ? surferReplacementWindowDescriptor(p.descriptor, window)
    : p.descriptor;
  const guarded: SurferExperimentDatasetPort = {
      describe: async (c) => {
        const d = await dataset.describe(c);
        if (surferDigest(d) !== surferDigest(descriptor))
          throw surferFailure('Replacement future descriptor changed.');
        return d;
      },
      read: async (c, partition) => {
        if (partition !== 'future')
          throw surferFailure('Replacement evaluator only reads the new future partition.');
        const raw = await dataset.read(c, partition);
        assertSurferJson(raw);
        const data = structuredClone(raw);
        if (window && timeline) {
          const position = (event: string) => surferTemporalPosition(event, timeline.clock);
          if (
            data.inputs.some((row) => {
              const time = position(row.eventGroup);
              return (
                time < position(window.start) ||
                time > position(window.end) ||
                surferDigest(row.features.scenario ?? null) !==
                  surferDigest({ value: p.parent.proof.empirical!.scenario })
              );
            })
          )
            throw surferFailure(
              'Replacement test record is outside its sealed time window or scenario.',
            );
        }
        if (
          data.inputs.length !== 16 ||
          data.inputs.some(
            (row) =>
              applySurferObservedRule(candidate, p.development.cases, { ...row.features })
                .outcome === 'UNKNOWN',
          )
        )
          throw surferFailure('Future input is outside deployed observed support.');
        support = {
          contract: 'surfer.observed-support-gate.v1',
          supportDigest: surferDigest(p.development.cases),
          candidateDigest: surferDigest(candidate),
          futureDigest: descriptor.partitions.future.digest,
          inputs: data.inputs.map((row) => ({
            caseId: row.caseId,
            featuresDigest: surferDigest(row.features),
          })),
          supported: 16,
        };
        return data;
      },
    },
    journal: SurferExperimentStorePort = {
      claim: (r) => store.claim(r),
      fail: (r, s) => store.fail(r, s),
      complete: async (r, receipt: SurferExperimentReceipt) => {
        if (!support) throw surferFailure('Missing future support admission proof.');
        await store.complete(r, {
          ...receipt,
          applicationSupport: support,
        } as SurferSupportedFutureReceipt);
      },
    };
  const spec = surferReplacementSpec(p, candidate, windowIndex);
  await new SurferExperimentService(guarded, journal).evaluate(candidate, spec, p.context);
  const receipt = await store.readCompleted(spec.experimentId);
  if (!receipt) throw surferFailure('Replacement future completion is unavailable.');
  return receipt as SurferSupportedFutureReceipt;
}

export async function evaluateSurferReplacement(
  p: SurferReplacementPreparation,
  candidate: ReturnType<typeof surferReplacementCandidate>,
  datasets: readonly [
    SurferExperimentDatasetPort,
    SurferExperimentDatasetPort,
    SurferExperimentDatasetPort,
  ],
  store: SurferExperimentStorePort & SurferCompletedExperimentPort,
) {
  const first = await evaluateSurferReplacementFuture(p, candidate, datasets[0], store, 0);
  if (!qualifiesSurferEmpiricalHoldout(first))
    return { status: 'REJECTED' as const, receipt: null, stability: [first] };
  const second = await evaluateSurferReplacementFuture(p, candidate, datasets[1], store, 1);
  const stability: [SurferSupportedFutureReceipt, SurferSupportedFutureReceipt] = [first, second];
  if (!qualifiesSurferEmpiricalHoldout(second))
    return { status: 'REJECTED' as const, receipt: null, stability };
  const final = await evaluateSurferReplacementFuture(p, candidate, datasets[2], store);
  return qualifiesSurferEmpiricalHoldout(final)
    ? { status: 'QUALIFIED' as const, receipt: final, stability }
    : { status: 'REJECTED' as const, receipt: final, stability };
}

export function evaluateSurferSourceReplacement(
  sessions: SurferScopedRuleMemorySessionPort,
  actor: unknown,
  p: SurferReplacementPreparation,
  candidate: ReturnType<typeof surferReplacementCandidate>,
  store: SurferExperimentStorePort & SurferCompletedExperimentPort,
) {
  return evaluateSurferReplacementFuture(p, candidate, {
    describe: async () => p.descriptor,
    read: async (_context, partition) => {
      if (partition !== 'future') throw surferFailure('Expected the independent future Source partition.');
      const rows = await readSurferRuleMemorySession(sessions, actor, (s) =>
        readSurferReplacementEvaluation(s.source, actor, p));
      return {
        inputs: rows.map(({ observedOutcome: _outcome, ...input }) => input),
        expected: rows.map(({ caseId, observedOutcome }) => ({ caseId, outcome: observedOutcome })),
      };
    },
  }, store);
}
