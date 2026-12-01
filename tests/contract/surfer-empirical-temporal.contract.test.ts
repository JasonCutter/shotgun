import { describe, expect, it, vi } from 'vitest';
import { InMemorySurferExperimentStore } from '../../adapters/surfer-experiment-in-memory/src/index.js';
import { evaluateSurferEmpiricalTemporal } from '../../modules/surfer-learning/src/empirical-temporal-evaluation.js';
import {
  decodeSurferRuleCandidate,
  surferDigest,
} from '../../packages/contracts/src/surfer-learning.js';
import { inductionFixture } from '../helpers/surfer-induction-fixture.js';

function scenario(unstable: boolean) {
  const fixture = inductionFixture();
  const development = {
    ...fixture.development,
    cases: fixture.development.cases.map((row, i) => ({
      ...row,
      eventGroup: `2026-01-01T00:${String(i).padStart(2, '0')}:00`,
      features: { signal: { value: i % 2 === 0 } },
      observedOutcome: i % 2 === 0,
    })),
  };
  const first = development.cases[0]!;
  const candidate = decodeSurferRuleCandidate({
    schemaVersion: '1.0.0',
    candidateId: 'temporal-candidate',
    domain: first.domain,
    scope: first.scope,
    origin: 'INDUCTION',
    description: 'Temporal test candidate',
    conclusionKey: 'observedOutcome',
    expression: { op: 'field', name: 'signal' },
    developmentCaseIds: development.cases.map((row) => row.caseId),
    assumptions: [],
    proposer: { provider: 'local-symbolic', model: 'bounded', executionId: 'run' },
  });
  const window = (day: string, flip: boolean) => {
    const start = `2026-01-${day}T00:00:00`,
      end = `2026-01-${day}T00:15:00`;
    const rows = development.cases.slice(0, 16).map((row, i) => ({
      ...row,
      caseId: `${day}:${i}`,
      eventGroup: `2026-01-${day}T00:${String(i).padStart(2, '0')}:00`,
      observedOutcome: flip ? !row.observedOutcome : row.observedOutcome,
    }));
    const digest = surferDigest(rows);
    return {
      start,
      end,
      digest,
      dataset: {
        describe: vi.fn(async () => ({
          datasetId: development.datasetId,
          revision: 1,
          domain: first.domain,
          scope: first.scope,
          developmentCaseIds: development.cases.map((row) => row.caseId),
          developmentEventGroups: development.cases.map((row) => row.eventGroup),
          partitions: {
            locked: { count: 16, digest },
            future: { count: 0, digest: surferDigest([]) },
          },
        })),
        read: vi.fn(async () => ({
          inputs: rows.map(({ observedOutcome: _outcome, ...row }) => row),
          expected: rows.map((row) => ({ caseId: row.caseId, outcome: row.observedOutcome })),
        })),
      },
    };
  };
  return {
    development,
    candidate,
    context: fixture.context,
    store: new InMemorySurferExperimentStore(),
    windows: [window('02', unstable), window('03', false), window('04', false)] as const,
  };
}

describe('Temporal evaluation of an empirical candidate', () => {
  it('orders canonical cycle indices numerically and rejects padded indices before a read', async () => {
    const original = scenario(false);
    const development = {
      ...original.development,
      cases: original.development.cases.map((r, i) => ({ ...r, eventGroup: `cycle:${i + 9}` })),
    };
    const windows = original.windows.map((window, i) => ({
      ...window,
      start: `cycle:${41 + i * 16}`,
      end: `cycle:${56 + i * 16}`,
    }));
    const [first, second, final] = windows;
    await expect(
      evaluateSurferEmpiricalTemporal({
        ...original,
        development,
        clock: 'CYCLE_INDEX',
        windows: [{ ...first!, start: 'cycle:041' }, second!, final!],
      }),
    ).rejects.toThrow('positive cycle index');
    expect(first!.dataset.describe).not.toHaveBeenCalled();
    await expect(
      evaluateSurferEmpiricalTemporal({
        ...original,
        development,
        clock: 'CYCLE_INDEX',
        windows: [first!, second!, final!],
      }),
    ).rejects.toThrow('fixed descriptor');
    expect(first!.dataset.describe).toHaveBeenCalledOnce();
    expect(first!.dataset.read).not.toHaveBeenCalled();
  });
  it('seals the final holdout if either stability window fails', async () => {
    const input = scenario(true);
    expect(await evaluateSurferEmpiricalTemporal(input)).toMatchObject({
      status: 'UNSTABLE',
      final: null,
      stability: [{ correct: 0 }, { correct: 16 }],
    });
    expect(input.windows[2].dataset.describe).not.toHaveBeenCalled();
    expect(input.windows[2].dataset.read).not.toHaveBeenCalled();
  });
  it('opens the final holdout after both windows pass and reuses receipts', async () => {
    const input = scenario(false);
    const first = await evaluateSurferEmpiricalTemporal(input);
    expect(first).toMatchObject({ status: 'QUALIFIED', final: { correct: 16 } });
    expect(await evaluateSurferEmpiricalTemporal(input)).toEqual(first);
    for (const window of input.windows) expect(window.dataset.read).toHaveBeenCalledTimes(1);
  });
  it('rejects a window overlapping development before opening any dataset', async () => {
    const input = scenario(false);
    input.windows[0].start = '2026-01-01T00:31:00';
    await expect(evaluateSurferEmpiricalTemporal(input)).rejects.toThrow('ordered and disjoint');
    expect(input.windows[0].dataset.describe).not.toHaveBeenCalled();
  });
});
