import { createHash } from 'node:crypto';
import { describe, it, expect } from 'vitest';
import {
  ShotgunSurferModelInspection,
  type SurferMetadataApprovalPort,
} from '../../adapters/surfer-shotgun-bridge/src/model-inspection.js';
import { InMemorySurferSemanticRunStore } from '../../adapters/surfer-semantic-run-in-memory/src/index.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import type {
  CredentialVaultPort,
  CredentialMetadata,
} from '../../modules/credential-vault/src/index.js';
import type { SurferSemanticRunStorePort } from '../../packages/contracts/src/surfer-semantic-run.js';

function fixture(journal: SurferSemanticRunStorePort = new InMemorySurferSemanticRunStore()) {
  const secret = Buffer.from('fake-isolated-contract-secret'),
    scope = {
      projectId: 'fixture-project',
      providerId: 'deepseek',
      credentialId: 'fixture-key',
      credentialRevision: 1,
    };
  const metadata: CredentialMetadata = {
    ...scope,
    encryptionVersion: 'aes-256-gcm:v1',
    keyVersion: 'v1',
    lifecycleState: 'active',
    createdAt: '2026-10-27T00:00:00Z',
    updatedAt: '2026-10-27T00:00:00Z',
  };
  const control = {
    calls: 0,
    reads: 0,
    approved: true,
    unknown: false,
    badBody: false,
    now: 1000000,
    onFetch: async () => {},
    metadata,
  };
  const vault = {
    withCredential: async (s, callback) => {
      control.reads++;
      expect(s).toEqual(scope);
      return callback(secret, control.metadata);
    },
  } as Pick<CredentialVaultPort, 'withCredential'> as CredentialVaultPort;
  const reviewDigest = surferDigest('review'),
    approval: SurferMetadataApprovalPort = {
      verify: async ({ reviewDigest, credentialScopeDigest }) => {
        if (!control.approved) throw new Error('approval unavailable');
        return {
          approvalRef: 'fixture-review',
          reviewDigest,
          credentialScopeDigest,
          mode: 'ISOLATED_CONTRACT',
          expiresAtMs: 2000000,
        };
      },
    };
  const options = {
    mode: 'ISOLATED_CONTRACT' as const,
    reviewDigest,
    scope,
    accountFingerprint: createHash('sha256').update(secret).digest('hex'),
    fetch: async (url: string, init: RequestInit) => {
      control.calls++;
      expect(url).toBe('https://api.deepseek.com/models');
      expect(init.method).toBe('GET');
      expect(init.redirect).toBe('error');
      expect(init.headers).toHaveProperty('Authorization', 'Bearer fake-isolated-contract-secret');
      await control.onFetch();
      if (control.unknown) throw new Error('unknown GET');
      return new Response(
        JSON.stringify(
          control.badBody
            ? {}
            : {
                object: 'list',
                data: [
                  {
                    id: 'deepseek-flash',
                    name: 'DeepSeek-V4.1-Flash',
                    context_window: 1048576,
                    max_output_tokens: 393216,
                    input_modalities: ['text'],
                    output_modalities: ['text'],
                  },
                ],
              },
        ),
      );
    },
  };
  return {
    control,
    scope,
    reviewDigest,
    options,
    approval,
    vault,
    journal,
    reader: () =>
      new ShotgunSurferModelInspection(journal, vault, approval, options, () => control.now),
  };
}
describe('Surfer single-use model metadata inspection', () => {
  it('persists public metadata and replays without another Vault read or HTTP GET', async () => {
    const f = fixture(),
      a = await f.reader().inspect(),
      b = await f.reader().inspect();
    expect(a.cached).toBe(false);
    expect(b.cached).toBe(true);
    expect(b.metadata).toEqual(a.metadata);
    expect(f.control.calls).toBe(1);
    expect(f.control.reads).toBe(1);
    expect(
      JSON.stringify(await f.journal.transaction('metadata:' + f.reviewDigest, (s) => s)),
    ).not.toContain('fake-isolated-contract-secret');
  });
  it('requires fresh approval before reading even a cached receipt', async () => {
    const f = fixture();
    f.control.approved = false;
    await expect(f.reader().inspect()).rejects.toThrow();
    expect(f.control.reads).toBe(0);
    f.control.approved = true;
    f.control.now = 2000000;
    await expect(f.reader().inspect()).rejects.toThrow('expired');
    expect(f.control.calls).toBe(0);
    f.control.now = 1000000;
    const verify = f.approval.verify;
    f.approval.verify = async (input) => ({
      ...(await verify(input)),
      approvalRef: true as unknown as string,
    });
    await expect(f.reader().inspect()).rejects.toThrow('approval');
    expect(f.control.reads).toBe(0);
  });
  it('rejects credential revision or account fingerprint drift before HTTP', async () => {
    for (const mismatch of ['revision', 'account']) {
      const f = fixture();
      if (mismatch === 'revision')
        f.control.metadata = { ...f.control.metadata, credentialRevision: 2 };
      else f.options.accountFingerprint = '0'.repeat(64);
      await expect(f.reader().inspect()).rejects.toThrow('failed');
      await expect(f.reader().inspect()).rejects.toThrow('no retry');
      expect(f.control.calls).toBe(0);
    }
  });
  it('never retries a GET with unknown outcome or invalid metadata', async () => {
    for (const fault of ['unknown', 'badBody'] as const) {
      const f = fixture();
      f.control[fault] = true;
      await expect(f.reader().inspect()).rejects.toThrow('failed');
      await expect(f.reader().inspect()).rejects.toThrow('no retry');
      expect(f.control.calls).toBe(1);
    }
  });
  it('fences concurrent readers to one GET', async () => {
    const f = fixture();
    let release!: () => void;
    f.control.onFetch = () =>
      new Promise<void>((r) => {
        release = r;
      });
    const a = f.reader().inspect();
    for (let i = 0; i < 20 && !release; i++) await new Promise((r) => setTimeout(r, 1));
    await expect(f.reader().inspect()).rejects.toThrow('no retry');
    release();
    await a;
    expect(f.control.calls).toBe(1);
  });
  it('forbids injected fixture HTTP in LIVE mode and requires it for contract mode', () => {
    const f = fixture();
    expect(
      () =>
        new ShotgunSurferModelInspection(f.journal, f.vault, f.approval, {
          ...f.options,
          mode: 'LIVE',
        }),
    ).toThrow('transport');
    expect(
      () =>
        new ShotgunSurferModelInspection(f.journal, f.vault, f.approval, {
          ...f.options,
          fetch: undefined,
        }),
    ).toThrow('transport');
  });
  it('pins the credential scope against caller mutation and refuses another scope in the same review', async () => {
    const f = fixture(),
      reader = f.reader();
    f.options.scope = { ...f.scope, credentialRevision: 2 };
    await reader.inspect();
    await expect(f.reader().inspect()).rejects.toThrow('scope changed');
    expect(f.control.calls).toBe(1);
  });
  it('recovers a lost COMMIT acknowledgement from the receipt without another GET', async () => {
    const base = new InMemorySurferSemanticRunStore();
    let lost = false;
    const journal: SurferSemanticRunStorePort = {
      transaction: async (id, apply) => {
        const result = await base.transaction(id, apply);
        if (!lost && (await base.transaction(id, (s) => s.stage)) === 'COMPLETED') {
          lost = true;
          throw new Error('commit ack lost');
        }
        return result;
      },
    };
    const f = fixture(journal);
    await expect(f.reader().inspect()).rejects.toThrow('failed');
    expect((await f.reader().inspect()).cached).toBe(true);
    expect(f.control.calls).toBe(1);
  });
});
