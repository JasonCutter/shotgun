import { readFile, readdir } from 'node:fs/promises';
import { parse } from 'dotenv';
import { Client, type QueryResultRow } from 'pg';

const coreRelations = [
  'project_admin.projects',
  'asset.original_assets',
  'asset.source_versions',
  'source_product.intake_submissions',
  'source_product.intake_submission_items',
  'evidence.spans',
  'vp.assertions',
  'vp.relations',
  'vp.history_events',
  'vp.decision_receipts',
  'vp.relation_jobs',
  'vp.relation_provider_calls',
  'frontend_ask.answer_runs',
  'frontend_ask.answer_run_attempts',
  'frontend_ask.statements',
  'frontend_ask.citations',
  'surfer_rows.route',
  'surfer_knowledge.space_state',
  'surfer_intake.job',
  'surfer_meaning.job',
] as const;

const queueColumns = [
  ['frontend_ask.answer_runs', 'state'],
  ['vp.relation_jobs', 'status'],
  ['surfer_rows.route', 'mode'],
  ['surfer_intake.job', 'state'],
  ['surfer_meaning.job', 'state'],
] as const;

const rights = ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'TRIGGER'] as const;

async function preflight(envFile: string) {
  const settings = parse(await readFile(envFile));
  const configuredUrl = settings.DATABASE_URL;
  if (!configuredUrl) throw new Error('A DATABASE_URL is required in the selected environment file.');
  const url = new URL(configuredUrl);
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))
    throw new Error('This U4 preflight targets the local Shotgun database.');
  const client = new Client({
    connectionString: configuredUrl,
    application_name: 'shotgun-u4-read-only-preflight',
    connectionTimeoutMillis: 5_000,
    query_timeout: 20_000,
  });
  await client.connect();
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await client.query("SET LOCAL statement_timeout='15s'");
    await client.query("SET LOCAL lock_timeout='3s'");
    const rows = async <T extends QueryResultRow>(sql: string, values?: unknown[]) =>
      (await client.query<T>(sql, values)).rows;
    const [identity] = await rows<{
      transactionReadOnly: string; version: string; superuser: boolean; bypassRls: boolean;
      schemaOwner: boolean; runtimeRoleUsable: boolean; usernameIsRuntime: boolean;
      runtimeGrantForErasure: boolean | null;
    }>(`
      SELECT current_setting('transaction_read_only') AS "transactionReadOnly",
        current_setting('server_version_num') AS version, r.rolsuper AS superuser, r.rolbypassrls AS "bypassRls",
        pg_has_role(current_user, to_regrole('shotgun_schema_owner'), 'MEMBER') AS "schemaOwner",
        pg_has_role(current_user, to_regrole('shotgun_runtime'), 'USAGE') AS "runtimeRoleUsable",
        (current_user = 'shotgun_runtime') AS "usernameIsRuntime",
        has_function_privilege(to_regrole('shotgun_runtime'), to_regprocedure('vp.t3_erase_project(text,uuid)'), 'EXECUTE')
          AS "runtimeGrantForErasure"
      FROM pg_roles r WHERE r.rolname=current_user`);
    if (identity?.transactionReadOnly !== 'on')
      throw new Error('The database did not enter a read-only transaction.');

    const applied = (await rows<{ name: string }>('SELECT name FROM runtime.schema_migrations ORDER BY name'))
      .map(({ name }) => name);
    const expected = (await readdir(new URL('../db/migrations/', import.meta.url)))
      .filter((file) => /^\d+_.*\.sql$/u.test(file)).sort();
    const relationInfo = await rows<{ name: string; available: boolean }>(`
      SELECT name, to_regclass(name) IS NOT NULL AS available
      FROM unnest($1::text[]) AS objects(name)`, [[...coreRelations]]);
    const available = new Set(relationInfo.filter((table) => table.available).map(({ name }) => name));
    const counts: Record<string, string> = {};
    const fingerprints: Record<string, string> = {};
    for (const table of coreRelations) {
      if (!available.has(table)) continue;
      const [row] = await rows<{ count: string; digest: string }>(`
        SELECT count(*)::text AS count,
          encode(sha256(convert_to(coalesce(string_agg(row_digest,'' ORDER BY row_digest),''), 'UTF8')), 'hex') AS digest
        FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')), 'hex') AS row_digest
          FROM ${table} AS t) AS recorded`);
      counts[table] = row!.count;
      fingerprints[table] = row!.digest;
    }
    const queues: Record<string, { state: string; count: string }[]> = {};
    for (const [table, column] of queueColumns) {
      if (!available.has(table)) continue;
      queues[table] = await rows<{ state: string; count: string }>(
        'SELECT ' + column + ' AS state, count(*)::text AS count FROM ' + table + ' GROUP BY 1 ORDER BY 1',
      );
    }
    const privileges = await rows<{
      object: string; privilege: string; configuredLogin: boolean; sharedRuntime: boolean;
    }>(`
      SELECT n.nspname || '.' || c.relname AS object, p.privilege,
        has_table_privilege(c.oid, p.privilege) AS "configuredLogin",
        has_table_privilege(to_regrole('shotgun_runtime'), c.oid, p.privilege) AS "sharedRuntime"
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      CROSS JOIN unnest($1::text[]) AS p(privilege)
      WHERE n.nspname='vp' AND c.relkind IN ('r','p','v','m')
        AND (has_table_privilege(c.oid, p.privilege)
          OR has_table_privilege(to_regrole('shotgun_runtime'), c.oid, p.privilege))
      ORDER BY object, p.privilege`, [[...rights]]);
    const sessions = await rows<{ state: string; count: string }>(`
      SELECT coalesce(state, 'unknown') AS state, count(*)::text AS count FROM pg_stat_activity
      WHERE datname=current_database() AND backend_type='client backend' AND pid<>pg_backend_pid()
      GROUP BY 1 ORDER BY 1`);

    return {
      schema: 'surfer-u4-read-only-preflight-v1',
      checkedAt: new Date().toISOString(),
      identity,
      databaseMatchesConfiguredTarget: true,
      migrations: {
        latestApplied: applied.at(-1) ?? null,
        countApplied: applied.length,
        pendingForCandidate: expected.filter((file) => !applied.includes(file)),
        notInCandidate: applied.filter((file) => !expected.includes(file)),
      },
      counts,
      fingerprints,
      missingRelations: coreRelations.filter((table) => !available.has(table)),
      queues,
      privileges,
      otherClientSessions: sessions,
    };
  } finally {
    await client.query('ROLLBACK').catch(() => {});
    await client.end();
  }
}

try {
  const envFile = process.argv[2];
  if (!envFile || process.argv.length !== 3)
    throw new Error('Usage: node --import tsx scripts/surfer-u4-readiness.ts <env-file>');
  console.log(JSON.stringify(await preflight(envFile), null, 2));
} catch (error) {
  // PostgreSQL errors can include connection and database identifiers. Keep the operator report bounded.
  const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined;
  console.error(typeof code === 'string' && /^[A-Z0-9_]{1,35}$/u.test(code)
    ? 'U4 read-only preflight failed (' + code + ').' : 'U4 read-only preflight failed.');
  process.exitCode = 1;
}
