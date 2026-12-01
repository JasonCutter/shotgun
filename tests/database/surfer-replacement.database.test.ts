import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import type { SurferSourceSessionPortV2 } from '../../packages/contracts/src/surfer-source-binding-v2.js';
import { ShotgunSurferSourceBridgeV2 } from '../../adapters/surfer-shotgun-bridge/src/v2.js';
import { beforeAll, afterAll, afterEach, describe, it, expect, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PostgresAuthRepository } from '../../adapters/postgres-auth/src/index.js';
import { migrateSurferSourceDatabase } from '../helpers/surfer-source-database.js';
import { replacementFixture } from '../helpers/surfer-replacement-fixture.js';
import { buildBoundedWorker } from '../helpers/surfer-bounded-induction-fixture.js';
import { SurferRuleReplacementTrial } from '../../adapters/surfer-document-memory/src/rule-replacement.js';
import { SurferScopedRuleMemoryService } from '../../modules/surfer-learning/src/rule-memory.js';
import { ShotgunSurferScopedRuleMemorySession } from '../../adapters/surfer-shotgun-bridge/src/rule-memory.js';
import { PostgresSurferSourceSession } from '../../adapters/surfer-shotgun-source-postgres/src/index.js';
import {
  surferReplacementCandidate,
  validateSurferReplacementExecution,
  validateSurferReplacementMemory,
  validateSurferReplacementPreparation,
  type SurferReplacementPreparation,
} from '../../modules/surfer-learning/src/replacement-proof.js';
import { applySurferObservedRule } from '../../modules/surfer-learning/src/scoped-rule-application.js';
import { evaluateSurferRule } from '../../modules/surfer-learning/src/rule-interpreter.js';
import type { SurferRepairDevelopment } from '../../packages/contracts/src/surfer-rule-replacement.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import type { SurferScopedRuleMemorySessionPort } from '../../packages/contracts/src/surfer-rule-memory.js';
import type { SurferExperimentDatasetPort } from '../../packages/contracts/src/surfer-experiment.js';
import { createSurferApplicationRuntime } from '../../assemblies/shotgun-app/src/surfer-runtime.js';
import { unicodeLength } from '../../packages/contracts/src/document-evidence.js';
import type {
  SurferLearningCase,
  SurferObservation,
} from '../../packages/contracts/src/surfer-learning.js';
import { ruleReviewFixture } from '../helpers/surfer-rule-review-fixture.js';
import {
  steelFaultsFixture,
  steelMinimumLuminosity,
  steelReplacementFuture,
} from '../helpers/surfer-steel-faults-fixture.js';
const target = process.env.SURFER_ISOLATED_DATABASE_URL;
describe.skipIf(!target)(
  'Source-bound replacement generation and supported future PostgreSQL',
  () => {
    let pool: Pool, principalId: string, root: string;
    const active: Awaited<ReturnType<typeof replacementFixture>>[] = [];
    beforeAll(async () => {
      const u = new URL(target!);
      if (
        u.hostname !== '127.0.0.1' ||
        u.username !== 'surfer_test' ||
        u.pathname !== '/shotgun_test_surfer'
      )
        throw Error('Disposable DB only.');
      await requireTestDatabaseTarget({ environment: { ...process.env, TEST_DATABASE_URL: target } });
      buildBoundedWorker();
      pool = new Pool({ connectionString: target, max: 4, statement_timeout: 10000 });
      await migrateSurferSourceDatabase(pool);
      principalId = (
        await new PostgresAuthRepository(pool).bootstrapLocalOwnerPrincipal({
          accountId: 'replacement-contract',
        })
      ).principalId;
      root = await mkdtemp(path.join(os.tmpdir(), 'surfer-replacement-'));
    }, 60000);
    afterEach(() => {
      for (const f of active.splice(0)) f.proposer.close();
    });
    afterAll(async () => {
      await pool?.end();
      if (root) {
        if (
          path.dirname(path.resolve(root)) !== path.resolve(os.tmpdir()) ||
          !path.basename(root).startsWith('surfer-replacement-')
        )
          throw Error('Unexpected cleanup.');
        await rm(root, { recursive: true, force: true });
      }
    });
    async function setup(contradictory = false) {
      const f = await replacementFixture(
        pool,
        principalId,
        root,
        randomUUID(),
        randomUUID(),
        contradictory,
      );
      active.push(f);
      return f;
    }
    async function measurementSource(
      f: Pick<
        Awaited<ReturnType<typeof ruleReviewFixture>>,
        'actual' | 'source' | 'corpus' | 'context'
      >,
      measurements: { eventGroup: string; features: Record<string, SurferObservation> }[],
      featureVersion: string,
    ) {
      const development = f.corpus.development.read(f.context);
      const pages: string[] = [];
      for (let offset = 0; offset < measurements.length; offset += 5) {
        pages.push(
          JSON.stringify({
            contract: 'surfer.rule-measurement-page.v1',
            datasetId: development.datasetId,
            domain: development.cases[0]!.domain,
            featureVersion,
            measurements: measurements.slice(offset, offset + 5),
          }),
        );
      }
      const text = pages.join('\n');
      const stored = await f.actual.source(text);
      const evidenceId = await new PostgresSurferSourceSession(pool).withSnapshotV2(
        f.actual.request,
        async (s) => (await s.readMaterialV2(stored.sourceId)).material.rootEvidenceId,
      );
      let start = 0;
      const selections = pages.map((page) => {
        const end = start + unicodeLength(page);
        const selection = { sourceId: stored.sourceId, evidenceId, start, end, targetUnit: null };
        start = end + 1;
        return selection;
      });
      const { basis } = await f.source.observe(f.actual.request, {
        schemaVersion: '1.0.0',
        selections,
      });
      return { basis, selections, stored, text };
    }
    function expectPreserved(
      preparedCases: SurferLearningCase[],
      originalCases: Pick<SurferLearningCase, 'eventGroup' | 'observedOutcome' | 'features'>[],
    ) {
      expect(preparedCases).toHaveLength(originalCases.length);
      for (const [i, { eventGroup, observedOutcome, features }] of originalCases.entries()) {
        expect(preparedCases[i]).toMatchObject({ eventGroup, observedOutcome, features });
        expect(preparedCases[i]!.witnesses).toHaveLength(2);
      }
    }
    function replacementDataset(
      development: SurferRepairDevelopment,
      future: SurferLearningCase[],
    ): SurferExperimentDatasetPort {
      return {
        async describe() {
          return {
            datasetId: development.datasetId,
            revision: 1,
            domain: development.cases[0]!.domain,
            scope: development.cases[0]!.scope,
            developmentCaseIds: development.cases.map(({ caseId }) => caseId),
            developmentEventGroups: development.cases.map(({ eventGroup }) => eventGroup),
            partitions: {
              locked: { count: 0, digest: surferDigest([]) },
              future: { count: 16, digest: surferDigest(future) },
            },
          };
        },
        async read(_context, partition) {
          expect(partition).toBe('future');
          return {
            inputs: future.map(({ observedOutcome: _outcome, ...input }) => input),
            expected: future.map(({ caseId, observedOutcome }) => ({
              caseId,
              outcome: observedOutcome,
            })),
          };
        },
      };
    }
    async function featureReplacementFixture() {
      const f = await setup(true);
      const runtime = createSurferApplicationRuntime(pool);
      const featureVersion = 'calibration.verified-offset.v1';
      const source = await measurementSource(
        f,
        f.development.cases.map((row) => ({
          eventGroup: row.eventGroup,
          features: { verifiedOffset: { value: row.observedOutcome ? 20 : 10, unit: 'mm' } },
        })),
        featureVersion,
      );
      const prepared = await runtime.prepareRuleFeatures(f.actual.request, {
        contract: 'surfer.rule-feature-preparation.v1',
        replacement: f.replacementCommand,
        datasetId: f.development.datasetId,
        featureVersion,
        basis: source.basis,
        selections: source.selections,
      });
      const command = {
        ...f.replacementCommand,
        featureSource: {
          featureVersion,
          basis: source.basis,
          selections: source.selections,
          preparationDigest: prepared.digest,
        },
      };
      const cases = prepared.development.cases;
      const seen = new Set(cases.map(({ features }) => surferDigest(features)));
      const future = [true, false].flatMap((observedOutcome) => {
        const fresh: SurferLearningCase[] = [];
        for (const first of cases)
          for (const second of cases) {
            const features = {
              ...first.features,
              humidity: second.features.humidity!,
              verifiedOffset: { value: observedOutcome ? 20 : 10, unit: 'mm' },
            };
            const hash = surferDigest(features);
            if (seen.has(hash)) continue;
            seen.add(hash);
            fresh.push({
              ...first,
              features,
              observedOutcome,
              caseId: 'new-calibration-case:' + hash.slice(7),
              eventGroup: 'new-calibration-event:' + hash.slice(7),
              witnesses: [
                {
                  sourceId: 'new-calibration-fixture',
                  sourceVersionId: 'v1',
                  evidenceId: 'calibration:' + hash.slice(7),
                  materialDigest: hash,
                },
              ],
            });
          }
        expect(fresh.length).toBeGreaterThanOrEqual(8);
        return fresh.slice(0, 8);
      });
      const dataset = replacementDataset(prepared.development, future);
      const options = { ...f.replacementOptions, dataset };
      const revise = () =>
        f.actual.source(source.text.replaceAll('"mm"', '"cm"'), {
          sourceId: source.stored.sourceId,
        });
      return { f, runtime, prepared, source, command, dataset, options, revise };
    }
    it('publishes a feature replacement and binds its supplemental Source to Ask and replay', async () => {
      const { f, runtime, prepared, source, command, dataset, options, revise } =
        await featureReplacementFixture();
      const read = vi.spyOn(dataset, 'read');
      const worker = vi.spyOn(f.worker, 'run');
      const trial = runtime.createRuleReplacementWorker(options);
      await expect(
        trial.run(f.actual.request, {
          ...command,
          featureSource: { ...command.featureSource, preparationDigest: surferDigest('unbound') },
        }),
      ).rejects.toThrow('Source-bound feature preparation');
      expect(worker).not.toHaveBeenCalled();
      expect(read).not.toHaveBeenCalled();

      const result = await trial.run(f.actual.request, command);
      if (result.status !== 'PUBLISHED')
        throw Error('Feature replacement was not published: ' + result.status);
      expect(result.regression).toMatchObject({
        total: 33,
        correct: 33,
        originalCorrect: 32,
        reviewCorrect: 1,
      });
      expect(result.receipt).toMatchObject({ correct: 16, applicationSupport: { supported: 16 } });
      const successor = await f.sessions.withSession(f.actual.request, (s) =>
        s.readArtifact(result.artifact),
      );
      const memory = validateSurferReplacementMemory(successor.payload);
      expect(memory.knowledgeBasis?.sources).toEqual(
        expect.arrayContaining([expect.objectContaining({ sourceId: source.stored.sourceId })]),
      );
      const positive = prepared.development.cases.find(({ observedOutcome }) => observedOutcome)!;
      const question = {
        ...f.question,
        memoryId: result.artifact.artifactId,
        features: positive.features,
      };
      expect(await runtime.ask(f.actual.request, { kind: 'RULE', question })).toMatchObject({
        answers: [
          expect.objectContaining({
            outcome: 'TRUE',
            state: 'ACTIVE',
            lineage: expect.objectContaining({ parent: f.current.artifact }),
            citations: expect.arrayContaining([
              expect.objectContaining({ sourceId: source.stored.sourceId }),
            ]),
          }),
        ],
      });
      const { verifiedOffset: _newMeasurement, ...oldFeatures } = positive.features;
      expect(
        await runtime.ask(f.actual.request, {
          kind: 'RULE',
          question: { ...question, features: oldFeatures },
        }),
      ).toMatchObject({
        answers: [
          expect.objectContaining({
            outcome: 'UNKNOWN',
            reasons: ['MISSING_PREMISE:verifiedOffset'],
          }),
        ],
      });
      const replay = await runtime
        .createRuleReplacementWorker(options)
        .run(f.actual.request, command);
      expect(replay).toMatchObject({
        status: 'PUBLISHED',
        artifact: result.artifact,
        replayed: true,
      });
      expect(worker).toHaveBeenCalledTimes(1);
      expect(read).toHaveBeenCalledTimes(1);
      await revise();
      expect(await runtime.ask(f.actual.request, { kind: 'RULE', question })).toMatchObject({
        status: 'SOURCE_UNAVAILABLE',
      });
      await expect(trial.run(f.actual.request, command)).rejects.toMatchObject({
        code: 'STALE_VERSION',
      });
      expect(worker).toHaveBeenCalledTimes(1);
      expect(read).toHaveBeenCalledTimes(1);
    }, 60000);
    it('keeps a feature replacement quarantined if the added Source changes after scoring', async () => {
      const { f, runtime, command, options, revise } = await featureReplacementFixture();
      const readCompleted = f.experiments.readCompleted.bind(f.experiments);
      let edited = false;
      const trial = runtime.createRuleReplacementWorker({
        ...options,
        experiments: {
          claim: f.experiments.claim.bind(f.experiments),
          fail: f.experiments.fail.bind(f.experiments),
          complete: f.experiments.complete.bind(f.experiments),
          async readCompleted(id) {
            const receipt = await readCompleted(id);
            expect(receipt).toMatchObject({ status: 'SCOPE_VALIDATED', correct: 16 });
            await revise();
            edited = true;
            return receipt;
          },
        },
      });
      await expect(trial.run(f.actual.request, command)).rejects.toMatchObject({
        code: 'STALE_VERSION',
      });
      expect(edited).toBe(true);
      expect((await f.memory.ask(f.actual.request, f.question)).answers[0]).toMatchObject({
        memory: f.current.artifact,
        state: 'QUARANTINED',
        outcome: 'UNKNOWN',
      });
    }, 60000);
    it.skipIf(process.env.SHOTGUN_SURFER_STEEL_FEATURE_REPLACEMENT !== '1')(
      'trials the actual steel feature replacement on newly sealed measurements',
      async () => {
        const corpus = steelFaultsFixture();
        const fixture = await replacementFixture(
          pool,
          principalId,
          root,
          randomUUID(),
          randomUUID(),
          false,
          {
            corpusFactory(seed, scope) {
              return {
                ...corpus.makeCorpus(seed, scope),
                counterexamples: {
                  read: () =>
                    corpus.challenge(scope).filter((row) => row.eventGroup === 'uci-198:row:755'),
                },
              };
            },
            future: () => ({
              async describe() {
                throw Error('Unenriched steel future is disabled.');
              },
              async read() {
                throw Error('Unenriched steel future is disabled.');
              },
            }),
          },
        );
        active.push(fixture);
        const runtime = createSurferApplicationRuntime(pool);
        const featureVersion = 'steel.minimum-luminosity.v1';
        const source = await measurementSource(
          fixture,
          steelMinimumLuminosity(fixture.development.cases.map(({ eventGroup }) => eventGroup)),
          featureVersion,
        );
        const prepared = await runtime.prepareRuleFeatures(fixture.actual.request, {
          contract: 'surfer.rule-feature-preparation.v1',
          replacement: fixture.replacementCommand,
          datasetId: fixture.development.datasetId,
          featureVersion,
          basis: source.basis,
          selections: source.selections,
        });
        const command = {
          ...fixture.replacementCommand,
          featureSource: {
            featureVersion,
            basis: source.basis,
            selections: source.selections,
            preparationDigest: prepared.digest,
          },
        };
        const future = steelReplacementFuture(prepared.development.cases[0]!.scope);
        const dataset = replacementDataset(prepared.development, future);
        const read = vi.spyOn(dataset, 'read');
        const trial = runtime.createRuleReplacementWorker({
          ...fixture.replacementOptions,
          dataset,
        });
        await expect(trial.run(fixture.actual.request, command)).rejects.toThrow(
          'outside deployed observed support',
        );
        expect(read).toHaveBeenCalledTimes(1);
        const sealed = await fixture.sessions.withSession(
          fixture.actual.request,
          async (session) => {
            const commit = await session.findCommit(command.operationId + ':prepare');
            if (!commit) throw Error('Missing replacement preparation.');
            return validateSurferReplacementPreparation(
              (
                await session.readArtifact({
                  artifactId: commit.subjectId,
                  revision: commit.revision,
                  digest: commit.digest,
                })
              ).payload as unknown as SurferReplacementPreparation,
            );
          },
        );
        const executed = await fixture.execution.read(
          surferDigest([command.operationId + ':propose', 1]),
          fixture.context.spaceId,
        );
        const proposal = validateSurferReplacementExecution(sealed, executed);
        const candidate = surferReplacementCandidate(sealed, proposal, executed.reservationId);
        const score = future.map((row) => {
          const guarded = applySurferObservedRule(
            candidate,
            sealed.development.cases,
            row.features,
          );
          return {
            eventGroup: row.eventGroup,
            expected: row.observedOutcome ? 'TRUE' : 'FALSE',
            raw: evaluateSurferRule(candidate.expression, row.features).outcome,
            guarded: guarded.outcome,
            reasons: guarded.reasons,
          };
        });
        expect(score.some(({ guarded }) => guarded === 'UNKNOWN')).toBe(true);
        expect(
          (await fixture.memory.ask(fixture.actual.request, fixture.question)).answers[0],
        ).toMatchObject({
          memory: fixture.current.artifact,
          state: 'QUARANTINED',
          outcome: 'UNKNOWN',
        });
        await writeFile(
          '.data/surfer-u3-steel-faults/feature-replacement-steel-result.json',
          JSON.stringify(
            {
              expression: candidate.expression,
              development: sealed.development.cases.length,
              holdoutReads: read.mock.calls.length,
              rawCorrect: score.filter((v) => v.raw === v.expected).length,
              guardedCorrect: score.filter((v) => v.guarded === v.expected).length,
              guardedUnknown: score.filter((v) => v.guarded === 'UNKNOWN').length,
              published: false,
              rows: score,
            },
            null,
            2,
          ) + '\n',
        );
      },
      60000,
    );
    it('prepares extra measured rule features without publication and rejects stale or incomplete evidence', async () => {
      const f = await setup(true);
      const runtime = createSurferApplicationRuntime(pool);
      const featureVersion = 'calibration.observed.v1';
      const measurements = f.development.cases.map((row, index) => ({
        eventGroup: row.eventGroup,
        features: { sensorOffset: { value: index % 3, unit: 'mm' } },
      }));
      const packet = async (data: Parameters<typeof measurementSource>[1]) => {
        const source = await measurementSource(f, data, featureVersion);
        return {
          input: {
            contract: 'surfer.rule-feature-preparation.v1',
            replacement: f.replacementCommand,
            datasetId: f.development.datasetId,
            featureVersion,
            basis: source.basis,
            selections: source.selections,
          },
          source,
        };
      };
      const { input, source } = await packet(measurements);
      const prepared = await runtime.prepareRuleFeatures(f.actual.request, input);
      expect(prepared.request.replacement.expectedArtifact).toEqual(f.current.artifact);
      expectPreserved(prepared.development.cases, f.development.cases);
      expect(prepared.development.cases[1]!.features.sensorOffset).toEqual({
        value: 1,
        unit: 'mm',
      });
      expect(await runtime.prepareRuleFeatures(f.actual.request, input)).toEqual(prepared);
      const missing = await packet(measurements.slice(1));
      await expect(runtime.prepareRuleFeatures(f.actual.request, missing.input)).rejects.toThrow(
        'cover every',
      );
      const duplicate = await packet([...measurements, measurements[0]!]);
      await expect(runtime.prepareRuleFeatures(f.actual.request, duplicate.input)).rejects.toThrow(
        'duplicate event',
      );
      const overlap = await packet(
        measurements.map((m) => ({
          ...m,
          features: { temperature: { value: 5, unit: 'Cel' } },
        })),
      );
      await expect(runtime.prepareRuleFeatures(f.actual.request, overlap.input)).rejects.toThrow(
        'preserve all prior',
      );
      await expect(
        runtime.prepareRuleFeatures(f.actual.request, {
          ...input,
          featureVersion: 'calibration.observed.v2',
        }),
      ).rejects.toThrow('feature version');
      await expect(
        runtime.prepareRuleFeatures(f.actual.request, {
          ...input,
          replacement: {
            ...f.replacementCommand,
            expectedArtifact: { ...f.current.artifact, revision: f.current.artifact.revision + 1 },
          },
        }),
      ).rejects.toMatchObject({ code: 'STALE_VERSION' });
      await f.actual.source(source.text.replaceAll('"mm"', '"cm"'), {
        sourceId: source.stored.sourceId,
      });
      await expect(runtime.prepareRuleFeatures(f.actual.request, input)).rejects.toMatchObject({
        code: 'STALE_VERSION',
      });
      expect((await f.memory.ask(f.actual.request, f.question)).answers[0]).toMatchObject({
        memory: f.current.artifact,
        state: 'QUARANTINED',
        outcome: 'UNKNOWN',
      });
    });
    it.skipIf(process.env.SHOTGUN_SURFER_STEEL_FAULTS !== '1')(
      'prepares the original steel cases and real counterexample with pinned luminosity observations',
      async () => {
        const corpus = steelFaultsFixture();
        const f = await ruleReviewFixture(pool, principalId, root, undefined, corpus.makeCorpus);
        const missed = corpus
          .challenge(f.development.cases[0]!.scope)
          .find((c) => c.eventGroup === 'uci-198:row:755')!;
        const review = await f.ground(
          f.observation({
            eventId: missed.caseId,
            eventGroup: missed.eventGroup,
            features: { ...missed.features },
            observedOutcome: missed.observedOutcome,
          }),
        );
        const current = await f.review.review(f.actual.request, f.command(review));
        expect(current.state).toBe('QUARANTINED');
        const rows = [...f.development.cases, missed];
        const featureVersion = 'steel.minimum-luminosity.v1';
        const additional = await measurementSource(
          f,
          steelMinimumLuminosity(rows.map((row) => row.eventGroup)),
          featureVersion,
        );
        const runId = randomUUID();
        const prepared = await createSurferApplicationRuntime(pool).prepareRuleFeatures(
          f.actual.request,
          {
            contract: 'surfer.rule-feature-preparation.v1',
            replacement: {
              schemaVersion: '1.0.0',
              contract: 'surfer.rule-replacement.v1',
              runId,
              operationId: 'semantic:' + runId + ':replacement',
              expectedArtifact: current.artifact,
              expectedActiveSnapshotId: current.snapshotId,
              successorId: 'steel-successor:' + runId,
            },
            datasetId: 'uci-198:steel-faults:luminosity-development',
            featureVersion,
            basis: additional.basis,
            selections: additional.selections,
          },
        );
        expectPreserved(prepared.development.cases, rows);
        expect(prepared.development.cases.at(-1)).toMatchObject({
          eventGroup: missed.eventGroup,
          observedOutcome: false,
          features: { compactAreaBand: { value: 5 }, minimumLuminosity: { value: 89 } },
          witnesses: expect.arrayContaining([
            expect.objectContaining({ sourceVersionId: additional.stored.sourceVersionId }),
          ]),
        });
        expect(corpus.holdoutReads()).toBe(1);
        expect((await f.memory.ask(f.actual.request, f.question)).answers[0]).toMatchObject({
          memory: current.artifact,
          state: 'QUARANTINED',
          outcome: 'UNKNOWN',
        });
      },
      60000,
    );
    it('generates a successor,passes complete regression and future,then answers with grade B', async () => {
      const f = await setup(),
        read = vi.spyOn(f.dataset, 'read'),
        worker = vi.spyOn(f.worker, 'run'),
        claim = vi.spyOn(f.experiments, 'claim'),
        r = await f.replacement().run(f.actual.request, f.replacementCommand);
      expect(r.status).toBe('PUBLISHED');
      if (r.status !== 'PUBLISHED') throw Error('Replacement was not published');
      expect(r.regression).toMatchObject({
        total: 40,
        correct: 40,
        originalCorrect: 32,
        reviewCorrect: 8,
        unknown: 0,
      });
      expect(r.receipt).toMatchObject({
        correct: 16,
        total: 16,
        unknown: 0,
        applicationSupport: { supported: 16 },
      });
      expect(worker).toHaveBeenCalledTimes(1);
      expect(read).toHaveBeenCalledTimes(1);
      expect(claim.mock.invocationCallOrder[0]).toBeLessThan(read.mock.invocationCallOrder[0]!);
      const question = {
          ...f.question,
          memoryId: r.artifact.artifactId,
          features: { ...f.question.features, materialGrade: { value: 'B' } },
        },
        answer = await f.memory.ask(f.actual.request, question);
      expect(answer.answers[0]).toMatchObject({ outcome: 'FALSE', state: 'ACTIVE' });
      expect(
        'originalValidation' in answer.answers[0]! && answer.answers[0].originalValidation,
      ).toEqual(f.trial.evaluation?.receipt);
      expect((await f.memory.ask(f.actual.request, f.question)).answers).toEqual([]);
      expect(
        (await f.memory.ask(f.actual.request, { ...f.question, snapshotId: f.current.snapshotId }))
          .status,
      ).toBe('SOURCE_UNAVAILABLE');
      expect((await f.execution.snapshot()).accounted.calls).toBe(0);
    });
    it('reopens queries with a different DB/service and replays without worker or future capability', async () => {
      const f = await setup(),
        first = await f.replacement().run(f.actual.request, f.replacementCommand);
      expect(first.status).toBe('PUBLISHED');
      const p = new Pool({ connectionString: target, max: 2, statement_timeout: 10000 });
      try {
        const memory = new SurferScopedRuleMemoryService(
            new ShotgunSurferScopedRuleMemorySession(new PostgresSurferSourceSession(p)),
          ),
          answer = await memory.ask(f.actual.request, {
            ...f.question,
            memoryId: f.replacementCommand.successorId,
          });
        expect(answer.status).toBe('ANSWER');
      } finally {
        await p.end();
      }
      const replay = await new SurferRuleReplacementTrial({
        ...f.replacementOptions,
        proposer: {
          propose: async () => {
            throw Error('Replay generated');
          },
        },
        dataset: {
          describe: async () => {
            throw Error('Replay described future');
          },
          read: async () => {
            throw Error('Replay read future');
          },
        },
      }).run(f.actual.request, f.replacementCommand);
      expect(replay).toMatchObject({ status: 'PUBLISHED', replayed: true });
    });
    it('rejects contradictory declared outcomes without opening future data', async () => {
      const f = await setup(true),
        read = vi.spyOn(f.dataset, 'read'),
        r = await f.replacement().run(f.actual.request, f.replacementCommand);
      expect(r).toMatchObject({
        status: 'NO_CANDIDATE',
        reason: 'OPPOSITE_LABELS_FOR_IDENTICAL_FEATURES',
      });
      expect(read).not.toHaveBeenCalled();
      expect((await f.memory.ask(f.actual.request, f.question)).answers[0]).toMatchObject({
        state: 'QUARANTINED',
        outcome: 'UNKNOWN',
      });
    });
    it('fails unsupported future inputs before treating raw extrapolation as success', async () => {
      const f = await setup(),
        original = f.dataset.read.bind(f.dataset),
        read = vi.spyOn(f.dataset, 'read').mockImplementation(async (c, p) => {
          const raw = structuredClone(await original(c, p));
          Object.assign(raw.inputs[0]!.features, { temperature: { value: 99999, unit: 'Cel' } });
          return raw;
        });
      await expect(f.replacement().run(f.actual.request, f.replacementCommand)).rejects.toThrow(
        'outside deployed observed support',
      );
      expect(read).toHaveBeenCalledTimes(1);
      await expect(f.replacement().run(f.actual.request, f.replacementCommand)).rejects.toThrow(
        'terminal',
      );
      expect(read).toHaveBeenCalledTimes(1);
      expect((await f.memory.ask(f.actual.request, f.question)).answers[0]?.memory).toEqual(
        f.current.artifact,
      );
    });
    it('keeps the parent if the future owner returns a refutation', async () => {
      const f = await setup(),
        original = f.experiments.readCompleted.bind(f.experiments);
      vi.spyOn(f.experiments, 'readCompleted').mockImplementation(async (id) => {
        const r = await original(id);
        return r ? { ...r, status: 'REFUTED' } : null;
      });
      expect(await f.replacement().run(f.actual.request, f.replacementCommand)).toMatchObject({
        status: 'FUTURE_REJECTED',
      });
      expect((await f.memory.ask(f.actual.request, f.question)).answers[0]?.memory).toEqual(
        f.current.artifact,
      );
    });
    it('rolls successor,parent supersession and publication back,and resumes from completed work', async () => {
      const f = await setup(),
        worker = vi.spyOn(f.worker, 'run'),
        read = vi.spyOn(f.dataset, 'read'),
        failing: SurferScopedRuleMemorySessionPort = {
          withSession: (a, apply) =>
            f.sessions.withSession(a, (s) =>
              apply({
                ...s,
                commit: async (e) => {
                  if (e.command.action === 'PUBLISH_SNAPSHOT')
                    throw Error('replacement publication failed');
                  return s.commit(e);
                },
              }),
            ),
        };
      await expect(
        new SurferRuleReplacementTrial({ ...f.replacementOptions, sessions: failing }).run(
          f.actual.request,
          f.replacementCommand,
        ),
      ).rejects.toThrow('publication failed');
      expect((await f.memory.ask(f.actual.request, f.question)).answers[0]?.memory).toEqual(
        f.current.artifact,
      );
      const r = await f.replacement().run(f.actual.request, f.replacementCommand);
      expect(r.status).toBe('PUBLISHED');
      expect(worker).toHaveBeenCalledTimes(1);
      expect(read).toHaveBeenCalledTimes(1);
    });
    it('keeps worker and future reads outside the Source transaction', async () => {
      const f = await setup();
      let depth = 0;
      const sessions: SurferScopedRuleMemorySessionPort = {
          withSession: (a, apply) =>
            f.sessions.withSession(a, async (s) => {
              depth++;
              try {
                return await apply(s);
              } finally {
                depth--;
              }
            }),
        },
        propose = f.proposer.propose.bind(f.proposer),
        read = f.dataset.read.bind(f.dataset);
      vi.spyOn(f.proposer, 'propose').mockImplementation(async (...args) => {
        expect(depth).toBe(0);
        return propose(...args);
      });
      vi.spyOn(f.dataset, 'read').mockImplementation(async (...args) => {
        expect(depth).toBe(0);
        return read(...args);
      });
      expect(
        (
          await new SurferRuleReplacementTrial({ ...f.replacementOptions, sessions }).run(
            f.actual.request,
            f.replacementCommand,
          )
        ).status,
      ).toBe('PUBLISHED');
    });
    it('rejects Source changes after generation before reading the future', async () => {
      const f = await setup(),
        generate = f.proposer.propose.bind(f.proposer),
        read = vi.spyOn(f.dataset, 'read');
      vi.spyOn(f.proposer, 'propose').mockImplementation(async (...args) => {
        const r = await generate(...args);
        await f.actual.source(f.pages.join('\n') + '\nchanged', { sourceId: f.stored.sourceId });
        return r;
      });
      await expect(f.replacement().run(f.actual.request, f.replacementCommand)).rejects.toThrow();
      expect(read).not.toHaveBeenCalled();
      expect((await f.memory.ask(f.actual.request, f.question)).answers).toEqual([]);
    });
    it('refuses an execution record that differs from its durable owner', async () => {
      const f = await setup(),
        generate = f.proposer.propose.bind(f.proposer),
        read = vi.spyOn(f.dataset, 'read');
      vi.spyOn(f.proposer, 'propose').mockImplementation(async (...args) => {
        const r = await generate(...args);
        return { ...r, execution: { ...r.execution, requestDigest: surferDigest('forged') } };
      });
      await expect(f.replacement().run(f.actual.request, f.replacementCommand)).rejects.toThrow(
        'durable execution owner',
      );
      expect(read).not.toHaveBeenCalled();
    });
    it('preserves original proof and refuses corrupted replacement/support certificates', async () => {
      const f = await setup(),
        r = await f.replacement().run(f.actual.request, f.replacementCommand);
      if (r.status !== 'PUBLISHED') throw Error('No replacement');
      const stored = await f.sessions.withSession(f.actual.request, (s) =>
        s.readArtifact(r.artifact),
      );
      const m = validateSurferReplacementMemory(stored.payload);
      expect(m.prepared.parent.proof.candidate).toEqual(f.trial.candidate);
      expect(m.prepared.parent.proof.receipt).toEqual(f.trial.evaluation?.receipt);
      for (const key of ['support', 'candidate', 'development', 'receipt']) {
        const bad = structuredClone(m);
        if (key === 'support') bad.receipt.applicationSupport.supported = 15;
        if (key === 'candidate') Object.assign(bad.candidate, { description: 'modified' });
        if (key === 'development')
          Object.assign(bad.prepared.development.cases[0]!, { observedOutcome: false });
        if (key === 'receipt')
          Object.assign(bad.receipt, { candidateDigest: surferDigest('other') });
        expect(() => validateSurferReplacementMemory(bad)).toThrow();
      }
    });
    it('retains other refs,blocks overwrite and reviews the current successor', async () => {
      const f = await setup(),
        other = await f.memory.remember(f.actual.request, {
          ...f.remember,
          operationId: 'remember:' + randomUUID(),
          memoryId: 'other:' + randomUUID(),
          expectedActiveSnapshotId: f.current.snapshotId,
        }),
        command = { ...f.replacementCommand, expectedActiveSnapshotId: other.snapshotId },
        r = await f.replacement().run(f.actual.request, command);
      if (r.status !== 'PUBLISHED') throw Error('No replacement');
      expect(
        (
          await f.memory.ask(f.actual.request, {
            ...f.question,
            memoryId: other.artifact.artifactId,
          })
        ).status,
      ).toBe('ANSWER');
      await expect(
        f.memory.remember(f.actual.request, {
          ...f.remember,
          memoryId: r.artifact.artifactId,
          operationId: 'remember:' + randomUUID(),
          expectedRevision: 1,
          expectedActiveSnapshotId: r.snapshotId,
        }),
      ).rejects.toThrow('erase their history');
      const g = await f.ground(
        f.observation({
          datasetId: f.development.datasetId,
          features: { ...f.question.features, materialGrade: { value: 'B' } },
          observedOutcome: true,
        }),
      );
      expect(await f.review.review(f.actual.request, f.command(g, r))).toMatchObject({
        state: 'QUARANTINED',
        diagnosis: { guardedPrediction: 'FALSE', classification: 'EMPIRICAL_PREDICTION_MISS' },
      });
    });
    it('blocks revised review Source and revoked authority after publication', async () => {
      const f = await setup(),
        r = await f.replacement().run(f.actual.request, f.replacementCommand);
      if (r.status !== 'PUBLISHED') throw Error('No replacement');
      const review = f.parent.payload as unknown as {
        reviews: { basis: { sources: { sourceId: string }[] } }[];
      };
      await f.actual.source('changed review', {
        sourceId: review.reviews[0]!.basis.sources[0]!.sourceId,
      });
      expect(
        await f.memory.ask(f.actual.request, { ...f.question, memoryId: r.artifact.artifactId }),
      ).toMatchObject({ status: 'SOURCE_UNAVAILABLE', answers: [] });
      await pool.query(
        'DELETE FROM auth.project_memberships WHERE project_id=$1 AND principal_id=$2',
        [f.actual.projectId, principalId],
      );
      expect(
        await f.memory.ask(f.actual.request, { ...f.question, memoryId: r.artifact.artifactId }),
      ).toMatchObject({ status: 'BLOCKED', answers: [] });
    });
    it('serializes proof reads across members and queries on one connection', async () => {
      const f = await setup(),
        base = new PostgresSurferSourceSession(pool);
      let running = 0,
        maximum = 0;
      const guarded: SurferSourceSessionPortV2 = {
        withSnapshotV2: (actor, apply) =>
          base.withSnapshotV2(actor, (s) =>
            apply({
              ...s,
              readContentProofV2: async (id) => {
                running++;
                maximum = Math.max(maximum, running);
                try {
                  if (running > 1) throw Error('Concurrent proof query on one connection');
                  return await s.readContentProofV2(id);
                } finally {
                  running--;
                }
              },
            }),
          ),
      };
      const sourceIds = (
        f.parent.payload as unknown as { knowledgeBasis: { sources: { sourceId: string }[] } }
      ).knowledgeBasis.sources.map((s) => s.sourceId);
      const captured = await new ShotgunSurferSourceBridgeV2(guarded).capture(f.actual.request, {
        schemaVersion: '2.0.0',
        sourceIds,
        artifacts: [],
        queries: [
          { kind: 'EXPLICIT_SOURCE_SET', sourceIds },
          { kind: 'EXPLICIT_SOURCE_SET', sourceIds: [sourceIds[0]!] },
        ],
      });
      expect(captured.basis.queries).toHaveLength(2);
      expect(maximum).toBe(1);
    });
    it('rejects an intervening active snapshot before opening the future', async () => {
      const f = await setup(),
        generate = f.proposer.propose.bind(f.proposer),
        read = vi.spyOn(f.dataset, 'read');
      vi.spyOn(f.proposer, 'propose').mockImplementation(async (...args) => {
        const result = await generate(...args);
        await f.memory.remember(f.actual.request, {
          ...f.remember,
          operationId: 'remember:' + randomUUID(),
          memoryId: 'other:' + randomUUID(),
          expectedActiveSnapshotId: f.current.snapshotId,
        });
        return result;
      });
      await expect(f.replacement().run(f.actual.request, f.replacementCommand)).rejects.toThrow(
        'snapshot changed',
      );
      expect(read).not.toHaveBeenCalled();
      expect((await f.memory.ask(f.actual.request, f.question)).answers[0]?.memory).toEqual(
        f.current.artifact,
      );
    });
  },
);
