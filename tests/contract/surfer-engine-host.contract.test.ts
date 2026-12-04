import { describe, it, expect, vi } from 'vitest';
import { createSurferEngineHost } from '../../assemblies/shotgun-app/src/surfer-engine-host.js';
const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
};
describe('Single Surfer composition host foundation', () => {
  function fixture() {
    const stopAnswers = vi.fn(async () => {}),
      stopLearning = vi.fn(async () => {}),
      startAnswers = vi.fn(async () => stopAnswers),
      startLearning = vi.fn(() => stopLearning),
      answers = { kind: 'existing-answer-service' },
      knowledge = { onSourceIndexed: vi.fn(async (input: unknown) => input) };
    const host = createSurferEngineHost({ answers, knowledge, startAnswers, startLearning });
    return { host, answers, knowledge, startAnswers, startLearning, stopAnswers, stopLearning };
  }
  it('preserves existing module object identity without creating work or a new answer authority', async () => {
    const f = fixture();
    expect(f.host.answers).toBe(f.answers);
    expect(f.host.knowledge).toBe(f.knowledge);
    expect(f.startAnswers).not.toHaveBeenCalled();
    expect(f.startLearning).not.toHaveBeenCalled();
    await f.host.stop();
    expect(f.stopAnswers).not.toHaveBeenCalled();
  });
  it('joins concurrent and completed starts and disposes each worker exactly once', async () => {
    const f = fixture(),
      first = f.host.startAnswers();
    expect(f.host.startAnswers()).toBe(first);
    expect(await first).toBe(true);
    expect(await f.host.startAnswers()).toBe(true);
    await Promise.all([f.host.startLearning(), f.host.startLearning()]);
    await Promise.all([f.host.stop(), f.host.stop()]);
    expect(f.startAnswers).toHaveBeenCalledTimes(1);
    expect(f.startLearning).toHaveBeenCalledTimes(1);
    expect(f.stopAnswers).toHaveBeenCalledTimes(1);
    expect(f.stopLearning).toHaveBeenCalledTimes(1);
  });
  it('waits for a late startup and disposes its resource when stop wins the race', async () => {
    const wait = deferred<() => Promise<void>>(),
      stop = vi.fn(async () => {}),
      host = createSurferEngineHost({
        answers: {},
        knowledge: { onSourceIndexed: async () => null },
        startAnswers: () => wait.promise,
        startLearning: () => undefined,
      });
    const start = host.startAnswers(),
      rejected = expect(start).rejects.toThrow('stopped during startup');
    let done = false;
    const close = host.stop().then(() => {
      done = true;
    });
    await Promise.resolve();
    expect(done).toBe(false);
    wait.resolve(stop);
    await rejected;
    await close;
    expect(stop).toHaveBeenCalledTimes(1);
    await expect(host.startAnswers()).rejects.toThrow('not accepting');
  });
  it('keeps disabled components disabled through repeated starts', async () => {
    const start = vi.fn(() => undefined),
      host = createSurferEngineHost({
        answers: {},
        knowledge: { onSourceIndexed: async () => null },
        startAnswers: start,
        startLearning: start,
      });
    expect(await host.startAnswers()).toBe(false);
    expect(await host.startLearning()).toBe(false);
    expect(await host.startAnswers()).toBe(false);
    expect(start).toHaveBeenCalledTimes(2);
    await host.stop();
  });
  it('drains a started sibling after partial startup failure and refuses further admissions', async () => {
    const stop = vi.fn(async () => {}),
      host = createSurferEngineHost({
        answers: {},
        knowledge: { onSourceIndexed: async () => null },
        startAnswers: () => {
          throw Error('startup');
        },
        startLearning: () => stop,
      });
    await host.startLearning();
    await expect(host.startAnswers()).rejects.toThrow('startup');
    await expect(host.onSourceIndexed({})).rejects.toThrow('stopped');
    await host.stop();
    expect(stop).toHaveBeenCalledTimes(1);
    await expect(host.startLearning()).rejects.toThrow('not accepting');
  });
  it('continues cleanup after a disposer failure and reports only safe component labels', async () => {
    const other = vi.fn(async () => {}),
      host = createSurferEngineHost({
        answers: {},
        knowledge: { onSourceIndexed: async () => null },
        startAnswers: () => async () => {
          throw Error('private-key');
        },
        startLearning: () => other,
      });
    await host.startLearning();
    await host.startAnswers();
    const stop = host.stop();
    await expect(stop).rejects.toMatchObject({
      name: 'CleanupAggregateError',
      failures: [{ label: 'Surfer answers' }],
    });
    expect(other).toHaveBeenCalledTimes(1);
    expect(host.stop()).toBe(stop);
    await expect(stop).rejects.not.toThrow('private-key');
  });
  it('waits for an admitted indexed event while refusing new events during shutdown', async () => {
    const wait = deferred<unknown>(),
      index = vi.fn(() => wait.promise),
      host = createSurferEngineHost({
        answers: {},
        knowledge: { onSourceIndexed: index },
        startAnswers: () => undefined,
        startLearning: () => undefined,
      }),
      input = { sourceVersionId: 'fixed' };
    const event = host.onSourceIndexed(input);
    let done = false;
    const stop = host.stop().then(() => {
      done = true;
    });
    await Promise.resolve();
    expect(done).toBe(false);
    await expect(host.onSourceIndexed(input)).rejects.toThrow('stopped');
    wait.resolve({ receipt: 'same' });
    expect(await event).toEqual({ receipt: 'same' });
    await stop;
    expect(index).toHaveBeenCalledTimes(1);
    expect(index).toHaveBeenCalledWith(input);
  });
  it('propagates indexed-event failure to its owner without retrying or blocking worker cleanup', async () => {
    const stop = vi.fn(async () => {}),
      index = vi.fn(async () => {
        throw Error('source changed');
      }),
      host = createSurferEngineHost({
        answers: {},
        knowledge: { onSourceIndexed: index },
        startAnswers: () => stop,
        startLearning: () => undefined,
      });
    await host.startAnswers();
    await expect(host.onSourceIndexed({})).rejects.toThrow('source changed');
    await host.stop();
    expect(index).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledTimes(1);
  });
  it('uses reverse start order to drain answers before learning when both are active', async () => {
    const log: string[] = [],
      host = createSurferEngineHost({
        answers: {},
        knowledge: { onSourceIndexed: async () => null },
        startLearning: () => () => {
          log.push('learning');
        },
        startAnswers: () => async () => {
          log.push('answers');
        },
      });
    await host.startLearning();
    await host.startAnswers();
    await host.stop();
    expect(log).toEqual(['answers', 'learning']);
  });
  it('owns one knowledge-worker group and drains it before its authority pool', async () => {
    const stops: string[] = [];
    const f = fixture();
    const never = vi.fn(async () => {});
    await Promise.all([
      f.host.startKnowledgeWorkers(async (register) => {
        register('relation authority', () => { stops.push('authority'); });
        register('relation worker', () => { stops.push('worker'); });
      }),
      f.host.startKnowledgeWorkers(never),
    ]);
    await f.host.stop();
    expect(never).not.toHaveBeenCalled();
    expect(stops).toEqual(['worker', 'authority']);
  });
  it('cleans up workers registered before a partially completed knowledge startup fails', async () => {
    const f = fixture();
    const stop = vi.fn();
    await expect(f.host.startKnowledgeWorkers(async (register) => {
      register('assertion worker', stop);
      throw Error('relation startup failed');
    })).rejects.toThrow('relation startup failed');
    await expect(f.host.startAnswers()).rejects.toThrow('not accepting');
    await f.host.stop();
    expect(stop).toHaveBeenCalledTimes(1);
  });
});
