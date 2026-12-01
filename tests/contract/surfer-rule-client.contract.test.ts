import { describe, it, expect, vi } from 'vitest';
import {
  createSurferRuleClient,
  type SurferGuidedRuleQuestion,
} from '../../packages/shotgun-api-client/src/surfer-rule-client.js';
const catalog = {
  schemaVersion: '1.0.0',
  status: 'READY',
  snapshot: { snapshotId: 's', digest: 'd' },
  items: [
    {
      memory: { artifactId: 'r', revision: 1, digest: 'd' },
      description: 'bounded rule',
      domain: 'device',
      state: 'ACTIVE',
      applySupported: true,
      fields: [
        { name: 'ready', type: 'BOOLEAN', unit: null, values: [false, true] },
        { name: 'n', type: 'NUMBER', unit: 'bar', values: [0, 1] },
        { name: 'grade', type: 'TEXT', unit: null, values: ['A', 'B'] },
      ],
    },
  ],
};
const q: SurferGuidedRuleQuestion = {
  schemaVersion: '1.0.0',
  snapshot: catalog.snapshot,
  memory: catalog.items[0]!.memory,
  kind: 'APPLY',
  values: [{ name: 'ready', valueIndex: 0 }],
};
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const answer = {
  schemaVersion: '1.0.0',
  status: 'UNKNOWN',
  answers: [
    {
      description: 'rule',
      state: 'QUARANTINED',
      outcome: 'UNKNOWN',
      reasons: ['RULE_QUARANTINED'],
      citations: [],
    },
  ],
  semanticAssessment: 'NOT_EVALUATED',
  execution: 'ADVISORY_NOT_ACTION',
  premisesOrigin: 'CALLER_SUPPLIED_SCENARIO',
  modelCalls: 0,
};
describe('Rule UI browser transport', () => {
  it('preserves false,zero,text and exact units in the catalog and uses shared CSRF read POST', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(response({ csrfToken: 'csrf' }))
      .mockResolvedValueOnce(response(catalog));
    expect(await createSurferRuleClient(fetcher).catalog()).toEqual(catalog);
    expect(fetcher.mock.calls[1]).toEqual([
      '/api/v1/surfer/memory/rule-catalog',
      expect.objectContaining({
        method: 'POST',
        credentials: 'same-origin',
        body: '{}',
        headers: expect.objectContaining({ 'x-csrf-token': 'csrf' }),
      }),
    ]);
  });
  it('sends index zero without synthesizing features or model/candidate fields', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(response({ csrfToken: 'csrf' }))
      .mockResolvedValueOnce(response(answer));
    expect(await createSurferRuleClient(fetcher).ask(q)).toEqual(answer);
    expect(JSON.parse(String(fetcher.mock.calls[1]![1]!.body))).toEqual(q);
  });
  it('rejects invalid field types,extra proof data and an applying quarantined catalog', async () => {
    for (const value of [
      { ...catalog, proof: {} },
      { ...catalog, items: catalog.items.map((i) => ({ ...i, state: 'QUARANTINED' })) },
      {
        ...catalog,
        items: catalog.items.map((i) => ({
          ...i,
          fields: [{ name: 'ready', type: 'BOOLEAN', unit: null, values: ['false'] }],
        })),
      },
    ]) {
      const fetcher = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(response({ csrfToken: 'c' }))
        .mockResolvedValueOnce(response(value));
      await expect(createSurferRuleClient(fetcher).catalog()).rejects.toThrow(
        'Invalid rule response',
      );
    }
  });
  it('refuses executable/verified claims and definite outcomes from a non-active rule', async () => {
    for (const value of [
      { ...answer, execution: 'EXECUTE' },
      { ...answer, semanticAssessment: 'VERIFIED' },
      { ...answer, answers: [{ ...answer.answers[0], outcome: 'TRUE' }] },
    ]) {
      const fetcher = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(response({ csrfToken: 'c' }))
        .mockResolvedValueOnce(response(value));
      await expect(createSurferRuleClient(fetcher).ask(q)).rejects.toThrow('Invalid rule response');
    }
  });
  it('propagates lost access without returning cached rule data', async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(response({ csrfToken: 'c' }))
      .mockResolvedValueOnce(response({ error: 'no' }, 401));
    await expect(createSurferRuleClient(fetcher).catalog()).rejects.toBeTruthy();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
