import { describe, expect, it } from 'vitest';
import { evaluateTtcFullExtraction } from '../helpers/surfer-ttc-full-policy-oracle.js';

const expected = {
  effectiveDate: '2024-02-26',
  municipalWindowMinutes: 120,
  goTapWindowMinutes: 180,
  samePaymentRequired: true,
  cashExcluded: true,
  prestoTicketExcluded: true,
};

describe('TTC full-policy evaluation evidence', () => {
  it('resolves a repeated transfer-window quote only in the municipal section', () => {
    const quote = 'Tap within two hours to transfer.';
    const current = [
      'How One Fare works with Brampton Transit, Durham Region Transit, MiWay and York Region Transit',
      'Pay',
      quote,
      'How One Fare works with GO Transit',
      'Pay',
      quote,
    ].join('\n');
    const answer = JSON.stringify({
      municipalWindowMinutes: { value: 120, document: 'current', quote },
    });
    const evidence = { current, launch: '' };
    expect(
      evaluateTtcFullExtraction(answer, evidence, expected).municipalWindowMinutes.checked,
    ).toBe(false);
    const recovered = evaluateTtcFullExtraction(
      answer,
      evidence,
      expected,
      true,
    ).municipalWindowMinutes;
    expect(recovered).toMatchObject({
      checked: true,
      binding: 'SOURCE_WHITESPACE_OR_SCOPE',
      start: current.indexOf(quote),
    });
    expect(current.slice(recovered.start, recovered.end)).toBe(quote);
  });

  it('binds a flattened exclusion quote to the original list only with the named item', () => {
    const heading = 'One Fare does not apply when you pay with:';
    const cashOnly = `${heading}\nCash`;
    const current = `${cashOnly}\nPRESTO Ticket`;
    const answer = JSON.stringify({
      prestoTicketExcluded: { value: true, document: 'current', quote: `${heading} PRESTO Ticket` },
    });
    const evidence = { current, launch: '' };
    expect(evaluateTtcFullExtraction(answer, evidence, expected).prestoTicketExcluded.checked).toBe(
      false,
    );
    const recovered = evaluateTtcFullExtraction(
      answer,
      evidence,
      expected,
      true,
    ).prestoTicketExcluded;
    expect(recovered).toMatchObject({ checked: true, binding: 'SOURCE_LIST_BLOCK' });
    expect(current.slice(recovered.start, recovered.end)).toBe(current);
    expect(
      evaluateTtcFullExtraction(answer, { ...evidence, current: cashOnly }, expected, true)
        .prestoTicketExcluded.checked,
    ).toBe(false);
  });
});
