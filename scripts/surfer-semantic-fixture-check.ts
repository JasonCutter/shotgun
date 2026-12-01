/** Offline fixture inventory only. No provider, credentials, database or app is loaded. */
import { mkdir, writeFile } from 'node:fs/promises';
import { createSurferSemanticSuite } from '../adapters/surfer-reference-corpus/src/semantic.js';

if (process.argv.length !== 2)
  throw new Error('Offline fixture inventory accepts no live/configuration flags.');
const suite = createSurferSemanticSuite(),
  output = '.data/surfer-provider';
await mkdir(output, { recursive: true });
await writeFile(`${output}/semantic-manifest.json`, JSON.stringify(suite.manifest, null, 2) + '\n');
await writeFile(
  `${output}/semantic-inputs.json`,
  JSON.stringify(
    suite.manifest.records.map((r) => suite.input(r.id)),
    null,
    2,
  ) + '\n',
);
await writeFile(
  `${output}/semantic-not-run.json`,
  JSON.stringify(
    {
      schema: 'surfer-semantic-baseline-preparation-v1',
      status: 'NOT_RUN',
      modelCalls: 0,
      profileIdentityStatus: 'NOT_PINNED_TO_A_LIVE_AUTHORITY',
      actualProviderObservationRecords: 0,
      evaluation: suite.evaluate([]),
      missingLiveGates: [
        'SURFER_COGNITION account-wide execution authority class and approved shared accounting',
        'Authorized isolated resolver/vault identity and current deployment egress',
        'Reviewed model-specific input-token bound and exact price/workload profile',
        'Pinned actual baseline/candidate profiles and independent evaluation protocol',
      ],
    },
    null,
    2,
  ) + '\n',
);
console.log(
  JSON.stringify({
    status: 'OFFLINE_FIXTURE_INVENTORY_ONLY',
    cases: suite.manifest.count,
    checkedFields: suite.manifest.checkedFieldCount,
    modelCalls: 0,
  }),
);
