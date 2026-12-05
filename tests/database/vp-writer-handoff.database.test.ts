import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { Pool, type PoolClient } from 'pg';
import { expect, it } from 'vitest';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import {
  answerCitations,
  createVPFullApplicationFixture,
  waitForProduct,
} from '../helpers/vp-full-application-fixture.js';

const privileges = ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'TRIGGER'] as const;
const maintenance = 'vp.refresh_search_statistics()';

async function isolatedHandoff(databaseUrl: string, admin: Pool, roles: readonly [string, string]) {
  const original = new URL(databaseUrl);
  const {
    rows: [identity],
  } = await admin.query<{ database: string }>('SELECT current_database() AS database');
  if (
    !['127.0.0.1', 'localhost', '[::1]'].includes(original.hostname) ||
    !/^shotgun_test_iso_[a-z0-9_]+$/u.test(identity?.database ?? '') ||
    original.pathname !== '/' + identity?.database
  )
    throw new Error('VP writer rehearsal requires the disposable local test database.');
  const connections = [];
  for (const role of roles) {
    const password = randomBytes(24).toString('hex');
    await admin.query(
      'CREATE ROLE ' +
        role +
        ' LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE ' +
        "INHERIT NOREPLICATION NOBYPASSRLS PASSWORD '" +
        password +
        "'",
    );
    await admin.query('GRANT shotgun_runtime TO ' + role + ' WITH SET FALSE');
    const url = new URL(original);
    url.username = role;
    url.password = password;
    connections.push(url.toString());
  }
  const { rows: grants } = await admin.query<{
    object: string;
    privilege: (typeof privileges)[number];
  }>(
    `
    SELECT format('%I.%I', n.nspname, c.relname) AS object, kind.privilege
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      CROSS JOIN LATERAL aclexplode(c.relacl) a
      JOIN pg_roles r ON r.oid=a.grantee
      CROSS JOIN LATERAL (SELECT a.privilege_type AS privilege) kind
     WHERE n.nspname='vp' AND c.relkind IN ('r','p','v','m') AND r.rolname='shotgun_runtime'
       AND kind.privilege=ANY($1::text[])
     ORDER BY 1,2`,
    [[...privileges]],
  );
  const writes = [
    ...new Set(
      grants.filter(({ privilege }) => privilege !== 'SELECT').map(({ object }) => object),
    ),
  ];
  const reads = [
    ...new Set(
      grants.filter(({ privilege }) => privilege === 'SELECT').map(({ object }) => object),
    ),
  ];
  expect(writes).toEqual(
    expect.arrayContaining([
      'vp.assertions',
      'vp.relations',
      'vp.history_events',
      'vp.relation_jobs',
      'vp.relation_provider_calls',
    ]),
  );
  expect(reads).toEqual(expect.arrayContaining(['vp.current_assertions', 'vp.current_relations']));
  async function move(from: string, to: string) {
    const client = await admin.connect();
    try {
      await client.query('BEGIN');
      await client.query("SET LOCAL lock_timeout='8s'");
      await client.query('LOCK TABLE ' + writes.join(', ') + ' IN ACCESS EXCLUSIVE MODE');
      for (const { object, privilege } of grants) {
        await client.query('REVOKE ' + privilege + ' ON TABLE ' + object + ' FROM ' + from);
        await client.query('GRANT ' + privilege + ' ON TABLE ' + object + ' TO ' + to);
      }
      await client.query('REVOKE EXECUTE ON FUNCTION ' + maintenance + ' FROM ' + from);
      await client.query('GRANT EXECUTE ON FUNCTION ' + maintenance + ' TO ' + to);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
  await move('shotgun_runtime', roles[0]);
  return { grants, connections, move, reads, writes };
}

const citationId = (citation: ReturnType<typeof answerCitations>[number]) => [
  citation.sourceId,
  citation.sourceVersionId,
  citation.evidenceId,
];

it('hands live VP reads and writes to Surfer, drains an in-flight Ask and preserves history on rollback', async () => {
  const suffix = randomBytes(6).toString('hex');
  const roles = ['vp_old_' + suffix, 'surfer_new_' + suffix] as const;
  let handoff: Awaited<ReturnType<typeof isolatedHandoff>> | undefined;
  let roleCleanup: Pool | undefined;
  let app: Awaited<ReturnType<typeof createVPFullApplicationFixture>> | undefined;
  const clients: Pool[] = [];
  try {
    app = await createVPFullApplicationFixture({
      runtimeDatabaseUrl: async (url, admin) => {
        const managementUrl = new URL(url);
        managementUrl.pathname = '/postgres';
        roleCleanup = new Pool({ connectionString: managementUrl.toString() });
        handoff = await isolatedHandoff(url, admin, roles);
        return handoff.connections[0]!;
      },
    });
    const f = app;
    const h = handoff!;
    const [old, surfer] = h.connections.map((connectionString) => {
      const pool = new Pool({ connectionString });
      clients.push(pool);
      return pool;
    }) as [Pool, Pool];

    const audit = async (connection: Pool, login: string, mayWrite: boolean) => {
      const {
        rows: [role],
      } = await connection.query(
        `
        SELECT current_user AS login, session_user AS authenticated, r.rolsuper, r.rolbypassrls,
          pg_has_role(current_user, 'shotgun_schema_owner', 'MEMBER') AS owns_schema,
          has_function_privilege('vp.t3_erase_project(text,uuid)', 'EXECUTE') AS can_erase,
          has_function_privilege($1, 'EXECUTE') AS can_refresh
        FROM pg_roles r WHERE r.rolname=current_user`,
        [maintenance],
      );
      expect(role).toEqual({
        login,
        authenticated: login,
        rolsuper: false,
        rolbypassrls: false,
        owns_schema: false,
        can_erase: false,
        can_refresh: mayWrite,
      });
      const { rows } = await connection.query<{
        object: string;
        privilege: string;
        allowed: boolean;
      }>(
        `
        SELECT format('%I.%I',n.nspname,c.relname) AS object, kind.privilege,
               has_table_privilege(c.oid, kind.privilege) AS allowed
        FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        CROSS JOIN unnest($1::text[]) AS kind(privilege)
        WHERE n.nspname='vp' AND c.relkind IN ('r','p','v','m')
        ORDER BY 1,2`,
        [[...privileges]],
      );
      expect(
        rows
          .filter(({ allowed }) => allowed)
          .map(({ object, privilege }) => ({ object, privilege })),
      ).toEqual(mayWrite ? h.grants : []);
      if (!mayWrite) {
        for (const view of ['vp.current_assertions', 'vp.current_relations']) {
          await expect(
            connection.query('SELECT * FROM ' + view + ' LIMIT 0'),
          ).rejects.toMatchObject({ code: '42501' });
        }
        await expect(
          connection.query('INSERT INTO vp.assertions SELECT * FROM vp.assertions WHERE false'),
        ).rejects.toMatchObject({ code: '42501' });
        await expect(
          connection.query(
            'UPDATE vp.relation_jobs SET policy_revision=policy_revision WHERE false',
          ),
        ).rejects.toMatchObject({ code: '42501' });
        await expect(connection.query('SELECT ' + maintenance)).rejects.toMatchObject({
          code: '42501',
        });
      }
    };

    const provenance = async (connection: Pool) => {
      const { rows } = await connection.query(
        `
        SELECT a.assertion_id, a.source_id, a.source_version_id, a.evidence_id, a.access_scope,
               a.sensitivity, e.quote, h.epoch
          FROM vp.assertions a JOIN evidence.spans e USING(project_id,source_id,source_version_id,evidence_id)
          JOIN vp.history_events h USING(project_id,assertion_id)
          WHERE a.project_id=$1 AND h.event_kind='DIRECT_ASSERTION_RECORDED' ORDER BY a.assertion_id`,
        [f.projectId],
      );
      return rows;
    };
    const readFrozen = async (connection: Pool | PoolClient) => {
      const {
        rows: [snapshot],
      } = await connection.query(`
        SELECT jsonb_build_object(
         'assertions',(SELECT jsonb_agg(to_jsonb(a) ORDER BY assertion_id) FROM vp.assertions a),
         'relations',(SELECT jsonb_agg(to_jsonb(r) ORDER BY relation_id) FROM vp.relations r),
         'decisions',(SELECT jsonb_agg(to_jsonb(d) ORDER BY decision_id) FROM vp.decision_receipts d),
         'history',(SELECT jsonb_agg(to_jsonb(h) ORDER BY epoch) FROM vp.history_events h),
         'jobs',(SELECT jsonb_agg(to_jsonb(j) ORDER BY job_id) FROM vp.relation_jobs j),
         'calls',(SELECT jsonb_agg(to_jsonb(c) ORDER BY to_jsonb(c)::text) FROM vp.relation_provider_calls c),
         'answers',(SELECT jsonb_agg(to_jsonb(a) ORDER BY answer_run_id) FROM frontend_ask.answer_runs a),
         'statements',(SELECT jsonb_agg(to_jsonb(s) ORDER BY statement_id) FROM frontend_ask.statements s),
         'citations',(SELECT jsonb_agg(to_jsonb(c) ORDER BY citation_id) FROM frontend_ask.citations c)
        ) AS lineage`);
      return surferDigest(snapshot.lineage);
    };
    const jobBinding = async (sourceVersionId: string) =>
      waitForProduct(
        async () => {
          const {
            rows: [row],
          } = await f.pool.query(
            `
        SELECT c.global_claim_id, c.semantic_attempt_id, j.job_id
          FROM vp.relation_provider_calls c JOIN vp.relation_jobs j USING(project_id,job_id)
          JOIN vp.assertions a ON a.project_id=j.project_id
         WHERE j.project_id=$1 AND a.source_version_id=$2
           AND a.assertion_id IN (j.left_assertion_id,j.right_assertion_id)
           AND c.global_claim_id IS NOT NULL AND c.semantic_attempt_id IS NOT NULL
           AND j.status='COMPLETED' LIMIT 1`,
            [f.projectId, sourceVersionId],
          );
          return row;
        },
        'bound VP relation processed by current application',
        85_000,
      ).catch(async (error: unknown) => {
        const jobs = await f.pool.query(
          'SELECT status, count(*) FROM vp.relation_jobs GROUP BY status',
        );
        const counts = await f.pool.query('SELECT count(*) FROM vp.assertions');
        throw new Error(
          JSON.stringify({
            jobs: jobs.rows,
            assertions: counts.rows[0]?.count,
            calls: f.calls.map(({ kind }) => kind),
          }),
          { cause: error },
        );
      });

    await audit(old, roles[0], true);
    await audit(surfer, roles[1], false);
    const question = 'What are the quasar archive count and access conditions?';
    const a = await f.submit('The quasar archive contains 42 records.', 'A.txt');
    const b = await f.submit('Only licensed users can access the quasar archive.', 'B.txt');
    const originalAnswer = await f.ask(question);
    await jobBinding(b.sourceVersionId);
    const originalCites = answerCitations(originalAnswer).map(citationId).sort();
    expect(originalCites.some(([, version]) => version === a.sourceVersionId)).toBe(true);
    expect(originalCites.some(([, version]) => version === b.sourceVersionId)).toBe(true);
    const answerGate = f.holdNextAnswer();
    const inFlightId = await f.startAsk('Who is allowed to access the quasar archive?');
    await answerGate.entered;
    const drained = f.stop();
    answerGate.release();
    await drained;
    const attemptsFor = async () =>
      (
        await f.pool.query<{ count: number }>(
          'SELECT count(*)::int AS count FROM frontend_ask.answer_run_attempts WHERE answer_run_id=$1',
          [inFlightId],
        )
      ).rows[0]?.count;
    expect(await attemptsFor()).toBe(1);
    const inherited = await provenance(old);
    expect(inherited.length).toBeGreaterThanOrEqual(2);
    const before = await readFrozen(old);
    await h.move(roles[0], roles[1]);
    await audit(old, roles[0], false);
    await audit(surfer, roles[1], true);
    expect(await readFrozen(surfer)).toBe(before);
    expect(await provenance(surfer)).toEqual(inherited);
    await f.restart(undefined, h.connections[1]!);
    const continued = await f.getAnswer(inFlightId);
    expect(continued.state).toBe('SUCCEEDED');
    expect(
      answerCitations(continued).some((citation) => citation.sourceVersionId === b.sourceVersionId),
    ).toBe(true);
    expect(await attemptsFor()).toBe(1);
    const sameQuestion = await f.ask(question);
    expect(answerCitations(sameQuestion).map(citationId).sort()).toEqual(originalCites);
    const c = await f.submit('Licensed users may use the quasar archive on weekdays.', 'C.txt');
    const citedAfter = await f.ask(
      'When may licensed users access the quasar archive on weekdays?',
    );
    expect(answerCitations(citedAfter).some((x) => x.sourceVersionId === c.sourceVersionId)).toBe(
      true,
    );
    const newBinding = await jobBinding(c.sourceVersionId);
    await f.stop();
    const appended = await provenance(surfer);
    expect(appended.some(({ source_version_id }) => source_version_id === c.sourceVersionId)).toBe(
      true,
    );
    expect(
      appended.filter(({ source_version_id }) => source_version_id !== c.sourceVersionId),
    ).toEqual(inherited);
    const beforeRollback = await readFrozen(surfer);
    await h.move(roles[1], roles[0]);
    await audit(surfer, roles[1], false);
    await audit(old, roles[0], true);
    expect(await readFrozen(old)).toBe(beforeRollback);
    expect(await provenance(old)).toEqual(appended);
    await f.restart(undefined, h.connections[0]!);
    expect((await f.getAnswer(originalAnswer.answerRunId)).statements).toEqual(
      originalAnswer.statements,
    );
    const d = await f.submit('The quasar archive help desk publishes a monthly report.', 'D.txt');
    await f.ask(question);
    await jobBinding(d.sourceVersionId);
    expect(
      (await provenance(old)).some(
        ({ source_version_id }) => source_version_id === d.sourceVersionId,
      ),
    ).toBe(true);
    f.assertNoLiveEgress();
    if (process.env.SHOTGUN_VP_HANDOFF_EVIDENCE)
      await writeFile(
        process.env.SHOTGUN_VP_HANDOFF_EVIDENCE,
        JSON.stringify(
          {
            grantCount: h.grants.length,
            writeObjects: h.writes,
            readObjects: h.reads,
            oldReadsFenced: true,
            surrogateReadsFencedAfterRollback: true,
            inFlightAsk: { state: continued.state, attempts: await attemptsFor() },
            historicalCitations: originalCites.length,
            before,
            beforeRollback,
            provenanceBefore: inherited.length,
            provenanceAfter: appended.length,
            durableRelationClaimAndAttempt:
              !!newBinding.global_claim_id && !!newBinding.semantic_attempt_id,
            oldWritesFenced: true,
            surrogateWritesFencedAfterRollback: true,
            historyPreserved: true,
            liveEgress: 0,
          },
          null,
          2,
        ) + '\n',
      );
  } finally {
    await Promise.all(clients.map((client) => client.end()));
    try {
      await app?.cleanup();
    } finally {
      if (roleCleanup) {
        try {
          for (const role of roles) await roleCleanup.query('DROP ROLE IF EXISTS ' + role);
        } finally {
          await roleCleanup.end();
        }
      }
    }
  }
}, 300_000);
