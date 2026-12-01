import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  startSurferIntakeScheduler,
  startApplicationSurferIntake,
  type SurferIntakeApplicationOptions,
} from '../../assemblies/shotgun-app/src/surfer-intake-scheduler.js';

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
};
describe('Surfer intake scheduled execution contract', () => {
  const stops: (() => Promise<void>)[] = [];
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(async () => {
    for (const stop of stops.splice(0)) await stop();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });
  const setup = (maxCyclesPerTick = 3) => {
    const cycle = vi.fn(async (_actor: unknown) => ({
        status: 'COMPLETED' as 'COMPLETED' | 'EMPTY' | 'BLOCKED',
      })),
      resolveActor = vi.fn(async (): Promise<unknown | null> => ({ token: 'private' })),
      options = { resolveActor, intervalMs: 1000, maxCyclesPerTick },
      scheduler = startSurferIntakeScheduler({ cycle }, options);
    stops.push(scheduler.stop);
    return { cycle, resolveActor, options, scheduler };
  };
  it('processes only the burst budget and re-resolves current authority for every item', async () => {
    const f = setup(2);
    f.resolveActor
      .mockResolvedValueOnce({ token: 'first' })
      .mockResolvedValueOnce({ token: 'second' });
    expect(await f.scheduler.drainOnce()).toEqual({ status: 'DRAINED', completed: 2, blocked: 0 });
    expect(f.cycle.mock.calls.map((x) => x[0])).toEqual([{ token: 'first' }, { token: 'second' }]);
    expect(f.resolveActor).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1000);
    expect(f.cycle).toHaveBeenCalledTimes(4);
  });
  it('does not overlap a slow cycle or queue catch-up bursts behind missed ticks', async () => {
    const f = setup(1),
      gate = deferred<{ status: 'COMPLETED' }>();
    f.cycle.mockImplementationOnce(() => gate.promise);
    const a = f.scheduler.drainOnce(),
      b = f.scheduler.drainOnce();
    expect(a).toBe(b);
    await vi.advanceTimersByTimeAsync(15000);
    expect(f.cycle).toHaveBeenCalledTimes(1);
    gate.resolve({ status: 'COMPLETED' });
    await a;
    await vi.advanceTimersByTimeAsync(0);
    expect(f.cycle).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(f.cycle).toHaveBeenCalledTimes(2);
  });
  it('stops an empty burst immediately without pretending the whole queue is empty', async () => {
    const f = setup(8);
    f.cycle.mockResolvedValue({ status: 'EMPTY' });
    expect(await f.scheduler.drainOnce()).toEqual({ status: 'IDLE', completed: 0, blocked: 0 });
    expect(f.resolveActor).toHaveBeenCalledTimes(1);
    expect(console.warn).not.toHaveBeenCalled();
  });
  it('pauses after authority disappears between completed jobs and waits for the next interval', async () => {
    const f = setup(8);
    f.resolveActor.mockResolvedValueOnce({ token: 'first' }).mockResolvedValueOnce(null);
    expect(await f.scheduler.drainOnce()).toEqual({
      status: 'PAUSED',
      completed: 1,
      blocked: 0,
      code: 'NO_AUTHORITY',
    });
    expect(f.cycle).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(999);
    expect(f.cycle).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(f.cycle).toHaveBeenCalledTimes(9);
  });
  it('pauses a blocked or UNKNOWN job without asking the worker to resend it in the same burst', async () => {
    const f = setup(8);
    f.cycle.mockResolvedValueOnce({ status: 'BLOCKED' });
    expect(await f.scheduler.drainOnce()).toEqual({
      status: 'PAUSED',
      completed: 0,
      blocked: 1,
      code: 'WORK_BLOCKED',
    });
    expect(f.cycle).toHaveBeenCalledTimes(1);
  });
  it('contains resolver errors and emits only a fixed safe status', async () => {
    const f = setup();
    f.resolveActor.mockRejectedValueOnce(Error('secret-token document text'));
    const result = await f.scheduler.drainOnce();
    expect(result).toEqual({ status: 'PAUSED', completed: 0, blocked: 0, code: 'CYCLE_FAILED' });
    expect(f.cycle).not.toHaveBeenCalled();
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain('secret-token');
  });
  it('contains worker failures without a tight retry loop and recovers on a later interval', async () => {
    const f = setup(1);
    f.cycle.mockRejectedValueOnce(Error('SQL ack unknown'));
    expect((await f.scheduler.drainOnce()).code).toBe('CYCLE_FAILED');
    await vi.advanceTimersByTimeAsync(999);
    expect(f.cycle).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(f.cycle).toHaveBeenCalledTimes(2);
  });
  it('stops before dispatch if shutdown arrives during authority resolution', async () => {
    const f = setup(),
      gate = deferred<unknown>();
    f.resolveActor.mockImplementationOnce(() => gate.promise);
    const tick = f.scheduler.drainOnce();
    await Promise.resolve();
    const stopping = f.scheduler.stop();
    gate.resolve({ token: 'late' });
    await stopping;
    expect((await tick).status).toBe('STOPPED');
    expect(f.cycle).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(10000);
    expect(f.resolveActor).toHaveBeenCalledTimes(1);
  });
  it('drains one active cycle on shutdown and prevents subsequent items and manual ticks', async () => {
    const f = setup(8),
      gate = deferred<{ status: 'COMPLETED' }>();
    f.cycle.mockImplementationOnce(() => gate.promise);
    const tick = f.scheduler.drainOnce();
    await vi.advanceTimersByTimeAsync(0);
    let ended = false;
    const stopping = f.scheduler.stop().then(() => {
      ended = true;
    });
    await Promise.resolve();
    expect(ended).toBe(false);
    gate.resolve({ status: 'COMPLETED' });
    await stopping;
    expect(await tick).toEqual({ status: 'STOPPED', completed: 1, blocked: 0 });
    expect((await f.scheduler.drainOnce()).status).toBe('STOPPED');
    await f.scheduler.stop();
    await vi.advanceTimersByTimeAsync(10000);
    expect(f.cycle).toHaveBeenCalledTimes(1);
  });
  it('snapshots scheduling configuration and resolver capability against caller mutation', async () => {
    const f = setup(1);
    f.options.maxCyclesPerTick = 8;
    f.options.intervalMs = 100000;
    f.options.resolveActor = vi.fn(async () => {
      throw Error('rebound');
    });
    expect((await f.scheduler.drainOnce()).completed).toBe(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(f.cycle).toHaveBeenCalledTimes(2);
  });
  it('rejects invalid scheduling bounds before constructing a worker or invoking a resolver', () => {
    const createIntakeWorker = vi.fn(),
      resolveActor = vi.fn();
    for (const bad of [
      { intervalMs: 999 },
      { intervalMs: 300001 },
      { intervalMs: NaN },
      { maxCyclesPerTick: 0 },
      { maxCyclesPerTick: 9 },
      { maxCyclesPerTick: 1.5 },
    ]) {
      expect(() =>
        startApplicationSurferIntake(
          { createIntakeWorker },
          { execution: {} as SurferIntakeApplicationOptions['execution'], resolveActor, ...bad },
          false,
        ),
      ).toThrow();
    }
    expect(createIntakeWorker).not.toHaveBeenCalled();
    expect(resolveActor).not.toHaveBeenCalled();
  });
  it('never constructs execution capabilities on default startup or in recovery mode', () => {
    const createIntakeWorker = vi.fn(),
      resolveActor = vi.fn();
    expect(startApplicationSurferIntake({ createIntakeWorker }, undefined, false)).toBeUndefined();
    expect(
      startApplicationSurferIntake(
        { createIntakeWorker },
        { execution: {} as SurferIntakeApplicationOptions['execution'], resolveActor },
        true,
      ),
    ).toBeUndefined();
    expect(createIntakeWorker).not.toHaveBeenCalled();
    expect(resolveActor).not.toHaveBeenCalled();
  });
  it('starts the injected worker only with explicit app capability and can stop before its first dispatch', async () => {
    const cycle = vi.fn(),
      createIntakeWorker = vi.fn().mockReturnValue({ cycle }),
      resolveActor = vi.fn();
    const execution = {} as SurferIntakeApplicationOptions['execution'];
    const scheduler = startApplicationSurferIntake(
      { createIntakeWorker },
      { execution, resolveActor },
      false,
    )!;
    await scheduler.stop();
    expect(createIntakeWorker).toHaveBeenCalledWith(execution);
    expect(cycle).not.toHaveBeenCalled();
    expect(resolveActor).not.toHaveBeenCalled();
  });
});
