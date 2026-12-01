import { readFileSync } from 'node:fs';
import { cognitiveFixture } from './surfer-cognitive-fixture.js';
import { providerFixture } from './surfer-provider-contracts.js';
import { InMemorySurferExecutionStore } from '../../adapters/surfer-execution-in-memory/src/index.js';
import { SurferDirectiveExtractionCodec } from '../../adapters/surfer-structure-extraction/src/directive.js';
import { surferStructureMentionCatalog } from '../../adapters/surfer-structure-extraction/src/index.js';
import { createSurferDirectivePairedSuite } from '../../adapters/surfer-reference-corpus/src/directive.js';
import type {
  SurferDirectiveWire,
  SurferActionMode,
} from '../../packages/contracts/src/surfer-directive.js';
type Case = Parameters<typeof createSurferDirectivePairedSuite>[0]['cases'][number] & {
  operation: string;
  mode: SurferActionMode;
};
const base = 'docs/implementation/surfer-2026-10-27/execution/';
export const directiveData = JSON.parse(
  readFileSync(base + 'directive-paired-evaluation-v1.json', 'utf8'),
) as { cases: Case[] };
export const directivePolicy = JSON.parse(
  readFileSync(base + 'directive-paired-evaluation-policy-v1.json', 'utf8'),
) as Parameters<typeof createSurferDirectivePairedSuite>[1];
export function directiveFixture(item = directiveData.cases[0]!) {
  const f = cognitiveFixture(item.text, item.text, null),
    p = providerFixture(new InMemorySurferExecutionStore()),
    codec = new SurferDirectiveExtractionCodec();
  p.profile.promptRevision = codec.revision;
  const catalog = surferStructureMentionCatalog(f.view),
    alias = (raw: string) => catalog.find((x) => x.rawLiteral === raw)!.alias;
  const wire: SurferDirectiveWire = {
    interpretation: {
      state: 'RESOLVED',
      action: {
        subject: alias(item.entity),
        quote: item.action!,
        operationQuote: item.operation,
        mode: item.mode,
      },
      conditions: item.condition
        ? {
            join: item.join ?? 'ALL',
            terms: item.condition.map((c) =>
              c.number
                ? {
                    type: 'NUMBER' as const,
                    subject: alias(item.entity),
                    quote: c.quote,
                    comparison: c.comparison!,
                    mention: alias(c.number),
                  }
                : {
                    type: 'BOOLEAN' as const,
                    subject: alias(item.entity),
                    quote: c.quote,
                    truth: c.value === false ? ('FALSE' as const) : ('TRUE' as const),
                  },
            ),
          }
        : null,
      direction: item.condition ? (item.direction ?? 'IF') : 'UNCONDITIONAL',
      quantifier: null,
      exception: item.exception
        ? { when: { subject: alias(item.entity), quote: item.exception, truth: 'TRUE' } }
        : null,
      subjectScope: [alias(item.entity)],
      time: item.from
        ? { from: alias(item.from), to: alias(item.to!), fromInclusive: true, toInclusive: true }
        : null,
      documentRole: 'NORMATIVE',
    },
  };
  const response = (body: unknown = wire) => ({
    rawText: JSON.stringify(body),
    modelVersion: p.profile.identity.modelId,
    providerResponseId: 'CONTRACT_NOT_MODEL',
    inputTokens: 4,
    outputTokens: 3,
  });
  const suite = createSurferDirectivePairedSuite(
    { cases: directiveData.cases.map((c) => (c.id === item.id ? item : c)) },
    directivePolicy,
  );
  suite.bindView(item.id, f.view);
  return {
    ...f,
    p,
    codec,
    wire,
    response,
    suite,
    decode: (body: unknown = wire) =>
      codec.decode(response(body), f.view, 'CONTRACT_RESERVATION', p.profile),
  };
}
