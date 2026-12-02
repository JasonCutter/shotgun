import type { SurferCognitiveView } from '../../../packages/contracts/src/surfer-cognition.js';
import {
  surferFailure,
  type SurferLearningCase,
} from '../../../packages/contracts/src/surfer-learning.js';
import {
  SURFER_NHC_ADVISORY_DOMAIN,
  SURFER_NHC_SUSTAINED_WIND,
} from '../../../packages/contracts/src/surfer-nhc-advisory.js';

const heading =
  /^BULLETIN\n(?<label>Hurricane|Tropical Storm) [A-Za-z][A-Za-z -]+ Advisory Number +[0-9]+\nNWS National Hurricane Center Miami FL +(?<storm>(?:AL|EP)[0-9]{6})(?:\n|$)/u;
const observedWind =
  /^Maximum sustained winds (?:are(?: estimated to be)? near|(?:have (?:increased|decreased)|are (?:estimated|reported) to (?:have )?(?:increased|decreased)) to near) +(?<mph>[1-9][0-9]{1,2})[ \n]+mph[ \n]+\([1-9][0-9]{1,2}[ \n]+km\/h\)$/u;

export const isSurferNhcAdvisorySource = (quote: string | undefined): boolean =>
  quote !== undefined && heading.test(quote);

/** Read the publisher's bulletin heading and current-wind clause from approved archive excerpts. */
export function readSurferNhcAdvisoryCases(
  datasetId: string,
  view: SurferCognitiveView,
  partition: 'development' | 'locked',
): SurferLearningCase[] {
  const storms = new Set<string>();
  const perPassage = partition === 'development' ? 2 : 1;
  return view.anchors.flatMap((anchor) => {
    const bulletins = anchor.rawLiteral.split('\n\n');
    if (bulletins.length !== perPassage) throw malformedAdvisory();
    return bulletins.map((bulletin) => {
      const title = heading.exec(bulletin);
      const storm = title?.groups?.storm;
      const wind = title && observedWind.exec(bulletin.slice(title[0].length))?.groups?.mph;
      if (!storm || !wind || storms.has(storm)) throw malformedAdvisory();
      storms.add(storm);
      return {
        schemaVersion: '1.0.0',
        caseId: [datasetId, partition, storm].join(':'),
        eventGroup: [datasetId, 'nhc', storm].join(':'),
        domain: SURFER_NHC_ADVISORY_DOMAIN,
        scope: anchor.scope,
        features: { [SURFER_NHC_SUSTAINED_WIND]: { value: Number(wind), unit: 'mph' } },
        observedOutcome: title.groups?.label === 'Hurricane',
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

function malformedAdvisory() {
  return surferFailure(
    'An NHC archive excerpt requires a distinct storm ID, a bulletin class and one current sustained-wind clause in mph.',
  );
}
