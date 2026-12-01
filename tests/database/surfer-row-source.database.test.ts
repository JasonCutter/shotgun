import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { PostgresAuthRepository } from '../../adapters/postgres-auth/src/index.js';
import { PostgresSurferSourceSession } from '../../adapters/surfer-shotgun-source-postgres/src/index.js';
import { ShotgunSurferSourceRowsBridge } from '../../adapters/surfer-shotgun-bridge/src/rows.js';
import type {
  SurferArtifactDraft,
  SurferArtifactRef,
  SurferKnowledgeCommand,
  SurferKnowledgeCommit,
} from '../../packages/contracts/src/surfer-knowledge.js';
import type { SurferRowsSourceSession } from '../../packages/contracts/src/surfer-source-rows.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { sourceBindingContentDigestV2 } from '../../packages/contracts/src/surfer-source-binding-v2.js';
import {
  createSurferSourceFixture,
  migrateSurferSourceDatabase,
} from '../helpers/surfer-source-database.js';

const target = process.env.SURFER_ISOLATED_DATABASE_URL;
let pool: Pool,
  principalId: string,
  sessions: PostgresSurferSourceSession,
  bridge: ShotgunSurferSourceRowsBridge;
describe.skipIf(!target)('Surfer same-transaction Source row bridge', () => {
  beforeAll(async () => {
    const u = new URL(target!);
    if (u.hostname !== '127.0.0.1' || u.username !== 'surfer_test' || u.pathname !== '/shotgun_test_surfer')
      throw new Error('Disposable database only');
    await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
    pool = new Pool({ connectionString: target, max: 5, statement_timeout: 10000 });
    await migrateSurferSourceDatabase(pool);
    principalId = (
      await new PostgresAuthRepository(pool).bootstrapLocalOwnerPrincipal({
        accountId: `row-source-${randomUUID()}`,
      })
    ).principalId;
    sessions = new PostgresSurferSourceSession(pool);
    bridge = new ShotgunSurferSourceRowsBridge(sessions);
  });
  afterAll(async () => {
    await pool?.end();
  });
  const envelope = (command: SurferKnowledgeCommand, basis: unknown = null) => ({
    contract: 'surfer.source-rows.v1',
    schemaVersion: '1.0.0',
    command,
    basis,
  });
  async function setup() {
    const f = await createSurferSourceFixture(pool, principalId),
      source = await f.source('surfer Source pressure 7 bar');
    return { ...f, sourceRecord: source };
  }
  type F = Awaited<ReturnType<typeof setup>>;
  async function capture(f: F, open = false, artifacts: SurferArtifactRef[] = []) {
    return bridge.capture(f.request, {
      schemaVersion: '2.0.0',
      sourceIds: [f.sourceRecord.sourceId],
      artifacts,
      queries: [
        open
          ? { kind: 'OPEN_QUERY' }
          : { kind: 'EXPLICIT_SOURCE_SET', sourceIds: [f.sourceRecord.sourceId] },
      ],
    });
  }
  function draft(
    c: Awaited<ReturnType<typeof capture>>,
    id: string = randomUUID(),
    revision = 1,
  ): SurferArtifactDraft {
    return {
      schemaVersion: '1.0.0',
      artifactId: id,
      revision,
      kind: 'INTERPRETATION',
      origin: 'INTERPRETATION',
      scope: c.knowledgeScope,
      domain: 'row-source-fixture',
      createdAt: '2026-11-02T00:00:00.000Z',
      observedAt: c.readReceipt.observedAt,
      producer: {
        engineRevision: 'row-source-fixture',
        modelRevision: 'NONE',
        policyRevision: '1',
        executionId: 'offline',
      },
      payloadSchema: 'surfer.opaque.v1',
      payload: { note: 'Authored unverified Source fixture' },
      basis: c.basis.coreBasis,
    };
  }
  const appendCommand = (d: SurferArtifactDraft): SurferKnowledgeCommand => ({
    action: 'APPEND_ARTIFACT',
    operationId: `append:${d.artifactId}:${d.revision}`,
    expectedRevision: d.revision === 1 ? null : d.revision - 1,
    draft: d,
  });
  async function append(f: F, c: Awaited<ReturnType<typeof capture>>, d = draft(c)) {
    const e = envelope(appendCommand(d), c.basis),
      result = await bridge.execute(f.request, e);
    return {
      e,
      result,
      d,
      ref: {
        artifactId: result.commit.subjectId,
        revision: result.commit.revision,
        digest: result.commit.digest,
      },
    };
  }
  const publishCommand = (
    ref: SurferArtifactRef,
    id: string = randomUUID(),
    previous: string | null = null,
  ): SurferKnowledgeCommand => ({
    action: 'PUBLISH_SNAPSHOT',
    operationId: `publish:${id}`,
    snapshotId: id,
    expectedActiveSnapshotId: previous,
    entries: [ref],
    engineRevision: 'row-source-fixture',
    createdAt: '2026-11-02T00:00:00.000Z',
  });
  async function publish(f: F, open = false) {
    const c = await capture(f, open),
      saved = await append(f, c),
      p = publishCommand(saved.ref);
    await bridge.execute(f.request, envelope(p));
    return { ...saved, c, p };
  }
  async function counts(spaceId: string) {
    return (
      await pool.query<{ owner: string; n: string }>(
        `SELECT 'core' owner,count(*)::text n FROM surfer_rows.record WHERE space_id=$1 UNION ALL SELECT 'capture',count(*)::text FROM surfer_rows.source_capture WHERE space_id=$1 UNION ALL SELECT 'binding',count(*)::text FROM surfer_rows.source_binding WHERE space_id=$1`,
        [spaceId],
      )
    ).rows;
  }
  it('runs real intake/capture/append/binding/publication/restart and keeps legacy aggregates untouched', async () => {
    const f = await setup(),
      saved = await publish(f),
      first = await bridge.readCurrentSnapshot(f.request);
    expect(first.status).toBe('CURRENT');
    if (first.status === 'CURRENT') {
      expect(first.result.sourceCurrentness).toBe('VERIFIED');
      expect(first.result.isActive).toBe(true);
      expect(first.result.artifacts[0]!.rootWitnesses[0]!.sourceId).toBe(f.sourceRecord.sourceId);
    }
    const second = await new ShotgunSurferSourceRowsBridge(
      new PostgresSurferSourceSession(pool),
    ).readCurrentSnapshot(f.request);
    expect(second.status).toBe('CURRENT');
    expect((await bridge.execute(f.request, saved.e)).replayed).toBe(true);
    expect(
      (
        await pool.query(
          'SELECT count(*)::int n FROM surfer_knowledge.space_state WHERE space_id=$1',
          [f.projectId],
        )
      ).rows[0]!.n,
    ).toBe(0);
    expect(
      (
        await pool.query(
          'SELECT count(*)::int n FROM surfer_knowledge.source_binding_v2 WHERE space_id=$1',
          [f.projectId],
        )
      ).rows[0]!.n,
    ).toBe(0);
  });
  it('returns metadata-only UNAVAILABLE before capture or snapshot publication without writing', async () => {
    const f = await setup();
    expect((await bridge.readCurrentSnapshot(f.request)).status).toBe('UNAVAILABLE');
    expect((await counts(f.projectId)).every((x) => Number(x.n) === 0)).toBe(true);
    await capture(f);
    const before = await counts(f.projectId),
      read = await bridge.readCurrentSnapshot(f.request);
    expect(read.status).toBe('UNAVAILABLE');
    expect('result' in read).toBe(false);
    expect(await counts(f.projectId)).toEqual(before);
  });
  it('preserves 1000 real Source-bound history revisions/bindings with bounded write-free current reads', async () => {
    const f = await setup(),
      saved = await publish(f),
      expected: SurferKnowledgeCommit[] = [];
    async function measure() {
      let selected = 0,
        selects = 0,
        mutations = 0;
      const tracked = new Proxy(pool, {
        get(t, p) {
          if (p === 'connect')
            return async () => {
              const client = await t.connect();
              return new Proxy(client, {
                get(c, k) {
                  if (k === 'query')
                    return (...args: unknown[]) =>
                      Reflect.apply(c.query, c, args).then((r: { rowCount: number | null }) => {
                        const sql = String(args[0]);
                        if (sql.includes('surfer_rows.')) {
                          if (sql.trimStart().startsWith('SELECT')) {
                            selected += r.rowCount ?? 0;
                            selects++;
                          } else mutations++;
                        }
                        return r;
                      });
                  const v = Reflect.get(c, k);
                  return typeof v === 'function' ? v.bind(c) : v;
                },
              });
            };
          const v = Reflect.get(t, p);
          return typeof v === 'function' ? v.bind(t) : v;
        },
      });
      const value = await new ShotgunSurferSourceRowsBridge(
        new PostgresSurferSourceSession(tracked),
      ).readCurrentSnapshot(f.request);
      return { selected, selects, mutations, value };
    }
    const before = await measure(),
      id: string = randomUUID();
    for (let revision = 1; revision <= 1000; revision++) {
      const d: SurferArtifactDraft = {
        ...draft(saved.c, id, revision),
        kind: 'EPISODE',
        origin: 'EXPERIENCE',
        payload: { note: 'x'.repeat(512) },
      };
      expected.push(
        (await bridge.execute(f.request, envelope(appendCommand(d), saved.c.basis))).commit,
      );
    }
    const after = await measure();
    expect(before.value.status).toBe('CURRENT');
    expect(after.value.status).toBe('CURRENT');
    if (before.value.status === 'CURRENT' && after.value.status === 'CURRENT')
      expect(after.value.result).toEqual(before.value.result);
    expect(after.selected).toBe(before.selected);
    expect(after.selects).toBe(before.selects);
    expect(after.mutations).toBe(0);
    expect(after.selected).toBeLessThan(32);
    const artifacts = (
      await pool.query<{ payload: { digest: string } }>(
        "SELECT payload FROM surfer_rows.record WHERE space_id=$1 AND kind='ARTIFACT' AND record_id=$2 ORDER BY revision",
        [f.projectId, id],
      )
    ).rows;
    expect(artifacts.map((r) => r.payload.digest)).toEqual(expected.map((c) => c.digest));
    const records = (
      await pool.query<{ payload: { artifact: SurferArtifactRef } }>(
        'SELECT payload FROM surfer_rows.source_binding WHERE space_id=$1 AND artifact_id=$2 ORDER BY revision',
        [f.projectId, id],
      )
    ).rows;
    expect(records.map((r) => r.payload.artifact.digest)).toEqual(expected.map((c) => c.digest));
    const commits = (
      await pool.query<{ payload: { commit: SurferKnowledgeCommit } }>(
        "SELECT payload FROM surfer_rows.record WHERE space_id=$1 AND kind='COMMAND' AND record_id LIKE $2 ORDER BY revision",
        [f.projectId, `append:${id}:%`],
      )
    ).rows;
    expect(commits.map((r) => r.payload.commit)).toEqual(expected);
    const unchanged = await counts(f.projectId);
    await bridge.readCurrentSnapshot(f.request);
    expect(await counts(f.projectId)).toEqual(unchanged);
    await f.source('surfer changed Source pressure 9 bar', { sourceId: f.sourceRecord.sourceId });
    const stale = await bridge.readCurrentSnapshot(f.request);
    expect(stale.status).toBe('UNAVAILABLE');
    expect('result' in stale).toBe(false);
    expect(await counts(f.projectId)).toEqual(unchanged);
    await mkdir('.data/surfer-row-source-postgres', { recursive: true });
    await writeFile(
      '.data/surfer-row-source-postgres/capacity.json',
      JSON.stringify({
        sourceBoundHistoryRevisions: 1000,
        historyIdentities: 1,
        payloadCharacters: 512,
        allArtifactDigests: true,
        allBindings: true,
        allCommandReceipts: true,
        beforeSelectedRows: before.selected,
        afterSelectedRows: after.selected,
        beforeSelects: before.selects,
        afterSelects: after.selects,
        readMutations: after.mutations,
        activeClosureUnchanged: true,
        sourceChangeBlocked: true,
        rowsPreservedAfterChange: true,
        sourceCurrentness: 'VERIFIED',
        logical1000ClaimsAccepted: false,
      }),
    );
  });
  it('blocks old direct premises after a Source update and permits explicit recapture/new revision', async () => {
    const f = await setup(),
      saved = await publish(f);
    await f.source('surfer changed to 9 bar', { sourceId: f.sourceRecord.sourceId });
    expect((await bridge.readCurrentSnapshot(f.request)).status).toBe('UNAVAILABLE');
    await expect(bridge.execute(f.request, saved.e)).rejects.toMatchObject({
      code: 'STALE_VERSION',
    });
    const next = await capture(f),
      ref = await append(f, next, draft(next, saved.ref.artifactId, 2));
    await bridge.execute(
      f.request,
      envelope(
        publishCommand(
          ref.ref,
          randomUUID(),
          saved.p.action === 'PUBLISH_SNAPSHOT' ? saved.p.snapshotId : null,
        ),
      ),
    );
    expect((await bridge.readCurrentSnapshot(f.request)).status).toBe('CURRENT');
  });
  it('uses declared query membership and keeps explicit sources current after unrelated intake', async () => {
    const explicit = await setup(),
      open = await setup();
    await publish(explicit);
    await publish(open, true);
    await explicit.source('unrelated Source');
    await open.source('unrelated Source');
    expect((await bridge.readCurrentSnapshot(explicit.request)).status).toBe('CURRENT');
    expect((await bridge.readCurrentSnapshot(open.request)).status).toBe('UNAVAILABLE');
  });
  it('rejects latest inaccessible Source versions instead of falling back to readable history', async () => {
    const f = await setup();
    await publish(f);
    await f.source('restricted current Source', {
      sourceId: f.sourceRecord.sourceId,
      accessScope: ['admin'],
    });
    expect((await bridge.readCurrentSnapshot(f.request)).status).toBe('UNAVAILABLE');
    await expect(capture(f)).rejects.toMatchObject({ code: 'POLICY_DENIED' });
  });
  it('rechecks membership/session and reset authority after warm validation', async () => {
    const f = await setup();
    await publish(f);
    await bridge.readCurrentSnapshot(f.request);
    await pool.query(
      "UPDATE project_admin.project_knowledge_epoch SET state='RESET_PENDING' WHERE project_id=$1",
      [f.projectId],
    );
    await expect(bridge.readCurrentSnapshot(f.request)).rejects.toMatchObject({
      code: 'POLICY_DENIED',
    });
    await pool.query(
      "UPDATE project_admin.project_knowledge_epoch SET state='READY',epoch=epoch+1 WHERE project_id=$1",
      [f.projectId],
    );
    expect((await bridge.readCurrentSnapshot(f.request)).status).toBe('UNAVAILABLE');
    const g = await setup();
    await publish(g);
    await pool.query(
      'DELETE FROM auth.project_memberships WHERE principal_id=$1 AND project_id=$2',
      [principalId, g.projectId],
    );
    await expect(bridge.readCurrentSnapshot(g.request)).rejects.toMatchObject({
      code: 'POLICY_DENIED',
    });
    const h = await setup();
    await publish(h);
    await pool.query('UPDATE auth.sessions SET revoked_at=now() WHERE session_id=$1', [
      h.session.sessionId,
    ]);
    await expect(bridge.readCurrentSnapshot(h.request)).rejects.toMatchObject({
      code: 'POLICY_DENIED',
    });
  });
  it('detects Evidence tampering behind unchanged Source IDs and warm material cache', async () => {
    const f = await setup();
    await publish(f);
    expect((await bridge.readCurrentSnapshot(f.request)).status).toBe('CURRENT');
    await pool.query(
      "UPDATE evidence.spans SET quote=jsonb_set(quote,'{exact}',to_jsonb('tampered'::text)) WHERE evidence_id=$1",
      [f.sourceRecord.evidenceIds[0]],
    );
    const result = await bridge.readCurrentSnapshot(f.request);
    expect(result.status).toBe('UNAVAILABLE');
    expect('result' in result).toBe(false);
  });
  it('invalidates captured authority after a policy revision without modifying stored history', async () => {
    const f = await setup(),
      saved = await publish(f),
      before = await counts(f.projectId);
    await pool.query(
      "INSERT INTO settings.policy_context_revisions(project_id,revision,policy_binding) VALUES($1,2,'{}'::jsonb)",
      [f.projectId],
    );
    const read = await bridge.readCurrentSnapshot(f.request);
    expect(read.status).toBe('UNAVAILABLE');
    expect('result' in read).toBe(false);
    expect(await counts(f.projectId)).toEqual(before);
    await expect(bridge.execute(f.request, saved.e)).rejects.toMatchObject({
      code: 'STALE_VERSION',
    });
  });
  it('reads coherent Source proofs and Core rows across concurrent commits in one MVCC snapshot', async () => {
    const f = await setup(),
      saved = await publish(f);
    await sessions.withRowsSnapshot(f.request, 'READ', async (s) => {
      const before = await s.core.readClosure({ snapshotId: null });
      expect(before.kernelCurrent).toBe(true);
      await append(f, saved.c, draft(saved.c, saved.ref.artifactId, 2));
      await f.source('concurrent new Source 9 bar', { sourceId: f.sourceRecord.sourceId });
      const after = await s.core.readClosure({ snapshotId: null }),
        m = await s.readMaterialV2(f.sourceRecord.sourceId);
      expect(after).toEqual(before);
      expect(m.material.sourceVersionId).toBe(f.sourceRecord.sourceVersionId);
      expect(m.proof).toBe(saved.c.basis.sources[0]!.materialProof);
    });
    expect((await bridge.readCurrentSnapshot(f.request)).status).toBe('UNAVAILABLE');
  });
  it('validates transitive Source bindings and actual Core dependency heads', async () => {
    const f = await setup(),
      c = await capture(f),
      parent = await append(f, c),
      childCapture = await bridge.capture(f.request, {
        schemaVersion: '2.0.0',
        sourceIds: [],
        artifacts: [parent.ref],
        queries: [],
      }),
      child = await append(f, childCapture);
    await bridge.execute(f.request, envelope(publishCommand(child.ref)));
    expect((await bridge.readCurrentSnapshot(f.request)).status).toBe('CURRENT');
    await append(f, c, draft(c, parent.ref.artifactId, 2));
    expect((await bridge.readCurrentSnapshot(f.request)).status).toBe('UNAVAILABLE');
    const g = await setup(),
      first = await publish(g);
    const inherited = await bridge.capture(g.request, {
      schemaVersion: '2.0.0',
      sourceIds: [],
      artifacts: [first.ref],
      queries: [],
    });
    const last = await append(g, inherited);
    await bridge.execute(
      g.request,
      envelope(
        publishCommand(
          last.ref,
          randomUUID(),
          first.p.action === 'PUBLISH_SNAPSHOT' ? first.p.snapshotId : null,
        ),
      ),
    );
    await g.source('new parent source', { sourceId: g.sourceRecord.sourceId });
    expect((await bridge.readCurrentSnapshot(g.request)).status).toBe('UNAVAILABLE');
  });
  it('refuses unissued/foreign captures and legacy envelopes or caller-owned input commands', async () => {
    const f = await setup(),
      c = await capture(f),
      d = draft(c),
      changed = {
        ...c.basis,
        readWatermark: { ...c.basis.readWatermark, observedAt: '2026-01-01T00:00:00.000Z' },
      };
    await expect(bridge.execute(f.request, envelope(appendCommand(d), changed))).rejects.toThrow(
      /not issued/,
    );
    const g = await setup();
    await expect(bridge.execute(g.request, envelope(appendCommand(d), c.basis))).rejects.toThrow(
      /crosses spaces/,
    );
    await expect(
      bridge.execute(f.request, {
        schemaVersion: '2.0.0',
        command: appendCommand(d),
        basis: c.basis,
      }),
    ).rejects.toThrow(/separate row/);
    await expect(
      bridge.execute(
        f.request,
        envelope({
          action: 'OBSERVE_INPUT',
          operationId: 'forged',
          expectedRevision: null,
          input: {
            inputId: 'x',
            revision: 1,
            kind: 'DATASET',
            scope: c.knowledgeScope,
            contentDigest: surferDigest('x'),
            observedAt: d.observedAt,
            retired: false,
            witnesses: [],
          },
          affectedFootprints: [{ domain: 'd', predicate: 'p' }],
        }),
      ),
    ).rejects.toThrow(/owned by row capture/);
    const bad = {
      ...c.basis,
      sources: [{ ...c.basis.sources[0]!, materialProof: surferDigest('fake') }],
    };
    bad.contentDigest = sourceBindingContentDigestV2(bad);
    await expect(bridge.execute(f.request, envelope(appendCommand(d), bad))).rejects.toThrow(
      /not issued/,
    );
  });
  it('does not promote raw kernel artifacts that have no Source binding', async () => {
    const f = await setup(),
      c = await capture(f),
      d = draft(c);
    const raw = await sessions.withRowsSnapshot(f.request, 'WRITE', (s) =>
      s.core.execute(appendCommand(d)),
    );
    await expect(
      bridge.execute(
        f.request,
        envelope(
          publishCommand({
            artifactId: raw.commit.subjectId,
            revision: raw.commit.revision,
            digest: raw.commit.digest,
          }),
        ),
      ),
    ).rejects.toMatchObject({ code: 'STALE_VERSION' });
  });
  it('rolls back successful Core writes when binding insert fails even if an outer callback catches it', async () => {
    const f = await setup(),
      c = await capture(f),
      d = draft(c),
      before = await counts(f.projectId),
      meta = (await pool.query('SELECT * FROM surfer_rows.space WHERE space_id=$1', [f.projectId]))
        .rows;
    await pool.query(
      `CREATE FUNCTION surfer_rows.fail_binding()RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.space_id='${f.projectId}' THEN RAISE EXCEPTION 'injected binding failure'; END IF; RETURN NEW; END; $$; CREATE TRIGGER fail_binding BEFORE INSERT ON surfer_rows.source_binding FOR EACH ROW EXECUTE FUNCTION surfer_rows.fail_binding()`,
    );
    try {
      await expect(bridge.execute(f.request, envelope(appendCommand(d), c.basis))).rejects.toThrow(
        /injected/,
      );
      await expect(
        sessions.withRowsSnapshot(f.request, 'WRITE', async (s) => {
          const r = await s.core.execute(appendCommand(d)),
            artifact = {
              artifactId: r.commit.subjectId,
              revision: r.commit.revision,
              digest: r.commit.digest,
            };
          try {
            await s.bindings.bind({
              artifact,
              basis: c.basis,
              digest: surferDigest({ artifact, contentDigest: c.basis.contentDigest }),
            });
          } catch {
            return 'caught';
          }
          return 'unexpected';
        }),
      ).rejects.toThrow(/partial transaction/);
    } finally {
      await pool.query(
        'DROP TRIGGER fail_binding ON surfer_rows.source_binding;DROP FUNCTION surfer_rows.fail_binding()',
      );
    }
    expect(await counts(f.projectId)).toEqual(before);
    expect(
      (await pool.query('SELECT * FROM surfer_rows.space WHERE space_id=$1', [f.projectId])).rows,
    ).toEqual(meta);
    await expect(append(f, c, d)).resolves.toBeDefined();
  });
  it('keeps old replay from reactivating snapshots and reports explicit inactive reads', async () => {
    const f = await setup(),
      first = await publish(f),
      next = await append(f, first.c),
      second = publishCommand(
        next.ref,
        randomUUID(),
        first.p.action === 'PUBLISH_SNAPSHOT' ? first.p.snapshotId : null,
      );
    await bridge.execute(f.request, envelope(second));
    expect((await bridge.execute(f.request, envelope(first.p))).replayed).toBe(true);
    const current = await bridge.readCurrentSnapshot(f.request);
    expect(current.status).toBe('CURRENT');
    if (current.status === 'CURRENT' && second.action === 'PUBLISH_SNAPSHOT')
      expect(current.result.snapshot!.snapshotId).toBe(second.snapshotId);
    if (first.p.action === 'PUBLISH_SNAPSHOT') {
      const old = await bridge.readCurrentSnapshot(f.request, first.p.snapshotId);
      expect(old.status).toBe('CURRENT');
      if (old.status === 'CURRENT') expect(old.result.isActive).toBe(false);
    }
  });
  it('expires row facades and rejects unawaited work or writes in READ mode', async () => {
    const f = await setup(),
      saved = await publish(f),
      before = await counts(f.projectId);
    let escaped: SurferRowsSourceSession | undefined;
    await sessions.withRowsSnapshot(f.request, 'READ', async (s) => {
      escaped = s;
      await expect(s.core.initialize()).rejects.toThrow(/Read-only/);
      await expect(s.bindings.issueCapture(saved.c.basis)).rejects.toThrow(/Read-only/);
    });
    expect(await counts(f.projectId)).toEqual(before);
    await expect(
      escaped!.core.lookupInput(saved.c.basis.coreBasis.inputs[0]!.inputId),
    ).rejects.toThrow(/expired/);
    await expect(escaped!.bindings.binding(saved.ref)).rejects.toThrow(/expired/);
    const g = await setup();
    let pending: Promise<unknown> | undefined;
    await expect(
      sessions.withRowsSnapshot(g.request, 'WRITE', async (s) => {
        pending = s.core.initialize();
        pending.catch(() => undefined);
        return 'not awaited';
      }),
    ).rejects.toThrow(/unawaited/);
    await pending?.catch(() => undefined);
    expect(
      (
        await pool.query('SELECT count(*)::int n FROM surfer_rows.space WHERE space_id=$1', [
          g.projectId,
        ])
      ).rows[0]!.n,
    ).toBe(0);
  });
  it('allows member READ validation while requiring owner authority for all new writes', async () => {
    const f = await setup();
    await publish(f);
    await pool.query(
      'UPDATE auth.project_memberships SET is_owner=false WHERE principal_id=$1 AND project_id=$2',
      [principalId, f.projectId],
    );
    expect((await bridge.readCurrentSnapshot(f.request)).status).toBe('CURRENT');
    await expect(capture(f)).rejects.toMatchObject({ code: 'POLICY_DENIED' });
  });
  it('issues scoped rule footprints while retaining unverified semantic status', async () => {
    const f = await setup(),
      c = await bridge.captureRule(f.request, {
        schemaVersion: '2.0.0',
        sourceIds: [f.sourceRecord.sourceId],
        artifacts: [],
        queries: [{ kind: 'EXPLICIT_SOURCE_SET', sourceIds: [f.sourceRecord.sourceId] }],
      }),
      d: SurferArtifactDraft = {
        ...draft(c),
        kind: 'RULE',
        origin: 'INDUCTION',
        domain: 'surfer.scoped-rule-memory.v1',
      };
    const saved = await append(f, c, d);
    await bridge.execute(f.request, envelope(publishCommand(saved.ref)));
    const read = await bridge.readCurrentSnapshot(f.request);
    expect(read.status).toBe('CURRENT');
    if (read.status === 'CURRENT')
      expect(read.result.artifacts[0]!.semanticAssessment).toBe('NOT_EVALUATED');
  });
});
