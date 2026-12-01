import { describe, it, expect, vi } from 'vitest';
import {
  createSurferIntakeClient,
  type SurferIntakeStatusPage,
} from '../../packages/shotgun-api-client/src/surfer-intake-client.js';
const jobId = 'intake:' + 'a'.repeat(64),
  uuid = '11111111-1111-4111-8111-111111111111';
const target = { jobId, expectedRevision: '9007199254740993' };
const page: SurferIntakeStatusPage = {
  executionConfigured: true,
  items: [
    {
      jobId,
      sourceId: uuid,
      sourceVersionId: uuid,
      revisionId: uuid,
      revision: target.expectedRevision,
      state: 'RUNNING',
      code: null,
      updatedAt: '2026-11-03T00:00:00.000Z',
      recovery: 'AVAILABLE',
    },
  ],
  nextCursor: null,
};
const response = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } });
const fixture = (value: unknown = page) =>
  vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(response({ csrfToken: 'token' }))
    .mockResolvedValueOnce(response(value));
describe('Surfer intake browser transport', () => {
  it('uses same-origin CSRF and sends only a bounded page cursor', async () => {
    const fetcher = fixture();
    expect(await createSurferIntakeClient(fetcher).status()).toEqual(page);
    expect(fetcher.mock.calls[1]).toEqual([
      '/api/v1/surfer/intake/status',
      expect.objectContaining({
        method: 'POST',
        credentials: 'same-origin',
        body: '{"cursor":null}',
        headers: expect.objectContaining({ 'x-csrf-token': 'token' }),
      }),
    ]);
  });
  it('resumes using the exact bigint revision without adding browser execution authority', async () => {
    const fetcher = fixture({ status: 'COMPLETED', jobId });
    expect(await createSurferIntakeClient(fetcher).resume(target)).toEqual({
      status: 'COMPLETED',
      jobId,
    });
    expect(fetcher.mock.calls[1]![0]).toBe('/api/v1/surfer/intake/resume');
    expect(fetcher.mock.calls[1]![1]!.body).toBe(JSON.stringify(target));
  });
  it('does not repeat an uncertain recovery POST after transport failure', async () => {
    const fetcher = fixture();
    fetcher
      .mockReset()
      .mockResolvedValueOnce(response({ csrfToken: 'token' }))
      .mockRejectedValueOnce(Error('network response lost'));
    await expect(createSurferIntakeClient(fetcher).resume(target)).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('does not refresh and resend a recovery POST after CSRF denial', async () => {
    const fetcher = fixture();
    fetcher
      .mockReset()
      .mockResolvedValueOnce(response({ csrfToken: 'token' }))
      .mockResolvedValueOnce(response({ error: { code: 'REQUEST_ORIGIN_DENIED' } }, 403));
    await expect(createSurferIntakeClient(fetcher).resume(target)).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('rejects private fields, excess pages, duplicate jobs and inconsistent recovery statuses', async () => {
    for (const value of [
      { ...page, receipt: {} },
      { ...page, items: Array(21).fill(page.items[0]) },
      { ...page, items: [page.items[0], page.items[0]] },
      { ...page, items: [{ ...page.items[0], state: 'COMPLETED' }] },
      { ...page, executionConfigured: false },
      { ...page, items: [{ ...page.items[0], profile: 'secret' }] },
      { ...page, items: [{ ...page.items[0], code: 'OUTCOME_UNKNOWN' }] },
      { ...page, items: [{ ...page.items[0], state: ['COMPLETED'], recovery: 'UNAVAILABLE' }] },
    ]) {
      await expect(createSurferIntakeClient(fixture(value)).status()).rejects.toThrow();
    }
  });
  it('refuses mismatched recovery identities, internal receipts and unsupported response states', async () => {
    for (const value of [
      { status: 'COMPLETED', jobId: 'other' },
      { status: 'COMPLETED', jobId, receipt: {} },
      { status: 'EMPTY' },
      { status: 'NOT_CONFIGURED', profile: {} },
      { status: 'BLOCKED', jobId, code: 'RETRY' },
    ])
      await expect(createSurferIntakeClient(fixture(value)).resume(target)).rejects.toThrow();
  });
  it('preserves a valid microsecond keyset and validates the last page identity', async () => {
    const items = Array.from({ length: 20 }, (_, i) => ({
      ...page.items[0]!,
      jobId: 'intake:' + i.toString(16).padStart(64, '0'),
    }));
    const cursor = { jobId: items[19]!.jobId, createdAt: '2026-11-03T00:00:00.123456Z' };
    const fetcher = fixture({ ...page, items, nextCursor: cursor });
    expect((await createSurferIntakeClient(fetcher).status(cursor)).nextCursor).toEqual(cursor);
    expect(fetcher.mock.calls[1]![1]!.body).toBe(JSON.stringify({ cursor }));
    await expect(
      createSurferIntakeClient(fixture({ ...page, nextCursor: cursor })).status(),
    ).rejects.toThrow();
  });
  it('rejects profile injection and invalid cursors before acquiring CSRF or posting', async () => {
    const fetcher = vi.fn<typeof fetch>(),
      client = createSurferIntakeClient(fetcher);
    await expect(client.resume({ ...target, profile: {} } as typeof target)).rejects.toThrow();
    await expect(
      client.status({ jobId, createdAt: '0000-01-01T00:00:00.123456Z' }),
    ).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('keeps session errors as failures rather than returning stale metadata', async () => {
    const fetcher = fixture();
    fetcher
      .mockReset()
      .mockResolvedValueOnce(response({ csrfToken: 'token' }))
      .mockResolvedValueOnce(response({}, 401));
    await expect(createSurferIntakeClient(fetcher).status()).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('does not send a queued recovery whose signal was already aborted', async () => {
    const fetcher = vi.fn<typeof fetch>(),
      abort = new AbortController();
    abort.abort();
    await expect(createSurferIntakeClient(fetcher).resume(target, abort.signal)).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
  });
});
