/** Authored typed-input contract only. No credentials, DB, network, provider or actual extraction. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { structureCases, structureFixture } from '../tests/helpers/surfer-structure-fixture.js';
import { SurferDeclaredStructureComparator } from '../adapters/surfer-structure-comparison/src/index.js';
import { groundSurferStructure } from '../modules/surfer-core/src/structure.js';
import { sha256Text } from '../packages/contracts/src/document-evidence.js';
if (process.argv.length !== 2)
  throw new Error('Fixture checker has no provider/approval/execute flags.');
const comparator = new SurferDeclaredStructureComparator(),
  rows = [];
for (const item of structureCases) {
  const f = structureFixture(item),
    reference = groundSurferStructure(f.proposal, f.frame, f.view),
    candidate = groundSurferStructure(f.changed, f.frame, f.view),
    same = comparator.compare(reference, reference),
    changed = comparator.compare(candidate, reference);
  if (same.status !== 'EXACT' || changed.status !== item.expected)
    throw new Error('Authored contract mismatch: ' + item.id);
  rows.push({
    caseId: item.id,
    mutation: item.mutation,
    expected: item.expected,
    sameDeclaration: same.status,
    observed: changed.status,
    probes: changed.probes,
    kernelOperations: changed.kernelOperations,
    syntheticWitness: changed.witness !== null,
  });
}
const result = {
  schema: 'surfer-authored-structure-contract-check-v1',
  scope: 'AUTHORED_TYPED_INPUT_CONTRACT_NOT_MODEL_QUALITY',
  fixtureSha256: sha256Text(
    await readFile('tests/fixtures/surfer-structure-independent-v1.json', 'utf8'),
  ),
  comparatorRevision: comparator.revision,
  independentTexts: 12,
  contractComparisons: 24,
  sameDeclarations: 12,
  contrastDeclarations: 12,
  contractAssertionsPassed: 24,
  statusCounts: rows.reduce<Record<string, number>>((n, r) => {
    n[r.observed] = (n[r.observed] ?? 0) + 1;
    return n;
  }, {}),
  newModelCalls: 0,
  modelExtractionExecuted: 0,
  semanticAccuracy: null,
  oldV1ScoresChanged: false,
  rows,
};
await mkdir('.data/surfer-structure', { recursive: true });
await writeFile(
  '.data/surfer-structure/fixture-check.json',
  JSON.stringify(result, null, 2) + '\n',
);
console.log(
  JSON.stringify({
    scope: result.scope,
    contractComparisons: 24,
    statusCounts: result.statusCounts,
    newModelCalls: 0,
    semanticAccuracy: null,
  }),
);
