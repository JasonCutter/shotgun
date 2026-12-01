import { describe, it, expect, vi } from 'vitest';
import { createSurferMemoryClient } from '../../packages/shotgun-api-client/src/surfer-memory-client.js';
const catalog = {
  schemaVersion: '1.0.0',
  status: 'READY',
  snapshot: { snapshotId: 's', digest: 'd' },
  items: [],
};
const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
describe('Surfer browser memory transport', () => {
  it('uses same-origin CSRF read POST and an empty authority-free catalog body', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(response({ csrfToken: 'token' }))
      .mockResolvedValueOnce(response(catalog));
    expect(await createSurferMemoryClient(fetcher).catalog()).toEqual(catalog);
    expect(fetcher.mock.calls[1]).toEqual([
      '/api/v1/surfer/memory/catalog',
      expect.objectContaining({
        method: 'POST',
        credentials: 'same-origin',
        body: '{}',
        headers: expect.objectContaining({ 'x-csrf-token': 'token' }),
      }),
    ]);
  });
  it('rejects malformed and unbounded catalog data', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(response({ csrfToken: 'token' }))
      .mockResolvedValueOnce(response({ ...catalog, status: 'UNAVAILABLE' }))
      .mockResolvedValueOnce(response({ ...catalog, items: Array(17).fill({}) }));
    const client = createSurferMemoryClient(fetcher);
    await expect(client.catalog()).rejects.toThrow('Invalid memory response');
    await expect(client.catalog()).rejects.toThrow('Invalid memory response');
  });
  it('refuses a reply that claims verified knowledge or executable authority', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(response({ csrfToken: 'token' }))
      .mockResolvedValueOnce(
        response({
          schemaVersion: '1.0.0',
          status: 'ANSWER',
          answers: [],
          semanticAssessment: 'VERIFIED',
          execution: 'EXECUTE',
          premisesOrigin: 'CALLER_SUPPLIED_SCENARIO',
          modelCalls: 0,
        }),
      );
    await expect(
      createSurferMemoryClient(fetcher).ask({
        schemaVersion: '1.0.0',
        snapshot: { snapshotId: 's', digest: 'd' },
        memory: { artifactId: 'a', revision: 1, digest: 'd' },
        kind: 'RECALL',
        observations: [],
        atDate: null,
      }),
    ).rejects.toThrow('Invalid memory response');
  });
  it('propagates session failures instead of retrying or returning stale citations', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(response({ csrfToken: 'token' }))
      .mockResolvedValueOnce(response({ error: 'unknown' }, 401));
    await expect(createSurferMemoryClient(fetcher).catalog()).rejects.toBeTruthy();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
