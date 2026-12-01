import {
  pageNumbersFromSourceSelectors,
  type SourceSelector,
} from '../../../packages/contracts/src/document-evidence.js';
import {
  readSurferEnvironmentalObservation,
  sameSurferEnvironmentalObservation,
} from './ask-environment-observation.js';

export type PdfEnvironmentalSpan = {
  readonly evidenceId: string;
  readonly pointer: string;
  readonly nodeKind: string;
  readonly text: string;
  readonly position: { start: number; end: number };
  readonly selectors?: readonly SourceSelector[];
};

/** Trace the section heading through the measurement against the indexed document offsets. */
export function linkEnvironmentalPdfEvidence(
  question: string,
  rootText: string,
  spans: readonly PdfEnvironmentalSpan[],
  numberedPageBreak = false,
) {
  const reading = numberedPageBreak
    ? 'INDEXED_PDF_NUMBERED_PAGE_BREAK'
    : 'INDEXED_PDF_CONTINUATION';
  let full: ReturnType<typeof readSurferEnvironmentalObservation>;
  try {
    full = readSurferEnvironmentalObservation(question, rootText, reading);
  } catch {
    return undefined;
  }
  const locations = full?.locations;
  const measurementQuote = full?.measurementQuote;
  if (!full || !locations || !measurementQuote) return undefined;
  if (numberedPageBreak && !locations.pageBreak) return undefined;
  const start = locations.pageBreak?.previousHeader.start ?? locations.scope.start;

  const blocks = spans
    .filter(
      ({ nodeKind, position }) =>
        nodeKind === 'paragraph' &&
        position.start < locations.measurement.end &&
        position.end > start,
    )
    .sort((a, b) => a.position.start - b.position.start);
  if (blocks.length < 2 || blocks.length > 7 || blocks.some(({ text }) => text.length > 4096))
    return undefined;
  const pages = blocks.map(({ selectors }) => pageNumbersFromSourceSelectors(selectors));
  const firstPage = pages[0]?.[0];
  if (
    firstPage === undefined ||
    pages.some(
      ([page, ...others], i) =>
        page === undefined ||
        others.length > 0 ||
        page > firstPage + 1 ||
        page < (pages[i - 1]?.[0] ?? firstPage),
    )
  )
    return undefined;
  const first = blocks[0]!,
    last = blocks.at(-1)!;
  if (
    first.position.start > start ||
    last.position.end < locations.measurement.end ||
    !blocks.some(
      ({ position }) =>
        position.start <= locations.test.start && position.end >= locations.test.end,
    )
  )
    return undefined;
  const characters = Array.from(rootText);
  if (
    blocks.some(({ position, text }, i) => {
      const previousEnd = blocks[i - 1]?.position.end ?? position.start;
      return (
        position.start < previousEnd ||
        characters.slice(previousEnd, position.start).some((c) => !/\s/u.test(c)) ||
        characters.slice(position.start, position.end).join('') !== text
      );
    })
  )
    return undefined;
  const joined = blocks.map(({ text }) => text).join('\n\n');
  if (joined.length > 12_000) return undefined;
  const replay = readSurferEnvironmentalObservation(question, joined, reading);
  if (!replay || !sameSurferEnvironmentalObservation(full, replay)) return undefined;
  if (locations.pageBreak) {
    const { previousHeader, nextHeader, fragments } = locations.pageBreak;
    const covering = ({ start, end }: { start: number; end: number }) =>
      blocks.find(({ position }) => position.start <= start && position.end >= end);
    const onPage = (block: PdfEnvironmentalSpan | undefined, page: number) =>
      !!block && pageNumbersFromSourceSelectors(block.selectors).join(',') === String(page);
    const scope = covering(locations.scope);
    const firstFragment = covering(fragments[0]);
    const secondFragment = covering(fragments[1]);
    if (
      !onPage(covering(previousHeader), firstPage) ||
      !onPage(covering(locations.test), firstPage) ||
      !onPage(scope, firstPage) ||
      !onPage(firstFragment, firstPage) ||
      !onPage(covering(nextHeader), firstPage + 1) ||
      !onPage(secondFragment, firstPage + 1)
    )
      return undefined;
    return { paragraphs: blocks, pagination: [scope!, firstFragment!, secondFragment!] as const };
  }
  const sentences = spans.filter(
    ({ nodeKind, position, pointer, text, selectors }) =>
      nodeKind === 'sentence' &&
      position.start <= locations.measurement.start &&
      position.end >= locations.measurement.end &&
      pointer.startsWith(last.pointer + '/') &&
      text.includes(measurementQuote) &&
      characters.slice(position.start, position.end).join('') === text &&
      pageNumbersFromSourceSelectors(selectors).join(',') === String(pages.at(-1)?.[0]),
  );
  return { paragraphs: blocks, measurement: sentences.length === 1 ? sentences[0] : undefined };
}
