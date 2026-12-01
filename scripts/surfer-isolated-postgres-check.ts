/** Starts and removes only its own disposable, bounded PostgreSQL container. Never loads .env. */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const database = 'shotgun_test_surfer';
const rootRenewal = process.argv[2] === '--root-renewal';
const operator = process.argv[2] === '--operator';
const bootstrap = process.argv[2] === '--bootstrap';
const registration = process.argv[2] === '--registration';
const appRuntime = process.argv[2] === '--app-runtime';
const accountRuntime = process.argv[2] === '--account-runtime';
const sourceClock = process.argv[2] === '--source-clock';
const intake = process.argv[2] === '--intake';
const documentWork = process.argv[2] === '--document-work';
const ruleUi = process.argv[2] === '--rule-ui';
const guided = process.argv[2] === '--guided';
const routing = process.argv[2] === '--routing';
const cutover = process.argv[2] === '--cutover';
const rowSource = process.argv[2] === '--row-source';
const knowledgeRows = process.argv[2] === '--knowledge-rows';
const historyArchive = process.argv[2] === '--history-archive';
const ruleLoad = process.argv[2] === '--rule-load';
const readonlySession = process.argv[2] === '--readonly-session';
const ruleReadProfile = process.argv[2] === '--rule-read-profile';
const empiricalMiss = process.argv[2] === '--empirical-miss';
const missDiagnostic = process.argv[2] === '--empirical-miss-diagnostic';
const sourceBridge = process.argv[2] === '--source-bridge';
const sourceV2 = process.argv[2] === '--source-v2';
const cognition = process.argv[2] === '--cognition';
const provider = process.argv[2] === '--provider';
const authority = process.argv[2] === '--authority';
const authorityLegacy = process.argv[2] === '--authority-legacy';
const semanticRun = process.argv[2] === '--semantic-run';
const controls = process.argv[2] === '--runtime-controls';
const structure = process.argv[2] === '--structure';
const clause = process.argv[2] === '--clause';
const directive = process.argv[2] === '--directive';
const unlimited = process.argv[2] === '--unlimited';
const memory = process.argv[2] === '--memory';
const natural = process.argv[2] === '--natural';
const documentMemory = process.argv[2] === '--document-memory';
const memoryRefresh = process.argv[2] === '--memory-refresh';
const batchRefresh = process.argv[2] === '--batch-refresh';
const refreshDiscovery = process.argv[2] === '--refresh-discovery';
const refreshWork = process.argv[2] === '--refresh-work';
const refreshProfile = process.argv[2] === '--refresh-profile';
const chainDiagnostic = process.argv[2] === '--chain-diagnostic';
const chain = process.argv[2] === '--chain';
const replacementDiagnostic = process.argv[2] === '--replacement-diagnostic';
const replacement = process.argv[2] === '--replacement';
const ruleReview = process.argv[2] === '--rule-review';
const ruleMemory = process.argv[2] === '--rule-memory';
const boundedDiagnostic = process.argv[2] === '--bounded-diagnostic';
const boundedInduction = process.argv[2] === '--bounded-induction';
const inductionSchema = process.argv[2] === '--induction-schema';
const inductionFeedback = process.argv[2] === '--induction-feedback';
const induction = process.argv[2] === '--induction';
const reconcile = process.argv[2] === '--reconcile';
const aggregateSession = process.argv[2] === '--aggregate-session';
const sourceWorkload =
  operator ||
  bootstrap ||
  rootRenewal ||
  registration ||
  appRuntime ||
  accountRuntime ||
  sourceClock ||
  intake ||
  documentWork ||
  ruleUi ||
  guided ||
  routing ||
  cutover ||
  rowSource ||
  knowledgeRows ||
  historyArchive ||
  sourceBridge ||
  sourceV2 ||
  cognition ||
  provider ||
  authority ||
  authorityLegacy ||
  semanticRun ||
  controls ||
  structure ||
  clause ||
  directive ||
  unlimited ||
  memory ||
  natural ||
  documentMemory ||
  memoryRefresh ||
  batchRefresh ||
  refreshDiscovery ||
  refreshWork ||
  refreshProfile ||
  aggregateSession ||
  reconcile ||
  induction ||
  inductionFeedback ||
  inductionSchema ||
  boundedInduction ||
  boundedDiagnostic ||
  ruleMemory ||
  ruleReview ||
  replacement ||
  replacementDiagnostic ||
  chain ||
  chainDiagnostic ||
  empiricalMiss ||
  missDiagnostic ||
  ruleReadProfile ||
  readonlySession ||
  ruleLoad;
const execution = process.argv[2] === '--execution';
if (
  process.argv.length > (sourceWorkload || execution ? 3 : 2) ||
  (process.argv[2] && !sourceWorkload && !execution)
)
  throw new Error('Unsupported isolated test arguments.');
const image = sourceWorkload
  ? 'pgvector/pgvector@sha256:ccc6e83d6e35e931dc7c5def2022729d5a6c370318d099181995567ff1fb4d6b'
  : 'postgres@sha256:57c72fd2a128e416c7fcc499958864df5301e940bca0a56f58fddf30ffc07777';
const output = path.resolve(
  rootRenewal
    ? '.data/surfer-root-renewal-postgres'
    : operator
      ? '.data/surfer-operator-postgres'
      : bootstrap
        ? '.data/surfer-bootstrap-postgres'
        : registration
          ? '.data/surfer-registration-postgres'
          : appRuntime
            ? '.data/surfer-app-runtime-postgres'
            : accountRuntime
              ? '.data/surfer-account-runtime-postgres'
              : sourceClock
                ? '.data/surfer-source-clock-postgres'
                : intake
                  ? '.data/surfer-intake-postgres'
                  : documentWork
                    ? '.data/surfer-document-work-postgres'
                    : ruleUi
                      ? '.data/surfer-rule-ui-postgres'
                      : guided
                        ? '.data/surfer-guided-postgres'
                        : routing
                          ? '.data/surfer-routing-postgres'
                          : cutover
                            ? '.data/surfer-cutover-postgres'
                            : rowSource
                              ? '.data/surfer-row-source-postgres'
                              : knowledgeRows
                                ? '.data/surfer-knowledge-rows-postgres'
                                : historyArchive
                                  ? '.data/surfer-history-postgres'
                                  : ruleLoad
                                    ? '.data/surfer-rule-load-postgres'
                                    : readonlySession
                                      ? '.data/surfer-readonly-session-postgres'
                                      : ruleReadProfile
                                        ? '.data/surfer-rule-read-profile-postgres'
                                        : empiricalMiss
                                          ? '.data/surfer-empirical-miss-postgres'
                                          : missDiagnostic
                                            ? '.data/surfer-empirical-miss-diagnostic-postgres'
                                            : chainDiagnostic
                                              ? '.data/surfer-chain-diagnostic-postgres'
                                              : chain
                                                ? '.data/surfer-chain-postgres'
                                                : replacementDiagnostic
                                                  ? '.data/surfer-replacement-diagnostic-postgres'
                                                  : replacement
                                                    ? '.data/surfer-replacement-postgres'
                                                    : ruleReview
                                                      ? '.data/surfer-rule-review-postgres'
                                                      : ruleMemory
                                                        ? '.data/surfer-rule-memory-postgres'
                                                        : boundedDiagnostic
                                                          ? '.data/surfer-bounded-diagnostic-postgres'
                                                          : boundedInduction
                                                            ? '.data/surfer-bounded-induction-postgres'
                                                            : inductionSchema
                                                              ? '.data/surfer-induction-schema-postgres'
                                                              : inductionFeedback
                                                                ? '.data/surfer-induction-feedback-postgres'
                                                                : induction
                                                                  ? '.data/surfer-induction-postgres'
                                                                  : reconcile
                                                                    ? '.data/surfer-reconcile-postgres'
                                                                    : aggregateSession
                                                                      ? '.data/surfer-aggregate-session-postgres'
                                                                      : refreshProfile
                                                                        ? '.data/surfer-refresh-profile-postgres'
                                                                        : refreshWork
                                                                          ? '.data/surfer-refresh-work-postgres'
                                                                          : refreshDiscovery
                                                                            ? '.data/surfer-refresh-discovery-postgres'
                                                                            : batchRefresh
                                                                              ? '.data/surfer-batch-refresh-postgres'
                                                                              : memoryRefresh
                                                                                ? '.data/surfer-refresh-postgres'
                                                                                : documentMemory
                                                                                  ? '.data/surfer-document-postgres'
                                                                                  : natural
                                                                                    ? '.data/surfer-natural-postgres'
                                                                                    : memory
                                                                                      ? '.data/surfer-memory-postgres'
                                                                                      : unlimited
                                                                                        ? '.data/surfer-unlimited-postgres'
                                                                                        : directive
                                                                                          ? '.data/surfer-directive-postgres'
                                                                                          : clause
                                                                                            ? '.data/surfer-clause-postgres'
                                                                                            : structure
                                                                                              ? '.data/surfer-structure-postgres'
                                                                                              : controls
                                                                                                ? '.data/surfer-runtime-controls-postgres'
                                                                                                : semanticRun
                                                                                                  ? '.data/surfer-semantic-run-postgres'
                                                                                                  : authorityLegacy
                                                                                                    ? '.data/surfer-account-legacy'
                                                                                                    : authority
                                                                                                      ? '.data/surfer-account-authority'
                                                                                                      : provider
                                                                                                        ? '.data/surfer-provider-postgres'
                                                                                                        : cognition
                                                                                                          ? '.data/surfer-cognition-postgres'
                                                                                                          : sourceV2
                                                                                                            ? '.data/surfer-source-v2'
                                                                                                            : sourceBridge
                                                                                                              ? '.data/surfer-source-bridge'
                                                                                                              : execution
                                                                                                                ? '.data/surfer-execution-postgres'
                                                                                                                : '.data/surfer-knowledge-postgres',
);
await mkdir(output, { recursive: true });
let containerId: string | undefined;
let exitCode = 1;
const evidence: Record<string, unknown> = {
  schema: 'surfer-isolated-postgres-run-v1',
  startedAt: new Date().toISOString(),
  image,
  resourceLimits: { cpus: 1, memoryMiB: 512, pids: 128 },
  postgresMaxConnections: authorityLegacy ? 100 : 20,
  productionDatabaseRead: false,
  productionChanged: false,
};
try {
  containerId = execFileSync(
    'docker',
    [
      'run',
      '--detach',
      '--rm',
      '--pull=never',
      '--cpus=1',
      '--memory=512m',
      '--pids-limit=128',
      '--label',
      'shotgun.surfer.isolated-test=true',
      '--publish',
      '127.0.0.1::5432',
      '--env',
      'POSTGRES_USER=surfer_test',
      '--env',
      `POSTGRES_DB=${database}`,
      '--env',
      'POSTGRES_PASSWORD=surfer_ephemeral_test_only',
      image,
      '-c',
      `max_connections=${authorityLegacy ? 100 : 20}`,
      '-c',
      'shared_buffers=32MB',
    ],
    { encoding: 'utf8', timeout: 20_000, windowsHide: true },
  ).trim();
  if (!/^[a-f0-9]{64}$/.test(containerId))
    throw new Error('Unexpected isolated container identity.');
  evidence.containerId = containerId;
  let ready = false;
  for (let attempt = 0; attempt < 40; attempt++) {
    if (
      spawnSync(
        'docker',
        [
          'exec',
          containerId,
          'pg_isready',
          '-h',
          '127.0.0.1',
          '-U',
          'surfer_test',
          '-d',
          database,
        ],
        { stdio: 'ignore', timeout: 5000, windowsHide: true },
      ).status === 0
    ) {
      ready = true;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  if (!ready) throw new Error('Isolated PostgreSQL did not become ready.');
  const mapping = execFileSync('docker', ['port', containerId, '5432/tcp'], {
    encoding: 'utf8',
    windowsHide: true,
  }).trim();
  const match = /^127\.0\.0\.1:(\d+)$/.exec(mapping);
  if (!match) throw new Error('Unexpected isolated PostgreSQL binding.');
  const isolatedUrl = `postgresql://surfer_test:surfer_ephemeral_test_only@127.0.0.1:${match[1]}/${database}`;
  if (authorityLegacy) {
    execFileSync(
      'docker',
      [
        'exec',
        containerId,
        'psql',
        '-h',
        '127.0.0.1',
        '-U',
        'surfer_test',
        '-d',
        database,
        '-v',
        'ON_ERROR_STOP=1',
        '-c',
        'CREATE DATABASE shotgun_test_surfer_parent',
      ],
      { encoding: 'utf8', windowsHide: true, timeout: 10000 },
    );
    evidence.dotenvDisabled = true;
  }
  const test = spawnSync(
    process.execPath,
    [
      'node_modules/vitest/vitest.mjs',
      'run',
      '--exclude',
      'docs/**',
      rootRenewal
        ? 'tests/database/surfer-root-renewal.database.test.ts'
        : operator
          ? 'tests/database/surfer-operator.database.test.ts'
          : bootstrap
            ? 'tests/database/surfer-bootstrap.database.test.ts'
            : registration
              ? 'tests/database/surfer-registration.database.test.ts'
              : appRuntime
                ? 'tests/database/surfer-app-runtime.database.test.ts'
                : accountRuntime
                  ? 'tests/database/surfer-account-runtime.database.test.ts'
                  : sourceClock
                    ? 'tests/database/surfer-source-clock.database.test.ts'
                    : intake
                      ? 'tests/database/surfer-intake.database.test.ts'
                      : documentWork
                        ? 'tests/database/surfer-document-work.database.test.ts'
                        : ruleUi
                          ? 'tests/database/surfer-rule-ui.database.test.ts'
                          : guided
                            ? 'tests/database/surfer-guided.database.test.ts'
                            : routing
                              ? 'tests/database/surfer-routing.database.test.ts'
                              : cutover
                                ? 'tests/database/surfer-cutover.database.test.ts'
                                : rowSource
                                  ? 'tests/database/surfer-row-source.database.test.ts'
                                  : knowledgeRows
                                    ? 'tests/database/surfer-knowledge-rows.database.test.ts'
                                    : historyArchive
                                      ? 'tests/database/surfer-history.database.test.ts'
                                      : ruleLoad
                                        ? 'tests/database/surfer-rule-load.database.test.ts'
                                        : readonlySession
                                          ? 'tests/database/surfer-readonly-session.database.test.ts'
                                          : ruleReadProfile
                                            ? 'tests/database/surfer-rule-read-profile.database.test.ts'
                                            : empiricalMiss
                                              ? 'tests/database/surfer-empirical-miss.database.test.ts'
                                              : missDiagnostic
                                                ? 'tests/database/surfer-empirical-miss-diagnostic.database.test.ts'
                                                : chainDiagnostic
                                                  ? 'tests/database/surfer-chain-diagnostic.database.test.ts'
                                                  : chain
                                                    ? 'tests/database/surfer-chain.database.test.ts'
                                                    : replacementDiagnostic
                                                      ? 'tests/database/surfer-replacement-diagnostic.database.test.ts'
                                                      : replacement
                                                        ? 'tests/database/surfer-replacement.database.test.ts'
                                                        : ruleReview
                                                          ? 'tests/database/surfer-rule-review.database.test.ts'
                                                          : ruleMemory
                                                            ? 'tests/database/surfer-rule-memory.database.test.ts'
                                                            : boundedDiagnostic
                                                              ? 'tests/database/surfer-bounded-induction-diagnostic.database.test.ts'
                                                              : boundedInduction
                                                                ? 'tests/database/surfer-bounded-induction.database.test.ts'
                                                                : inductionSchema
                                                                  ? 'tests/database/surfer-induction-schema.database.test.ts'
                                                                  : inductionFeedback
                                                                    ? 'tests/database/surfer-induction-feedback.database.test.ts'
                                                                    : induction
                                                                      ? 'tests/database/surfer-induction.database.test.ts'
                                                                      : reconcile
                                                                        ? 'tests/database/surfer-memory-reconcile.database.test.ts'
                                                                        : aggregateSession
                                                                          ? 'tests/database/surfer-aggregate-session.database.test.ts'
                                                                          : refreshProfile
                                                                            ? 'tests/database/surfer-refresh-profile.database.test.ts'
                                                                            : refreshWork
                                                                              ? 'tests/database/surfer-memory-refresh-work.database.test.ts'
                                                                              : refreshDiscovery
                                                                                ? 'tests/database/surfer-memory-refresh-discovery.database.test.ts'
                                                                                : batchRefresh
                                                                                  ? 'tests/database/surfer-memory-batch-refresh.database.test.ts'
                                                                                  : memoryRefresh
                                                                                    ? 'tests/database/surfer-memory-refresh.database.test.ts'
                                                                                    : documentMemory
                                                                                      ? 'tests/database/surfer-document-memory.database.test.ts'
                                                                                      : natural
                                                                                        ? 'tests/database/surfer-memory-language.database.test.ts'
                                                                                        : memory
                                                                                          ? 'tests/database/surfer-directive-memory.database.test.ts'
                                                                                          : unlimited
                                                                                            ? 'tests/database/surfer-unlimited-account.database.test.ts'
                                                                                            : directive
                                                                                              ? 'tests/database/surfer-directive.database.test.ts'
                                                                                              : clause
                                                                                                ? 'tests/database/surfer-clause.database.test.ts'
                                                                                                : structure
                                                                                                  ? 'tests/database/surfer-structure.database.test.ts'
                                                                                                  : controls
                                                                                                    ? 'tests/database/surfer-runtime-controls.database.test.ts'
                                                                                                    : semanticRun
                                                                                                      ? 'tests/database/surfer-semantic-run.database.test.ts'
                                                                                                      : authorityLegacy
                                                                                                        ? 'tests/database/vp-global-relation-budget.database.test.ts'
                                                                                                        : authority
                                                                                                          ? 'tests/database/surfer-account-authority.database.test.ts'
                                                                                                          : provider
                                                                                                            ? 'tests/database/surfer-provider.database.test.ts'
                                                                                                            : cognition
                                                                                                              ? 'tests/database/surfer-cognition.database.test.ts'
                                                                                                              : sourceV2
                                                                                                                ? 'tests/database/surfer-source-v2.database.test.ts'
                                                                                                                : execution
                                                                                                                  ? 'tests/database/surfer-execution-postgres.database.test.ts'
                                                                                                                  : sourceBridge
                                                                                                                    ? 'tests/database/surfer-source-bridge.database.test.ts'
                                                                                                                    : 'tests/database/surfer-knowledge-postgres.database.test.ts',
      '--maxWorkers=1',
      '--fileParallelism=false',
      operator ||
      bootstrap ||
      rootRenewal ||
      registration ||
      appRuntime ||
      accountRuntime ||
      sourceClock ||
      intake ||
      documentWork ||
      ruleUi ||
      guided ||
      routing ||
      cutover ||
      rowSource
        ? '--testTimeout=600000'
        : knowledgeRows ||
            historyArchive ||
            chain ||
            empiricalMiss ||
            missDiagnostic ||
            ruleReadProfile ||
            ruleLoad
          ? '--testTimeout=300000'
          : refreshProfile || chainDiagnostic
            ? '--testTimeout=240000'
            : refreshWork ||
                reconcile ||
                induction ||
                inductionFeedback ||
                inductionSchema ||
                boundedInduction ||
                boundedDiagnostic ||
                ruleMemory ||
                ruleReview ||
                replacement ||
                replacementDiagnostic ||
                chain ||
                chainDiagnostic
              ? '--testTimeout=120000'
              : authorityLegacy ||
                  semanticRun ||
                  unlimited ||
                  memory ||
                  natural ||
                  documentMemory ||
                  memoryRefresh ||
                  batchRefresh ||
                  refreshDiscovery ||
                  refreshWork
                ? '--testTimeout=60000'
                : '--testTimeout=10000',
      sourceWorkload ? '--hookTimeout=60000' : '--hookTimeout=15000',
      '--reporter=json',
      '--reporter=default',
      `--outputFile=${path.join(output, 'tests.json')}`,
    ],
    {
      env: {
        ...process.env,
        SURFER_ISOLATED_DATABASE_URL: isolatedUrl,
        ...(ruleLoad ? { SURFER_ISOLATED_CONTAINER_ID: containerId } : {}),
        ...(authorityLegacy
          ? {
              DATABASE_URL: isolatedUrl,
              TEST_DATABASE_URL: isolatedUrl.replace(
                /\/shotgun_test_surfer$/,
                '/shotgun_test_surfer_parent',
              ),
              DOTENV_CONFIG_PATH: path.join(output, `disabled-${containerId}.env`),
            }
          : {}),
      },
      encoding: 'utf8',
      timeout:
        operator ||
        bootstrap ||
        rootRenewal ||
        registration ||
        appRuntime ||
        accountRuntime ||
        sourceClock ||
        intake ||
        documentWork ||
        ruleUi ||
        guided ||
        routing ||
        cutover ||
        rowSource
          ? 660000
          : knowledgeRows ||
              historyArchive ||
              chain ||
              empiricalMiss ||
              missDiagnostic ||
              ruleReadProfile ||
              ruleLoad
            ? 1_200_000
            : refreshProfile
              ? 360_000
              : refreshWork ||
                  reconcile ||
                  induction ||
                  inductionFeedback ||
                  inductionSchema ||
                  boundedInduction ||
                  boundedDiagnostic ||
                  ruleMemory ||
                  ruleReview ||
                  replacement ||
                  replacementDiagnostic ||
                  chain ||
                  chainDiagnostic
                ? 600_000
                : batchRefresh || refreshDiscovery
                  ? 420_000
                  : memoryRefresh
                    ? 300_000
                    : semanticRun
                      ? 240_000
                      : sourceWorkload
                        ? 120_000
                        : 60_000,
      windowsHide: true,
      maxBuffer: 2_000_000,
    },
  );
  exitCode = test.status ?? 1;
  evidence.testExitCode = exitCode;
  if (test.stdout) process.stdout.write(test.stdout);
  if (test.stderr) process.stderr.write(test.stderr);
  if (test.error) throw test.error;
} catch (error) {
  evidence.error = error instanceof Error ? error.message : 'Unknown isolated test failure';
  console.error(evidence.error);
} finally {
  if (containerId && /^[a-f0-9]{64}$/.test(containerId)) {
    const cleanup = spawnSync('docker', ['rm', '--force', '--volumes', containerId], {
      encoding: 'utf8',
      timeout: 10_000,
      windowsHide: true,
    });
    evidence.cleanupExitCode = cleanup.status;
    if (cleanup.status !== 0) exitCode = 1;
  }
  evidence.finishedAt = new Date().toISOString();
  await writeFile(path.join(output, 'run.json'), JSON.stringify(evidence, null, 2));
}
process.exitCode = exitCode;
