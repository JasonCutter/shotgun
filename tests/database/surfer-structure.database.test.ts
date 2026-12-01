import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PostgresAuthRepository } from '../../adapters/postgres-auth/src/index.js';
import { PostgresSurferSourceSession } from '../../adapters/surfer-shotgun-source-postgres/src/index.js';
import {
  ShotgunSurferSourceBridgeV2,
  ShotgunSurferCognitiveSource,
} from '../../adapters/surfer-shotgun-bridge/src/index.js';
import { SurferDeclaredStructureComparator } from '../../adapters/surfer-structure-comparison/src/index.js';
import { SurferSourceStructureComparator } from '../../modules/surfer-core/src/structure.js';
import { unicodeLength } from '../../packages/contracts/src/document-evidence.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import type {
  SurferStructureProposal,
  SurferStructureReferencePort,
} from '../../packages/contracts/src/surfer-structure.js';
import {
  createSurferSourceFixture,
  migrateSurferSourceDatabase,
} from '../helpers/surfer-source-database.js';
import {
  structureCases,
  structureFixture,
  type StructureCase,
} from '../helpers/surfer-structure-fixture.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL;
describe.skipIf(!target)('Source-bound structure comparison on disposable PostgreSQL', () => {
  let pool: Pool, principalId: string;
  beforeAll(async () => {
    const u = new URL(target!);
    if (u.hostname !== '127.0.0.1' || u.username !== 'surfer_test' || u.pathname !== '/shotgun_test_surfer')
      throw new Error('Disposable Surfer DB only.');
    await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
    pool = new Pool({ connectionString: target, max: 4, statement_timeout: 10000 });
    const migrations = await migrateSurferSourceDatabase(pool);
    principalId = (
      await new PostgresAuthRepository(pool).bootstrapLocalOwnerPrincipal({
        accountId: 'structure-' + randomUUID(),
      })
    ).principalId;
    await mkdir('.data/surfer-structure-postgres', { recursive: true });
    await writeFile(
      '.data/surfer-structure-postgres/schema.json',
      JSON.stringify({ migrations, actualProviderCalls: 0 }),
    );
  }, 60000);
  afterAll(async () => {
    await pool?.end();
  });
  async function setup(item: StructureCase = structureCases[0]!) {
    const f = structureFixture(item),
      actual = await createSurferSourceFixture(pool, principalId),
      stored = await actual.source(item.text),
      sessions = new PostgresSurferSourceSession(pool),
      source = new ShotgunSurferCognitiveSource(new ShotgunSurferSourceBridgeV2(sessions)),
      material = await sessions.withSnapshotV2(
        actual.request,
        async (s) => (await s.readMaterialV2(stored.sourceId)).material,
      ),
      root = material.evidence.find((e) => e.pointer === '')!,
      selection = {
        sourceId: stored.sourceId,
        evidenceId: root.evidenceId,
        start: 0,
        end: unicodeLength(root.quote.exact),
        targetUnit: null,
      },
      view = await source.observe(actual.request, {
        schemaVersion: '1.0.0',
        selections: [selection],
      }),
      ref = {
        anchorId: view.anchors[0]!.anchorId,
        revision: 1 as const,
        digest: view.anchors[0]!.digest,
      };
    expect(view.anchors[0]!.rawLiteral).toBe(item.text);
    const frame = {
      ...f.frame,
      viewDigest: view.viewDigest,
      anchorRefs: [ref],
      fields: f.frame.fields.map((field) => {
        if (field.state === 'AMBIGUOUS') throw new Error('Fixture parent');
        return { ...field, anchorRefs: [ref] };
      }),
    };
    const rebind = (p: SurferStructureProposal): SurferStructureProposal => {
      const map = (v: unknown): unknown =>
        Array.isArray(v)
          ? v.map(map)
          : v && typeof v === 'object'
            ? Object.fromEntries(
                Object.entries(v).map(([k, x]) => [
                  k,
                  k === 'anchorRef' ? ref : k === 'anchorRefs' ? [ref] : map(x),
                ]),
              )
            : v;
      return {
        ...(map(p) as SurferStructureProposal),
        viewDigest: view.viewDigest,
        parentFrame: { frameId: frame.frameId, digest: surferDigest(frame) },
      };
    };
    const proposal = rebind(f.proposal),
      candidate = rebind(f.changed),
      comparator = new SurferDeclaredStructureComparator();
    let reads = 0;
    const references: SurferStructureReferencePort = {
      resolve: async () => {
        reads++;
        return {
          frame,
          proposal,
          referenceDigest: surferDigest({ frame, proposal }),
          comparatorRevision: comparator.revision,
        };
      },
    };
    const request = {
        schemaVersion: '1.0.0' as const,
        basis: view.basis,
        selections: [selection],
        frame,
        proposal: candidate,
        referenceId: item.id,
      },
      service = new SurferSourceStructureComparator(source, references, comparator);
    return {
      actual,
      stored,
      source,
      frame,
      proposal,
      candidate,
      comparator,
      references,
      request,
      service,
      reads: () => reads,
    };
  }
  it('compares independently authored structures through actual Source, transformation, Evidence and currentness', async () => {
    const f = await setup(),
      r = await f.service.compare(f.actual.request, f.request);
    expect(r.comparison.status).toBe('CONTRADICTED');
    expect(r.comparison.witness!.left).not.toBe(r.comparison.witness!.right);
    expect(r.authority).toBe('NO_FACT_OR_PUBLICATION_AUTHORITY');
    expect(r.sourceReceipt.consistency).toBe('SOURCE_KNOWLEDGE_AS_OF_SNAPSHOT');
  });
  it('blocks access revoked during reference lookup', async () => {
    const f = await setup(),
      resolve = f.references.resolve;
    f.references.resolve = async (input) => {
      const r = await resolve(input);
      await pool.query(
        'DELETE FROM auth.project_memberships WHERE project_id=$1 AND principal_id=$2',
        [f.actual.projectId, principalId],
      );
      return r;
    };
    await expect(f.service.compare(f.actual.request, f.request)).rejects.toThrow();
  });
  it('blocks a Source head changed during reference lookup', async () => {
    const f = await setup(),
      resolve = f.references.resolve;
    f.references.resolve = async (input) => {
      const r = await resolve(input);
      await f.actual.source('수정된 문서: 기준이 달라졌다.', { sourceId: f.stored.sourceId });
      return r;
    };
    await expect(f.service.compare(f.actual.request, f.request)).rejects.toThrow();
  });
  it('rejects fabricated numeric provenance before oracle lookup', async () => {
    const f = await setup(),
      p = structuredClone(f.candidate);
    if (p.interpretation.state !== 'RESOLVED') throw new Error();
    const n = p.interpretation.structure.predicates.find((p) => p.id === 'amount')!.operand;
    if (n.type !== 'NUMBER') throw new Error();
    n.decimal = '999';
    await expect(
      f.service.compare(f.actual.request, { ...f.request, proposal: p }),
    ).rejects.toThrow('literal');
    expect(f.reads()).toBe(0);
  });
  it('keeps unrelated new Source material outside the direct semantic premise', async () => {
    const f = await setup(),
      resolve = f.references.resolve;
    f.references.resolve = async (input) => {
      const r = await resolve(input);
      await f.actual.source('비교 대상과 무관한 별도 장비 기록.');
      return r;
    };
    expect((await f.service.compare(f.actual.request, f.request)).comparison.status).toBe(
      'CONTRADICTED',
    );
  });
  it('binds Unicode codepoint spans in actual Source material', async () => {
    const item = { ...structureCases[0]!, text: '😀 ' + structureCases[0]!.text },
      f = await setup(item);
    expect((await f.service.compare(f.actual.request, f.request)).comparison.status).toBe(
      'CONTRADICTED',
    );
  });
  it('denies a different project/session context before revealing comparison information', async () => {
    const f = await setup(),
      other = await createSurferSourceFixture(pool, principalId);
    await expect(f.service.compare(other.request, f.request)).rejects.toThrow();
    expect(f.reads()).toBe(0);
  });
  it('rejects an interchangeable Port receipt for different inputs', async () => {
    const f = await setup(),
      service = new SurferSourceStructureComparator(f.source, f.references, {
        revision: f.comparator.revision,
        compare: () => f.comparator.compare(f.proposal, f.proposal),
      });
    await expect(service.compare(f.actual.request, f.request)).rejects.toThrow('different inputs');
  });
});
