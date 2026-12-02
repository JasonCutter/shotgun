import type { SurferCognitiveView } from '../../../packages/contracts/src/surfer-cognition.js';
import { sha256Text } from '../../../packages/contracts/src/document-evidence.js';
import {
  surferDigest,
  surferFailure,
  type SurferLearningCase,
} from '../../../packages/contracts/src/surfer-learning.js';
import {
  SURFER_NHC_ADVISORY_DOMAIN,
  SURFER_NHC_SUSTAINED_WIND,
} from '../../../packages/contracts/src/surfer-nhc-advisory.js';

const heading =
  /^BULLETIN\n(?<label>Hurricane|Tropical Storm) [A-Za-z][A-Za-z -]+ Advisory Number +[0-9]+\nNWS National Hurricane Center Miami FL +(?<storm>(?:AL|EP)[0-9]{6})(?:\n|$)/mu;
const discussionHeading =
  /^(?<label>Hurricane|Tropical Storm) [A-Za-z][A-Za-z -]+ Discussion Number +[0-9]+\nNWS National Hurricane Center Miami FL +(?<storm>(?:AL|EP)[0-9]{6})(?:\n|$)/mu;
const observedWind =
  /^Maximum sustained winds (?:are(?: estimated to be)? near|(?:have (?:increased|decreased)|are (?:estimated|reported) to (?:have )?(?:increased|decreased)) to near) +(?<mph>[1-9][0-9]{1,2})[ \n]+mph[ \n]+\([1-9][0-9]{1,2}[ \n]+km\/h\)/mu;
const fullBulletinStart =
  /^ZCZC MIATC(?<kind>[PD])(?:AT|EP)[0-9] ALL\r?\nTTAA00 KNHC DDHHMM(?:\r?\n|$)/u;
const discussionTitle = /^DISCUSSION AND OUTLOOK[ \t]*$/mu;
const currentWindSummary =
  /^MAXIMUM SUSTAINED WINDS\.\.\.([1-9][0-9]{1,2}) MPH\.\.\.[1-9][0-9]{1,2} KM\/H[ \t]*$/gmu;
const initialForecastRow =
  /^FORECAST POSITIONS AND MAX WINDS[ \t]*\n(?:[ \t]*\n)*INIT +[0-9]{2}\/[0-9]{4}Z +[0-9]{1,2}\.[0-9][NS] +[0-9]{1,3}\.[0-9][EW] +[1-9][0-9]{1,2} KT +(?<mph>[1-9][0-9]{1,2}) MPH(?:\.\.\.[A-Z /-]+)?[ \t]*$/mu;

export const isSurferFullNhcAdvisorySource = (quote: string | undefined): boolean =>
  quote !== undefined && fullBulletinStart.test(quote.trimStart());

export const isSurferNhcAdvisorySource = (quote: string | undefined): boolean =>
  quote !== undefined &&
  ((quote.startsWith('BULLETIN\n') && heading.test(quote)) || isSurferFullNhcAdvisorySource(quote));

/** Read the publisher's classification and measured wind from either supported archive layout. */
export function readSurferNhcAdvisoryCases(
  datasetId: string,
  view: SurferCognitiveView,
  partition: 'development' | 'locked',
): SurferLearningCase[] {
  const storms = new Set<string>();
  const perPassage = partition === 'development' ? 2 : 1;
  const full = isSurferFullNhcAdvisorySource(view.anchors[0]?.rawLiteral);
  const located = full
    ? completeBulletins(view, perPassage * 16)
    : view.anchors.flatMap((anchor) => {
        const bulletins = anchor.rawLiteral.split('\n\n');
        if (bulletins.length !== perPassage) throw malformedAdvisory();
        return bulletins.map((bulletin) => ({ anchor, bulletin }));
      });
  return located.map(({ anchor, bulletin }) => {
    const technical = bulletin.startsWith('ZCZC MIATCD');
    const title = (technical ? discussionHeading : heading).exec(bulletin);
    const storm = title?.groups?.storm;
    const clause = technical
      ? initialForecastRow.exec(bulletin)
      : full
        ? corroboratedWind(bulletin)
        : observedWind.exec(bulletin.slice(title?.[0].length));
    const wind = clause?.groups?.mph;
    if (
      !title ||
      !storm ||
      !wind ||
      storms.has(storm) ||
      (!full && (title.index !== 0 || title[0].length + clause[0].length !== bulletin.length))
    )
      throw malformedAdvisory();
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
}

function completeBulletins(view: SurferCognitiveView, count: number) {
  const anchor = view.anchors[0];
  if (!anchor || anchor.scope.spaceId !== view.basis.authority.projectId) throw malformedAdvisory();
  const scope = surferDigest(anchor.scope);
  let end = 0;
  for (const part of view.anchors) {
    if (
      part.position.start !== end ||
      part.source.sourceId !== anchor.source.sourceId ||
      part.source.sourceVersionId !== anchor.source.sourceVersionId ||
      part.source.sourceContentHash !== anchor.source.sourceContentHash ||
      part.source.evidenceId !== anchor.source.evidenceId ||
      surferDigest(part.scope) !== scope
    )
      throw malformedAdvisory();
    end = part.position.end;
  }
  const source = view.anchors.map(({ rawLiteral }) => rawLiteral).join('');
  if (sha256Text(source) !== anchor.source.sourceContentHash) throw malformedAdvisory();
  const raw = source.replace(/\r\n/gu, '\n');
  const bulletins = [];
  let nextStart = 0;
  for (const match of raw.matchAll(
    /^ZCZC MIATC[PD](?:AT|EP)[0-9] ALL\nTTAA00 KNHC DDHHMM\n[\s\S]*?^NNNN[ \t]*(?=\n|$)/gmu,
  )) {
    const bulletin = match[0];
    const wireHeader = fullBulletinStart.exec(bulletin);
    const technical = wireHeader?.groups?.kind === 'D';
    const title = (technical ? discussionHeading : heading).exec(bulletin);
    if (
      raw.slice(nextStart, match.index).trim() ||
      !title ||
      !wireHeader ||
      bulletin.slice(wireHeader[0].length, title.index).trim() ||
      [...bulletin.matchAll(/^ZCZC /gmu)].length !== 1 ||
      (technical && [...bulletin.matchAll(/^INIT /gmu)].length !== 1) ||
      !/^\$\$[ \t]*$/mu.test(bulletin)
    )
      throw malformedAdvisory();
    bulletins.push({ anchor, bulletin });
    nextStart = match.index + bulletin.length;
  }
  if (bulletins.length !== count || raw.slice(nextStart).trim()) throw malformedAdvisory();
  return bulletins;
}

function corroboratedWind(bulletin: string) {
  const discussion = discussionTitle.exec(bulletin);
  const summaryHeading = /^SUMMARY OF .+[ \t]*$/mu.exec(bulletin);
  if (!discussion || !summaryHeading || summaryHeading.index >= discussion.index)
    throw malformedAdvisory();
  const summary = [
    ...bulletin.slice(summaryHeading.index, discussion.index).matchAll(currentWindSummary),
  ];
  const text = bulletin
    .slice(discussion.index + discussion[0].length)
    .split(/^(?:HAZARDS AFFECTING LAND|NEXT ADVISORY|\$\$)[ \t]*$/mu, 1)[0]!;
  const clauses = [...text.matchAll(new RegExp(observedWind.source, 'gmu'))];
  if (summary.length !== 1 || clauses.length !== 1 || summary[0]?.[1] !== clauses[0]?.groups?.mph)
    throw malformedAdvisory();
  return clauses[0];
}

function malformedAdvisory() {
  return surferFailure(
    'An NHC archive record requires a distinct storm ID, a bulletin class and one consistent current sustained wind in mph.',
  );
}
