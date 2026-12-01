import type { AskKnowledgeQueryExecutor } from '../../../modules/frontend-ask-execution/src/index.js';
import { MAX_SURFER_ENVIRONMENT_PDF_TEXT } from '../../../packages/contracts/src/surfer-ask-observation.js';
import {
  linkEnvironmentalPdfEvidence,
  type PdfEnvironmentalSpan,
} from '../../surfer-memory-query/src/environment-pdf-chain.js';

/** The full indexed text stays in the resolver. Ask receives only authorized evidence IDs. */
export async function linkedEnvironmentalPdfEvidence(
  queryable: AskKnowledgeQueryExecutor,
  context: {
    projectId: string;
    sourceId: string;
    sourceVersionId: string;
    accessScope: readonly string[];
    allowedSensitivities: readonly string[];
    question: string;
  },
): Promise<readonly string[] | undefined> {
  const { rows } = await queryable.query<PdfEnvironmentalSpan>(
    `WITH active AS (
       SELECT i.revision_id
       FROM asset.source_versions AS v
       JOIN source_product.source_stage3_progress AS p
         ON p.source_id=v.source_id AND p.source_version_id=v.source_version_id
       JOIN evidence.indexing_results AS i
         ON i.indexing_result_id=p.indexing_result_id AND i.project_id=p.project_id
         AND i.source_id=p.source_id AND i.source_version_id=p.source_version_id
       WHERE p.project_id=$1 AND v.source_id::text=$2 AND v.source_version_id::text=$3
         AND v.media_type='application/pdf' AND i.status='INDEXED'
         AND EXISTS (
           SELECT 1 FROM evidence.spans AS root
           WHERE root.project_id=p.project_id AND root.source_id=v.source_id
             AND root.source_version_id=v.source_version_id AND root.revision_id=i.revision_id
             AND root.pointer='' AND char_length(root.quote->>'exact') <= $6
             AND root.access_scope <@ $4::text[] AND root.sensitivity=ANY($5::text[])
         )
     )
     SELECT e.evidence_id::text AS "evidenceId", e.pointer, e.node_kind AS "nodeKind",
            e.quote->>'exact' AS text, e.position, e.selectors
     FROM active
     JOIN evidence.spans AS e ON e.revision_id=active.revision_id
     WHERE e.project_id=$1 AND e.source_id::text=$2 AND e.source_version_id::text=$3
       AND e.access_scope <@ $4::text[] AND e.sensitivity=ANY($5::text[])
       AND (
         e.pointer=''
         OR (char_length(e.quote->>'exact') <= 4096 AND (
           e.node_kind='paragraph'
           OR (e.node_kind='sentence' AND (e.quote->>'exact') ~*
             'allowed[[:space:]]+to[[:space:]]+stabilize|hardware[[:space:]]+varied[[:space:]]+from')
         ))
       )
     LIMIT 4097`,
    [
      context.projectId,
      context.sourceId,
      context.sourceVersionId,
      context.accessScope,
      context.allowedSensitivities,
      MAX_SURFER_ENVIRONMENT_PDF_TEXT,
    ],
  );
  if (rows.length > 4096) return undefined;
  const root = rows.find(({ pointer }) => pointer === '');
  if (!root) return undefined;
  const chain =
    linkEnvironmentalPdfEvidence(context.question, root.text, rows, true) ??
    linkEnvironmentalPdfEvidence(context.question, root.text, rows);
  if (!chain) return undefined;
  return [
    ...chain.paragraphs.map(({ evidenceId }) => evidenceId),
    ...(chain.measurement ? [chain.measurement.evidenceId] : []),
  ];
}
