import { request as httpRequest } from 'node:http';
import { describe, it, expect } from 'vitest';
import {
  startSurferOperatorConsole,
  openSurferAccountConsole,
} from '../../scripts/surfer-account-console.js';

import { consoleReviewFixture } from '../helpers/surfer-console-fixture.js';

function client(url: string) {
  const u = new URL(url),
    token = u.hash.slice(1),
    origin = u.origin;
  return {
    origin,
    token,
    post: async (route: string, body: unknown = {}, headers: Record<string, string> = {}) =>
      fetch(origin + '/api/' + route, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin,
          authorization: 'Bearer ' + token,
          ...headers,
        },
        body: JSON.stringify(body),
      }),
  };
}
describe('Ephemeral separate operator console HTTP boundary', () => {
  it('serves a static page without review or token and protects it with CSP/no-store/frame/referrer headers', async () => {
    const review = consoleReviewFixture(),
      s = await startSurferOperatorConsole({
        review,
        apply: async () => ({ current: true, replayed: false }),
      });
    try {
      const c = client(s.url),
        r = await fetch(c.origin),
        html = await r.text();
      expect(r.status).toBe(200);
      expect(html).not.toContain(c.token);
      expect(html).not.toContain(review.commandId);
      expect(r.headers.get('cache-control')).toBe('no-store');
      expect(r.headers.get('referrer-policy')).toBe('no-referrer');
      expect(r.headers.get('x-frame-options')).toBe('DENY');
      expect(r.headers.get('content-security-policy')).toMatch(/script-src 'sha256-/);
      expect(r.headers.get('content-security-policy')).not.toContain('unsafe-inline');
      expect((await (await c.post('state')).json()).phase).toBe('REVIEW');
    } finally {
      await s.close();
    }
  });
  it('rejects missing or forged bearer, foreign Origin, non-JSON and unrelated endpoints without applying', async () => {
    let calls = 0;
    const s = await startSurferOperatorConsole({
      review: consoleReviewFixture(),
      apply: async () => {
        calls++;
        return { current: true, replayed: false };
      },
    });
    try {
      const c = client(s.url);
      const badHeaders: Record<string, string>[] = [
        { authorization: '' },
        { authorization: 'Bearer ' + '0'.repeat(64) },
        { origin: 'http://attacker.invalid' },
        { 'content-type': 'text/plain' },
      ];
      for (const headers of badHeaders)
        expect((await c.post('apply', {}, headers)).status).toBe(403);
      expect((await c.post('other')).status).toBe(403);
      expect((await fetch(c.origin + '/api/apply')).status).toBe(403);
      expect(calls).toBe(0);
    } finally {
      await s.close();
    }
  });
  it('rejects a foreign Host before returning any review metadata', async () => {
    const s = await startSurferOperatorConsole({
      review: consoleReviewFixture(),
      apply: async () => ({ current: true, replayed: false }),
    });
    try {
      const c = client(s.url),
        status = await new Promise<number>((resolve, reject) => {
          const r = httpRequest(c.origin, { headers: { host: 'attacker.invalid' } }, (r) => {
            r.resume();
            resolve(r.statusCode!);
          });
          r.on('error', reject);
          r.end();
        });
      expect(status).toBe(403);
    } finally {
      await s.close();
    }
  });
  it('rejects caller commands, bad digest and oversized JSON; review POST stays read-only', async () => {
    let calls = 0;
    const review = consoleReviewFixture(),
      s = await startSurferOperatorConsole({
        review,
        apply: async () => {
          calls++;
          return { current: true, replayed: false };
        },
      });
    try {
      const c = client(s.url);
      expect((await c.post('state', { command: { action: 'ACTIVATE' } })).status).toBe(400);
      for (const body of [
        { requestDigest: 'bad' },
        { requestDigest: review.requestDigest, command: {} },
        null,
        [],
      ])
        expect((await c.post('apply', body)).status).toBe(400);
      try {
        expect((await c.post('apply', { pad: 'x'.repeat(5000) })).status).toBe(400);
      } catch (error) {
        expect(String(error)).toMatch(/fetch failed/);
      }
      expect(calls).toBe(0);
    } finally {
      await s.close();
    }
  });
  it('admits one apply and lets result checks observe progress without redispatch', async () => {
    let calls = 0,
      release!: () => void,
      entered!: () => void;
    const ready = new Promise<void>((r) => (entered = r)),
      wait = new Promise<void>((r) => (release = r)),
      review = consoleReviewFixture();
    const s = await startSurferOperatorConsole({
      review,
      apply: async () => {
        calls++;
        entered();
        await wait;
        return { current: true, replayed: false };
      },
    });
    try {
      const c = client(s.url),
        first = c.post('apply', { requestDigest: review.requestDigest });
      await ready;
      expect((await (await c.post('state')).json()).phase).toBe('APPLYING');
      expect((await c.post('apply', { requestDigest: review.requestDigest })).status).toBe(409);
      release();
      expect((await (await first).json()).phase).toBe('CONFIRMED');
      expect((await (await c.post('state')).json()).current).toBe(true);
      expect(calls).toBe(1);
    } finally {
      release();
      await s.close();
    }
  });
  it('sanitizes failed/unknown apply and never retries it from state or a second POST', async () => {
    let calls = 0;
    const review = consoleReviewFixture(),
      s = await startSurferOperatorConsole({
        review,
        apply: async () => {
          calls++;
          throw Error('postgres://private-secret');
        },
      });
    try {
      const c = client(s.url),
        r = await (await c.post('apply', { requestDigest: review.requestDigest })).json();
      expect(r.phase).toBe('NOT_CONFIRMED');
      expect(JSON.stringify(r)).not.toContain('private-secret');
      expect((await c.post('apply', { requestDigest: review.requestDigest })).status).toBe(409);
      await c.post('state');
      expect(calls).toBe(1);
    } finally {
      await s.close();
    }
  });
  it('preserves a historical receipt current=false rather than labeling it a current activation', async () => {
    const review = consoleReviewFixture(),
      s = await startSurferOperatorConsole({
        review,
        apply: async () => ({ current: false, replayed: true }),
      });
    try {
      const c = client(s.url);
      expect(
        await (await c.post('apply', { requestDigest: review.requestDigest })).json(),
      ).toMatchObject({ phase: 'CONFIRMED', current: false, replayed: true });
    } finally {
      await s.close();
    }
  });
  it('drains an admitted operation on shutdown and revokes all future transports', async () => {
    let entered!: () => void, release!: () => void;
    const ready = new Promise<void>((r) => (entered = r)),
      wait = new Promise<void>((r) => (release = r)),
      review = consoleReviewFixture();
    const s = await startSurferOperatorConsole({
      review,
      apply: async () => {
        entered();
        await wait;
        return { current: true, replayed: false };
      },
    });
    const c = client(s.url),
      request = c.post('apply', { requestDigest: review.requestDigest }).catch(() => undefined);
    await ready;
    let stopped = false;
    const close = s.close().then(() => {
      stopped = true;
    });
    await new Promise((r) => setTimeout(r, 10));
    expect(stopped).toBe(false);
    release();
    await close;
    await request;
    await expect(c.post('state')).rejects.toThrow();
    await s.close();
  });
  it('expires a short lived console without invoking apply', async () => {
    let calls = 0;
    const s = await startSurferOperatorConsole({
      review: consoleReviewFixture(),
      lifetimeMs: 100,
      apply: async () => {
        calls++;
        return { current: true, replayed: false };
      },
    });
    try {
      await new Promise((r) => setTimeout(r, 150));
      await expect(client(s.url).post('state')).rejects.toThrow();
      expect(calls).toBe(0);
    } finally {
      await s.close();
    }
  });
  it('requires an explicit serve-review flag before looking up files or configuration', async () => {
    await expect(openSurferAccountConsole(['--request-file', 'missing'], {})).rejects.toThrow(
      'Explicit',
    );
  });
});
