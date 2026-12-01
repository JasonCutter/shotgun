import type { AskExecutionEvidence } from '../../../modules/frontend-ask-execution/src/index.js';
import {
  pageNumbersFromSourceSelectors,
  type EvidenceSpan,
} from '../../../packages/contracts/src/document-evidence.js';
import { isSurferEnvironmentalObservationSource } from '../../../packages/contracts/src/surfer-ask-observation.js';
import type { SurferSourceMaterial } from '../../../packages/contracts/src/surfer-source.js';
import {
  readSurferEnvironmentalObservation,
  sameSurferEnvironmentalObservation,
} from '../../surfer-memory-query/src/ask-environment-observation.js';
import { linkEnvironmentalPdfEvidence } from '../../surfer-memory-query/src/environment-pdf-chain.js';
import type { SurferObservationCitation } from '../../surfer-memory-query/src/ask-source-observation.js';

type Report = NonNullable<ReturnType<typeof readSurferEnvironmentalObservation>>;
export type AskObservationSource = SurferObservationCitation & {
  accessScope: readonly string[];
  measurement?: SurferObservationCitation;
};
const citation = ({ sourceId, sourceVersionId, evidenceId, revisionId, quote }: EvidenceSpan) => ({
  sourceId,
  sourceVersionId,
  evidenceId,
  revisionId,
  quote: quote.exact,
});

/** Check the complete current Source before trusting its separately retrieved PDF paragraph. */
export function environmentalPdfObservation(
  question: string,
  material: SurferSourceMaterial,
  evidence: readonly AskExecutionEvidence[],
  linkParagraphs = false,
  readPageBreaks = false,
): AskObservationSource | undefined {
  if (material.documentIR.mediaType !== 'application/pdf') return undefined;
  const authorized = new Map(
    evidence
      .filter(
        (item) =>
          item.sourceId === material.sourceId &&
          item.sourceVersionId === material.sourceVersionId &&
          item.sensitivity === material.scope.sensitivity,
      )
      .map((item) => [item.evidenceId, item.exactQuote]),
  );
  const root = material.evidence.find(({ evidenceId }) => evidenceId === material.rootEvidenceId);
  if (!root?.quote.exact) return undefined;
  const spans = new Map(material.evidence.map((span) => [span.evidenceId, span]));
  const paragraphs = material.evidence.flatMap((span) => {
    if (span.nodeKind !== 'paragraph' || authorized.get(span.evidenceId) !== span.quote.exact)
      return [];
    const page = pageNumbersFromSourceSelectors(span.selectors);
    if (page.length !== 1) return [];
    const report = readSurferEnvironmentalObservation(question, span.quote.exact);
    return report ? [{ span, report, page: page[0] }] : [];
  });
  let full: Report | undefined;
  try {
    full = readSurferEnvironmentalObservation(
      question,
      root.quote.exact,
      linkParagraphs ? 'INDEXED_PDF_CONTINUATION' : 'INDEXED_PDF',
    );
  } catch {
    // The indexed report can exceed the interpretation budget even when a paragraph is available.
  }
  const matched =
    full && paragraphs.filter(({ report }) => sameSurferEnvironmentalObservation(report, full!));
  const completeScope = !!matched?.length && (matched.length === 1 || !full?.measurementQuote);
  if (readPageBreaks || (!completeScope && linkParagraphs)) {
    const indexed = material.evidence.map((span) => ({ ...span, text: span.quote.exact }));
    const chain =
      (readPageBreaks
        ? linkEnvironmentalPdfEvidence(question, root.quote.exact, indexed, true)
        : undefined) ??
      (!completeScope && linkParagraphs
        ? linkEnvironmentalPdfEvidence(question, root.quote.exact, indexed)
        : undefined);
    if (chain?.paragraphs.every(({ evidenceId, text }) => authorized.get(evidenceId) === text)) {
      const [first, ...rest] = chain.paragraphs;
      const continuation = rest.map(({ evidenceId }) => citation(spans.get(evidenceId)!));
      const measured = chain.measurement;
      const measurement =
        measured && authorized.get(measured.evidenceId) === measured.text
          ? citation(spans.get(measured.evidenceId)!)
          : undefined;
      return {
        ...citation(spans.get(first!.evidenceId)!),
        accessScope: material.scope.accessScope,
        continuation,
        ...(measurement ? { measurement } : {}),
        pdf: {
          completeScope: true,
          continuationEvidenceIds: continuation.map(({ evidenceId }) => evidenceId),
          measurementEvidenceId: measurement?.evidenceId ?? null,
          ...(chain.pagination
            ? {
                paginationEvidenceIds: chain.pagination.map(({ evidenceId }) => evidenceId),
              }
            : {}),
        },
      };
    }
  }
  if (!completeScope && linkParagraphs) {
    const anchor =
      paragraphs[0]?.span ??
      material.evidence.find(
        (span) =>
          span.nodeKind === 'paragraph' &&
          authorized.get(span.evidenceId) === span.quote.exact &&
          isSurferEnvironmentalObservationSource(span.quote.exact) &&
          pageNumbersFromSourceSelectors(span.selectors).length === 1,
      );
    return anchor
      ? {
          ...citation(anchor),
          accessScope: material.scope.accessScope,
          pdf: { completeScope: false, continuationEvidenceIds: [], measurementEvidenceId: null },
        }
      : undefined;
  }
  if (!paragraphs.length) return undefined;
  const chosen = (completeScope ? matched[0] : paragraphs[0])!;
  const paragraph = chosen.span;
  const measurementQuote = completeScope ? chosen.report.measurementQuote : undefined;
  const hits = measurementQuote
    ? material.evidence.filter(
        (span) =>
          span.nodeKind === 'sentence' &&
          span.pointer.startsWith(paragraph.pointer + '/') &&
          authorized.get(span.evidenceId) === span.quote.exact &&
          span.quote.exact.includes(measurementQuote) &&
          pageNumbersFromSourceSelectors(span.selectors).join(',') === String(chosen.page),
      )
    : [];
  const measurement = hits.length === 1 ? citation(hits[0]!) : undefined;
  return {
    ...citation(paragraph),
    accessScope: material.scope.accessScope,
    pdf: {
      completeScope,
      measurementEvidenceId: measurement?.evidenceId ?? null,
      ...(linkParagraphs ? { continuationEvidenceIds: [] } : {}),
    },
    ...(measurement ? { measurement } : {}),
  };
}
