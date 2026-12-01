import { describe, it, expect, vi } from 'vitest';
import {
  decodeSurferReadiness,
  decodeSurferReadinessQuery,
} from '../../packages/contracts/src/surfer-readiness.js';
import { createSurferReadinessClient } from '../../packages/shotgun-api-client/src/surfer-readiness-client.js';
const reply = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } });
function fixture(
  value: unknown = { schemaVersion: '1.0.0', state: 'PROFILE_CONNECTED' },
  status = 200,
) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetcher = vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    return url.endsWith('/csrf') ? reply({ csrfToken: 'fixture-token' }) : reply(value, status);
  });
  return { calls, fetcher: fetcher as unknown as typeof fetch };
}
describe('Surfer readonly readiness contracts and browser transport', () => {
  it('accepts only a bounded state envelope and an empty server query', () => {
    expect(
      decodeSurferReadiness({ schemaVersion: '1.0.0', state: 'ACCOUNT_REVIEW_REQUIRED' }).state,
    ).toBe('ACCOUNT_REVIEW_REQUIRED');
    decodeSurferReadinessQuery({});
    for (const r of [null, [], { actor: 'forged' }, { projectId: 'foreign' }])
      expect(() => decodeSurferReadinessQuery(r)).toThrow();
  });
  it('rejects forged status/extra runtime authority fields on the server', () => {
    for (const r of [
      { schemaVersion: '1.0.0', state: 'READY' },
      { schemaVersion: '1.0.0', state: 'PROFILE_CONNECTED', profile: {} },
      { schemaVersion: '2.0.0', state: 'PROFILE_CONNECTED' },
    ])
      expect(() => decodeSurferReadiness(r)).toThrow();
  });
  it('requests CSRF and sends one empty metadata POST with credentials and abort signal', async () => {
    const f = fixture(),
      signal = new AbortController().signal;
    expect((await createSurferReadinessClient(f.fetcher).inspect(signal)).state).toBe(
      'PROFILE_CONNECTED',
    );
    expect(f.calls.map((x) => x.url)).toEqual([
      '/api/v1/security/csrf',
      '/api/v1/surfer/execution/readiness',
    ]);
    expect(f.calls[1]!.init).toMatchObject({
      method: 'POST',
      credentials: 'same-origin',
      body: '{}',
      signal,
      headers: { 'x-csrf-token': 'fixture-token' },
    });
  });
  it('rejects a secret-bearing/unknown/oversized response before returning it to UI', async () => {
    for (const value of [
      { schemaVersion: '1.0.0', state: 'PROFILE_CONNECTED', receipt: 'private' },
      { schemaVersion: '1.0.0', state: 'UNKNOWN' },
      { schemaVersion: '1.0.0', state: 'x'.repeat(5000) },
    ]) {
      const f = fixture(value);
      await expect(createSurferReadinessClient(f.fetcher).inspect()).rejects.toThrow();
    }
  });
  it('does not retry HTTP or transport failures as model/admin commands', async () => {
    const f = fixture({ message: 'SQL credential URL' }, 500);
    await expect(createSurferReadinessClient(f.fetcher).inspect()).rejects.toThrow(
      'could not be checked',
    );
    expect(f.calls.filter((x) => x.url.includes('/execution/'))).toHaveLength(1);
    const fetcher = vi.fn(async (url: unknown) => {
      if (String(url).endsWith('/csrf')) return reply({ csrfToken: 'fixture-token' });
      throw Error('fixture transport failure');
    });
    await expect(createSurferReadinessClient(fetcher as typeof fetch).inspect()).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('does no network work for an already aborted inspection', async () => {
    const f = fixture(),
      controller = new AbortController();
    controller.abort();
    await expect(
      createSurferReadinessClient(f.fetcher).inspect(controller.signal),
    ).rejects.toThrow();
    expect(f.calls).toEqual([]);
  });
});
