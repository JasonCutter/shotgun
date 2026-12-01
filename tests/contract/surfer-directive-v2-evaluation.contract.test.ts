import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { cognitiveFixture } from '../helpers/surfer-cognitive-fixture.js';
import { providerFixture } from '../helpers/surfer-provider-contracts.js';
import { InMemorySurferExecutionStore } from '../../adapters/surfer-execution-in-memory/src/index.js';
import { createSurferDirectivePairedSuiteV2 } from '../../adapters/surfer-reference-corpus/src/directive-v2.js';
import { SurferDirectiveExtractionCodecV2 } from '../../adapters/surfer-structure-extraction/src/directive-v2.js';
import { surferStructureMentionCatalog } from '../../adapters/surfer-structure-extraction/src/index.js';
import type {
  SurferDirectiveWire,
  SurferActionMode,
} from '../../packages/contracts/src/surfer-directive.js';

const base = 'docs/implementation/surfer-2026-10-27/execution/';
type Data = Parameters<typeof createSurferDirectivePairedSuiteV2>[0];
const data = JSON.parse(readFileSync(base + 'directive-v2-fresh-evaluation-v1.json', 'utf8')) as {
  cases: (Data['cases'][number] & { operation: string; mode: SurferActionMode })[];
};
const policy = JSON.parse(
  readFileSync(base + 'directive-v2-fresh-evaluation-policy-v1.json', 'utf8'),
);
function fixture(item = data.cases[0]!) {
  const f = cognitiveFixture(item.text, item.text, null),
    p = providerFixture(new InMemorySurferExecutionStore()),
    codec = new SurferDirectiveExtractionCodecV2(),
    suite = createSurferDirectivePairedSuiteV2(data, policy),
    catalog = surferStructureMentionCatalog(f.view),
    alias = (raw: string) => catalog.find((m) => m.rawLiteral === raw)!.alias,
    subject = alias(item.entity);
  p.profile.promptRevision = codec.revision;
  suite.bindView(item.id, f.view);
  const wire: SurferDirectiveWire = {
    interpretation: {
      state: 'RESOLVED',
      action: { subject, quote: item.text, operationQuote: item.operation, mode: item.mode },
      conditions: item.condition
        ? {
            join: item.join ?? 'ALL',
            terms: item.condition.map((c) =>
              c.number
                ? {
                    type: 'NUMBER',
                    subject,
                    quote: c.quote,
                    comparison: c.comparison!,
                    mention: alias(c.number),
                  }
                : {
                    type: 'BOOLEAN',
                    subject,
                    quote: c.quote,
                    truth: c.value === false ? 'FALSE' : 'TRUE',
                  },
            ),
          }
        : null,
      direction: item.condition ? 'IF' : 'UNCONDITIONAL',
      quantifier: null,
      exception: item.exception
        ? { when: { subject, quote: item.exception, truth: 'TRUE' } }
        : null,
      subjectScope: [subject],
      time: item.from
        ? { from: alias(item.from), to: alias(item.to!), fromInclusive: true, toInclusive: true }
        : null,
      documentRole: 'NORMATIVE',
    },
  };
  const output = codec.decode(
    {
      rawText: JSON.stringify(wire),
      modelVersion: p.profile.identity.modelId,
      providerResponseId: 'AUTHORED_CONTRACT_NOT_LIVE',
      inputTokens: 4,
      outputTokens: 3,
    },
    f.view,
    'contract',
    p.profile,
  )!;
  return { ...f, suite, output, item };
}
describe('Whole v2 envelope evaluation with fresh authored documents', () => {
  for (const item of data.cases)
    it(item.id + ' compares the full valid packet on common criteria', () => {
      const f = fixture(item);
      expect(f.output).not.toBeNull();
      const r = f.suite.evaluate([{ caseId: item.id, frame: f.output }]);
      expect(r.total).toBe(8);
      expect(r.cases.find((c) => c.caseId === item.id)?.solved).toBe(true);
      expect(f.suite.input(item.id)).toEqual({ text: item.text, textDigest: expect.any(String) });
    });
  it('does not award matching clauses when their v2 context sidecar was forged', () => {
    const f = fixture();
    f.output.meaning!.action.evidenceQuote = 'fabricated';
    const r = f.suite.evaluate([{ caseId: f.item.id, frame: f.output }]);
    expect(r.invalid).toBe(1);
    expect(r.solved).toBe(0);
    expect(r.total).toBe(8);
  });
  it('keeps missing rows in the denominator and accepts the same baseline reference', () => {
    const f = fixture();
    const r = f.suite.evaluate([{ caseId: f.item.id, frame: f.suite.reference(f.item.id) }]);
    expect(r.solved).toBe(1);
    expect(r.total).toBe(8);
    expect(r.cases.filter((c) => c.status === 'NOT_OBSERVED')).toHaveLength(7);
    expect(f.suite.evaluate([]).total).toBe(8);
  });
  it('rejects a stale parent even when its clauses remain structurally correct', () => {
    const f = fixture();
    f.output.clauses.proposal.parentFrame.digest = 'sha256:' + 'f'.repeat(64);
    expect(f.suite.evaluate([{ caseId: f.item.id, frame: f.output }]).solved).toBe(0);
  });
});
