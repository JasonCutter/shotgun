import { describe, expect, it } from 'vitest';
import { matchesSurferAskSectionPolicy, readSurferFarPdfPolicy, readSurferSectionPolicy } from '../../packages/contracts/src/surfer-ask-policy.js';
import { sha256Text, unicodeSlice } from '../../packages/contracts/src/document-evidence.js';

describe('Surfer section policy discovery', () => {
  it('preserves both FAR PDF spans and rejects an edition, page, or excerpt mismatch', () => {
    const exactQuote = 'the aggregate\namount of which does not exceed the\nmicro-purchase threshold.\n' +
      'Micro-purchase threshold means\n$15,000, except it means—';
    const revision = 'surfer.section-policy.far-2025.v1';
    const source = { sourceId: 'far', sourceVersionId: '2025', revisionId: 'r1', indexingResultId: 'i1' };
    const evidence = { ...source, evidenceId: 'p16', exactQuote, pageNumbers: [16] };
    const candidates = readSurferFarPdfPolicy(exactQuote, revision);
    const policy = { revision, source, evidenceId: evidence.evidenceId, candidates, contentHash: sha256Text(exactQuote) } as const;
    expect(candidates).toHaveLength(1);
    expect(matchesSurferAskSectionPolicy(policy, evidence)).toBe(true);
    expect(matchesSurferAskSectionPolicy(policy, { ...evidence, pageNumbers: [17] })).toBe(false);
    expect(readSurferFarPdfPolicy(exactQuote, 'surfer.section-policy.far-2024.v1')).toEqual([]);
    expect(readSurferFarPdfPolicy(exactQuote.replace('threshold.\n', 'threshold.\nUnrelated section\n'))).toEqual([]);
  });

  it('preserves source offsets and inherits a common preamble only within its numbered section', () => {
    const text = [
      '1.0 Policy',
      '1.1 Transfer of 📨 service',
      'When a transfer is pending, the steps are as follows:',
      '1. If the user still works onsite, the user must submit the request.',
      '1.1.1 Receiving department',
      'If the department is available, it may accept the request.',
      '1.2 Closure',
      'If the site is closed, the user cannot submit the request.',
    ].join('\r\n');
    const candidates = readSurferSectionPolicy(text);
    expect(candidates.map(({ scope }) => scope.map(({ quote }) => quote))).toEqual([
      ['When a transfer is pending, the steps are as follows:'],
      ['When a transfer is pending, the steps are as follows:'],
      [],
    ]);
    for (const { section, scope, clause } of candidates) {
      for (const { start, end, quote } of [section, ...scope, clause]) {
        expect(unicodeSlice(text, start, end)).toBe(quote);
      }
    }
  });

  it('still includes the later exception when the first section reaches its allowance', () => {
    const text = [
      '3.1 General',
      ...Array.from(
        { length: 12 },
        (_, i) => `If step ${i + 1} is complete, the clerk may continue.`,
      ),
      '3.2 Exception',
      'When a cancellation is received, the hold is cancelled.',
    ].join('\n');
    const candidates = readSurferSectionPolicy(text);
    expect(candidates).toHaveLength(9);
    expect(candidates.at(-1)?.clause.quote).toBe(
      'When a cancellation is received, the hold is cancelled.',
    );
  });

  it('keeps numbered exceptions under the prescriptive paragraph that introduces them', () => {
    const text = [
      '2.3 Handling returns.',
      '(b) Required record.',
      'An item is not covered unless the clerk files a record.',
      '(f) Exemptions.',
      'The clerk is exempted from processing where the issue resulted from:',
      '(1) The customer discarding the item;',
      '(2) The customer submitting a duplicate; and',
      '(3) The customer accepting replacement.',
      '(g) Later work.',
      'If an item is found, the clerk must review it.',
    ].join('\n');
    const candidates = readSurferSectionPolicy(text);
    const exemptions = candidates.filter(({ section }) => section.quote.startsWith('(f) '));
    expect(exemptions).toHaveLength(3);
    expect(exemptions.every(({ scope }) => scope[0]?.quote.includes('issue resulted from:'))).toBe(
      true,
    );
    expect(candidates.at(-1)).toMatchObject({ section: { quote: '(g) Later work.' }, scope: [] });
  });
});
