import type { Pool, PoolClient } from 'pg';
import type { AskExecutionEvidence } from '../../../modules/frontend-ask-execution/src/index.js';
import { pageNumbersFromSourceSelectors, sha256Text } from '../../../packages/contracts/src/document-evidence.js';
import type { SourcesStage3EvidenceIndexedInput } from '../../../modules/frontend-sources-write/src/stage3-pipeline.js';
import { withSafePostgresTransaction } from '../../../packages/postgres-transaction/src/index.js';
import type { SurferAskSourceHead } from '../../../packages/contracts/src/surfer-ask-memory.js';
import type { SurferAskSourceRequest } from '../../../packages/contracts/src/surfer-source.js';
import {
  assertSurferAskSectionPolicies,
  isSurferSectionPolicyText,
  isSurferFarPdfRevision,
  readSurferFarPdfPolicy,
  matchesSurferAskSectionPolicy,
  readSurferSectionPolicy,
  SURFER_SECTION_POLICY_REVISION,
  SURFER_FAR_PDF_REVISIONS,
  type SurferAskSectionPolicy,
} from '../../../packages/contracts/src/surfer-ask-policy.js';
import { surferDigest, surferFailure } from '../../../packages/contracts/src/surfer-learning.js';
import type { PostgresSurferSourceSession } from '../../surfer-shotgun-source-postgres/src/index.js';

function farPdfRevision(contentHash: string) {
  return Object.keys(SURFER_FAR_PDF_REVISIONS).filter(isSurferFarPdfRevision).find(
    (revision) => SURFER_FAR_PDF_REVISIONS[revision].hash === contentHash,
  );
}

/** This consumes the durable Stage 4 continuation after Stage 3 committed its exact spans. */
export async function prepareIndexedFarPdfPolicy(
  db: Pool,
  input: SourcesStage3EvidenceIndexedInput,
) {
  if (input.sensitivity !== 'public') return;
  await withSafePostgresTransaction(db, async (client) => {
    const { rows } = await client.query<{
      content_hash: string; evidence_id: string; indexing_result_id: string;
      exact_quote: string; selectors: Parameters<typeof pageNumbersFromSourceSelectors>[0];
    }>(
      `SELECT asset.content_hash, spans.evidence_id, idx.indexing_result_id,
              spans.quote ->> 'exact' AS exact_quote, spans.selectors
       FROM asset.source_versions AS version
       JOIN asset.original_assets AS asset ON asset.asset_id = version.original_asset_id
       JOIN source_product.source_stage3_progress AS progress
         ON progress.project_id = $1 AND progress.source_id = version.source_id
         AND progress.source_version_id = version.source_version_id
       JOIN evidence.indexing_results AS idx
         ON idx.indexing_result_id = progress.indexing_result_id
         AND idx.project_id = $1 AND idx.source_id = version.source_id
         AND idx.source_version_id = version.source_version_id
       JOIN evidence.spans AS spans
         ON spans.project_id = $1 AND spans.source_id = version.source_id
         AND spans.source_version_id = version.source_version_id AND spans.revision_id = idx.revision_id
       WHERE version.source_id = $2 AND version.source_version_id = $3 AND idx.revision_id = $4
         AND version.media_type = 'application/pdf' AND version.sensitivity = 'public'
         AND version.access_scope <@ $5::text[] AND spans.access_scope <@ $5::text[]
         AND progress.state = 'STAGE3_COMPLETED' AND idx.status = 'INDEXED'
         AND spans.node_kind = 'paragraph' AND spans.sensitivity = 'public'
         AND asset.content_hash = ANY($6::text[])
         AND char_length(spans.quote ->> 'exact') <= 768
         AND (spans.quote ->> 'exact') LIKE '%Micro-purchase%threshold%means%'
       FOR SHARE OF version, progress, idx, spans`,
      [input.projectId, input.sourceId, input.sourceVersionId, input.revisionId,
        input.accessScope, Object.values(SURFER_FAR_PDF_REVISIONS).map(({ hash }) => hash)],
    );
    const policies: SurferAskSectionPolicy[] = [];
    for (const row of rows) {
      const revision = farPdfRevision(row.content_hash);
      const pages = pageNumbersFromSourceSelectors(row.selectors);
      if (!revision || pages.length !== 1 || pages[0] !== 16) continue;
      const candidates = readSurferFarPdfPolicy(row.exact_quote, revision);
      if (!candidates.length) continue;
      policies.push({
        revision, evidenceId: row.evidence_id, contentHash: sha256Text(row.exact_quote), candidates,
        source: {
          sourceId: input.sourceId, sourceVersionId: input.sourceVersionId,
          revisionId: input.revisionId, indexingResultId: row.indexing_result_id,
        },
      });
    }
    if (policies.length === 1) await storeSectionPolicies(client, input.projectId, policies);
  }, { module: 'surfer.ask', operation: 'prepare-indexed-far-pdf-policy' });
}

/** Resolve only the immediate, public predecessor of a verified current PDF. */
export async function readFarPdfPredecessor(
  db: Pool | PoolClient,
  projectId: string,
  accessScope: readonly string[],
  current: SurferAskSectionPolicy,
  date: string,
) {
  if (!isSurferFarPdfRevision(current.revision)) return null;
  const edition = SURFER_FAR_PDF_REVISIONS[current.revision];
  if (date >= edition.start) return null;
  const former = Object.keys(SURFER_FAR_PDF_REVISIONS).filter(isSurferFarPdfRevision).find((revision) => {
    const candidate = SURFER_FAR_PDF_REVISIONS[revision];
    return date >= candidate.start && date <= candidate.end;
  });
  if (!former) return null;
  const { rows } = await db.query<{
    payload: SurferAskSectionPolicy; digest: string; exact_quote: string;
    source_version_id: string; revision_id: string; indexing_result_id: string; evidence_id: string;
    selectors: Parameters<typeof pageNumbersFromSourceSelectors>[0];
  }>(
    `SELECT candidate.payload, candidate.digest, spans.quote ->> 'exact' AS exact_quote, spans.selectors,
            version.source_version_id, idx.revision_id, idx.indexing_result_id, spans.evidence_id
     FROM asset.source_versions AS latest
     JOIN asset.source_versions AS version
       ON version.source_id = latest.source_id AND version.version_number = latest.version_number - 1
     JOIN asset.original_assets AS asset ON asset.asset_id = version.original_asset_id
     JOIN source_product.source_stage3_progress AS progress
       ON progress.project_id = $1 AND progress.source_id = version.source_id
       AND progress.source_version_id = version.source_version_id
     JOIN evidence.indexing_results AS idx
       ON idx.indexing_result_id = progress.indexing_result_id AND idx.project_id = $1
       AND idx.source_id = version.source_id AND idx.source_version_id = version.source_version_id
     JOIN frontend_ask.surfer_section_policy_candidates AS candidate
       ON candidate.project_id = $1 AND candidate.source_version_id = version.source_version_id
       AND candidate.revision_id = idx.revision_id::text AND candidate.indexing_result_id = idx.indexing_result_id::text
     JOIN evidence.spans AS spans
       ON spans.project_id = $1 AND spans.source_id = version.source_id
       AND spans.source_version_id = version.source_version_id
       AND spans.revision_id = idx.revision_id AND spans.evidence_id::text = candidate.evidence_id
     WHERE latest.source_id = $2 AND latest.source_version_id = $3
       AND latest.sensitivity = 'public' AND latest.access_scope <@ $4::text[]
       AND version.media_type = 'application/pdf' AND version.sensitivity = 'public'
       AND version.access_scope <@ $4::text[] AND spans.access_scope <@ $4::text[]
       AND progress.state = 'STAGE3_COMPLETED' AND idx.status = 'INDEXED'
       AND spans.node_kind = 'paragraph' AND spans.sensitivity = 'public'
       AND candidate.extractor_revision = $5 AND asset.content_hash = $6 LIMIT 2
     ${'release' in db ? 'FOR SHARE OF latest, version, progress, idx, spans' : ''}`,
    [projectId, current.source.sourceId, current.source.sourceVersionId, accessScope,
      former, SURFER_FAR_PDF_REVISIONS[former].hash],
  );
  if (rows.length !== 1) return null;
  const row = rows[0]!;
  const { payload: policy, digest, exact_quote: exactQuote, selectors } = row;
  assertSurferAskSectionPolicies([policy]);
  const pageNumbers = pageNumbersFromSourceSelectors(selectors);
  return policy.revision === former && policy.source.sourceId === current.source.sourceId &&
    policy.source.revisionId === row.revision_id && policy.source.indexingResultId === row.indexing_result_id &&
    surferDigest(policy) === digest && matchesSurferAskSectionPolicy(policy, {
      exactQuote, pageNumbers, evidenceId: row.evidence_id,
      sourceId: current.source.sourceId, sourceVersionId: row.source_version_id,
    }) ? { policy, exactQuote } : null;
}

const identity = (
  projectId: string,
  item: Pick<SurferAskSectionPolicy, 'source' | 'evidenceId'>,
  revision: SurferAskSectionPolicy['revision'] = SURFER_SECTION_POLICY_REVISION,
) => [
  projectId,
  item.source.sourceVersionId,
  item.source.revisionId,
  item.source.indexingResultId,
  item.evidenceId,
  revision,
];

async function readStored(db: Pool | PoolClient, params: string[]) {
  const { rows } = await db.query<{ payload: SurferAskSectionPolicy; digest: string }>(
    `SELECT payload,digest FROM frontend_ask.surfer_section_policy_candidates
     WHERE project_id=$1 AND source_version_id=$2 AND revision_id=$3
     AND indexing_result_id=$4 AND evidence_id=$5 AND extractor_revision=$6`,
    params,
  );
  const row = rows[0];
  if (!row) return null;
  assertSurferAskSectionPolicies([row.payload]);
  if (row.payload.revision !== params.at(-1) || surferDigest(row.payload) !== row.digest)
    throw surferFailure('Stored section policy candidate digest changed.');
  return row;
}

export async function sectionPoliciesFor(
  db: Pool,
  sessions: PostgresSurferSourceSession,
  actor: SurferAskSourceRequest,
  heads: readonly SurferAskSourceHead[],
  evidence: readonly AskExecutionEvidence[],
): Promise<SurferAskSectionPolicy[] | undefined> {
  const historical: SurferAskSectionPolicy[] = [];
  for (const e of evidence.filter((item) =>
    item.sensitivity === 'public' && item.pageNumbers?.length === 1 && item.pageNumbers[0] === 16 &&
    heads.some((head) => head.sourceId === item.sourceId && head.latestSourceVersionId !== item.sourceVersionId) &&
    readSurferFarPdfPolicy(item.exactQuote).length === 1)) {
    const { rows } = await db.query<{ payload: SurferAskSectionPolicy; digest: string }>(
      `SELECT payload,digest FROM frontend_ask.surfer_section_policy_candidates
       WHERE project_id=$1 AND source_version_id=$2 AND evidence_id=$3
       AND extractor_revision=ANY($4::text[]) LIMIT 2`,
      [actor.projectId, e.sourceVersionId, e.evidenceId, Object.keys(SURFER_FAR_PDF_REVISIONS)],
    );
    if (rows.length !== 1) continue;
    const { payload, digest } = rows[0]!;
    assertSurferAskSectionPolicies([payload]);
    if (surferDigest(payload) === digest && isSurferFarPdfRevision(payload.revision) &&
      matchesSurferAskSectionPolicy(payload, e)) historical.push(payload);
  }
  const selected = evidence.filter(
    (e) =>
      e.sensitivity === 'public' &&
      (e.pageNumbers?.length === 1 && e.pageNumbers[0] === 16
        ? readSurferFarPdfPolicy(e.exactQuote).length > 0
        : !e.pageNumbers?.length && isSurferSectionPolicyText(e.exactQuote)) &&
      heads.some(
        (head) => head.sourceId === e.sourceId && head.latestSourceVersionId === e.sourceVersionId,
      ),
  );
  if (selected.length + historical.length > 2) return undefined;
  if (!selected.length) return historical.length ? historical : undefined;
  const sources = await sessions.withRoutedSnapshot(actor, 'READ', async ({ session }) => {
    const eligible: {
      evidence: AskExecutionEvidence;
      pin: Pick<SurferAskSectionPolicy, 'evidenceId' | 'source'>;
      revision: SurferAskSectionPolicy['revision'];
    }[] = [];
    for (const e of selected) {
      const { material } = await session.readMaterialV2(e.sourceId);
      const isPdf = !!e.pageNumbers?.length;
      const revision = isPdf
        ? farPdfRevision(material.sourceContentHash)
        : SURFER_SECTION_POLICY_REVISION;
      if (
        !revision ||
        material.sourceVersionId !== e.sourceVersionId ||
        material.scope.sensitivity !== 'public' ||
        (isPdf
          ? material.documentIR.mediaType !== 'application/pdf'
          : material.documentIR.mediaType !== 'text/plain' ||
            material.rootEvidenceId !== e.evidenceId ||
            material.sourceContentHash !== sha256Text(e.exactQuote)) ||
        !material.evidence.some(
          (span) => span.evidenceId === e.evidenceId && span.quote.exact === e.exactQuote,
        )
      )
        continue;
      const { sourceId, sourceVersionId, revisionId, indexingResultId } = material;
      eligible.push({
        evidence: e,
        revision,
        pin: {
          evidenceId: e.evidenceId,
          source: { sourceId, sourceVersionId, revisionId, indexingResultId },
        },
      });
    }
    return eligible;
  });
  const policies: SurferAskSectionPolicy[] = [...historical];
  for (const { evidence: e, pin, revision } of sources) {
    const stored = await readStored(db, identity(actor.projectId, pin, revision));
    if (stored) {
      if (
        !matchesSurferAskSectionPolicy(stored.payload, e) ||
        surferDigest(stored.payload.source) !== surferDigest(pin.source)
      )
        throw surferFailure('Stored candidates differ from the current policy Source.');
      policies.push(stored.payload);
      continue;
    }
    const candidates = isSurferFarPdfRevision(revision)
      ? readSurferFarPdfPolicy(e.exactQuote, revision)
      : readSurferSectionPolicy(e.exactQuote);
    if (candidates.length)
      policies.push({
        ...pin,
        revision,
        contentHash: sha256Text(e.exactQuote),
        candidates,
      });
  }
  return policies.length && JSON.stringify(policies).length <= 16_000 ? policies : undefined;
}

export async function storeSectionPolicies(
  client: PoolClient,
  projectId: string,
  items: readonly SurferAskSectionPolicy[],
) {
  for (const item of items) {
    const params = identity(projectId, item, item.revision);
    const digest = surferDigest(item);
    await client.query(
      `INSERT INTO frontend_ask.surfer_section_policy_candidates
       (project_id,source_version_id,revision_id,indexing_result_id,evidence_id,extractor_revision,payload,digest)
       VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8) ON CONFLICT DO NOTHING`,
      [...params, JSON.stringify(item), digest],
    );
    if ((await readStored(client, params))?.digest !== digest)
      throw surferFailure('Section policy publication does not match its stored extraction.');
  }
}
