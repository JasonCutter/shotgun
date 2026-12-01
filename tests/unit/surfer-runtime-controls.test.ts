import { describe, it, expect } from 'vitest';
import { observeSurferTransportFailure } from '../../adapters/ai-provider-deepseek/src/transport-diagnostic.js';
import { DeepSeekConnectivityAdapter } from '../../adapters/ai-provider-deepseek/src/index.js';
import { closeSurferAccountAfterDrain } from '../../modules/surfer-execution/src/runtime-controls.js';
import type {
  SurferTransportDiagnostic,
  SurferAccountCloseoutReceipt,
} from '../../packages/contracts/src/surfer-runtime-controls.js';
import { closeoutFixture } from '../helpers/surfer-runtime-controls.js';
const context = { phase: 'HEADERS' as const, status: null, timedOut: false, aborted: false };
const secret = 'SECRET_bearer_url_password';
const failure = (code: string) =>
  new TypeError(secret, { cause: Object.assign(new Error(secret), { code }) });
describe('Surfer safe transport observation', () => {
  it.each([
    ['ENOTFOUND', 'DNS'],
    ['EAI_AGAIN', 'DNS'],
    ['ECONNRESET', 'CONNECTION'],
    ['UND_ERR_SOCKET', 'CONNECTION'],
    ['ERR_TLS_CERT_ALTNAME_INVALID', 'TLS'],
    ['UND_ERR_BODY_TIMEOUT', 'TIMEOUT'],
  ])('classifies %s without messages/secrets', (code, expected) => {
    const d = observeSurferTransportFailure(failure(code!), context);
    expect(d.classification).toBe(expected);
    expect(d.codes).toEqual([code]);
    expect(d.retryPermitted).toBe(false);
    expect(JSON.stringify(d)).not.toContain(secret);
  });
  it('does not invoke message/code/cause getters or retain arbitrary names/codes', () => {
    let reads = 0;
    const e = Object.create(null);
    for (const k of ['message', 'name', 'code', 'cause'])
      Object.defineProperty(e, k, {
        get() {
          reads++;
          throw new Error(secret);
        },
      });
    const d = observeSurferTransportFailure(e, context);
    expect(reads).toBe(0);
    expect(d.classification).toBe('UNKNOWN');
    expect(
      observeSurferTransportFailure({ name: secret, code: secret, message: secret }, context).codes,
    ).toEqual([]);
    expect(JSON.stringify(d)).not.toContain(secret);
  });
  it('bounds cyclic and deep cause chains', () => {
    const e = { code: 'ECONNRESET', cause: null as unknown };
    e.cause = e;
    expect(observeSurferTransportFailure(e, context).causeChainTruncated).toBe(true);
    let deep: unknown = failure('ENOTFOUND');
    for (let i = 0; i < 8; i++) deep = { cause: deep };
    const d = observeSurferTransportFailure(deep, context);
    expect(d.causeChainTruncated).toBe(true);
    expect(d.codes).toEqual([]);
  });
  const request = {
    apiKey: Buffer.from(secret),
    modelId: 'deepseek-flash',
    request: {
      systemInstruction: 'fixture',
      prompt: 'fixture',
      responseSchema: {},
      maxOutputTokens: 100,
    },
  };
  it('observes a real adapter failure once without retrying or changing UNKNOWN semantics', async () => {
    const found: SurferTransportDiagnostic[] = [];
    let sends = 0;
    const a = new DeepSeekConnectivityAdapter({
      fetch: async () => {
        sends++;
        throw failure('ECONNRESET');
      },
      onTransportDiagnostic: (d) => {
        found.push(d);
      },
    });
    await expect(a.generateStructured(request)).rejects.toMatchObject({
      code: 'OUTCOME_UNKNOWN',
      retryable: false,
    });
    expect(sends).toBe(1);
    expect(found).toHaveLength(1);
    expect(found[0]!.classification).toBe('CONNECTION');
    expect(JSON.stringify(found)).not.toContain(secret);
  });
  it('retains HTTP status without response text and does not let an observer mask failure', async () => {
    const found: SurferTransportDiagnostic[] = [];
    const a = new DeepSeekConnectivityAdapter({
      fetch: async () => new Response(secret, { status: 429 }),
      onTransportDiagnostic: (d) => {
        found.push(d);
        throw new Error(secret);
      },
    });
    await expect(a.generateStructured(request)).rejects.toMatchObject({ code: 'RATE_LIMITED' });
    expect(found[0]!.responseStatus).toBe(429);
    expect(found[0]!.classification).toBe('HTTP');
    expect(JSON.stringify(found)).not.toContain(secret);
  });
  it('distinguishes malformed response bodies from an unconfirmed send', async () => {
    const found: SurferTransportDiagnostic[] = [];
    const a = new DeepSeekConnectivityAdapter({
      fetch: async () => new Response('{bad', { status: 200 }),
      onTransportDiagnostic: (d) => {
        found.push(d);
      },
    });
    await expect(a.generateStructured(request)).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(found[0]!.classification).toBe('RESPONSE_DECODE');
    expect(found[0]!.delivery).toBe('RESPONSE_HEADERS_RECEIVED');
  });
  it('does not create an unhandled rejection when an asynchronous observer fails', async () => {
    const a = new DeepSeekConnectivityAdapter({
      fetch: async () => {
        throw failure('ECONNRESET');
      },
      onTransportDiagnostic: async () => {
        throw new Error(secret);
      },
    });
    await expect(a.generateStructured(request)).rejects.toMatchObject({ code: 'OUTCOME_UNKNOWN' });
    await new Promise((done) => setTimeout(done, 0));
  });
  it('records the actual local timeout, preserves UNKNOWN and leaves pre-dispatch cancellation unsent', async () => {
    const found: SurferTransportDiagnostic[] = [];
    let sends = 0;
    const a = new DeepSeekConnectivityAdapter({
      generationTimeoutMs: 5,
      fetch: async (_u, init) => {
        sends++;
        return new Promise<Response>((_resolve, reject) => {
          init!.signal!.addEventListener(
            'abort',
            () => reject(new DOMException(secret, 'AbortError')),
            { once: true },
          );
        });
      },
      onTransportDiagnostic: (d) => {
        found.push(d);
      },
    });
    await expect(a.generateStructured(request)).rejects.toMatchObject({ code: 'OUTCOME_UNKNOWN' });
    expect(found[0]!.classification).toBe('TIMEOUT');
    const c = new AbortController();
    c.abort(secret);
    await expect(a.generateStructured({ ...request, signal: c.signal })).rejects.toMatchObject({
      code: 'TERMINAL_FAILURE',
    });
    expect(sends).toBe(1);
    expect(found).toHaveLength(1);
  });
});
describe('Surfer owned resource closeout coordination', () => {
  it('waits for every owned pool before invoking administrative closeout', async () => {
    const r = closeoutFixture(),
      events: string[] = [];
    let release!: () => void;
    const result = closeSurferAccountAfterDrain(
      [
        {
          name: 'runtime',
          close: () =>
            new Promise<void>((done) => {
              release = () => {
                events.push('runtime');
                done();
              };
            }),
        },
        {
          name: 'admin',
          close: async () => {
            events.push('admin');
          },
        },
      ],
      {
        close: async () => {
          expect(events).toHaveLength(2);
          events.push('close');
          return { rootId: r.config.rootPolicy.rootId } as SurferAccountCloseoutReceipt;
        },
      },
      r,
    );
    await new Promise((done) => setTimeout(done, 0));
    expect(events).not.toContain('close');
    release();
    await result;
    expect(events[events.length - 1]).toBe('close');
  });
  it('does not write authority after any asynchronous or synchronous drain failure and still drains peers', async () => {
    for (const asyncFailure of [true, false]) {
      const events: string[] = [];
      await expect(
        closeSurferAccountAfterDrain(
          [
            {
              name: 'bad',
              close: () => {
                if (asyncFailure) return Promise.reject(new Error(secret));
                throw new Error(secret);
              },
            },
            {
              name: 'good',
              close: async () => {
                events.push('drained');
              },
            },
          ],
          {
            close: async () => {
              throw new Error('Must not reach authority');
            },
          },
          closeoutFixture(),
        ),
      ).rejects.toThrow('did not drain');
      expect(events).toEqual(['drained']);
    }
  });
  it('rejects duplicate resources and malformed scope before touching a pool', async () => {
    let drained = 0;
    const resource = {
        name: 'same',
        close: async () => {
          drained++;
        },
      },
      port = {
        close: async () => {
          throw new Error('No authority');
        },
      };
    await expect(
      closeSurferAccountAfterDrain([resource, resource], port, closeoutFixture()),
    ).rejects.toThrow('resources');
    await expect(
      closeSurferAccountAfterDrain([resource], port, {
        ...closeoutFixture(),
        stoppedRunId: 'other',
      }),
    ).rejects.toThrow('scope');
    expect(drained).toBe(0);
  });
});
