import { readFileSync } from 'node:fs';
import { cognitiveFixture } from './surfer-cognitive-fixture.js';
import { providerFixture } from './surfer-provider-contracts.js';
import { InMemorySurferExecutionStore } from '../../adapters/surfer-execution-in-memory/src/index.js';
import { SurferClauseExtractionCodec } from '../../adapters/surfer-structure-extraction/src/clause.js';
import { surferStructureMentionCatalog } from '../../adapters/surfer-structure-extraction/src/index.js';
import { createSurferClauseSuite } from '../../adapters/surfer-reference-corpus/src/clause.js';
import type { SurferClauseWire } from '../../packages/contracts/src/surfer-clause.js';
const directory = 'docs/implementation/surfer-2026-10-27/execution/';
type Data = Parameters<typeof createSurferClauseSuite>[0];
export const clauseData = JSON.parse(
  readFileSync(directory + 'clause-evaluation-v1.json', 'utf8'),
) as Data;
export const clausePolicy = JSON.parse(
  readFileSync(directory + 'clause-evaluation-policy-v1.json', 'utf8'),
) as Parameters<typeof createSurferClauseSuite>[1];
export function clauseFixture(item = clauseData.cases[0]!) {
  const f = cognitiveFixture(item.text, item.text, null),
    profile = providerFixture(new InMemorySurferExecutionStore()).profile,
    codec = new SurferClauseExtractionCodec();
  profile.promptRevision = codec.revision;
  const catalog = surferStructureMentionCatalog(f.view),
    alias = (raw: string) => catalog.find((x) => x.rawLiteral === raw)!.alias;
  const wire: SurferClauseWire = {
    interpretation:
      item.expectedState === 'UNMODELED'
        ? { state: 'UNMODELED', reason: 'No base date' }
        : {
            state: 'RESOLVED',
            action: { subject: alias(item.entity), quote: item.action!, value: item.value ?? true },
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
                          value: c.value ?? true,
                        },
                  ),
                }
              : null,
            direction: item.condition ? (item.direction ?? 'IF') : 'UNCONDITIONAL',
            quantifier: item.quantifier
              ? { kind: item.quantifier.kind, domain: alias(item.quantifier.domain) }
              : null,
            exception: item.exception
              ? { subject: alias(item.entity), quote: item.exception, value: true }
              : null,
            subjectScope: [alias(item.entity)],
            time: item.from
              ? {
                  from: alias(item.from),
                  to: alias(item.to!),
                  fromInclusive: true,
                  toInclusive: true,
                }
              : null,
            documentRole: 'NORMATIVE',
          },
  };
  const response = (body: unknown = wire) => ({
    rawText: JSON.stringify(body),
    modelVersion: profile.identity.modelId,
    providerResponseId: 'CONTRACT_NOT_MODEL',
    inputTokens: 4,
    outputTokens: 3,
  });
  const decode = (body: unknown = wire) =>
    codec.decode(response(body), f.view, 'CONTRACT_RESERVATION', profile);
  const localData = { cases: clauseData.cases.map((c) => (c.id === item.id ? item : c)) },
    localPolicy = structuredClone(clausePolicy);
  if (item.action !== clauseData.cases.find((c) => c.id === item.id)?.action)
    localPolicy.cases[item.id]!.action = [item.action!];
  const suite = createSurferClauseSuite(localData, localPolicy);
  suite.bindView(item.id, f.view);
  return { ...f, profile, codec, wire, response, decode, suite };
}
