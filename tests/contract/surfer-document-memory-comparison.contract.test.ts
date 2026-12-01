import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { memoryFixture } from '../helpers/surfer-memory-fixture.js';
import { createSurferClauseSuite } from '../../adapters/surfer-reference-corpus/src/clause.js';
import {
  compareSurferDocumentMemory,
  type SurferDocumentMemoryExpectation,
} from '../../adapters/surfer-reference-corpus/src/document-memory.js';
const data = JSON.parse(
  readFileSync(
    'docs/implementation/surfer-2026-10-27/execution/fresh-document-protocol-v1.json',
    'utf8',
  ),
) as {
  cases: (NonNullable<Parameters<typeof memoryFixture>[0]> & {
    id: string;
    action: string;
    value: boolean;
    expectedState: 'RESOLVED';
  })[];
  corePolicy: { cases: Record<string, SurferDocumentMemoryExpectation['cores']> };
};
function fixture(index: number) {
  const c = data.cases[index]!,
    f = memoryFixture(c),
    suite = createSurferClauseSuite(
      { cases: [c] },
      {
        cases: {
          [c.id]: {
            action: [c.action],
            ...(c.condition ? { conditions: c.condition.map((v) => [v.quote]) } : {}),
            ...(c.exception ? { exception: [c.exception] } : {}),
          },
        },
      },
      1,
    );
  suite.bindView(c.id, f.view);
  const expected: SurferDocumentMemoryExpectation = {
    operation: c.operation,
    mode: c.mode,
    exceptionTruth: c.exception ? 'TRUE' : null,
    cores: data.corePolicy.cases[c.id]!,
  };
  return { f, reference: suite.reference(c.id), expected };
}
describe('Typed fresh document comparison distinguishes enum state from Boolean observations', () => {
  for (let i = 0; i < 4; i++)
    it(
      'compares independently authored ' + data.cases[i]!.id + ' without enum/Boolean coercion',
      () => {
        const f = fixture(i);
        expect(
          compareSurferDocumentMemory(f.f.view, f.reference, f.f.packet, f.expected).matched,
        ).toBe(true);
      },
    );
  it('refuses the opposite exception enum rather than coercing nonempty strings to true', () => {
    const f = fixture(1);
    expect(
      compareSurferDocumentMemory(f.f.view, f.reference, f.f.packet, {
        ...f.expected,
        exceptionTruth: 'FALSE',
      }).matched,
    ).toBe(false);
  });
  it('rejects a forged operation envelope instead of grading only an intact structure', () => {
    const f = fixture(0),
      p = structuredClone(f.f.packet);
    p.meaning!.action.operationQuote = 'unquoted operation';
    expect(compareSurferDocumentMemory(f.f.view, f.reference, p, f.expected).matched).toBe(false);
  });
});
