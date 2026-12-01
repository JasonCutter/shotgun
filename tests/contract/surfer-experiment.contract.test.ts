import { describe, expect, it, vi } from 'vitest';
import {
  createSurferReferenceCorpus,
  createSurferReferenceDatasetPort,
} from '../../adapters/surfer-reference-corpus/src/index.js';
import { InMemorySurferExperimentStore } from '../../adapters/surfer-experiment-in-memory/src/index.js';
import { SurferExperimentService } from '../../modules/surfer-learning/src/experiment-service.js';
import {
  surferDigest,
  type SurferRuleCandidate,
} from '../../packages/contracts/src/surfer-learning.js';
import type {
  SurferExperimentDatasetPort,
  SurferExperimentSpec,
  SurferExperimentStorePort,
} from '../../packages/contracts/src/surfer-experiment.js';
import { SURFER_GUARDED_RULE_VALIDATOR } from '../../packages/contracts/src/surfer-experiment.js';

const scope = { spaceId: 'reference', accessScope: ['owner'], sensitivity: 'private' as const };
const context = { spaceId: 'reference', accessScope: ['owner'], clearance: 'private' as const };
async function setup() {
  const corpus = createSurferReferenceCorpus('surfer-contract-experiment-v1', scope);
  const port = createSurferReferenceDatasetPort(corpus, 'F1');
  const descriptor = await port.describe(context);
  const candidate: SurferRuleCandidate = {
    schemaVersion: '1.0.0',
    candidateId: 'deliberately-bad-control',
    domain: descriptor.domain,
    scope,
    origin: 'INDUCTION',
    description: 'Positive control for the validator, not a learned rule.',
    conclusionKey: 'anomaly',
    expression: { op: 'literal', value: true },
    developmentCaseIds: descriptor.developmentCaseIds,
    assumptions: [],
    proposer: { provider: 'offline-test-double', model: 'none', executionId: 'offline-1' },
  };
  const spec: SurferExperimentSpec = {
    schemaVersion: '1.0.0',
    experimentId: 'experiment-1',
    datasetId: descriptor.datasetId,
    datasetRevision: 1,
    partition: 'locked',
    selectedCandidateDigest: surferDigest(candidate),
    validatorRevision: 'surfer-typed-rule-validator-v1',
    policy: { minimumCorrect: 14, minimumCoverage: 1, maxOperationsPerCase: 512 },
  };
  return { corpus, port, descriptor, candidate, spec, store: new InMemorySurferExperimentStore() };
}

describe('Surfer independent experiment ownership', () => {
  it('scores unobserved inputs as unknown and keeps the same guarded cohort consumed across run IDs', async () => {
    const { corpus, port, store, candidate, spec } = await setup();
    const development = corpus.development.read(context, 'F1').cases;
    const guarded = new SurferExperimentService(port, store, { development, cohortIdentity: 'stable-evaluation-events' });
    const guardedSpec = {
      ...spec,
      validatorRevision: SURFER_GUARDED_RULE_VALIDATOR,
      policy: { minimumCorrect: 16, minimumCoverage: 1, maxOperationsPerCase: 512 },
    };
    const { receipt } = await guarded.evaluate(candidate, guardedSpec, context);
    expect(receipt.unknown).toBeGreaterThan(0);
    expect(receipt.status).toBe('INSUFFICIENT');
    await expect(guarded.evaluate(candidate, { ...guardedSpec, experimentId: 'new-run' }, context))
      .rejects.toThrow('already been reserved');
  });

  it('rejects a bad control using withheld outcomes; does not call it semantic/model success', async () => {
    const { port, store, candidate, spec } = await setup();
    const { receipt, replayed } = await new SurferExperimentService(port, store).evaluate(
      candidate,
      spec,
      context,
    );
    expect(receipt.status).toBe('REFUTED');
    expect(receipt.total).toBe(16);
    expect(receipt.correct).toBe(8);
    expect(receipt.accuracy).toBe(0.5);
    expect(receipt.coverage).toBe(1);
    expect(replayed).toBe(false);
    expect(receipt.semanticAssessment).toBe('NOT_EVALUATED');
    expect(receipt.evidenceLevel).toBe('CONTROLLED_DATASET_ONLY');
  });
  it('replays only the same selected experiment, without reading or tuning on the holdout again', async () => {
    const { port, store, candidate, spec } = await setup();
    const read = vi.spyOn(port, 'read');
    const service = new SurferExperimentService(port, store);
    const first = await service.evaluate(candidate, spec, context);
    const second = await service.evaluate(candidate, spec, context);
    expect(second.receipt).toEqual(first.receipt);
    expect(second.replayed).toBe(true);
    expect(read).toHaveBeenCalledTimes(1);
    await expect(
      service.evaluate(candidate, { ...spec, experimentId: 'another-trial' }, context),
    ).rejects.toThrow('already been reserved');
    await expect(
      service.evaluate(
        candidate,
        { ...spec, policy: { ...spec.policy, minimumCorrect: 1 } },
        context,
      ),
    ).rejects.toThrow('different input');
  });
  it('keeps a partition consumed when a revision number alone changes', async () => {
    const { port, store, candidate, spec } = await setup();
    await new SurferExperimentService(port, store).evaluate(candidate, spec, context);
    const revised: SurferExperimentDatasetPort = {
      ...port,
      describe: async (ctx) => ({ ...(await port.describe(ctx)), revision: 2 }),
    };
    await expect(
      new SurferExperimentService(revised, store).evaluate(
        candidate,
        { ...spec, experimentId: 'new', datasetRevision: 2 },
        context,
      ),
    ).rejects.toThrow('already been reserved');
  });
  it('blocks project/ACL/clearance and selected-candidate/origin/validation injection', async () => {
    const { port, store, candidate, spec } = await setup();
    const service = new SurferExperimentService(port, store);
    for (const denied of [
      { ...context, spaceId: 'other' },
      { ...context, accessScope: [] },
      { ...context, clearance: 'public' as const },
    ]) {
      await expect(service.evaluate(candidate, spec, denied)).rejects.toThrow();
    }
    await expect(service.evaluate({ ...candidate, active: true }, spec, context)).rejects.toThrow();
    await expect(
      service.evaluate(
        { ...candidate, expression: { op: 'literal', value: false } },
        spec,
        context,
      ),
    ).rejects.toThrow('selected development');
    await expect(
      service.evaluate(
        { ...candidate, developmentCaseIds: ['locked-row'] },
        {
          ...spec,
          selectedCandidateDigest: surferDigest({
            ...candidate,
            developmentCaseIds: ['locked-row'],
          }),
        },
        context,
      ),
    ).rejects.toThrow();
  });
  it('returns N/A and INSUFFICIENT for an empty evaluation, never 100%', async () => {
    const { port, store, candidate, spec } = await setup();
    const empty: SurferExperimentDatasetPort = {
      describe: async (ctx) => {
        const d = await port.describe(ctx);
        return {
          ...d,
          partitions: { ...d.partitions, locked: { count: 0, digest: surferDigest([]) } },
        };
      },
      read: async () => ({ inputs: [], expected: [] }),
    };
    const { receipt } = await new SurferExperimentService(empty, store).evaluate(
      candidate,
      spec,
      context,
    );
    expect(receipt.status).toBe('INSUFFICIENT');
    expect(receipt.accuracy).toBeNull();
    expect(receipt.coverage).toBeNull();
  });
  it('does not count UNKNOWN as a correct negative or a qualified result', async () => {
    const { port, store, candidate, spec } = await setup();
    const missing = { ...candidate, expression: { op: 'field' as const, name: 'missing' } };
    const { receipt } = await new SurferExperimentService(port, store).evaluate(
      missing,
      { ...spec, selectedCandidateDigest: surferDigest(missing) },
      context,
    );
    expect(receipt.status).toBe('INSUFFICIENT');
    expect(receipt.correct).toBe(0);
    expect(receipt.unknown).toBe(16);
  });
  it('rejects duplicate events, development leakage and changed dataset material', async () => {
    for (const mutation of ['duplicate', 'overlap', 'changed'] as const) {
      const { port, store, candidate, spec, descriptor } = await setup();
      const altered: SurferExperimentDatasetPort = {
        ...port,
        read: async (ctx, part) => {
          const value = structuredClone(await port.read(ctx, part));
          const inputs = [...value.inputs];
          inputs[0] = {
            ...inputs[0]!,
            eventGroup:
              mutation === 'duplicate'
                ? inputs[1]!.eventGroup
                : mutation === 'overlap'
                  ? descriptor.developmentEventGroups[0]!
                  : 'changed-event',
          };
          return { ...value, inputs };
        },
      };
      await expect(
        new SurferExperimentService(altered, store).evaluate(candidate, spec, context),
      ).rejects.toThrow();
      await expect(
        new SurferExperimentService(port, store).evaluate(
          candidate,
          { ...spec, experimentId: 'retry' },
          context,
        ),
      ).rejects.toThrow('already been reserved');
    }
  });
  it('does not duplicate evaluation under concurrent delivery', async () => {
    const { port, store, candidate, spec } = await setup();
    const read = vi.spyOn(port, 'read');
    const service = new SurferExperimentService(port, store);
    const results = await Promise.allSettled([
      service.evaluate(candidate, spec, context),
      service.evaluate(candidate, spec, context),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(read).toHaveBeenCalledTimes(1);
  });
  it('does not re-evaluate after completion ACK loss and can read back the persisted result', async () => {
    const { port, store, candidate, spec } = await setup();
    const adapter: SurferExperimentStorePort = {
      claim: (r) => store.claim(r),
      fail: (r, s) => store.fail(r, s),
      complete: async (r, v) => {
        await store.complete(r, v);
        throw Error('ACK_LOST');
      },
    };
    const read = vi.spyOn(port, 'read');
    const service = new SurferExperimentService(port, adapter);
    await expect(service.evaluate(candidate, spec, context)).rejects.toMatchObject({
      code: 'OUTCOME_UNKNOWN',
    });
    const replay = await service.evaluate(candidate, spec, context);
    expect(replay.replayed).toBe(true);
    expect(read).toHaveBeenCalledTimes(1);
  });
});
