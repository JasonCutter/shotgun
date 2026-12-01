import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocalSurferExperimentStore } from '../../adapters/surfer-experiment-local/src/index.js';
import {
  createSurferReferenceCorpus,
  createSurferReferenceDatasetPort,
} from '../../adapters/surfer-reference-corpus/src/index.js';
import { SurferExperimentService } from '../../modules/surfer-learning/src/experiment-service.js';
import {
  surferDigest,
  type SurferRuleCandidate,
} from '../../packages/contracts/src/surfer-learning.js';

const roots: string[] = [];
async function directory() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'surfer-local-test-'));
  roots.push(root);
  return root;
}
afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});
const reservation = {
  experimentId: 'one',
  selectionKey: 'private-partition',
  meaningDigest: 'same-input',
};

describe('Surfer local experiment persistence', () => {
  it('persists a completed receipt across adapter restart without reading the private data again', async () => {
    const root = await directory();
    const scope = { spaceId: 'local', accessScope: ['owner'], sensitivity: 'private' as const };
    const context = {
      spaceId: scope.spaceId,
      accessScope: scope.accessScope,
      clearance: scope.sensitivity,
    };
    const port = createSurferReferenceDatasetPort(
      createSurferReferenceCorpus('local-replay', scope),
      'F2',
    );
    const descriptor = await port.describe(context);
    const candidate: SurferRuleCandidate = {
      schemaVersion: '1.0.0',
      candidateId: 'bad-control',
      domain: descriptor.domain,
      scope,
      origin: 'INDUCTION',
      description: 'Not a learned rule',
      conclusionKey: 'anomaly',
      expression: { op: 'literal', value: true },
      developmentCaseIds: descriptor.developmentCaseIds,
      assumptions: [],
      proposer: { provider: 'test-double', model: 'none', executionId: 'one' },
    };
    const spec = {
      schemaVersion: '1.0.0',
      experimentId: 'restart',
      datasetId: descriptor.datasetId,
      datasetRevision: 1,
      partition: 'locked',
      selectedCandidateDigest: surferDigest(candidate),
      validatorRevision: 'surfer-typed-rule-validator-v1',
      policy: { minimumCorrect: 14, minimumCoverage: 1, maxOperationsPerCase: 512 },
    };
    const first = await new SurferExperimentService(
      port,
      new LocalSurferExperimentStore(root),
    ).evaluate(candidate, spec, context);
    const read = vi.spyOn(port, 'read');
    const next = await new SurferExperimentService(
      port,
      new LocalSurferExperimentStore(root),
    ).evaluate(candidate, spec, context);
    expect(next).toEqual({ receipt: first.receipt, replayed: true });
    expect(read).not.toHaveBeenCalled();
    await expect(
      new SurferExperimentService(port, new LocalSurferExperimentStore(root)).evaluate(
        candidate,
        { ...spec, experimentId: 'new' },
        context,
      ),
    ).rejects.toThrow('already been reserved');
  });
  it('keeps unfinished and failed reservations consumed after restart', async () => {
    const root = await directory();
    expect(await new LocalSurferExperimentStore(root).claim(reservation)).toEqual({
      state: 'CLAIMED',
    });
    expect(await new LocalSurferExperimentStore(root).claim(reservation)).toEqual({
      state: 'RUNNING',
    });
    await new LocalSurferExperimentStore(root).fail(reservation, 'OUTCOME_UNKNOWN');
    expect(await new LocalSurferExperimentStore(root).claim(reservation)).toEqual({
      state: 'OUTCOME_UNKNOWN',
    });
    await expect(
      new LocalSurferExperimentStore(root).claim({ ...reservation, experimentId: 'replacement' }),
    ).rejects.toThrow('already been reserved');
  });
  it('fails closed on torn writes and retains an interrupted writer lock', async () => {
    const root = await directory();
    await writeFile(path.join(root, 'experiments.jsonl'), '{"action":');
    await expect(new LocalSurferExperimentStore(root).claim(reservation)).rejects.toThrow(
      'incomplete write',
    );
    await mkdir(path.join(root, 'writer.lock'));
    await expect(new LocalSurferExperimentStore(root).claim(reservation)).rejects.toThrow('locked');
    expect(await readFile(path.join(root, 'experiments.jsonl'), 'utf8')).toBe('{"action":');
  });
  it('serializes independent adapter writers with an exclusive filesystem lock', async () => {
    const root = await directory();
    const attempts = await Promise.allSettled([
      new LocalSurferExperimentStore(root).claim(reservation),
      new LocalSurferExperimentStore(root).claim({ ...reservation, experimentId: 'other' }),
    ]);
    expect(
      attempts.filter((item) => item.status === 'fulfilled' && item.value.state === 'CLAIMED'),
    ).toHaveLength(1);
    expect(attempts.filter((item) => item.status === 'rejected')).toHaveLength(1);
  });
});
