import { unicodeLength } from '../../../packages/contracts/src/document-evidence.js';
import type { SurferAskRule } from '../../../packages/contracts/src/surfer-ask-memory.js';

type PolicyEdition = { start: string; end: string; quotes: readonly string[] };

export function matchDatedPolicyEdition(
  editions: readonly PolicyEdition[],
  date: string | null,
  citations: SurferAskRule['citations'],
) {
  const first = citations[0];
  const edition =
    first &&
    editions.find(
      ({ quotes }) =>
        quotes.length === citations.length &&
        citations.every(
          (citation, index) =>
            citation?.quote === quotes[index] &&
            citation.sourceId === first.sourceId &&
            citation.sourceVersionId === first.sourceVersionId &&
            citation.evidenceId === first.evidenceId &&
            citation.revisionId === first.revisionId,
        ),
    );
  if (!edition) return 'UNVERIFIED';
  return date && (date < edition.start || date > edition.end) ? 'OUTSIDE_DATE' : 'MATCH';
}

export function policyQuestionSpan(question: string, index: number, quote: string) {
  const start = unicodeLength(question.slice(0, index));
  return { start, end: start + unicodeLength(quote), quote };
}
