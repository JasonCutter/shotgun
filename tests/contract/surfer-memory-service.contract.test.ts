import { SurferDirectiveScenarioEvaluator } from '../../adapters/surfer-memory-query/src/index.js';
import { describe, it, expect } from 'vitest';
import { SurferDirectiveMemoryService } from '../../modules/surfer-core/src/directive-memory.js';
import { ShotgunError } from '../../packages/contracts/src/errors.js';
import type { SurferDirectiveMemorySessionPort } from '../../packages/contracts/src/surfer-directive-memory.js';
import { memoryFixture } from '../helpers/surfer-memory-fixture.js';
const makeService = (sessions: SurferDirectiveMemorySessionPort) =>
  new SurferDirectiveMemoryService(sessions, new SurferDirectiveScenarioEvaluator());
describe('Memory service boundary and replacement failures', () => {
  it('rejects invalid dates and duplicate scenario observations before reading memory', async () => {
    let reads = 0;
    const service = makeService({
        withSession: async () => {
          reads++;
          throw new Error('must not read');
        },
      }),
      f = memoryFixture();
    await expect(
      service.ask('actor', { ...f.question, atDate: '2034-02-30' }),
    ).rejects.toBeDefined();
    const value = { predicateId: 'measure1', value: { type: 'NUMBER', decimal: '39', unit: '°C' } };
    await expect(
      service.ask('actor', { ...f.question, observations: [value, value] }),
    ).rejects.toBeDefined();
    expect(reads).toBe(0);
  });
  it('does not silently use scenario premises in a recall request', async () => {
    const service = makeService({
        withSession: async () => {
          throw new Error('must not read');
        },
      }),
      f = memoryFixture();
    await expect(
      service.ask('actor', { ...f.question, kind: 'RECALL', atDate: '2034-01-01' }),
    ).rejects.toBeDefined();
  });
  for (const code of ['POLICY_DENIED', 'STALE_VERSION', 'NOT_FOUND'] as const)
    it('replacement ' + code + ' cannot return cached quotes', async () => {
      const sessions: SurferDirectiveMemorySessionPort = {
          withSession: async () => {
            throw new ShotgunError({
              code,
              safeMessage: 'fixture',
              module: 'fixture',
              operation: 'read',
            });
          },
        },
        service = makeService(sessions),
        f = memoryFixture();
      const r = await service.ask('actor', f.question);
      expect(r.answers).toEqual([]);
      expect(r.status).toBe(
        code === 'POLICY_DENIED'
          ? 'BLOCKED'
          : code === 'STALE_VERSION'
            ? 'SOURCE_UNAVAILABLE'
            : 'UNKNOWN',
      );
    });
  it('does not disguise unexpected storage corruption as a valid negative answer', async () => {
    const service = makeService({
      withSession: async () => {
        throw new Error('corrupt');
      },
    });
    await expect(service.ask('actor', memoryFixture().question)).rejects.toThrow('corrupt');
  });
});
