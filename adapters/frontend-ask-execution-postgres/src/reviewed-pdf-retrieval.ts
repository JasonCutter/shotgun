import {
  isReviewedPdfTemperatureScope,
  pageNumbersFromSourceSelectors,
  type SourceSelector,
} from '../../../packages/contracts/src/document-evidence.js';
import type {
  AskKnowledgeQueryExecutor,
  AskReviewedPdfComparisonItem,
  AskReviewedPdfComparisonTarget,
} from '../../../modules/frontend-ask-execution/src/index.js';
import { isSurferEnvironmentalObservationQuestion } from '../../../packages/contracts/src/surfer-ask-observation.js';

const temperatureQuestion = /온도|몇\s*도|°\s*[CF]|\btemperature\b/iu;
const unsupportedJoin = /제외|말고|아닌|또는|혹은|\b(?:except|instead of|rather than|or)\b/iu;
const testName = /저\s*온|고\s*온|\b(?:low|high)[\s-]+temperature\b/giu;
const comparisonJoin =
  /[·,;]|\s+(?:그리고|및)\s+|\band\b|(?<=저온|고온|시험|시도|온도)(?:과|와)(?=\s)/iu;
const trailingInstruction =
  /^(?:(?:각(?:각)?\s*)?근거(?:도|를)?\s+인용|cite (?:each|the) (?:source|evidence)|완료\s*여부(?:도|를)?\s+알려)/iu;

function requestedScope(wording: string): AskReviewedPdfComparisonTarget | undefined {
  const low = /저\s*온|\blow[\s-]+temperature\b/iu.test(wording);
  const high = /고\s*온|\bhigh[\s-]+temperature\b/iu.test(wording);
  const initial = /최초|첫\s*(?:번째|시험|시도)|초회|처음|\b(?:initial|first)\b/iu.test(wording);
  const retest = /재\s*(?:시험|시도)|두\s*번째|2\s*차|\b(?:retest|second attempt|rerun)\b/iu.test(
    wording,
  );
  const nonOperating = /비가동|\bnon-operating\b/iu.test(wording);
  const operating = /(?<!비)가동|(?<!non-)\boperating\b/iu.test(wording);
  if (low === high || (initial && retest) || (operating && nonOperating)) return undefined;
  return {
    test: low ? 'LOW_TEMPERATURE' : 'HIGH_TEMPERATURE',
    attempt: initial ? 'INITIAL' : retest ? 'RETEST' : undefined,
    operatingMode: nonOperating ? 'NON_OPERATING' : operating ? 'OPERATING' : undefined,
  };
}

function requestedScopes(question: string) {
  if (unsupportedJoin.test(question)) return undefined;
  const wording = question
    .replace(/비\s+가동/gu, '비가동')
    .replace(/\b(?:non[\s\p{Pd}]+|not\s+)operating\b/giu, 'non-operating');
  const namedTests = [...wording.matchAll(testName)];
  if (namedTests.length < 2 || !comparisonJoin.test(wording)) {
    const single = requestedScope(wording);
    return single ? [single] : undefined;
  }
  if (namedTests.length > 3) return undefined;
  const clauses = wording
    .split(comparisonJoin)
    .map((clause) => clause.trim())
    .filter(Boolean);
  if (trailingInstruction.test(clauses.at(-1) ?? '')) clauses.pop();
  // Every comparison arm must name its own test. A trailing bare "retest"
  // cannot inherit the last test name or earlier temperature.
  if (clauses.length !== namedTests.length) return undefined;
  const scopes = clauses.map(requestedScope);
  return scopes.every((scope) => scope !== undefined) ? scopes : undefined;
}

type ReviewedCandidate = {
  evidenceId: string | null;
  scope: unknown;
  selectors: readonly SourceSelector[] | null;
  current: boolean;
  text: string | null;
};

function hasPageBox(selectors: ReviewedCandidate['selectors']) {
  const pages = pageNumbersFromSourceSelectors(selectors);
  return (
    pages.length === 1 &&
    selectors?.some(
      (selector) =>
        selector.type === 'BoundingBoxSelector' &&
        selector.unit === 'pt' &&
        selector.page === pages[0] &&
        selector.width > 0 &&
        selector.height > 0,
    )
  );
}

type ReviewedPdfResolution = {
  evidenceIds: readonly string[];
  comparison?: readonly AskReviewedPdfComparisonItem[];
};

const held: ReviewedPdfResolution = { evidenceIds: [] };

/** undefined leaves other retrieval paths available. An empty result holds a reviewed scan. */
export async function reviewedPdfTemperatureEvidence(
  queryable: AskKnowledgeQueryExecutor,
  context: {
    projectId: string;
    sourceId: string;
    sourceVersionId: string;
    accessScope: readonly string[];
    allowedSensitivities: readonly string[];
    question: string;
    allowComparison: boolean;
  },
): Promise<ReviewedPdfResolution | undefined> {
  if (!temperatureQuestion.test(context.question)) return undefined;
  const { rows } = await queryable.query<ReviewedCandidate>(
    `WITH active AS (
       SELECT r.revision_id, r.source_map, r.source_content_hash, v.source_version_id,
              NOT EXISTS (
                SELECT 1 FROM asset.source_versions AS newer
                WHERE newer.source_id=v.source_id AND newer.version_number > v.version_number
              ) AS current,
              (i.revision_id IS NOT NULL) AS indexed
       FROM asset.sources AS s
       JOIN asset.source_versions AS v ON v.source_id=s.source_id
       JOIN asset.original_assets AS a ON a.asset_id=v.original_asset_id
       JOIN transformation.revisions AS r
         ON r.project_id=s.project_id AND r.source_id=s.source_id
         AND r.source_version_id=v.source_version_id
       LEFT JOIN source_product.source_stage3_progress AS p
         ON p.project_id=s.project_id AND p.source_id=s.source_id
         AND p.source_version_id=v.source_version_id AND p.state='STAGE3_COMPLETED'
       LEFT JOIN evidence.indexing_results AS i
         ON i.indexing_result_id=p.indexing_result_id AND i.project_id=p.project_id
         AND i.source_id=p.source_id AND i.source_version_id=p.source_version_id
         AND i.revision_id=r.revision_id AND i.status='INDEXED'
       WHERE s.project_id=$1 AND s.source_id::text=$2 AND v.source_version_id::text=$3
         AND v.media_type='application/pdf' AND r.source_content_hash=a.content_hash
         AND r.transformer_id='shotgun.document-formats'
         AND r.transformer_version ~ '^1[.](17|18)[.]0-review[.][a-f0-9]{64}$'
         AND r.source_map->'entries'->0->>'origin'='annotation'
         AND v.access_scope <@ $4::text[] AND v.sensitivity=ANY($5::text[])
         AND r.access_scope <@ $4::text[] AND r.sensitivity=ANY($5::text[])
       ORDER BY indexed DESC, r.revision_id LIMIT 1
     )
     SELECT active.current, verified.*
     FROM active
     LEFT JOIN LATERAL (
       SELECT e.evidence_id::text AS "evidenceId",
              entry->'reviewedPdfTemperature' AS scope, e.selectors, e.quote->>'exact' AS text
       FROM jsonb_array_elements(active.source_map->'entries') AS sm(entry)
       JOIN evidence.spans AS e ON e.revision_id=active.revision_id
         AND e.pointer=entry->>'pointer'
       WHERE active.current AND active.indexed AND entry ? 'reviewedPdfTemperature'
         AND entry->>'origin'='source' AND entry->>'nodeKind'='paragraph'
         AND entry->>'sourceVersionId'=active.source_version_id::text
         AND entry->>'sourceContentHash'=active.source_content_hash
         AND e.project_id=$1 AND e.source_id::text=$2
         AND e.source_version_id=active.source_version_id AND e.origin='source'
         AND e.node_kind='paragraph' AND e.quote=entry->'quote'
         AND e.exact_hash=entry->>'exactHash' AND e.selectors=entry->'selectors'
         AND e.access_scope <@ $4::text[] AND e.sensitivity=ANY($5::text[])
       LIMIT 13
     ) AS verified ON true`,
    [
      context.projectId,
      context.sourceId,
      context.sourceVersionId,
      context.accessScope,
      context.allowedSensitivities,
    ],
  );
  if (!rows.length) return undefined;
  const requested = requestedScopes(context.question);
  if (
    !requested ||
    rows.length > 12 ||
    !rows[0]?.current ||
    isSurferEnvironmentalObservationQuestion(context.question) ||
    (requested.length > 1 && !context.allowComparison)
  )
    return held;
  const candidates = rows.flatMap(({ evidenceId, scope, selectors, text }) =>
    evidenceId &&
    isReviewedPdfTemperatureScope(scope) &&
    hasPageBox(selectors) &&
    text &&
    (scope.finding === 'EXPOSURE') === /\d\s*°\s*[CF]\b/u.test(text)
      ? [{ evidenceId, scope, text }]
      : [],
  );
  const matches = requested.map((target) => {
    const matching = candidates.filter(
      ({ scope }) =>
        scope.test === target.test &&
        (!target.attempt || scope.attempt === target.attempt) &&
        (!target.operatingMode || scope.operatingMode === target.operatingMode),
    );
    if (!matching.length) return null;
    const scopes = new Set(matching.map(({ scope }) => scope.operatingMode + ':' + scope.attempt));
    if (scopes.size !== 1) return undefined;
    const measurements = matching.filter(({ scope }) => scope.finding === 'EXPOSURE');
    const selected = measurements.length ? measurements : matching;
    return selected.length === 1 ? selected[0] : undefined;
  });
  if (!matches.every((match) => match !== undefined)) return held;
  const verified = matches.filter((match) => match !== null);
  if (
    new Set(verified.map(({ scope }) => scope.operatingMode)).size > 1 &&
    requested.some(({ operatingMode }) => operatingMode === undefined)
  )
    return held;
  const evidenceIds = verified.map(({ evidenceId }) => evidenceId);
  if (
    !evidenceIds.length ||
    new Set(evidenceIds).size !== evidenceIds.length ||
    new Set(requested.map(({ test, attempt, operatingMode }) =>
      [test, attempt ?? '', operatingMode ?? ''].join(':'),
    )).size !== requested.length
  ) return held;
  if (matches.length === 1) return { evidenceIds };
  const comparison: AskReviewedPdfComparisonItem[] = [];
  for (const [index, match] of matches.entries()) {
    if (match === null) {
      comparison.push({ evidenceId: null, scope: requested[index]!, temperature: null });
      continue;
    }
    const { evidenceId, scope, text } = match;
    const quantities = [
      ...text.matchAll(/(?<![\d,.\p{Pd}−])([-+−]?\d+(?:\.\d+)?)\s*°\s*([CF])\b/gu),
    ];
    if (scope.finding === 'COMPLETION') {
      if (quantities.length || !/\b(?:completion|completed)\b/iu.test(text)) return held;
      comparison.push({ evidenceId, scope, temperature: null });
    } else {
      const quantity = quantities[0];
      const value = Number(quantity?.[1]?.replace('−', '-'));
      if (quantities.length !== 1 || !quantity || !Number.isFinite(value)) return held;
      comparison.push({
        evidenceId,
        scope,
        temperature: { value, unit: quantity[2] === 'F' ? 'degF' : 'degC' },
      });
    }
  }
  return { evidenceIds, comparison };
}
