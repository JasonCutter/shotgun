import { describe, expect, it, vi } from 'vitest';

import { InMemoryAskAnswerExecutionRepository } from '../../adapters/frontend-ask-execution-in-memory/src/index.js';
import {
  AskAnswerExecutionService,
  type AskAnswerProviderPort,
  type AskExecutionScope,
} from '../../modules/frontend-ask-execution/src/index.js';
import { ShotgunError } from '../../packages/contracts/src/index.js';
import type { AskAnswerRunSnapshot } from '../../packages/contracts/src/index.js';

const scope: AskExecutionScope = {
  principalId: 'principal-1',
  projectId: 'project-1',
  accessRevision: 'access-1',
  policyContextRevision: 'policy-1',
  sensitivityClearance: 'internal',
};

const snapshot = (patch: Partial<AskAnswerRunSnapshot> = {}): AskAnswerRunSnapshot => ({
  schemaVersion: '1.0.0',
  answerRunId: 'run-1',
  conversationId: 'conversation-1',
  branchId: 'branch-1',
  turnId: 'turn-1',
  projectId: 'project-1',
  mode: 'SOURCE_EXPLORATION',
  state: 'QUEUED',
  question: 'What does the source say?',
  statements: [],
  sourceSelections: [
    { sourceId: 'source-1', sourceVersionId: 'version-1', evidenceIds: ['evidence-1'] },
  ],
  capabilities: ['CANCEL'],
  answerRevision: 'answer-1',
  conversationRevision: 'conversation-1',
  accessRevision: 'access-1',
  policyContextRevision: 'policy-1',
  createdAt: '2026-08-01T00:00:00.000Z',
  updatedAt: '2026-08-01T00:00:00.000Z',
  stale: false,
  ...patch,
});

const provider = (execute: AskAnswerProviderPort['execute']): AskAnswerProviderPort => ({
  identity: {
    provider: 'test-provider',
    model: 'test-model',
    adapterVersion: '1.0.0',
    dataPolicyVersion: 'test-policy-v1',
  },
  execute,
});

describe('AskAnswerExecutionService', () => {
  it('wakes immediately, preserves a hint during a claim, and drains at capacity', async () => {
    const repository = new InMemoryAskAnswerExecutionRepository();
    const claim = repository.claimQueuedForWorker.bind(repository);
    let unblock!: () => void;
    let entered!: () => void;
    const pausedClaim = new Promise<void>((resolve) => { unblock = resolve; });
    const claimStarted = new Promise<void>((resolve) => { entered = resolve; });
    let attempts = 0;
    vi.spyOn(repository, 'claimQueuedForWorker').mockImplementation(async (...args) => {
      const result = await claim(...args);
      if (result.length && ++attempts === 1) {
        entered();
        await pausedClaim;
      }
      return result;
    });
    const recover = vi.spyOn(repository, 'recoverInterrupted');
    const invoke = vi.fn(async () => ({
      answer: 'A supported answer.',
      citations: [{ evidenceId: 'evidence-1' }],
      provider: { provider: 'test-provider', model: 'test-model' },
    }));
    const service = new AskAnswerExecutionService(repository, provider(invoke), { maxConcurrency: 1 });
    const evidence = [{
      evidenceId: 'evidence-1',
      sourceId: 'source-1',
      sourceVersionId: 'version-1',
      exactQuote: 'A supported answer.',
      sensitivity: 'internal' as const,
    }];
    const stop = await service.startWorker(60_000);
    try {
      repository.register(snapshot(), evidence);
      await service.enqueue({ ...scope, answerRunId: 'run-1' });
      await claimStarted;
      repository.register(snapshot({ answerRunId: 'run-2', turnId: 'turn-2' }), evidence);
      await service.enqueue({ ...scope, answerRunId: 'run-2' });
      unblock();

      await expect.poll(async () => (await service.getAnswerRun(scope, 'run-2')).state).toBe('SUCCEEDED');
      expect((await service.getAnswerRun(scope, 'run-1')).state).toBe('SUCCEEDED');
      expect((await service.getAnswerRun(scope, 'run-2')).statements[0]?.citations[0]?.evidenceId)
        .toBe('evidence-1');
      expect(invoke).toHaveBeenCalledTimes(2);
      expect(recover).toHaveBeenCalledTimes(1);
    } finally {
      unblock();
      await stop();
    }
    repository.register(snapshot({ answerRunId: 'run-3', turnId: 'turn-3' }), evidence);
    await service.enqueue({ ...scope, answerRunId: 'run-3' });
    expect((await service.getAnswerRun(scope, 'run-3')).state).toBe('QUEUED');
  });

  it('serves active run and event polls without resolving the Evidence context again', async () => {
    const repository = new InMemoryAskAnswerExecutionRepository();
    repository.register(snapshot());
    const resolveContext = vi.spyOn(repository, 'getRunContext');
    const service = new AskAnswerExecutionService(
      repository,
      provider(async () => {
        throw new Error('A queued status read must not invoke the provider.');
      }),
    );

    const current = await service.getAnswerRun(scope, 'run-1');
    const events = await service.events(scope, 'run-1');

    expect(current.state).toBe('QUEUED');
    expect(events.map((event) => [event.kind, event.state])).toEqual([['STATE', 'QUEUED']]);
    expect(resolveContext).not.toHaveBeenCalled();
  });

  it('persists partial events and validates citations before success', async () => {
    const repository = new InMemoryAskAnswerExecutionRepository();
    repository.register(snapshot(), [
      {
        evidenceId: 'evidence-1',
        sourceId: 'source-1',
        sourceVersionId: 'version-1',
        exactQuote: 'The source quote.',
        sensitivity: 'internal',
        pageNumbers: [2, 4],
      },
    ]);
    const service = new AskAnswerExecutionService(
      repository,
      provider(async (request) => {
        await request.onPartial('The source');
        return {
          answer: 'The source quote.',
          citations: [{ evidenceId: 'evidence-1' }],
          provider: {
            provider: 'test-provider',
            model: 'test-model',
            adapterVersion: '1.0.0',
          },
          usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
        };
      }),
    );

    const result = await service.execute(scope, 'run-1');
    const events = await service.events(scope, 'run-1');

    expect(result.state).toBe('SUCCEEDED');
    expect(result.statements[0]?.citations[0]?.evidenceId).toBe('evidence-1');
    expect(result.statements[0]?.citations[0]?.pageNumbers).toEqual([2, 4]);
    expect(result.provider?.model).toBe('test-model');
    expect(result.usage?.totalTokens).toBe(15);
    expect(events.map((event) => event.kind)).toEqual([
      'STATE',
      'STATE',
      'STATE',
      'PARTIAL',
      'COMPLETED',
    ]);
  });

  it('refreshes a moving VP snapshot at most twice before publishing Ask', async () => {
    const repository = new InMemoryAskAnswerExecutionRepository();
    repository.register(snapshot(), [
      {
        evidenceId: 'evidence-1',
        sourceId: 'source-1',
        sourceVersionId: 'version-1',
        exactQuote: 'The source quote.',
        sensitivity: 'internal',
      },
    ]);
    const persist = repository.complete.bind(repository);
    let completionAttempts = 0;
    vi.spyOn(repository, 'complete').mockImplementation(async (input) => {
      completionAttempts += 1;
      if (completionAttempts < 3) {
        throw new ShotgunError({
          code: 'STALE_VERSION',
          safeMessage: 'The VP snapshot changed during Ask.',
          module: 'frontend-ask-execution-postgres',
          operation: 'complete-vp-snapshot',
          retryable: true,
        });
      }
      return persist(input);
    });
    let providerCalls = 0;
    const service = new AskAnswerExecutionService(
      repository,
      provider(async () => {
        providerCalls += 1;
        return {
          answer: 'The source quote.',
          citations: [{ evidenceId: 'evidence-1' }],
          provider: { provider: 'test-provider', model: 'test-model' },
        };
      }),
    );

    const stop = await service.startWorker(5);
    try {
      await expect
        .poll(async () => (await repository.getRunContext(scope, 'run-1'))?.snapshot.state)
        .toBe('SUCCEEDED');
      const completed = await repository.getRunContext(scope, 'run-1');
      expect(completed?.snapshot.attemptNumber).toBe(3);
      expect(completed?.snapshot.statements[0]?.text).toBe('The source quote.');
      expect(providerCalls).toBe(3);
      expect(completionAttempts).toBe(3);
    } finally {
      await stop();
    }
  });

  it('durably queues a known stale response before restarting the worker', async () => {
    const repository = new InMemoryAskAnswerExecutionRepository();
    repository.register(snapshot(), [
      {
        evidenceId: 'evidence-1',
        sourceId: 'source-1',
        sourceVersionId: 'version-1',
        exactQuote: 'The source quote.',
        sensitivity: 'internal',
      },
    ]);
    const persist = repository.complete.bind(repository);
    vi.spyOn(repository, 'complete')
      .mockRejectedValueOnce(
        new ShotgunError({
          code: 'STALE_VERSION',
          safeMessage: 'The VP snapshot changed during Ask.',
          module: 'frontend-ask-execution-postgres',
          operation: 'complete-vp-snapshot',
          retryable: true,
        }),
      )
      .mockImplementation(persist);
    const execute = vi.fn(async () => ({
      answer: 'The source quote.',
      citations: [{ evidenceId: 'evidence-1' }],
      provider: { provider: 'test-provider', model: 'test-model' },
    }));
    const first = new AskAnswerExecutionService(repository, provider(execute));
    const queued = await first.execute(scope, 'run-1');
    expect(queued.state).toBe('QUEUED');
    expect(queued.attemptNumber).toBe(1);
    expect(queued.statements).toEqual([]);
    expect(execute).toHaveBeenCalledTimes(1);
    const events = await first.events(scope, 'run-1');
    expect(events.slice(-2).map((event) => [event.kind, event.state])).toEqual([
      ['FAILED', 'FAILED'],
      ['STATE', 'QUEUED'],
    ]);
    const next = new AskAnswerExecutionService(repository, provider(execute));
    const stop = await next.startWorker(5);
    try {
      await expect
        .poll(async () => (await repository.getRunSnapshot(scope, 'run-1'))?.state)
        .toBe('SUCCEEDED');
      expect((await repository.getRunSnapshot(scope, 'run-1'))?.attemptNumber).toBe(2);
      expect(execute).toHaveBeenCalledTimes(2);
    } finally {
      await stop();
    }
  });

  it('never queues an unknown or unrelated stale failure for automatic execution', async () => {
    for (const failure of [
      new ShotgunError({
        code: 'OUTCOME_UNKNOWN',
        safeMessage: 'Provider outcome unknown.',
        module: 'test-provider',
        operation: 'execute',
      }),
      new ShotgunError({
        code: 'STALE_VERSION',
        safeMessage: 'Explicit selection is stale.',
        module: 'test-provider',
        operation: 'verify-same-context-retry',
        retryable: true,
      }),
    ]) {
      const repository = new InMemoryAskAnswerExecutionRepository();
      repository.register(snapshot(), [
        {
          evidenceId: 'evidence-1',
          sourceId: 'source-1',
          sourceVersionId: 'version-1',
          exactQuote: 'The source quote.',
          sensitivity: 'internal',
        },
      ]);
      const execute = vi.fn(async () => {
        throw failure;
      });
      const service = new AskAnswerExecutionService(repository, provider(execute));
      const result = await service.execute(scope, 'run-1');
      expect(result.state).toBe(failure.code === 'OUTCOME_UNKNOWN' ? 'OUTCOME_UNKNOWN' : 'FAILED');
      expect(await repository.claimQueuedForWorker('restarted-worker')).toEqual([]);
      expect(execute).toHaveBeenCalledTimes(1);
    }
  });

  it('rejects automatic queue activation for an outcome-unknown failure at the repository boundary', async () => {
    const repository = new InMemoryAskAnswerExecutionRepository();
    repository.register(snapshot());
    const claimed = await repository.claimInitial(scope, 'run-1', 'unknown-worker');
    expect(claimed).toBeDefined();
    const result = await repository.fail({
      scope,
      answerRunId: 'run-1',
      attemptNumber: claimed!.attempt.attemptNumber,
      state: 'OUTCOME_UNKNOWN',
      workerId: 'unknown-worker',
      failure: {
        code: 'STALE_VERSION',
        message: 'Uncertain persistence.',
        retryable: true,
        outcomeUnknown: true,
      },
      requeueForCurrentKnowledge: true,
    });
    expect(result.state).toBe('OUTCOME_UNKNOWN');
    expect(await repository.claimQueuedForWorker('restart-worker')).toEqual([]);
  });

  it('stops after three failed VP snapshot publication attempts', async () => {
    const repository = new InMemoryAskAnswerExecutionRepository();
    repository.register(snapshot(), [
      {
        evidenceId: 'evidence-1',
        sourceId: 'source-1',
        sourceVersionId: 'version-1',
        exactQuote: 'The source quote.',
        sensitivity: 'internal',
      },
    ]);
    let completionAttempts = 0;
    vi.spyOn(repository, 'complete').mockImplementation(async () => {
      completionAttempts += 1;
      throw new ShotgunError({
        code: 'STALE_VERSION',
        safeMessage: 'The VP snapshot changed during Ask.',
        module: 'frontend-ask-execution-postgres',
        operation: 'complete-vp-snapshot',
        retryable: true,
      });
    });
    let providerCalls = 0;
    const service = new AskAnswerExecutionService(
      repository,
      provider(async () => {
        providerCalls += 1;
        return {
          answer: 'The source quote.',
          citations: [{ evidenceId: 'evidence-1' }],
          provider: { provider: 'test-provider', model: 'test-model' },
        };
      }),
    );

    const stop = await service.startWorker(5);
    try {
      await expect
        .poll(async () => (await repository.getRunContext(scope, 'run-1'))?.snapshot.state)
        .toBe('FAILED');
      const failed = await repository.getRunContext(scope, 'run-1');
      expect(failed?.snapshot.attemptNumber).toBe(3);
      expect(failed?.snapshot.failure?.code).toBe('STALE_VERSION');
      expect(failed?.snapshot.statements).toEqual([]);
      expect(providerCalls).toBe(3);
      expect(completionAttempts).toBe(3);
    } finally {
      await stop();
    }
  });

  it('fails closed for a citation outside the selected Evidence', async () => {
    const repository = new InMemoryAskAnswerExecutionRepository();
    repository.register(snapshot(), [
      {
        evidenceId: 'evidence-1',
        sourceId: 'source-1',
        sourceVersionId: 'version-1',
        exactQuote: 'The source quote.',
        sensitivity: 'internal',
      },
    ]);
    const service = new AskAnswerExecutionService(
      repository,
      provider(async () => ({
        answer: 'Unsupported answer',
        citations: [{ evidenceId: 'not-selected' }],
        provider: { provider: 'test-provider', model: 'test-model' },
      })),
    );

    const result = await service.execute(scope, 'run-1');

    expect(result.state).toBe('FAILED');
    expect(result.failure?.code).toBe('VALIDATION_ERROR');
    expect(result.capabilities).toContain('RETRY_SAME_CONTEXT');
  });

  it('reconstructs the authoritative exact quote from the cited Evidence', async () => {
    const repository = new InMemoryAskAnswerExecutionRepository();
    repository.register(snapshot(), [
      {
        evidenceId: 'evidence-1',
        sourceId: 'source-1',
        sourceVersionId: 'version-1',
        exactQuote: 'The source quote.',
        sensitivity: 'internal',
      },
    ]);
    const service = new AskAnswerExecutionService(
      repository,
      provider(async () => ({
        answer: 'Grounded answer',
        citations: [{ evidenceId: 'evidence-1' }],
        provider: { provider: 'test-provider', model: 'test-model' },
      })),
    );

    const result = await service.execute(scope, 'run-1');

    expect(result.state).toBe('SUCCEEDED');
    expect(result.statements[0]?.citations).toEqual([
      expect.objectContaining({
        evidenceId: 'evidence-1',
        sourceId: 'source-1',
        sourceVersionId: 'version-1',
        exactQuote: 'The source quote.',
      }),
    ]);
  });

  it('does not invoke the provider when authoritative context has no supported answer', async () => {
    const repository = new InMemoryAskAnswerExecutionRepository();
    repository.register(
      snapshot({
        capabilities: [
          'EXPORT',
          'CREATE_INTAKE_DRAFT',
          'CREATE_DRAFT_CHANGE_SET',
          'PROPOSE_DIRECTIVE',
        ],
      }),
    );
    let calls = 0;
    const service = new AskAnswerExecutionService(
      repository,
      provider(async () => {
        calls += 1;
        return {
          answer: 'This provider call must not happen.',
          citations: [],
          provider: { provider: 'test-provider', model: 'test-model' },
        };
      }),
    );

    const result = await service.execute(scope, 'run-1');

    expect(result.state).toBe('SUCCEEDED');
    expect(result.statements[0]?.text).toContain('No supported answer');
    expect(result.provider?.provider).toBe('shotgun-context-resolver');
    expect(result.capabilities).toEqual(['EXPORT']);
    expect((await repository.getRunContext(scope, 'run-1'))?.snapshot.capabilities).toEqual([
      'EXPORT',
    ]);
    expect(calls).toBe(0);

    for (const [kind, requestId] of [
      ['INTAKE_DRAFT', 'no-supported-intake'],
      ['DRAFT_CHANGE_SET', 'no-supported-change'],
      ['USER_DIRECTIVE', 'no-supported-directive'],
    ] as const) {
      await expect(service.transitionSeed(scope, 'run-1', kind, requestId)).rejects.toMatchObject({
        code: 'INVALID_REQUEST',
      });
      await expect(
        repository.findTransitionSeedByRequestId({
          scope,
          answerRunId: 'run-1',
          kind,
          requestId,
        }),
      ).resolves.toBeUndefined();
    }
  });

  it('executes with pinned SourceVersion context without fabricating Evidence citations', async () => {
    const repository = new InMemoryAskAnswerExecutionRepository();
    const sourceOnlySnapshot = {
      ...snapshot(),
      sourceSelections: [{ sourceId: 'source-1', sourceVersionId: 'version-1', evidenceIds: [] }],
    };
    repository.register(
      sourceOnlySnapshot,
      [],
      [
        {
          kind: 'SOURCE_VERSION',
          sourceId: 'source-1',
          sourceVersionId: 'version-1',
          contentHash: `sha256:${'1'.repeat(64)}`,
          mediaType: 'text/plain',
          text: 'The first project was JasonNote.',
          sensitivity: 'internal',
        },
      ],
    );
    let calls = 0;
    const service = new AskAnswerExecutionService(
      repository,
      provider(async (request) => {
        calls += 1;
        expect(request.context).toEqual([
          expect.objectContaining({
            kind: 'SOURCE_VERSION',
            sourceVersionId: 'version-1',
            text: 'The first project was JasonNote.',
          }),
        ]);
        return {
          answer: 'The first project was JasonNote.',
          citations: [],
          provider: { provider: 'test-provider', model: 'test-model' },
        };
      }),
    );

    const result = await service.execute(scope, 'run-1');

    expect(result.state).toBe('SUCCEEDED');
    expect(result.statements[0]?.text).toContain('JasonNote');
    expect(result.statements[0]?.citations).toEqual([]);
    expect(result.sourceSelections[0]?.evidenceIds).toEqual([]);
    expect(calls).toBe(1);
  });

  it('keeps outcome unknown explicit and requires a user retry', async () => {
    const repository = new InMemoryAskAnswerExecutionRepository();
    repository.register(snapshot(), [
      {
        evidenceId: 'evidence-1',
        sourceId: 'source-1',
        sourceVersionId: 'version-1',
        exactQuote: 'The source quote.',
        sensitivity: 'internal',
      },
    ]);
    let calls = 0;
    const service = new AskAnswerExecutionService(
      repository,
      provider(async () => {
        calls += 1;
        if (calls === 1) {
          throw new ShotgunError({
            code: 'OUTCOME_UNKNOWN',
            safeMessage: 'Provider outcome is unknown.',
            module: 'test',
            operation: 'execute',
          });
        }
        return {
          answer: 'Recovered answer',
          citations: [],
          provider: { provider: 'test-provider', model: 'test-model' },
        };
      }),
    );

    const unknown = await service.execute(scope, 'run-1');
    expect(unknown.state).toBe('OUTCOME_UNKNOWN');
    expect(calls).toBe(1);

    const retried = await service.retry(scope, 'run-1', 'SAME_CONTEXT');
    expect(retried.state).toBe('RUNNING');
    await new Promise((resolve) => setTimeout(resolve, 0));
    const completed = await repository.getRunContext(scope, 'run-1');
    expect(completed?.snapshot.state).toBe('SUCCEEDED');
    expect(calls).toBe(2);
  });

  it('keeps scanning queued work while a bounded provider execution is in flight', async () => {
    const repository = new InMemoryAskAnswerExecutionRepository();
    const second = { ...snapshot(), answerRunId: 'run-2', conversationId: 'conversation-2' };
    const third = { ...snapshot(), answerRunId: 'run-3', conversationId: 'conversation-3' };
    const evidence = [
      {
        evidenceId: 'evidence-1',
        sourceId: 'source-1',
        sourceVersionId: 'version-1',
        exactQuote: 'The source quote.',
        sensitivity: 'internal' as const,
      },
    ];
    repository.register(snapshot(), evidence);
    repository.register(second, evidence);
    repository.register(third, evidence);

    let releaseFirst!: () => void;
    let signalFirstStarted!: () => void;
    let thirdStarted = false;
    const firstStarted = new Promise<void>((resolve) => {
      signalFirstStarted = resolve;
    });
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    const service = new AskAnswerExecutionService(
      repository,
      provider(async (request) => {
        if (request.answerRunId === 'run-1') {
          signalFirstStarted();
          await firstGate;
        } else if (request.answerRunId === 'run-3') {
          thirdStarted = true;
        }
        return {
          answer: `Answer for ${request.answerRunId}`,
          citations: [],
          provider: { provider: 'test-provider', model: 'test-model' },
        };
      }),
      { maxConcurrency: 2 },
    );

    const stop = await service.startWorker(10);
    await firstStarted;
    for (let attempt = 0; attempt < 30 && !thirdStarted; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(thirdStarted).toBe(true);
    expect((await repository.getRunContext(scope, 'run-1'))?.snapshot.state).toBe('RUNNING');
    expect(['RUNNING', 'SUCCEEDED']).toContain(
      (await repository.getRunContext(scope, 'run-3'))?.snapshot.state,
    );

    releaseFirst();
    await stop();
  });

  it('keeps worker ownership and cancellation CAS-safe against stale completion', async () => {
    const repository = new InMemoryAskAnswerExecutionRepository();
    repository.register(snapshot(), [
      {
        evidenceId: 'evidence-1',
        sourceId: 'source-1',
        sourceVersionId: 'version-1',
        exactQuote: 'The source quote.',
        sensitivity: 'internal',
      },
    ]);

    const claimed = await repository.claimInitial(scope, 'run-1', 'worker-a');
    expect(claimed?.attempt.leaseOwner).toBe('worker-a');
    expect(await repository.claimQueuedForWorker('worker-b')).toHaveLength(0);

    const requested = await repository.requestCancel(scope, 'run-1');
    expect(requested.state).toBe('CANCEL_REQUESTED');
    expect(
      await repository.heartbeatAttempt({
        scope,
        answerRunId: 'run-1',
        attemptId: claimed!.attempt.attemptId,
        workerId: 'worker-a',
      }),
    ).toBe('CANCEL_REQUESTED');

    const staleCompletion = await repository.complete({
      scope,
      answerRunId: 'run-1',
      attemptNumber: claimed!.attempt.attemptNumber,
      answer: 'A stale worker answer',
      citations: [],
      provider: { provider: 'test-provider', model: 'test-model' },
      workerId: 'worker-a',
    });
    expect(staleCompletion.state).toBe('CANCEL_REQUESTED');

    const cancelled = await repository.fail({
      scope,
      answerRunId: 'run-1',
      attemptNumber: claimed!.attempt.attemptNumber,
      state: 'CANCELLED',
      failure: {
        code: 'CANCELLED',
        message: 'Cancelled by the user.',
        retryable: true,
        outcomeUnknown: false,
      },
      workerId: 'worker-a',
    });
    expect(cancelled.state).toBe('CANCELLED');
  });

  it('creates export, feedback, and proposed transition seeds without Canonical writes', async () => {
    const repository = new InMemoryAskAnswerExecutionRepository();
    repository.register(snapshot(), [
      {
        evidenceId: 'evidence-1',
        sourceId: 'source-1',
        sourceVersionId: 'version-1',
        exactQuote: 'The source quote.',
        sensitivity: 'internal',
      },
    ]);
    const service = new AskAnswerExecutionService(
      repository,
      provider(async () => ({
        answer: 'An answer',
        citations: [],
        provider: { provider: 'test-provider', model: 'test-model' },
      })),
    );
    await service.execute(scope, 'run-1');

    const exported = await service.export(scope, 'run-1', 'JSON', 'export-request-1');
    const feedback = await service.feedback(
      scope,
      'run-1',
      'HELPFUL',
      undefined,
      'feedback-request-1',
    );
    const seed = await service.transitionSeed(scope, 'run-1', 'DRAFT_CHANGE_SET', 'seed-request-1');
    const replay = await service.transitionSeed(
      scope,
      'run-1',
      'DRAFT_CHANGE_SET',
      'seed-request-1',
    );

    expect(exported.answerRunId).toBe('run-1');
    expect(feedback.kind).toBe('HELPFUL');
    expect(seed.state).toBe('PROPOSED');
    expect(seed.kind).toBe('DRAFT_CHANGE_SET');
    expect(replay.seedId).toBe(seed.seedId);
    expect((await repository.getRunContext(scope, 'run-1'))?.snapshot.capabilities).toEqual([
      'EXPORT',
      'CREATE_INTAKE_DRAFT',
      'CREATE_DRAFT_CHANGE_SET',
      'PROPOSE_DIRECTIVE',
    ]);
  });
});
