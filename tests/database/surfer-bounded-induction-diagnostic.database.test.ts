import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { beforeAll, afterAll, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { Pool } from 'pg';
import { PostgresAuthRepository } from '../../adapters/postgres-auth/src/index.js';
import { migrateSurferSourceDatabase } from '../helpers/surfer-source-database.js';
import { boundedSourceFixture } from '../helpers/surfer-bounded-source-fixture.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';

const target = process.env.SURFER_ISOLATED_DATABASE_URL,
  out = path.resolve(
    'docs/implementation/surfer-2026-10-27/execution/r2-07-bounded-evidence/diagnostic',
  );
const hash = (file: string) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
let pool: Pool, principalId: string, root: string;
beforeAll(async () => {
  if (!target) throw Error('Explicit disposable diagnostic runner required.');
  const u = new URL(target);
  if (u.hostname !== '127.0.0.1' || u.username !== 'surfer_test' || u.pathname !== '/shotgun_test_surfer')
    throw Error('Disposable DB only.');
  await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
  const seal = JSON.parse(fs.readFileSync(path.resolve(out, '../diagnostic-seal.json'), 'utf8'));
  for (const [file, pin] of Object.entries(seal.sourcePins))
    expect('sha256:' + hash(file)).toBe(pin);
  for (const [file, pin] of Object.entries(seal.compositionPins))
    expect('sha256:' + hash(file)).toBe(pin);
  expect(hash('.data/surfer-bounded-worker-build/build-manifest.json')).toBe(
    seal.workerBuildSha256,
  );
  expect(Date.now()).toBeLessThan(seal.expiresAtMs);
  const manifest = JSON.parse(
    fs.readFileSync('.data/surfer-bounded-worker-build/build-manifest.json', 'utf8'),
  );
  for (const [file, pins] of Object.entries(manifest.files) as [
    string,
    { emittedSha256: string; sourceSha256: string },
  ][]) {
    expect(hash(path.join('.data/surfer-bounded-worker-build', file))).toBe(pins.emittedSha256);
    expect(hash(file.replace(/\.js$/, '.ts'))).toBe(pins.sourceSha256);
  }
  pool = new Pool({ connectionString: target, max: 4, statement_timeout: 10000 });
  await migrateSurferSourceDatabase(pool);
  principalId = (
    await new PostgresAuthRepository(pool).bootstrapLocalOwnerPrincipal({
      accountId: 'bounded-sealed-diagnostic',
    })
  ).principalId;
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'surfer-bounded-diagnostic-'));
}, 60000);
afterAll(async () => {
  await pool?.end();
  if (root) {
    if (
      path.dirname(path.resolve(root)) !== path.resolve(os.tmpdir()) ||
      !path.basename(root).startsWith('surfer-bounded-diagnostic-')
    )
      throw Error('Unexpected diagnostic cleanup path.');
    fs.rmSync(root, { recursive: true, force: true });
  }
});
it('runs one sealed fresh local induction without provider calls or heldout reselection', async () => {
  fs.mkdirSync(out, { recursive: true });
  const stateFile = path.join(out, 'run-state.json');
  if (fs.existsSync(stateFile))
    throw Error('Diagnostic already started;inspect existing state,never silently rerun.');
  const save = (name: string, value: unknown) =>
    fs.writeFileSync(path.join(out, name), JSON.stringify(value, null, 2) + '\n');
  const generationId = randomUUID(),
    privateDirectory = path.resolve('.data/surfer-bounded-private', generationId),
    state = {
      schema: 'surfer-bounded-diagnostic-state-v1',
      dateLocal: '2026-11-02',
      generationId,
      stage: 'STARTED',
      providerCalls: 0,
      accountDatabaseAccess: false,
      productionChanged: false,
    };
  save('run-state.json', state);
  fs.mkdirSync(privateDirectory, { recursive: true });
  const seed = randomBytes(32).toString('hex'),
    privateFile = path.join(privateDirectory, 'generation.json');
  fs.writeFileSync(privateFile, JSON.stringify({ generationId, seed }) + '\n', { flag: 'wx' });
  const f = await boundedSourceFixture(pool, principalId, root, seed),
    read = vi.spyOn(f.corpus.evaluation, 'read'),
    worker = vi.spyOn(f.worker, 'run'),
    claim = vi.spyOn(f.experiments, 'claim');
  save('prepared.json', {
    generationId,
    privateGenerationDigest: 'sha256:' + hash(privateFile),
    task: f.task,
    context: f.context,
    policy: f.policy,
    developmentDigest: surferDigest(f.development),
    manifestDigest: surferDigest(f.corpus.manifest),
  });
  save('dataset-manifest.json', f.corpus.manifest);
  save('development.json', f.development);
  save('source-view.json', f.view);
  try {
    const result = await f.trial().run(f.actual.request, f.task);
    save('result.json', result);
    save('budget-final.json', await f.ledger.snapshot());
    expect(claim.mock.invocationCallOrder[0]).toBeLessThan(read.mock.invocationCallOrder[0]!);
    const workerBefore = worker.mock.calls.length,
      readBefore = read.mock.calls.length,
      replay = await f.trial().run(f.actual.request, f.task);
    save('replay.json', replay);
    fs.copyFileSync(path.join(f.journal, 'experiments.jsonl'), path.join(out, 'experiments.jsonl'));
    fs.copyFileSync(
      '.data/surfer-bounded-worker-build/build-manifest.json',
      path.join(out, 'worker-build-manifest.json'),
    );
    save('checks.json', {
      providerCalls: 0,
      accountDatabaseAccess: false,
      productionChanged: false,
      workerExecutions: workerBefore,
      lockedReads: readBefore,
      replayWorkerExecutions: worker.mock.calls.length - workerBefore,
      replayLockedReads: read.mock.calls.length - readBefore,
      firstCandidateFixedBeforeLockedRead: true,
      semanticAssessment: result.evaluation?.receipt.semanticAssessment,
    });
    state.stage = 'COMPLETED';
    save('run-state.json', state);
    expect(result.status).toBe('LOCKED_EVALUATED');
    expect(result.assessment?.correct).toBe(32);
    expect(result.assessment?.unknown).toBe(0);
    expect(result.evaluation?.receipt.correct).toBeGreaterThanOrEqual(14);
    expect(result.candidate?.proposer.provider).toBe('local-symbolic');
    expect(replay.candidate).toEqual(result.candidate);
    expect(replay.evaluation?.replayed).toBe(true);
    expect(worker.mock.calls.length).toBe(1);
    expect(read.mock.calls.length).toBe(1);
  } finally {
    f.proposer.close();
  }
});
