/** Offline validator calibration. No provider, .env, production DB, or learned-rule claim. */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { LocalSurferExperimentStore } from '../adapters/surfer-experiment-local/src/index.js';
import {
  createSurferReferenceCorpus,
  createSurferReferenceDatasetPort,
} from '../adapters/surfer-reference-corpus/src/index.js';
import { SurferExperimentService } from '../modules/surfer-learning/src/experiment-service.js';
import {
  surferDigest,
  type SurferRuleCandidate,
} from '../packages/contracts/src/surfer-learning.js';

const output = path.resolve(process.argv[2] ?? '.data/surfer-offline-check');
const scope = {
  spaceId: 'surfer-offline',
  accessScope: ['surfer-evaluator'],
  sensitivity: 'private' as const,
};
const context = {
  spaceId: scope.spaceId,
  accessScope: scope.accessScope,
  clearance: scope.sensitivity,
};
const corpus = createSurferReferenceCorpus('surfer-initial-calibration-2026-10-27-v1', scope);
await mkdir(output, { recursive: true });
const development = path.join(output, 'development');
await mkdir(development, { recursive: true });
const store = new LocalSurferExperimentStore(path.join(output, 'evaluator-only'));
const experiments = [];
for (const family of ['F1', 'F2', 'F3'] as const) {
  const dev = corpus.development.read(context, family);
  await writeFile(path.join(development, `${family}.json`), JSON.stringify(dev, null, 2), {
    mode: 0o600,
  });
  const port = createSurferReferenceDatasetPort(corpus, family);
  const descriptor = await port.describe(context);
  const candidate: SurferRuleCandidate = {
    schemaVersion: '1.0.0',
    candidateId: `bad-control-${family}`,
    domain: descriptor.domain,
    scope,
    origin: 'INDUCTION',
    description: 'Deliberately constant bad control. Validator calibration only, not induction.',
    conclusionKey: 'anomaly',
    expression: { op: 'literal', value: true },
    developmentCaseIds: descriptor.developmentCaseIds,
    assumptions: [],
    proposer: { provider: 'offline-control', model: 'none', executionId: 'initial-calibration-v1' },
  };
  const spec = {
    schemaVersion: '1.0.0',
    experimentId: `calibration-${family}`,
    datasetId: descriptor.datasetId,
    datasetRevision: 1,
    partition: 'locked',
    selectedCandidateDigest: surferDigest(candidate),
    validatorRevision: 'surfer-typed-rule-validator-v1',
    policy: { minimumCorrect: 14, minimumCoverage: 1, maxOperationsPerCase: 512 },
  };
  experiments.push({
    family,
    ...(await new SurferExperimentService(port, store).evaluate(candidate, spec, context)),
  });
}
const summary = {
  schema: 'surfer-offline-calibration-v1',
  purpose: 'INDEPENDENT_VALIDATOR_CALIBRATION_ONLY',
  modelCalls: 0,
  inductionAssessment: 'NOT_RUN',
  semanticAssessment: 'NOT_EVALUATED',
  productAcceptance: 'NOT_RUN',
  manifest: corpus.manifest,
  experiments,
};
await writeFile(path.join(output, 'summary.json'), JSON.stringify(summary, null, 2), {
  mode: 0o600,
});
console.log(
  JSON.stringify({
    output,
    cases: 192,
    modelCalls: 0,
    experiments: experiments.map(({ family, receipt, replayed }) => ({
      family,
      status: receipt.status,
      correct: receipt.correct,
      total: receipt.total,
      replayed,
    })),
  }),
);
