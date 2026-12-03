import type {
  SurferCognitiveView,
  SurferObservationAnchor,
} from '../../../packages/contracts/src/surfer-cognition.js';
import { sha256Text } from '../../../packages/contracts/src/document-evidence.js';
import {
  surferDigest,
  surferFailure,
  type SurferLearningCase,
} from '../../../packages/contracts/src/surfer-learning.js';
import {
  SURFER_BUILDING_ENERGY_DOMAIN,
  SURFER_BUILDING_ENERGY_SCORE,
} from '../../../packages/contracts/src/surfer-building-energy.js';

const header = 'Building energy assessment for BBL ';
const record =
  /^Building energy assessment for BBL (?<bbl>[1-5][0-9]{9})\. (?<observations>[^\r\n]+)\.$/u;
const propertyClass = /^Property class [A-Z][0-9]{1,3}$/u;
const energyScore = /^The ENERGY STAR score was (100|[1-9][0-9]?) points$/u;
const energyGrade = /^The published energy grade was ([A-D])$/u;
const csvColumns = ['bbl', 'energy_star_score', 'letterscore'];
const csvPreamble = csvColumns.join('\n\n') + '\n\n';

export const isSurferBuildingEnergyCsv = (canonicalText: string | undefined): boolean =>
  canonicalText?.startsWith(csvPreamble) === true;

export const isSurferBuildingEnergySource = (quote: string | undefined): boolean =>
  quote?.startsWith(header) === true || isSurferBuildingEnergyCsv(quote);

/** Caller binds the view to a complete current Source before passing the observations. */
export function readSurferBuildingEnergyCases(
  datasetId: string,
  view: SurferCognitiveView,
  partition: 'development' | 'locked',
): SurferLearningCase[] {
  if (isSurferBuildingEnergyCsv(view.anchors[0]?.rawLiteral))
    return readIndexedCsv(datasetId, view, partition);
  const bbls = new Set<string>();
  const perPassage = partition === 'development' ? 2 : 1;
  return view.anchors.flatMap((anchor) => {
    const paragraphs = anchor.rawLiteral.replace(/\n$/u, '').split('\n\n');
    if (paragraphs.length !== perPassage) throw invalidBuildingEnergy();
    return paragraphs.map((paragraph) => {
      const fields = record.exec(paragraph)?.groups;
      if (!fields || bbls.has(fields.bbl!)) throw invalidBuildingEnergy();
      const sentences = fields.observations!.split('. ');
      const classes = sentences.filter((sentence) => propertyClass.test(sentence));
      const scores = sentences.flatMap((sentence) => energyScore.exec(sentence)?.[1] ?? []);
      const grades = sentences.flatMap((sentence) => energyGrade.exec(sentence)?.[1] ?? []);
      if (
        sentences.length !== 3 ||
        classes.length !== 1 ||
        scores.length !== 1 ||
        grades.length !== 1
      )
        throw invalidBuildingEnergy();
      const bbl = fields.bbl!;
      bbls.add(bbl);
      return buildingCase(datasetId, partition, anchor, bbl, Number(scores[0]), grades[0]!);
    });
  });
}

function readIndexedCsv(
  datasetId: string,
  view: SurferCognitiveView,
  partition: 'development' | 'locked',
): SurferLearningCase[] {
  const first = view.anchors[0];
  if (
    !first ||
    view.anchors.length !== 16 ||
    first.scope.spaceId !== view.basis.authority.projectId
  )
    throw invalidBuildingEnergy();
  const lineage = surferDigest(first.source);
  const scope = surferDigest(first.scope);
  let end = 0;
  for (const anchor of view.anchors) {
    if (
      anchor.position.start !== end ||
      surferDigest(anchor.source) !== lineage ||
      surferDigest(anchor.scope) !== scope ||
      anchor.source.pointer !== ''
    )
      throw invalidBuildingEnergy();
    end = anchor.position.end;
  }
  const text = view.anchors.map((anchor) => anchor.rawLiteral).join('');
  if (sha256Text(text) !== first.source.evidenceTextHash) throw invalidBuildingEnergy();
  const blocks = text.slice(csvPreamble.length).split('\n\n');
  const rowCount = partition === 'development' ? 32 : 16;
  const cells = blocks.slice(0, rowCount * csvColumns.length);
  const facts = blocks.slice(cells.length);
  if (
    blocks.length !== rowCount * csvColumns.length * 2 ||
    facts.some(
      (fact, index) => fact !== csvColumns[index % csvColumns.length] + ': ' + cells[index],
    )
  )
    throw invalidBuildingEnergy();
  const seen = new Set<string>();
  return Array.from({ length: rowCount }, (_, row) => {
    const [bbl, score, grade] = cells.slice(row * 3, row * 3 + 3);
    if (
      !bbl ||
      !/^[1-5][0-9]{9}$/u.test(bbl) ||
      seen.has(bbl) ||
      !score ||
      !/^(?:[1-9][0-9]?|100)$/u.test(score) ||
      !grade ||
      !/^[A-D]$/u.test(grade)
    )
      throw invalidBuildingEnergy();
    seen.add(bbl);
    return buildingCase(datasetId, partition, first, bbl, Number(score), grade);
  });
}

function buildingCase(
  datasetId: string,
  partition: 'development' | 'locked',
  anchor: SurferObservationAnchor,
  bbl: string,
  score: number,
  grade: string,
): SurferLearningCase {
  return {
    schemaVersion: '1.0.0',
    caseId: `${datasetId}:${partition}:energy-${bbl}`,
    eventGroup: `${datasetId}:building:${bbl}`,
    domain: SURFER_BUILDING_ENERGY_DOMAIN,
    scope: anchor.scope,
    features: { [SURFER_BUILDING_ENERGY_SCORE]: { value: score, unit: 'points' } },
    observedOutcome: grade === 'A',
    witnesses: [
      {
        sourceId: anchor.source.sourceId,
        sourceVersionId: anchor.source.sourceVersionId,
        evidenceId: anchor.source.evidenceId,
        materialDigest: anchor.source.sourceContentHash,
      },
    ],
  };
}

function invalidBuildingEnergy() {
  return surferFailure(
    'Building energy records require one exact score and one published grade for each distinct BBL.',
  );
}
