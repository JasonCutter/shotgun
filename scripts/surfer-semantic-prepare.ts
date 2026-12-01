/** Offline review bundle only. No credentials, DB, provider metadata or model requests. */
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { createSurferSemanticSuite } from '../adapters/surfer-reference-corpus/src/semantic.js';
import { SURFER_DEEPSEEK_BASELINE_POLICY as policy } from '../adapters/ai-provider-deepseek/src/surfer-budget.js';
import { surferDigest } from '../packages/contracts/src/surfer-learning.js';
import { sha256Text } from '../packages/contracts/src/document-evidence.js';
if (process.argv.length !== 2)
  throw new Error('Preparation has no execute/credential/approval flags.');
const suite = createSurferSemanticSuite(),
  directory = '.data/surfer-semantic-run';
const mandatoryFiles = [
  'packages/contracts/src/surfer-semantic-run.ts',
  'modules/surfer-execution/src/semantic-runner.ts',
  'modules/surfer-execution/src/provider-executor.ts',
  'adapters/surfer-semantic-run-postgres/src/index.ts',
  'adapters/surfer-semantic-run-in-memory/src/index.ts',
  'adapters/surfer-shotgun-bridge/src/provider.ts',
  'adapters/surfer-shotgun-bridge/src/model-inspection.ts',
  'adapters/ai-provider-deepseek/src/index.ts',
  'adapters/ai-provider-deepseek/src/surfer-budget.ts',
  'adapters/surfer-reference-corpus/src/semantic.ts',
  'adapters/surfer-account-authority-postgres/src/index.ts',
  'scripts/surfer-semantic-prepare.ts',
  'package-lock.json',
];
async function codeFiles(directory: string): Promise<string[]> {
  const result: string[] = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.isSymbolicLink()) continue;
    const file = directory + '/' + entry.name;
    if (entry.isDirectory()) result.push(...(await codeFiles(file)));
    else if (/\.(?:ts|mts|js|mjs|cjs|json|sql)$/.test(entry.name)) result.push(file);
  }
  return result;
}
// Pin the repository code closure, not only the new coordinator files. Never reads .env/secrets.
const files = [
  ...new Set([
    ...mandatoryFiles,
    ...(
      await Promise.all(
        ['packages', 'modules', 'adapters', 'assemblies', 'scripts', 'db/migrations'].map(
          codeFiles,
        ),
      )
    ).flat(),
  ]),
].sort();
const sourcePins = Object.fromEntries(
  await Promise.all(files.map(async (f) => [f, sha256Text(await readFile(f, 'utf8'))])),
);
const maximum = {
  calls: 24,
  inputTokens: 1048576 * 24,
  outputTokens: 4096 * 24,
  moneyMicros: policy.maximumMoneyMicros,
  elapsedMs: 60000 * 24,
};
const review = {
  schema: 'surfer-semantic-live-review-v1',
  status: 'PREPARED_NOT_AUTHORIZED',
  purpose: 'FIRST_ACTUAL_24_CASE_SEMANTIC_BASELINE',
  mode: 'ISOLATED_LIVE_ACCEPTANCE',
  provider: policy.provider,
  modelAlias: policy.modelId,
  declaredRelease: policy.declaredRelease,
  weightsPin: 'API_ALIAS_AND_REPORTED_METADATA_NOT_IMMUTABLE_WEIGHTS',
  namespace: 'NEW_SURFER_BASELINE_NO_PRIOR_STOP_OR_GOLD_REUSE',
  datasetDigest: surferDigest(suite.manifest),
  sourceDigest: suite.manifest.sourceDigest,
  oracleDigest: suite.manifest.oracleDigest,
  evaluatorRevision: suite.manifest.evaluatorRevision,
  cases: suite.manifest.records.map((r) => r.id),
  caseCount: 24,
  checkedFields: 65,
  maximum,
  concurrency: 1,
  automaticRepairs: 0,
  automaticRetries: 0,
  metadataReads: 1,
  maximumProviderApiRequests: 25,
  contextReservationMeaning: 'ENTIRE_PROVIDER_CONTEXT_CAPACITY_NOT_EXPECTED_USAGE',
  priceMeaning: policy.priceMeaning,
  pricing: policy,
  codeDigest: surferDigest(sourcePins),
  sourcePins,
  approvalScope: [
    'Create empty isolated workload DB/assets and seed only the 24 authored text inputs',
    'Reuse a currently authorized existing DeepSeek credential through the Vault, without plaintext/env copying or issuing a new key',
    'Verify persistent authority/store/account/remaining quota; apply reviewed inactive migration144 and approved live root/registration/link only if existing egress can be quiesced without stopping the operating app',
    'Apply journal migration145 only to the isolated workload',
    'One approved GET /models and at most 24 bounded non-thinking JSON generation requests; UNKNOWN counts toward the ceiling and stops the run',
    'Archive all responses/usage/failures and scoped comparison; preserve previous STOP, frozen references, operating configuration/data',
  ],
  stopConditions: [
    'No fresh runtime approval/identity/egress',
    'Metadata/context/name differs or is stale',
    'Account/credential ownership or registered egress coverage unverified',
    'Insufficient shared allowance or possible UNKNOWN',
    'Price evidence changed/expired',
    'Operating app stop or configuration change would be needed',
    'Source/currentness/code/profile/evaluator drift',
    'Transport/usage unknown or cancellation',
  ],
  priorAcceptance: {
    ref: 'docs/implementation/vp-full-completion-2026-10-12/isolated-image-live-acceptance-2026-10-15.md',
    remainingCalls: 0,
    disposition: 'PRESERVE_STOP_DO_NOT_REUSE',
  },
  actualModelCalls: 0,
  actualSemanticExecutions: 0,
};
await mkdir(directory, { recursive: true });
await writeFile(
  `${directory}/live-review.json`,
  JSON.stringify({ ...review, reviewDigest: surferDigest(review) }, null, 2) + '\n',
);
await writeFile(
  `${directory}/inputs.json`,
  JSON.stringify(
    suite.manifest.records.map((r) => suite.input(r.id)),
    null,
    2,
  ) + '\n',
);
await writeFile(
  `${directory}/not-run.json`,
  JSON.stringify(
    { status: 'NOT_RUN', actualModelCalls: 0, evaluation: suite.evaluate([]) },
    null,
    2,
  ) + '\n',
);
console.log(
  JSON.stringify({
    status: review.status,
    caseCount: 24,
    maxModelCalls: 24,
    metadataReads: 1,
    maximumMoneyMicros: maximum.moneyMicros,
    actualModelCalls: 0,
    reviewDigest: surferDigest(review),
  }),
);
