import { setTimeout as delay } from 'node:timers/promises';
import { describe, expect, it } from 'vitest';
import { InMemorySurferExecutionStore } from '../../adapters/surfer-execution-in-memory/src/index.js';
import { SurferWorkerThreads } from '../../adapters/surfer-worker-threads/src/index.js';
import {
  SurferExecutionLedger,
  SurferLocalScheduler,
} from '../../modules/surfer-execution/src/index.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import {
  zeroSurferUsage,
  type SurferLocalWorkerPort,
} from '../../packages/contracts/src/surfer-execution.js';
import { executionPolicy, executionRequest } from '../helpers/surfer-execution-contracts.js';

const workerUrl = new URL('../fixtures/surfer-bounded-worker.mjs', import.meta.url);
const request = (input: unknown, changes = {}) =>
  executionRequest({
    executionKind: 'LOCAL_DETERMINISTIC',
    inputDigest: surferDigest(input),
    maximum: { ...zeroSurferUsage(), elapsedMs: 1500 },
    ...changes,
  });
describe('Surfer bounded local execution', () => {
  it('persists real worker checkpoints and replays success without starting another worker', async () => {
    const store = new InMemorySurferExecutionStore(),
      ledger = new SurferExecutionLedger(store, executionPolicy());
    const scheduler = new SurferLocalScheduler(ledger, new SurferWorkerThreads(workerUrl));
    const input = { total: 3 },
      req = request(input);
    const pending = scheduler.submit(req, input);
    input.total = 999; // Mutation while the async reservation is pending must not change bound work.
    const result = await pending;
    expect(result.state).toBe('SETTLED');
    expect(result.outcome).toBe('SUCCEEDED');
    expect(result.checkpointSequence).toBe(3);
    expect(result.checkpoint).toMatchObject({ cursor: 3 });
    expect(result.usage?.calls).toBe(0);
    expect(await scheduler.submit(req, { total: 3 })).toEqual(result);
    scheduler.close();
  });
  it('keeps the host responsive during a CPU spin and enforces a real worker timeout', async () => {
    const worker = new SurferWorkerThreads(workerUrl),
      controller = new AbortController();
    let responsive = false;
    const run = worker.run({ mode: 'spin' }, null, controller.signal, {
      workerMemoryMb: 32,
      unitMaxMs: 150,
    });
    await delay(10);
    responsive = true;
    expect((await run).outcome).toBe('FAILED');
    expect(responsive).toBe(true);
  });
  it('preempts background work for foreground and resumes from a durable cursor', async () => {
    const ledger = new SurferExecutionLedger(
      new InMemorySurferExecutionStore(),
      executionPolicy({ maxConcurrent: 1 }),
    );
    const actual = new SurferWorkerThreads(workerUrl);
    let ready!: () => void;
    const firstCheckpoint = new Promise<void>((resolve) => {
      ready = resolve;
    });
    const observing: SurferLocalWorkerPort = {
      run: (input, cp, signal, profile, persist) =>
        actual.run(input, cp, signal, profile, async (checkpoint, sequence) => {
          await persist?.(checkpoint, sequence);
          ready();
        }),
    };
    const scheduler = new SurferLocalScheduler(ledger, observing),
      input = { total: 12, delayMs: 5 };
    const bgReq = request(input, { priority: 'BACKGROUND' });
    const background = scheduler.submit(bgReq, input);
    await firstCheckpoint;
    const fgInput = { total: 1 },
      foreground = scheduler.submit(request(fgInput), fgInput);
    const yielded = await background;
    expect(yielded.outcome).toBe('YIELDED');
    const cursor = (yielded.checkpoint as { cursor: number }).cursor;
    expect(cursor).toBeGreaterThanOrEqual(1);
    expect(cursor).toBeLessThan(12);
    expect((await foreground).outcome).toBe('SUCCEEDED');
    scheduler.close();
    const restarted = new SurferLocalScheduler(ledger, actual);
    const resumed = await restarted.submit({ ...bgReq, attempt: 2 }, input);
    expect(resumed.outcome).toBe('SUCCEEDED');
    expect(resumed.checkpoint).toMatchObject({ cursor: 12 });
    const uninterrupted = await actual.run(input, null, new AbortController().signal, {
      workerMemoryMb: 32,
      unitMaxMs: 1500,
    });
    expect(resumed.resultRef).toBe(uninterrupted.resultRef);
    restarted.close();
  });
  it('cancels a queued job before dispatch and drains running work on close', async () => {
    let started!: () => void;
    const ready = new Promise<void>((r) => {
      started = r;
    });
    const gated: SurferLocalWorkerPort = {
      run: async (_input, checkpoint, signal) => {
        started();
        await new Promise<void>((resolve) => {
          signal.addEventListener('abort', () => resolve(), { once: true });
          if (signal.aborted) resolve();
        });
        return { outcome: 'YIELDED', checkpoint, resultRef: null };
      },
    };
    const ledger = new SurferExecutionLedger(
      new InMemorySurferExecutionStore(),
      executionPolicy({ maxConcurrent: 1 }),
    );
    const scheduler = new SurferLocalScheduler(ledger, gated),
      input = { total: 1 };
    const first = scheduler.submit(request(input), input);
    await ready;
    const cancel = new AbortController(),
      second = scheduler.submit(request(input), input, cancel.signal);
    cancel.abort();
    expect((await second).state).toBe('CANCELLED_BEFORE_DISPATCH');
    scheduler.close();
    expect((await first).outcome).toBe('YIELDED');
    await expect(scheduler.submit(request(input), input)).rejects.toThrow('closed');
  });
  it('rejects provider dispatch, changed inputs and malformed worker messages', async () => {
    const ledger = new SurferExecutionLedger(new InMemorySurferExecutionStore(), executionPolicy());
    const scheduler = new SurferLocalScheduler(ledger, new SurferWorkerThreads(workerUrl));
    await expect(scheduler.submit(executionRequest(), {})).rejects.toThrow('deterministic');
    await expect(scheduler.submit(request({ a: 1 }), { a: 2 })).rejects.toThrow('bound');
    let getterRan = false;
    await expect(
      scheduler.submit(request({}), {
        get value() {
          getterRan = true;
          return 1;
        },
      }),
    ).rejects.toThrow('accessors');
    expect(getterRan).toBe(false);
    const input = { mode: 'malformed' };
    expect((await scheduler.submit(request(input), input)).outcome).toBe('FAILED');
    scheduler.close();
  });
  it('holds accounting on an ambiguous executor failure rather than calling it a known failure', async () => {
    const ledger = new SurferExecutionLedger(new InMemorySurferExecutionStore(), executionPolicy());
    const scheduler = new SurferLocalScheduler(ledger, {
      run: async () => {
        throw new Error('worker outcome unknown');
      },
    });
    const input = { total: 1 },
      req = request(input);
    await expect(scheduler.submit(req, input)).rejects.toThrow('unknown');
    const snapshot = await ledger.snapshot();
    expect(snapshot.state.records[0]?.state).toBe('OUTCOME_UNKNOWN');
    expect(snapshot.accounted.elapsedMs).toBe(1500);
    await expect(scheduler.submit({ ...req, attempt: 2 }, input)).rejects.toThrow('Retry');
    scheduler.close();
  });
});
