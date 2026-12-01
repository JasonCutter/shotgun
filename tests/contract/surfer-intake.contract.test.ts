import { describe, it, expect, vi } from 'vitest';
import { SurferIntakeWorker } from '../../adapters/surfer-document-memory/src/intake.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import type {
  SurferIntakeClaim,
  SurferIntakeInboxPort,
} from '../../packages/contracts/src/surfer-intake.js';
import type { SurferDocumentMemoryWorker } from '../../adapters/surfer-document-memory/src/document-work.js';
import type { SurferDocumentWorkReceipt } from '../../packages/contracts/src/surfer-document-work.js';
const ref = { artifactId: 'prepared', revision: 1, digest: surferDigest('prepared') };
const actor = { projectId: 'p', sessionToken: 'private-token' };
function fixture() {
  const job: SurferIntakeClaim = {
    jobId: 'job',
    requestId: 'request',
    projectId: 'p',
    sourceId: 'source',
    sourceVersionId: 'version',
    revisionId: 'revision',
    evidenceCount: 1,
    token: 'lease',
    prepared: null,
  };
  const receipt: SurferDocumentWorkReceipt = {
    contract: 'surfer.document-done.v1',
    prepared: ref,
    profileDigest: surferDigest('profile'),
    artifact: { ...ref, artifactId: 'memory' },
    snapshotId: 's',
    snapshotDigest: surferDigest('s'),
    memoryCount: 1,
    frameDigest: surferDigest('frame'),
  };
  const inbox = {
    enqueue: vi.fn<SurferIntakeInboxPort['enqueue']>(),
    claim: vi
      .fn<SurferIntakeInboxPort['claim']>()
      .mockImplementation(async () => structuredClone(job)),
    prepared: vi.fn<SurferIntakeInboxPort['prepared']>().mockResolvedValue(),
    complete: vi.fn<SurferIntakeInboxPort['complete']>().mockResolvedValue(),
    block: vi.fn<SurferIntakeInboxPort['block']>().mockResolvedValue(),
  };
  const documents = {
    prepareIndexed: vi
      .fn<SurferDocumentMemoryWorker['prepareIndexed']>()
      .mockResolvedValue({ prepared: ref, replayed: false }),
    run: vi
      .fn<SurferDocumentMemoryWorker['run']>()
      .mockResolvedValue({ status: 'COMPLETED', receipt, replayed: false }),
  };
  const authorize = vi.fn(async () => ({ projectId: 'p', principalId: 'principal' })),
    context = { runId: 'server-run', profileDigest: surferDigest('profile'), leaseMs: 30000 },
    worker = new SurferIntakeWorker(inbox, documents, authorize, context);
  return { job, receipt, inbox, documents, authorize, context, worker };
}
describe('Surfer intake ownership and failure boundaries', () => {
  it('does not claim or dispatch when current actor authorization fails', async () => {
    const f = fixture();
    f.authorize.mockRejectedValue(new Error('revoked'));
    await expect(f.worker.cycle(actor)).rejects.toThrow('revoked');
    expect(f.inbox.claim).not.toHaveBeenCalled();
    expect(f.documents.run).not.toHaveBeenCalled();
  });
  it('does not dispatch or terminally block a job when preparation acknowledgement is uncertain', async () => {
    const f = fixture();
    f.inbox.prepared.mockRejectedValue(new Error('unknown commit acknowledgement'));
    await expect(f.worker.cycle(actor)).rejects.toThrow('unknown commit');
    expect(f.documents.run).not.toHaveBeenCalled();
    expect(f.inbox.block).not.toHaveBeenCalled();
  });
  it('leaves completed memory alone when final acknowledgement is uncertain', async () => {
    const f = fixture();
    f.inbox.complete.mockRejectedValue(new Error('lost final acknowledgement'));
    await expect(f.worker.cycle(actor)).rejects.toThrow('lost final');
    expect(f.documents.run).toHaveBeenCalledTimes(1);
    expect(f.inbox.block).not.toHaveBeenCalled();
  });
  it('preserves server context against caller mutation and strips actor/profile from indexed preparation', async () => {
    const f = fixture(),
      original = f.context.profileDigest;
    f.context.profileDigest = surferDigest('changed');
    const result = await f.worker.cycle(actor);
    expect(result.status).toBe('COMPLETED');
    expect(f.inbox.claim).toHaveBeenCalledWith({
      projectId: 'p',
      principalId: 'principal',
      runId: 'server-run',
      profileDigest: original,
      leaseMs: 30000,
    });
    expect(f.documents.prepareIndexed).toHaveBeenCalledWith(actor, {
      schemaVersion: '1.0.0',
      requestId: 'request',
      sourceId: 'source',
      sourceVersionId: 'version',
      revisionId: 'revision',
    });
    expect(JSON.stringify(result)).not.toMatch(/private-token|lease/);
  });
  it('never converts an UNKNOWN execution to a retry or completion', async () => {
    const f = fixture();
    f.job.prepared = ref;
    f.documents.run.mockResolvedValue({
      status: 'INCOMPLETE',
      receipt: null,
      replayed: true,
      executionStatus: 'OUTCOME_UNKNOWN',
    });
    expect(await f.worker.cycle(actor)).toEqual({
      status: 'BLOCKED',
      jobId: 'job',
      code: 'OUTCOME_UNKNOWN',
    });
    expect(f.documents.prepareIndexed).not.toHaveBeenCalled();
    expect(f.inbox.complete).not.toHaveBeenCalled();
    expect(f.inbox.block).toHaveBeenCalledWith(
      expect.objectContaining({ prepared: ref }),
      'OUTCOME_UNKNOWN',
    );
  });
});
