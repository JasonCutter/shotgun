import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sha256Text } from '../../packages/contracts/src/document-evidence.js';
import type { SurferCognitiveView } from '../../packages/contracts/src/surfer-cognition.js';
import { readSurferBuildingEnergyCases } from '../../modules/surfer-learning/src/building-energy-records.js';

const csv = readFileSync(
  new URL('../fixtures/surfer-building-energy-original/corrected-locked.csv', import.meta.url),
  'utf8',
);
const [headers, ...rows] = csv
  .trimEnd()
  .split('\n')
  .map((row) => row.split(',').map((cell) => cell.slice(1, -1)));
const facts = rows.flatMap((row) => row.map((cell, index) => headers![index] + ': ' + cell));
const canonical = [...headers!, ...rows.flat(), ...facts].join('\n\n');

// The product integration creates observations from the indexed upload. These cases exercise
// the stricter coverage and identity checks on already constructed observations.
function view(text: string, hash?: string) {
  const source = {
    sourceId: 'csv',
    sourceVersionId: 'version',
    sourceContentHash: sha256Text(csv),
    evidenceId: 'root',
    evidenceTextHash: hash,
    pointer: '',
  };
  if (!hash) delete source.evidenceTextHash;
  const anchors = Array.from({ length: 16 }, (_, index) => {
    const start = Math.floor((index * text.length) / 16);
    const end = Math.floor(((index + 1) * text.length) / 16);
    return {
      position: { start, end },
      rawLiteral: text.slice(start, end),
      source,
      scope: { spaceId: 'project', sensitivity: 'public', accessScope: ['owner'] },
    };
  });
  return {
    anchors,
    basis: { authority: { projectId: 'project' } },
  } as unknown as SurferCognitiveView;
}

describe('original building energy CSV learning', () => {
  it('requires the complete canonical root pinned to the CSV upload', () => {
    const hash = sha256Text(canonical);
    const rows = readSurferBuildingEnergyCases('fixture', view(canonical, hash), 'locked');
    expect(rows).toHaveLength(16);
    expect(rows.filter(({ observedOutcome }) => observedOutcome)).toHaveLength(8);
    expect(() => readSurferBuildingEnergyCases('fixture', view(canonical), 'locked')).toThrow();
    expect(() =>
      readSurferBuildingEnergyCases('fixture', view(canonical.slice(0, -1), hash), 'locked'),
    ).toThrow();
  });

  it('rejects a valid new source hash when derived CSV facts disagree with the cells', () => {
    const altered = canonical.replace(/letterscore: [A-D]/u, 'letterscore: F');
    expect(altered).not.toBe(canonical);
    expect(() =>
      readSurferBuildingEnergyCases('fixture', view(altered, sha256Text(altered)), 'locked'),
    ).toThrow();
  });
});
