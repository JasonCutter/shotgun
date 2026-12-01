import type { SurferCognitiveView } from '../../../packages/contracts/src/surfer-cognition.js';
import {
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

export const isSurferBuildingEnergySource = (quote: string | undefined): boolean =>
  quote?.startsWith(header) === true;

/** Caller binds the view to a complete current Source before passing the observations. */
export function readSurferBuildingEnergyCases(
  datasetId: string,
  view: SurferCognitiveView,
  partition: 'development' | 'locked',
): SurferLearningCase[] {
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
      return {
        schemaVersion: '1.0.0',
        caseId: `${datasetId}:${partition}:energy-${bbl}`,
        eventGroup: `${datasetId}:building:${bbl}`,
        domain: SURFER_BUILDING_ENERGY_DOMAIN,
        scope: anchor.scope,
        features: { [SURFER_BUILDING_ENERGY_SCORE]: { value: Number(scores[0]), unit: 'points' } },
        observedOutcome: grades[0] === 'A',
        witnesses: [
          {
            sourceId: anchor.source.sourceId,
            sourceVersionId: anchor.source.sourceVersionId,
            evidenceId: anchor.source.evidenceId,
            materialDigest: anchor.source.sourceContentHash,
          },
        ],
      };
    });
  });
}

function invalidBuildingEnergy() {
  return surferFailure(
    'Building energy record requires one property class, one exact score and one published grade for a distinct BBL.',
  );
}
