import { describe, it, expect } from 'vitest';
import { decodeSurferSourceRequest } from '../../packages/contracts/src/surfer-source.js';
describe('Internal claimed Ask source-read actor', () => {
  const ask = () => ({
    projectId: 'project',
    ask: { answerRunId: 'run-1', attemptId: 'attempt-1', leaseOwner: 'worker-1' },
  });
  it('preserves the strict existing session actor without accepting extra authority', () => {
    expect(decodeSurferSourceRequest({ projectId: 'project', sessionToken: 'token' })).toEqual({
      projectId: 'project',
      sessionToken: 'token',
    });
    expect(() =>
      decodeSurferSourceRequest({
        projectId: 'project',
        sessionToken: 'token',
        principalId: 'owner',
      }),
    ).toThrow();
  });
  it('clones the exact internal Ask actor instead of retaining caller objects', () => {
    const r = ask(),
      copy = decodeSurferSourceRequest(r);
    r.ask.leaseOwner = 'changed';
    expect(copy).toEqual({
      projectId: 'project',
      ask: { answerRunId: 'run-1', attemptId: 'attempt-1', leaseOwner: 'worker-1' },
    });
  });
  it('rejects mixed session/Ask requests and caller-supplied principal or write flags', () => {
    const r = ask();
    for (const x of [
      { ...r, sessionToken: 'token' },
      { ...r, principalId: 'owner' },
      { ...r, write: true },
      { ...r, ask: { ...r.ask, isOwner: true } },
    ])
      expect(() => decodeSurferSourceRequest(x)).toThrow();
  });
  it('rejects missing malformed and unbounded claimed-attempt fields', () => {
    for (const ask of [
      null,
      [],
      {},
      'run',
      { answerRunId: 'r', attemptId: 'a', leaseOwner: '' },
      { answerRunId: 'r', attemptId: 'a', leaseOwner: ' w' },
      { answerRunId: 'r'.repeat(257), attemptId: 'a', leaseOwner: 'w' },
    ])
      expect(() => decodeSurferSourceRequest({ projectId: 'p', ask })).toThrow();
  });
  it('rejects arbitrary non-JSON data and an overlong project in the new actor', () => {
    expect(() => decodeSurferSourceRequest({ ...ask(), projectId: 'p'.repeat(257) })).toThrow();
    expect(() => decodeSurferSourceRequest({ ...ask(), extra: () => true })).toThrow();
  });
});
