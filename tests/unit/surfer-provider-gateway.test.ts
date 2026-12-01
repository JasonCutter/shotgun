import { SurferProviderInterpreter } from '../../modules/surfer-execution/src/index.js';
import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { DeepSeekConnectivityAdapter } from '../../adapters/ai-provider-deepseek/src/index.js';
import { CredentialBackedAIProviderAdapter } from '../../adapters/ai-provider-router/src/index.js';
import { ShotgunSurferProviderGateway } from '../../adapters/surfer-shotgun-bridge/src/provider.js';
import { InMemorySurferExecutionStore } from '../../adapters/surfer-execution-in-memory/src/index.js';
import type { CredentialVaultPort } from '../../modules/credential-vault/src/index.js';
import {
  decodeSurferProviderProfile,
  priceSurferProviderUsage,
  type SurferProviderBinding,
  type SurferGenerationRequest,
  type SurferAccountExecutionAuthorityPort,
} from '../../packages/contracts/src/surfer-provider.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { providerFixture } from '../helpers/surfer-provider-contracts.js';

function setup(rawText = '{"fields":[]}', callerValidation = false) {
  const f = providerFixture(new InMemorySurferExecutionStore()),
    secret = Buffer.from('ISOLATED_FIXTURE_NOT_A_REAL_KEY');
  f.profile.accountFingerprint = createHash('sha256').update(secret).digest('hex');
  const count = { vault: 0, http: 0, authorize: 0, settle: 0 };
  const hooks = { onHttp: (_signal: AbortSignal | undefined): void => {} };
  let receivedSignal: AbortSignal | undefined;
  const vault = {
    withCredential: async (
      _scope: unknown,
      callback: (s: Uint8Array, m: unknown) => Promise<unknown>,
    ) => {
      count.vault++;
      return callback(secret, {
        projectId: f.basis.authority.projectId,
        providerId: 'deepseek',
        credentialId: f.profile.identity.credentialId,
        credentialRevision: 1,
        lifecycleState: 'active',
      });
    },
  } as unknown as CredentialVaultPort;
  const connectivity = new DeepSeekConnectivityAdapter({
    structuredContentValidation: callerValidation ? 'CALLER' : 'ADAPTER',
    fetch: async (_url, init) => {
      count.http++;
      receivedSignal = init?.signal ?? undefined;
      hooks.onHttp(receivedSignal);
      const body = JSON.parse(String(init?.body));
      expect(body.max_tokens).toBe(f.profile.maximum.outputTokens);
      return new Response(
        JSON.stringify({
          id: 'fake-response',
          model: f.profile.identity.modelId,
          choices: [{ message: { content: rawText } }],
          usage: { prompt_tokens: 4, completion_tokens: 3, total_tokens: 7 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    },
  });
  const adapter = new CredentialBackedAIProviderAdapter(
    connectivity,
    vault,
    {
      projectId: f.basis.authority.projectId,
      providerId: 'deepseek',
      credentialId: f.profile.identity.credentialId,
      credentialRevision: 1,
    },
    f.profile.identity.modelId,
    undefined,
  );
  const resolution = { adapter, executionIdentity: structuredClone(f.profile.identity) };
  const authority: SurferAccountExecutionAuthorityPort = {
    authorize: async (b) => {
      count.authorize++;
      return {
        workloadClass: 'SURFER_COGNITION',
        mode: f.profile.mode,
        receiptId: 'fixture-permit',
        authorityRef: f.profile.authorityRef,
        bindingDigest: surferDigest(b),
      };
    },
    settle: async () => {
      count.settle++;
    },
  };
  const request: SurferGenerationRequest = {
    systemInstruction: 'JSON fixture only',
    prompt: '{}',
    responseSchema: { type: 'object' },
    maxOutputTokens: f.profile.maximum.outputTokens,
  };
  const binding = (): SurferProviderBinding => ({
    workloadClass: 'SURFER_COGNITION',
    mode: f.profile.mode,
    operationId: 'fixture-op',
    reservationId: 'fixture-reservation',
    projectId: f.basis.authority.projectId,
    sourceVersionId: 'fixture-source-version',
    sensitivity: 'private',
    accessScope: ['owner'],
    identityDigest: surferDigest(f.profile.identity),
    profileDigest: surferDigest(f.profile),
    inputDigest: surferDigest(request),
    maximum: structuredClone(f.profile.maximum),
  });
  const bound = { revision: f.profile.inputBoundRevision, upperBound: () => 100 };
  const gateway = () =>
    new ShotgunSurferProviderGateway(
      { resolve: async () => resolution },
      f.profile,
      authority,
      bound,
    );
  return {
    ...f,
    count,
    hooks,
    request,
    binding,
    bound,
    resolution,
    authority,
    gateway,
    receivedSignal: () => receivedSignal,
  };
}
describe('Shotgun Surfer pinned provider gateway', () => {
  it('checkpoints malformed provider content and settles FAILED_KNOWN through the complete durable path', async () => {
    const f = setup('{"interpretation":}}', true);
    const make = () => new SurferProviderInterpreter(f.source, f.ledger, f.gateway(), f.profile);
    const a = await make().interpret('allow', f.task),
      b = await make().interpret('allow', f.task);
    expect(a.status).toBe('INVALID_OUTPUT');
    expect(b.replayed).toBe(true);
    expect(f.count.http).toBe(1);
    const r = await f.ledger.read(a.reservationId!, f.basis.authority.projectId);
    expect(r.state).toBe('FAILED_KNOWN');
    expect(r.usage).toMatchObject({ calls: 1, inputTokens: 4, outputTokens: 3 });
    expect(r.checkpoint).toMatchObject({ response: { rawText: '{"interpretation":}}' } });
    expect(f.count.settle).toBe(1);
  });

  it('preserves malformed text and known usage for owner validation without another send', async () => {
    const f = setup('{"interpretation":}}', true),
      p = await f.gateway().prepare(f.binding(), f.request);
    const r = await p.generate(new AbortController().signal);
    expect(r.response.rawText).toBe('{"interpretation":}}');
    expect(r.response.inputTokens).toBe(4);
    expect(r.response.outputTokens).toBe(3);
    await expect(p.generate(new AbortController().signal)).rejects.toThrow('not sent');
    expect(f.count.http).toBe(1);
  });
  it('keeps the established adapter-side JSON rejection as the default', async () => {
    const f = setup('{"interpretation":}}'),
      p = await f.gateway().prepare(f.binding(), f.request);
    await expect(p.generate(new AbortController().signal)).rejects.toThrow();
    expect(f.count.http).toBe(1);
  });

  it('propagates cancellation through the captured credential into an active HTTP request', async () => {
    const f = setup(),
      c = new AbortController();
    let observedAbort = false;
    f.hooks.onHttp = (signal) => {
      c.abort();
      observedAbort = signal?.aborted === true;
      if (observedAbort) throw new DOMException('fixture aborted', 'AbortError');
    };
    const p = await f.gateway().prepare(f.binding(), f.request);
    await expect(p.generate(c.signal)).rejects.toThrow();
    expect(observedAbort).toBe(true);
    expect(f.count.http).toBe(1);
    await expect(p.generate(c.signal)).rejects.toThrow('not sent');
  });
  it('reuses the vault capture once, forwards output limit/cancellation and forbids a second send', async () => {
    const f = setup(),
      prepared = await f.gateway().prepare(f.binding(), f.request),
      c = new AbortController();
    const out = await prepared.generate(c.signal);
    expect(out.response.inputTokens).toBe(4);
    expect(f.count.vault).toBe(1);
    expect(f.count.http).toBe(1);
    expect(f.count.authorize).toBe(1);
    expect(f.receivedSignal()).toBeDefined();
    await expect(prepared.generate(c.signal)).rejects.toThrow('not sent');
    expect(f.count.http).toBe(1);
  });
  it('rejects resolver identity drift before vault capture or account authorization', async () => {
    const f = setup();
    f.resolution.executionIdentity = { ...f.resolution.executionIdentity, credentialRevision: 2 };
    await expect(f.gateway().prepare(f.binding(), f.request)).rejects.toThrow('identity');
    expect(f.count.vault).toBe(0);
    expect(f.count.authorize).toBe(0);
  });
  it('rejects a different credential account without authorizing or sending', async () => {
    const f = setup();
    f.profile.accountFingerprint = 'b'.repeat(64);
    await expect(f.gateway().prepare(f.binding(), f.request)).rejects.toThrow('account');
    expect(f.count.authorize).toBe(0);
    expect(f.count.http).toBe(0);
  });
  it('cannot use a relation/foreign/live receipt for the fixture binding', async () => {
    const f = setup(),
      base = f.authority.authorize;
    f.authority.authorize = async (b) => ({ ...(await base(b)), mode: 'LIVE' });
    const p = await f.gateway().prepare(f.binding(), f.request);
    await expect(p.generate(new AbortController().signal)).rejects.toThrow('receipt');
    expect(f.count.http).toBe(0);
  });
  it('keeps an uncertain account authorization one-use and never retries it', async () => {
    const f = setup();
    f.authority.authorize = async () => {
      f.count.authorize++;
      throw new Error('lost grant acknowledgement');
    };
    const p = await f.gateway().prepare(f.binding(), f.request);
    await expect(p.generate(new AbortController().signal)).rejects.toThrow('lost grant');
    await expect(p.generate(new AbortController().signal)).rejects.toThrow('not sent');
    expect(f.count.authorize).toBe(1);
    expect(f.count.http).toBe(0);
  });
  it('requires a matching input bound and rejects cancellation before authorization', async () => {
    const f = setup();
    f.bound.upperBound = () => f.profile.maximum.inputTokens + 1;
    await expect(f.gateway().prepare(f.binding(), f.request)).rejects.toThrow('bound');
    expect(f.count.vault).toBe(0);
    f.bound.upperBound = () => 100;
    const p = await f.gateway().prepare(f.binding(), f.request),
      c = new AbortController();
    c.abort();
    await expect(p.generate(c.signal)).rejects.toThrow('not sent');
    await expect(p.generate(new AbortController().signal)).rejects.toThrow('not sent');
    p.discard();
    expect(f.count.authorize).toBe(0);
  });
  it('strictly pins profile/pricing and preserves integer price rounding', () => {
    const f = setup();
    expect(() => decodeSurferProviderProfile({ ...f.profile, authorized: true })).toThrow();
    expect(() =>
      decodeSurferProviderProfile({ ...f.profile, mode: 'LIVE', inputMicrosPerMillion: 0 }),
    ).toThrow();
    const p = decodeSurferProviderProfile({
      ...f.profile,
      inputMicrosPerMillion: 1,
      outputMicrosPerMillion: 1,
    });
    expect(priceSurferProviderUsage(1, 1, 1, p).moneyMicros).toBe(1);
    expect(() => Reflect.set(p.identity, 'modelId', 'changed')).not.toThrow();
    expect(p.identity.modelId).toBe(f.profile.identity.modelId);
  });
});
