import { describe, expect, it } from 'vitest';
import {
  decodeSurferIntakePage,
  decodeSurferIntakeResume,
} from '../../packages/contracts/src/surfer-intake.js';
const jobId = 'intake:' + 'a'.repeat(64);
describe('Surfer intake public operation inputs', () => {
  it('accepts only bounded metadata pagination and preserves PostgreSQL microsecond cursors', () => {
    expect(decodeSurferIntakePage({})).toEqual({ cursor: null });
    const cursor = { jobId, createdAt: '2026-11-03T00:00:00.123456Z' };
    const page = decodeSurferIntakePage({ cursor });
    cursor.jobId = 'changed';
    expect(page.cursor).toEqual({ jobId, createdAt: '2026-11-03T00:00:00.123456Z' });
  });
  it('rejects forged pagination authority and unsupported limits', () => {
    for (const input of [
      { limit: 100 },
      { projectId: 'foreign' },
      { sessionToken: 'secret' },
      { profile: {} },
      null,
      [],
      { cursor: false },
    ])
      expect(() => decodeSurferIntakePage(input)).toThrow();
  });
  it('rejects malformed, normalized or imprecise cursors rather than skipping rows', () => {
    for (const createdAt of [
      '2026-11-03T00:00:00.123Z',
      '2026-02-30T00:00:00.123456Z',
      '0000-01-01T00:00:00.123456Z',
      '2026-11-03',
      'bad',
    ])
      expect(() => decodeSurferIntakePage({ cursor: { jobId, createdAt } })).toThrow();
    expect(() =>
      decodeSurferIntakePage({
        cursor: { jobId: 'forged', createdAt: '2026-11-03T00:00:00.123456Z' },
      }),
    ).toThrow();
  });
  it('keeps exact bigint revisions for CAS and isolates the caller object', () => {
    const input = { jobId, expectedRevision: '9223372036854775807' };
    const parsed = decodeSurferIntakeResume(input);
    input.expectedRevision = '1';
    expect(parsed.expectedRevision).toBe('9223372036854775807');
  });
  it('rejects arbitrary profiles, actors and lease resets in recovery requests', () => {
    for (const extra of [
      { profile: {} },
      { actor: {} },
      { runId: 'changed' },
      { leaseMs: 0 },
      { retry: true },
      { prepared: {} },
    ])
      expect(() => decodeSurferIntakeResume({ jobId, expectedRevision: '1', ...extra })).toThrow();
  });
  it('rejects unsafe, noncanonical and missing revisions', () => {
    for (const expectedRevision of [1, '0', '01', '-1', '1.0', '9223372036854775808', null])
      expect(() => decodeSurferIntakeResume({ jobId, expectedRevision })).toThrow();
    expect(() => decodeSurferIntakeResume({ jobId })).toThrow();
  });
});
