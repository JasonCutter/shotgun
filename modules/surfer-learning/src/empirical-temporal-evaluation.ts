import type {
  SurferAccessContext,
  SurferExperimentDatasetPort,
  SurferExperimentStorePort,
} from '../../../packages/contracts/src/surfer-experiment.js';
import { decodeSurferInductionDevelopment } from '../../../packages/contracts/src/surfer-induction.js';
import {
  decodeSurferRuleCandidate,
  surferDigest,
  surferFailure,
} from '../../../packages/contracts/src/surfer-learning.js';
import { assessSurferInductionDevelopment } from './development-assessment.js';
import { surferBoundedExperimentSpec } from './bounded-candidate.js';
import {
  qualifiesSurferEmpiricalDevelopment,
  qualifiesSurferEmpiricalHoldout,
} from './empirical-policy.js';
import { SurferExperimentService } from './experiment-service.js';
import { decodeSurferAccessContext } from '../../../packages/contracts/src/surfer-experiment.js';
import { assertSurferJson } from '../../../packages/contracts/src/surfer-learning.js';
import type {
  SurferTemporalClock,
  SurferTemporalWindowSeal,
} from '../../../packages/contracts/src/surfer-rule-memory.js';

type Window = { start: string; end: string; digest: string; dataset: SurferExperimentDatasetPort };
const cycleIndex = (value: string) => {
  const match = /^cycle:([0-9]{1,12})$/.exec(value);
  if (!match || match[1]!.startsWith('0'))
    throw surferFailure('Expected a canonical positive cycle index.');
  return Number(match[1]);
};
const timestamp = (value: string) => {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(value))
    throw surferFailure('Expected a canonical test timestamp on the dataset clock.');
  const time = Date.parse(value + 'Z');
  if (!Number.isFinite(time) || new Date(time).toISOString() !== value + '.000Z')
    throw surferFailure('Invalid test timestamp.');
  return time;
};
export function surferTemporalPosition(value: string, clock: SurferTemporalClock) {
  switch (clock) {
    case 'CYCLE_INDEX':
      return cycleIndex(value);
    case 'TIMESTAMP':
      return timestamp(value);
    default:
      throw surferFailure('Invalid temporal clock.');
  }
}
function orderedWindows<T extends Pick<Window, 'start' | 'end' | 'digest'>>(
  development: ReturnType<typeof decodeSurferInductionDevelopment>,
  windows: readonly T[],
  clock: SurferTemporalClock = 'TIMESTAMP',
) {
  const order = (value: string) => surferTemporalPosition(value, clock);
  let end = Math.max(...development.cases.map((row) => order(row.eventGroup)));
  if (windows.length !== 3)
    throw surferFailure('Expected two stability windows and a final holdout.');
  return windows.map((window) => {
    const startOrder = order(window.start),
      endOrder = order(window.end);
    if (startOrder <= end || endOrder < startOrder || !/^sha256:[a-f0-9]{64}$/.test(window.digest))
      throw surferFailure('Temporal evaluation windows must be ordered and disjoint.');
    end = endOrder;
    return { ...window, startOrder, endOrder };
  });
}
function windowSeal(
  windows: readonly Pick<Window, 'start' | 'end' | 'digest'>[],
  scenario?: string,
) {
  const partitions = windows.map(({ start, end, digest }) => ({ start, end, digest }));
  return surferDigest(scenario === undefined ? partitions : { partitions, scenario });
}

export function surferTemporalSpecs(
  development: ReturnType<typeof decodeSurferInductionDevelopment>,
  candidate: ReturnType<typeof decodeSurferRuleCandidate>,
  windows: readonly SurferTemporalWindowSeal[],
  clock: SurferTemporalClock = 'TIMESTAMP',
  scenario?: string,
) {
  const seal = windowSeal(windows, scenario);
  return orderedWindows(development, windows, clock).map((window, index) =>
    surferBoundedExperimentSpec(
      development,
      `empirical-temporal:${seal}:${index}`,
      window.revision,
      candidate,
    ),
  );
}

/** Evaluates one frozen candidate on two chronological windows before opening a final holdout. */
export async function evaluateSurferEmpiricalTemporal(input: {
  development: unknown;
  candidate: unknown;
  context: SurferAccessContext;
  windows: readonly [Window, Window, Window];
  store: SurferExperimentStorePort;
  clock?: SurferTemporalClock;
  scenario?: string;
}) {
  const development = decodeSurferInductionDevelopment(input.development);
  const candidate = decodeSurferRuleCandidate(input.candidate);
  const context = decodeSurferAccessContext(input.context);
  const assessment = assessSurferInductionDevelopment(development, candidate);
  const order = (value: string) => surferTemporalPosition(value, input.clock ?? 'TIMESTAMP');
  const scenario = input.scenario;
  const matchesScenario = (features: (typeof development.cases)[number]['features']) =>
    scenario === undefined ||
    surferDigest(features.scenario ?? null) === surferDigest({ value: scenario });
  if (!qualifiesSurferEmpiricalDevelopment(development, assessment))
    throw surferFailure('Candidate is ineligible on development.');
  if (
    scenario !== undefined &&
    (!scenario.trim() ||
      scenario.length > 256 ||
      development.cases.some((row) => !matchesScenario(row.features)))
  )
    throw surferFailure('Development records differ from the declared temporal scenario.');
  const groups = development.cases.map((row) => row.eventGroup);
  const ids = development.cases.map((row) => row.caseId);
  const windows = orderedWindows(development, input.windows, input.clock);
  const seal = windowSeal(windows, scenario);
  const stability = [];
  let stable = true;
  for (const [i, window] of windows.entries()) {
    if (i === 2 && !stable) return { status: 'UNSTABLE' as const, stability, final: null };
    const raw = await window.dataset.describe(structuredClone(context));
    assertSurferJson(raw);
    const descriptor = structuredClone(raw);
    if (
      descriptor.partitions.locked.count !== 16 ||
      descriptor.partitions.locked.digest !== window.digest ||
      surferDigest(descriptor.developmentCaseIds) !== surferDigest(ids) ||
      surferDigest(descriptor.developmentEventGroups) !== surferDigest(groups)
    )
      throw surferFailure('Evaluation window differs from its fixed descriptor.');
    const checked: SurferExperimentDatasetPort = {
      describe: async () => structuredClone(descriptor),
      async read(context, partition) {
        const rawData = await window.dataset.read(context, partition);
        assertSurferJson(rawData);
        const data = structuredClone(rawData);
        for (const row of data.inputs) {
          const position = order(row.eventGroup);
          if (position < window.startOrder || position > window.endOrder)
            throw surferFailure('Test record is outside its sealed window.');
          if (!matchesScenario(row.features))
            throw surferFailure('Test record is outside its declared temporal scenario.');
        }
        return data;
      },
    };
    const { receipt } = await new SurferExperimentService(checked, input.store).evaluate(
      candidate,
      surferBoundedExperimentSpec(
        development,
        `empirical-temporal:${seal}:${i}`,
        descriptor.revision,
        candidate,
      ),
      context,
    );
    const qualified = qualifiesSurferEmpiricalHoldout(receipt);
    if (i === 2)
      return {
        status: qualified ? ('QUALIFIED' as const) : ('REJECTED' as const),
        stability,
        final: receipt,
      };
    stability.push(receipt);
    stable &&= qualified;
  }
  throw surferFailure('Temporal evaluation did not reach a terminal decision.');
}
