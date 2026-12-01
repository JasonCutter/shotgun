import { describe, it, expect } from 'vitest';
import {
  readSurferDeepSeekMetadata,
  SurferDeepSeekContextBound,
  SURFER_DEEPSEEK_BASELINE_POLICY as policy,
} from '../../adapters/ai-provider-deepseek/src/surfer-budget.js';
import { priceSurferProviderUsage } from '../../packages/contracts/src/surfer-provider.js';
import { providerFixture } from '../helpers/surfer-provider-contracts.js';
import { InMemorySurferExecutionStore } from '../../adapters/surfer-execution-in-memory/src/index.js';
const body = () => ({
  object: 'list',
  data: [
    {
      id: 'deepseek-flash',
      name: 'DeepSeek-V4.1-Flash',
      context_window: 1048576,
      max_output_tokens: 393216,
      input_modalities: ['text', 'image'],
      output_modalities: ['text'],
    },
  ],
});
describe('DeepSeek semantic baseline budget', () => {
  it('pins the separate 8192-token extraction cap without changing the v1 default', () => {
    const metadata = readSurferDeepSeekMetadata(body(), 1000000),
      f = providerFixture(new InMemorySurferExecutionStore());
    const bound = new SurferDeepSeekContextBound(metadata, () => 1000001, 8192);
    expect(
      bound.upperBound({
        systemInstruction: 'x',
        prompt: 'x',
        responseSchema: {},
        maxOutputTokens: 8192,
      }),
    ).toBe(1048576);
    expect(() =>
      bound.upperBound({
        systemInstruction: 'x',
        prompt: 'x',
        responseSchema: {},
        maxOutputTokens: 4096,
      }),
    ).toThrow();
    expect(
      priceSurferProviderUsage(1048576, 8192, 60000, {
        ...f.profile,
        inputMicrosPerMillion: 300000,
        outputMicrosPerMillion: 1200000,
      }).moneyMicros * 12,
    ).toBe(3892848);
    expect(
      () =>
        new SurferDeepSeekContextBound({ ...metadata, maxOutputTokens: 4096 }, () => 1000001, 8192),
    ).toThrow();
  });
  it('uses provider context capacity rather than a guessed character/token ratio', () => {
    const metadata = readSurferDeepSeekMetadata(body(), 1000000),
      bound = new SurferDeepSeekContextBound(metadata, () => 1000001);
    expect(
      bound.upperBound({
        systemInstruction: 'x',
        prompt: '短文',
        responseSchema: {},
        maxOutputTokens: 4096,
      }),
    ).toBe(1048576);
    expect(bound.revision).toContain(metadata.receiptDigest);
  });
  it('rejects another release, changed context, missing capability and duplicate model ids', () => {
    const base = body();
    for (const model of [
      { ...base.data[0], name: 'Unreviewed-V5' },
      { ...base.data[0], context_window: 2097152 },
      { ...base.data[0], max_output_tokens: 1024 },
    ])
      expect(() =>
        readSurferDeepSeekMetadata({ object: 'list', data: [model] }, 1000000),
      ).toThrow();
    expect(() =>
      readSurferDeepSeekMetadata({ object: 'list', data: [base.data[0], base.data[0]] }, 1000000),
    ).toThrow();
  });
  it('rejects stale/future/tampered metadata and oversized or uncapped requests', () => {
    const m = readSurferDeepSeekMetadata(body(), 1000000),
      r = { systemInstruction: 'x', prompt: 'x', responseSchema: {}, maxOutputTokens: 4096 };
    expect(() => new SurferDeepSeekContextBound({ ...m, contextWindow: 4096 })).toThrow();
    expect(() => new SurferDeepSeekContextBound(m, () => 999999).upperBound(r)).toThrow();
    expect(() => new SurferDeepSeekContextBound(m, () => 4600001).upperBound(r)).toThrow();
    expect(() =>
      new SurferDeepSeekContextBound(m, () => 1000001).upperBound({
        ...r,
        prompt: 'x'.repeat(131073),
      }),
    ).toThrow();
  });
  it('calculates the conservative 24-call peak/cache-miss reservation exactly', () => {
    const f = providerFixture(new InMemorySurferExecutionStore()),
      p = {
        ...f.profile,
        inputMicrosPerMillion: policy.inputMicrosPerMillion,
        outputMicrosPerMillion: policy.outputMicrosPerMillion,
      };
    const unit = priceSurferProviderUsage(policy.contextCeiling, policy.maxOutputTokens, 60000, p);
    expect(unit.moneyMicros).toBe(319488);
    expect(unit.moneyMicros * 24).toBe(policy.maximumMoneyMicros);
    expect(policy.maxRepairs).toBe(0);
    expect(policy.maxMetadataReads + policy.maxModelCalls).toBe(25);
  });
});
