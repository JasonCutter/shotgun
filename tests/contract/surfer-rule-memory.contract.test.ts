import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { boundedFixture, buildBoundedWorker } from '../helpers/surfer-bounded-induction-fixture.js';
import { SurferBoundedRuleProofReader } from '../../adapters/surfer-document-memory/src/bounded-rule-proof.js';
import { LocalSurferExperimentStore } from '../../adapters/surfer-experiment-local/src/index.js';
import { InMemorySurferExperimentStore } from '../../adapters/surfer-experiment-in-memory/src/index.js';
import {
  applySurferScopedRule,
  SurferScopedRuleMemoryService,
} from '../../modules/surfer-learning/src/rule-memory.js';
import { validateSurferScopedRuleProof } from '../../modules/surfer-learning/src/scoped-rule-proof.js';
import { applySurferRuleForQuestion } from '../../modules/surfer-learning/src/scoped-rule-application.js';
import { verifyPolicyRequalification } from '../../modules/surfer-learning/src/policy-rule-requalification.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import {
  surferBoundedCandidate,
  surferBoundedExperimentSpec,
} from '../../modules/surfer-learning/src/bounded-candidate.js';
import type { SurferScopedRuleProof } from '../../packages/contracts/src/surfer-rule-memory.js';
import type { SurferExperimentReceipt } from '../../packages/contracts/src/surfer-experiment.js';
import type { SurferObservation } from '../../packages/contracts/src/surfer-learning.js';

describe('Completed-only experiment reads', () => {
  it('preserves the prior sealed candidate and locked spec digests with the shared constructor', async () => {
    const root = new URL(
        '../../docs/implementation/surfer-2026-10-27/execution/r2-07-bounded-evidence/diagnostic/',
        import.meta.url,
      ),
      read = async (name: string) => JSON.parse(await readFile(new URL(name, root), 'utf8')),
      previous = await read('result.json'),
      development = await read('development.json'),
      prepared = await read('prepared.json'),
      manifest = await read('dataset-manifest.json'),
      candidate = surferBoundedCandidate(
        development,
        prepared.task.operationId,
        previous.result.proposal,
        previous.result.execution.reservationId,
      ),
      spec = surferBoundedExperimentSpec(
        development,
        prepared.task.operationId,
        manifest.revision,
        candidate,
      );
    expect(candidate).toEqual(previous.candidate);
    expect(surferDigest(candidate)).toBe(previous.evaluation.receipt.candidateDigest);
    expect(surferDigest(spec)).toBe(previous.evaluation.receipt.specDigest);
  });
  const reservation = { experimentId: 'one', selectionKey: 'private', meaningDigest: 'input' };
  for (const durable of [false, true]) {
    const label = durable ? 'local' : 'memory';
    it(label + ' never reserves a missing record and preserves unresolved states', async () => {
      const root = await mkdtemp(path.join(os.tmpdir(), 'surfer-completed-'));
      try {
        const store = durable
          ? new LocalSurferExperimentStore(root)
          : new InMemorySurferExperimentStore();
        expect(await store.readCompleted('one')).toBeNull();
        expect(await store.claim(reservation)).toEqual({ state: 'CLAIMED' });
        expect(await store.readCompleted('one')).toBeNull();
        await store.fail(reservation, 'OUTCOME_UNKNOWN');
        expect(await store.readCompleted('one')).toBeNull();
        expect(await store.claim(reservation)).toEqual({ state: 'OUTCOME_UNKNOWN' });
        await store.claim({ ...reservation, experimentId: 'two', selectionKey: 'second' });
        await store.fail({ ...reservation, experimentId: 'two', selectionKey: 'second' }, 'FAILED');
        expect(await store.readCompleted('two')).toBeNull();
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    });
    it(label + ' detaches completed receipts without appending a read event', async () => {
      const root = await mkdtemp(path.join(os.tmpdir(), 'surfer-completed-'));
      try {
        const store = durable
            ? new LocalSurferExperimentStore(root)
            : new InMemorySurferExperimentStore(),
          receipt = {
            experimentId: 'one',
            caseResults: [{ caseId: 'nested' }],
          } as unknown as SurferExperimentReceipt;
        await store.claim(reservation);
        await store.complete(reservation, receipt);
        const before = durable ? await readFile(path.join(root, 'experiments.jsonl'), 'utf8') : '';
        const first = (await store.readCompleted('one'))!;
        (first.caseResults[0] as { caseId: string }).caseId = 'mutated';
        expect((await store.readCompleted('one'))?.caseResults[0]?.caseId).toBe('nested');
        if (durable) {
          expect(await new LocalSurferExperimentStore(root).readCompleted('one')).toEqual(receipt);
          expect(await readFile(path.join(root, 'experiments.jsonl'), 'utf8')).toBe(before);
        }
        await expect(store.readCompleted('')).rejects.toThrow();
        await expect(store.readCompleted('x'.repeat(257))).rejects.toThrow();
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    });
  }
});

describe('Scoped local rule proof and conservative consumption', () => {
  let f: ReturnType<typeof boundedFixture>,
    reader: SurferBoundedRuleProofReader,
    proof: SurferScopedRuleProof;
  beforeAll(async () => {
    buildBoundedWorker();
    f = boundedFixture();
    await f.trial().run(f.actor, f.task);
    reader = new SurferBoundedRuleProofReader(
      {
        task: f.task,
        development: f.development,
        descriptor: await f.corpus.evaluation.describe(f.context),
      },
      f.ledger,
      f.experiments,
    );
    proof = await reader.read(reader.proofId, f.view);
  }, 60000);
  afterAll(() => f?.proposer.close());
  it('requires a fresh locked cohort and revised witnesses before policy reactivation', () => {
    const policySourceId = 'policy';
    const policySource = {
      basis: {
        ...proof.basis,
        sources: [
          {
            sourceId: policySourceId,
            fingerprint: surferDigest('head'),
            materialProof: surferDigest('material'),
          },
        ],
      },
      selections: [],
      viewDigest: f.view.viewDigest,
    };
    const old = { ...proof, policySource };
    const parent = {
      payload: {
        contract: 'surfer.scoped-rule-memory.v1' as const,
        proof: old,
        knowledgeBasis: proof.basis,
      },
      scope: proof.candidate.scope,
      lineage: {
        previous: { artifactId: 'id', revision: 1, digest: surferDigest('artifact') },
        previousSnapshotId: 'prior-snapshot',
        previousProofId: proof.proofId,
        changedSources: [
          { sourceId: policySourceId, previousSourceVersionId: 'v1', currentSourceVersionId: 'v2' },
        ],
      },
    };
    const current: SurferScopedRuleProof = {
      ...old,
      proofId: surferDigest('new proof'),
      development: {
        ...proof.development,
        datasetId: 'independent-policy-cohort',
        cases: proof.development.cases.map((row) => ({
          ...row,
          witnesses: [
            {
              sourceId: policySourceId,
              sourceVersionId: 'v2',
              evidenceId: 'evidence',
              materialDigest: surferDigest('text'),
            },
          ],
        })),
      },
      receipt: {
        ...proof.receipt,
        datasetDigest: surferDigest('new holdout'),
        caseResults: proof.receipt.caseResults.map((row) => ({
          ...row,
          caseId: 'new:' + row.caseId,
        })),
      },
    };
    expect(verifyPolicyRequalification(parent, current)).toEqual(parent.lineage);
    for (const receipt of [
      { ...current.receipt, datasetDigest: proof.receipt.datasetDigest },
      { ...current.receipt, caseResults: proof.receipt.caseResults },
    ])
      expect(() => verifyPolicyRequalification(parent, { ...current, receipt })).toThrow(
        'fresh locked evaluation',
      );
  });
  it('reconstructs exact candidate without worker,claim or held-out read', async () => {
    const read = vi.spyOn(f.corpus.evaluation, 'read'),
      claim = vi.spyOn(f.experiments, 'claim'),
      propose = vi.spyOn(f.proposer, 'propose');
    expect(await reader.read(reader.proofId, f.view)).toEqual(proof);
    expect(read).not.toHaveBeenCalled();
    expect(claim).not.toHaveBeenCalled();
    expect(propose).not.toHaveBeenCalled();
    expect(proof.receipt.candidateDigest).toBe(surferDigest(proof.candidate));
    read.mockRestore();
    claim.mockRestore();
    propose.mockRestore();
  });
  it('does not create an evaluation when the journal receipt is absent', async () => {
    const empty = new InMemorySurferExperimentStore(),
      claim = vi.spyOn(empty, 'claim');
    const r = new SurferBoundedRuleProofReader(
      {
        task: f.task,
        development: f.development,
        descriptor: await f.corpus.evaluation.describe(f.context),
      },
      f.ledger,
      empty,
    );
    await expect(r.read(r.proofId, f.view)).rejects.toThrow('already-completed');
    expect(claim).not.toHaveBeenCalled();
  });
  it('rejects another proof reference and isolates returned prepared data', () => {
    expect(() => reader.prepared(surferDigest('other'))).toThrow();
    const p = reader.prepared(reader.proofId);
    p.selections[0]!.start++;
    expect(reader.prepared(reader.proofId).selections).toEqual(f.task.selections);
  });
  for (const target of [
    'source',
    'checkpoint',
    'input',
    'usage',
    'unsettled',
    'receipt',
    'dataset',
  ] as const)
    it('rejects modified ' + target + ' binding', async () => {
      const descriptor = structuredClone(await f.corpus.evaluation.describe(f.context)),
        view = structuredClone(f.view),
        record = await f.ledger.read(proof.candidate.proposer.executionId, f.context.spaceId),
        receipt = structuredClone(proof.receipt);
      if (target === 'source') view.anchors[0]!.rawLiteral += '!';
      if (target === 'checkpoint') record.resultRef = surferDigest('other');
      if (target === 'input')
        record.request = { ...record.request, inputDigest: surferDigest('other') };
      if (target === 'usage') record.usage = { ...record.usage!, calls: 1 };
      if (target === 'unsettled') record.state = 'OUTCOME_UNKNOWN';
      if (target === 'receipt') Object.assign(receipt, { candidateDigest: surferDigest('other') });
      if (target === 'dataset')
        Object.assign(descriptor.partitions.locked, { digest: surferDigest('other') });
      const r = new SurferBoundedRuleProofReader(
        { task: f.task, development: f.development, descriptor },
        { read: async () => record },
        { readCompleted: async () => receipt },
      );
      await expect(r.read(r.proofId, view)).rejects.toThrow();
    });
  it('rejects a weakened stored proof and scope', () => {
    const p = structuredClone(proof);
    Object.assign(p.receipt, { status: 'REFUTED' });
    expect(() => validateSurferScopedRuleProof(p, f.view)).toThrow();
    const q = structuredClone(proof);
    Object.assign(q.candidate.scope, { sensitivity: 'public' });
    expect(() => validateSurferScopedRuleProof(q, f.view)).toThrow();
  });
  it('accepts JSONB object-key reordering without changing original Source bytes', () => {
    const reorder = (v: unknown): unknown =>
      Array.isArray(v)
        ? v.map(reorder)
        : v && typeof v === 'object'
          ? Object.fromEntries(
              Object.entries(v)
                .reverse()
                .map(([k, x]) => [k, reorder(x)]),
            )
          : v;
    const reordered = reorder(proof);
    expect(surferDigest(validateSurferScopedRuleProof(reordered, f.view))).toBe(
      surferDigest(proof),
    );
    expect(f.view.anchors[0]?.rawLiteral).toBe(f.pages[0]);
  });
  it('applies each observed case with exact units and retained local assessment', () => {
    for (const c of proof.development.cases)
      expect(applySurferScopedRule(proof, { ...c.features }).outcome).toBe(
        c.observedOutcome ? 'TRUE' : 'FALSE',
      );
    expect(proof.receipt.semanticAssessment).toBe('NOT_EVALUATED');
  });
  it('withholds an exact conflicting combination and preserves the original evaluation replay', () => {
    const [original, next] = proof.development.cases;
    const features = Object.fromEntries(Object.entries(original!.features).reverse());
    const conflicting = {
      ...original!,
      caseId: 'other',
      eventGroup: 'other',
      observedOutcome: !original!.observedOutcome,
    };
    const mixed = {
      ...proof,
      development: { ...proof.development, cases: [...proof.development.cases, conflicting] },
    };
    expect(applySurferScopedRule(mixed, features)).toEqual(applySurferScopedRule(proof, features));
    expect(
      applySurferRuleForQuestion(proof.candidate, mixed.development.cases, features),
    ).toMatchObject({
      outcome: 'UNKNOWN',
      reasons: ['CONFLICTING_OBSERVED_OUTCOMES'],
      operations: 0,
    });
    expect(
      applySurferRuleForQuestion(proof.candidate, mixed.development.cases, next!.features),
    ).toEqual(applySurferScopedRule(proof, next!.features));
  });
  it('checks current reviewed samples for ambiguity without extending observed support', () => {
    const {
      candidate,
      development: { cases },
    } = proof;
    const row = cases[0]!;
    const conflicting = { features: row.features, observedOutcome: !row.observedOutcome };
    expect(applySurferRuleForQuestion(candidate, cases, row.features, [conflicting])).toMatchObject(
      {
        outcome: 'UNKNOWN',
        reasons: ['CONFLICTING_OBSERVED_OUTCOMES'],
      },
    );
    const anotherUnit = {
      ...conflicting,
      features: { ...row.features, temperature: { ...row.features.temperature!, unit: 'K' } },
    };
    expect(applySurferRuleForQuestion(candidate, cases, row.features, [anotherUnit])).toEqual(
      applySurferScopedRule(proof, row.features),
    );
    expect(
      applySurferRuleForQuestion(candidate, cases, anotherUnit.features, [anotherUnit]),
    ).toMatchObject({
      outcome: 'UNKNOWN',
      reasons: ['TYPE_OR_UNIT_MISMATCH:temperature'],
    });
  });
  const changed: [string, (v: Record<string, SurferObservation>) => void, string][] = [
    [
      'missing omitted category',
      (v) => {
        delete v.materialGrade;
      },
      'MISSING_PREMISE:materialGrade',
    ],
    [
      'novel category',
      (v) => {
        v.materialGrade = { value: 'B' };
      },
      'UNOBSERVED_VALUE:materialGrade',
    ],
    [
      'unit',
      (v) => {
        v.temperature = { value: v.temperature!.value, unit: 'K' };
      },
      'TYPE_OR_UNIT_MISMATCH:temperature',
    ],
    [
      'type',
      (v) => {
        v.temperature = { value: '55' };
      },
      'TYPE_OR_UNIT_MISMATCH:temperature',
    ],
    [
      'outside range',
      (v) => {
        v.temperature = { value: 100000, unit: 'Cel' };
      },
      'OUT_OF_OBSERVED_RANGE:temperature',
    ],
    [
      'unseen interior',
      (v) => {
        v.temperature = {
          value:
            Math.min(...proof.development.cases.map((c) => Number(c.features.temperature!.value))) +
            0.5,
          unit: 'Cel',
        };
      },
      'UNOBSERVED_VALUE:temperature',
    ],
    [
      'null',
      (v) => {
        v.humidity = { value: null };
      },
      'MISSING_PREMISE:humidity',
    ],
  ];
  for (const [label, change, reason] of changed)
    it('abstains on ' + label, () => {
      const values = structuredClone(proof.development.cases[0]!.features);
      change(values);
      expect(applySurferScopedRule(proof, values)).toMatchObject({
        outcome: 'UNKNOWN',
        reasons: [reason],
        operations: 0,
      });
    });
  it('rejects unused extra observations instead of silently ignoring them', () => {
    expect(() =>
      applySurferScopedRule(proof, {
        ...proof.development.cases[0]!.features,
        extra: { value: true },
      }),
    ).toThrow();
  });
  for (const value of [null, {}, { value: null, extra: true }, { value: 1, unit: '' }])
    it('rejects malformed observation ' + JSON.stringify(value), () => {
      expect(() =>
        applySurferScopedRule(proof, {
          ...proof.development.cases[0]!.features,
          temperature: value as SurferObservation,
        }),
      ).toThrow();
    });
  it('rejects caller-injected candidate and score before opening a session', async () => {
    const withSession = vi.fn(),
      service = new SurferScopedRuleMemoryService({ withSession }, reader);
    await expect(
      service.remember(f.actor, {
        schemaVersion: '1.0.0',
        contract: 'surfer.scoped-rule-memory.v1',
        operationId: 'x',
        memoryId: 'x',
        proofId: reader.proofId,
        expectedRevision: null,
        expectedActiveSnapshotId: null,
        candidate: proof.candidate,
        receipt: proof.receipt,
      }),
    ).rejects.toThrow();
    expect(withSession).not.toHaveBeenCalled();
  });
  it('rejects recall premises and an invalid question before opening a session', async () => {
    const withSession = vi.fn(),
      service = new SurferScopedRuleMemoryService({ withSession });
    await expect(
      service.ask(f.actor, {
        schemaVersion: '1.0.0',
        contract: 'surfer.scoped-rule-question.v1',
        memoryId: 'one',
        snapshotId: null,
        kind: 'RECALL',
        features: { temperature: { value: 1 } },
      }),
    ).rejects.toThrow();
    expect(withSession).not.toHaveBeenCalled();
  });
});
