import {
  SurferStructureExtractionCodec,
  surferStructureMentionCatalog,
} from '../../adapters/surfer-structure-extraction/src/index.js';
import { readFileSync } from 'node:fs';
import { createSurferExtractionSuite } from '../../adapters/surfer-reference-corpus/src/extraction.js';
import { describe, it, expect } from 'vitest';
import { cognitiveFixture } from '../helpers/surfer-cognitive-fixture.js';
import { providerFixture } from '../helpers/surfer-provider-contracts.js';
import { InMemorySurferExecutionStore } from '../../adapters/surfer-execution-in-memory/src/index.js';
import { SurferProviderExecutor } from '../../modules/surfer-execution/src/index.js';
import { structureFixture } from '../helpers/surfer-structure-fixture.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';

describe('Source-bound structure extraction codec', () => {
  const codec = new SurferStructureExtractionCodec();
  function fixture() {
    const f = providerFixture(new InMemorySurferExecutionStore());
    f.profile.promptRevision = codec.revision;
    return f;
  }
  it('enumerates lexical mentions with Unicode offsets without semantic answer labels', () => {
    const f = cognitiveFixture(
      '😀 V85는 9 bar 이상, 2030-05-06까지 V85를 검사한다.',
      '😀 V85는 9 bar 이상, 2030-05-06까지 V85를 검사한다.',
      null,
    );
    const c = surferStructureMentionCatalog(f.view);
    expect(c.map((x) => [x.kind, x.rawLiteral])).toEqual([
      ['ENTITY_ID', 'V85'],
      ['NUMBER', '9 bar'],
      ['DATE', '2030-05-06'],
    ]);
    expect(c[0]!.mention.start).toBe(2);
    const g = codec.generation(f.view, fixture().profile);
    expect(g.prompt).not.toMatch(/expectedState|kind.*threshold|referenceStructure/);
    expect(g.prompt).not.toContain(f.view.viewDigest);
    expect(JSON.stringify(g.responseSchema)).toContain('measure1');
  });
  it('expands lexical aliases and grounds a resolved numeric structure', () => {
    const f = structureFixture(),
      profile = fixture().profile;
    const body = structuredClone(f.proposal.interpretation);
    const catalog = surferStructureMentionCatalog(f.view);
    const visit = (x: unknown): unknown =>
      Array.isArray(x)
        ? x.map(visit)
        : x && typeof x === 'object'
          ? Object.fromEntries(
              Object.entries(x).map(([k, v]: [string, unknown]) => [
                k,
                k === 'mention'
                  ? catalog.find((m) => surferDigest(m.mention) === surferDigest(v))!.alias
                  : k === 'anchorRefs'
                    ? ['A0']
                    : k === 'attribute' && v === 'amount'
                      ? 'measure1'
                      : visit(v),
              ]),
            )
          : x;
    const response = {
      rawText: JSON.stringify({ interpretation: visit(body) }),
      modelVersion: profile.identity.modelId,
      providerResponseId: 'fixture',
      inputTokens: 1,
      outputTokens: 1,
    };
    const result = codec.decode(response, f.view, 'reservation-fixture', profile);
    expect(result?.proposal.interpretation.state).toBe('RESOLVED');
    expect(result?.frame.producer.executionRef).toBe('reservation-fixture');
    expect(result?.frame.fields.every((x) => x.state === 'MISSING')).toBe(true);
    for (const changed of [
      response.rawText.replace('M0', 'M99'),
      response.rawText.replace('A0', 'A00'),
      response.rawText.replace('measure1', 'amount'),
    ])
      expect(
        codec.decode({ ...response, rawText: changed }, f.view, 'fixture', profile),
      ).toBeNull();
  });
  it('rejects model-owned provenance and malformed/extra response keys', () => {
    const f = fixture();
    for (const rawText of [
      '{}',
      'null',
      'not-json',
      JSON.stringify({
        interpretation: { state: 'UNMODELED', reason: 'relative date', anchorRefs: ['A0'] },
        producer: { modelRevision: 'forged' },
      }),
    ])
      expect(codec.decode({ ...f.response, rawText }, f.view, 'fixture', f.profile)).toBeNull();
  });
  it('checkpoints and replays a new codec output through the same durable state machine', async () => {
    const f = fixture();
    f.response.rawText = JSON.stringify({
      interpretation: { state: 'UNMODELED', reason: 'Outside this grammar' },
    });
    const make = () => new SurferProviderExecutor(f.source, f.ledger, f.gateway, f.profile, codec);
    const a = await make().interpret('allow', f.task),
      b = await make().interpret('allow', f.task);
    expect(a.status).toBe('CANDIDATE_NOT_SEMANTICALLY_VALIDATED');
    expect(b.frame).toEqual(a.frame);
    expect(b.replayed).toBe(true);
    expect(f.control.sends).toBe(1);
  });
  it('settles known usage even when the typed interpretation is invalid', async () => {
    const f = fixture();
    f.response.rawText = '{"interpretation":{"state":"FORGED"}}';
    const r = await new SurferProviderExecutor(
      f.source,
      f.ledger,
      f.gateway,
      f.profile,
      codec,
    ).interpret('allow', f.task);
    expect(r.status).toBe('INVALID_OUTPUT');
    expect((await f.ledger.read(r.reservationId!, f.basis.authority.projectId)).state).toBe(
      'FAILED_KNOWN',
    );
  });
  it('retains unknown budget and never resends an uncertain request', async () => {
    const f = fixture();
    f.control.generateError = true;
    const make = () => new SurferProviderExecutor(f.source, f.ledger, f.gateway, f.profile, codec);
    expect((await make().interpret('allow', f.task)).status).toBe('OUTCOME_UNKNOWN');
    await make().interpret('allow', f.task);
    expect(f.control.sends).toBe(1);
  });
  it('rejects a codec/profile revision mismatch before prepare', () => {
    const f = providerFixture(new InMemorySurferExecutionStore());
    expect(
      () => new SurferProviderExecutor(f.source, f.ledger, f.gateway, f.profile, codec),
    ).toThrow();
    expect(f.control.prepared).toBe(0);
  });
});

describe('Fresh extraction oracle isolation', () => {
  const data = JSON.parse(
    readFileSync(
      'docs/implementation/surfer-2026-10-27/execution/extraction-evaluation-v1.json',
      'utf8',
    ),
  );
  for (const c of data.cases)
    it(c.id + ' authors an independently grounded reference without model calls', () => {
      const suite = createSurferExtractionSuite(data),
        f = cognitiveFixture(c.text, c.text, null);
      expect(Object.keys(suite.input(c.id)).sort()).toEqual(['text', 'textDigest']);
      suite.bindView(c.id, f.view);
      const reference = suite.reference(c.id);
      expect(reference.frame.producer.modelRevision).toBe('AUTHORED_NOT_MODEL');
      const r = suite.evaluate([{ caseId: c.id, frame: reference }]);
      expect(r.cases.find((x) => x.caseId === c.id)?.matched).toBe(true);
    });
});

it('isolates the four never-sent cases without admitting repeated or foreign IDs', () => {
  const data = JSON.parse(
    readFileSync(
      'docs/implementation/surfer-2026-10-27/execution/extraction-evaluation-v1.json',
      'utf8',
    ),
  );
  expect(
    createSurferExtractionSuite(data, ['E09', 'E10', 'E11', 'E12']).manifest.records.map(
      (x) => x.id,
    ),
  ).toEqual(['E09', 'E10', 'E11', 'E12']);
  for (const ids of [[], ['E09', 'E09'], ['E99']])
    expect(() => createSurferExtractionSuite(data, ids)).toThrow();
});
