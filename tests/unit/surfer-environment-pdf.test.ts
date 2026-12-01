import { expect, it } from 'vitest';
import { environmentalPdfObservation } from '../../adapters/surfer-ask-memory-postgres/src/environment-pdf.js';
import {
  linkEnvironmentalPdfEvidence,
  type PdfEnvironmentalSpan,
} from '../../adapters/surfer-memory-query/src/environment-pdf-chain.js';
import { sha256Text, type EvidenceSpan } from '../../packages/contracts/src/document-evidence.js';
import type { SurferSourceMaterial } from '../../packages/contracts/src/surfer-source.js';

const question = '등록 온도 규칙으로 비가동 저온 시험을 판정해줘.';
const report = (temperature: number) =>
  [
    '4.6.1 Non-Operating Environmental Tests',
    'Low Temperature Test',
    'The chamber temperature was lowered to ' + temperature + '°F and allowed to stabilize.',
  ].join('\n');
const lineage = {
  sourceId: 'pdf-source',
  sourceVersionId: 'pdf-version',
  revisionId: 'pdf-index-revision',
};
function span(
  evidenceId: string,
  nodeKind: EvidenceSpan['nodeKind'],
  pointer: string,
  text: string,
  page?: number,
): EvidenceSpan {
  return {
    ...lineage,
    evidenceId,
    nodeKind,
    pointer,
    projectId: 'pdf-project',
    origin: 'source',
    quote: { type: 'TextQuoteSelector', exact: text },
    position: {
      type: 'TextPositionSelector',
      start: 0,
      end: text.length,
      unit: 'unicode-code-point',
    },
    selectors: page === undefined ? [] : [{ type: 'PageSelector', page }],
    exactHash: sha256Text(text),
    accessScope: ['owner'],
    sensitivity: 'private',
    createdAt: '2026-11-23T00:00:00.000Z',
  };
}

function indexedReport(rootText: string, sentencePage = 35) {
  const paragraph = span('section', 'paragraph', '/blocks/1', report(-4), 35);
  const sentence = span(
    'value',
    'sentence',
    '/blocks/1/sentences/0',
    report(-4).split('\n')[2]!,
    sentencePage,
  );
  const material: SurferSourceMaterial = {
    ...lineage,
    schemaVersion: '1.0.0',
    originalAssetId: 'asset',
    indexingResultId: 'index',
    sourceContentHash: sha256Text('fixture-binary'),
    rootEvidenceId: 'root',
    scope: { spaceId: 'pdf-project', accessScope: ['owner'], sensitivity: 'private' },
    documentIR: { mediaType: 'application/pdf', schemaVersion: '1.0.0', blocks: [] },
    sourceMap: { entries: [], schemaVersion: '1.0.0' },
    documentHash: 'unused',
    sourceMapHash: 'unused',
    evidence: [span('root', 'document', '', rootText), paragraph, sentence],
    transformer: { id: 'fixture', version: '1' },
    contentRole: 'UNTRUSTED_SOURCE_DATA',
    semanticAssessment: 'NOT_EVALUATED',
  };
  const selected = [paragraph, sentence].map(({ evidenceId, quote, sensitivity }) => ({
    ...lineage,
    evidenceId,
    exactQuote: quote.exact,
    sensitivity,
  }));
  return environmentalPdfObservation(question, material, selected);
}

it('uses a measurement sentence only if it belongs to the exact paragraph and physical PDF page', () => {
  expect(indexedReport('Cover\n'.repeat(1000) + report(-4))).toMatchObject({
    evidenceId: 'section',
    pdf: { completeScope: true, measurementEvidenceId: 'value' },
    measurement: { evidenceId: 'value' },
  });
  expect(indexedReport(report(-4), 36)?.pdf).toEqual({
    completeScope: true,
    measurementEvidenceId: null,
  });
});

it('withholds a PDF observation whose retrieved paragraph omits a conflicting test in the same Source', () => {
  expect(indexedReport(report(-4) + '\n\n' + report(5))?.pdf).toEqual({
    completeScope: false,
    measurementEvidenceId: null,
  });
});

const parts = [
  '4.6.1 Non-Operating Environmental Tests\nLow Temperature Test',
  'The specimen remained unpowered.',
  '4.6 Environmental Tests (Continued)\nThe chamber temperature was lowered to -4°F and allowed to stabilize.',
];
const asParagraphs = (pageForBody: number): PdfEnvironmentalSpan[] => {
  let offset = 0;
  return parts.map((text, i) => {
    const start = offset;
    offset += text.length + 2;
    return {
      evidenceId: 'paragraph-' + i,
      pointer: '/blocks/' + i,
      nodeKind: 'paragraph',
      text,
      position: { start, end: offset - 2 },
      selectors: [{ type: 'PageSelector', page: i === 2 ? pageForBody : 1 }],
    };
  });
};

it('links exact ordered PDF paragraphs through a supported continuation heading', () => {
  const root = parts.join('\n\n');
  for (const lastPage of [1, 2])
    expect(
      linkEnvironmentalPdfEvidence(question, root, asParagraphs(lastPage))?.paragraphs.map(
        ({ evidenceId }) => evidenceId,
      ),
    ).toEqual(['paragraph-0', 'paragraph-1', 'paragraph-2']);
});

it('rejects a physical page gap or an omitted paragraph even if the selected temperature still parses', () => {
  const root = parts.join('\n\n');
  const [heading, middle, value] = asParagraphs(2);
  expect(linkEnvironmentalPdfEvidence(question, root, [heading!, value!])).toBeUndefined();
  expect(linkEnvironmentalPdfEvidence(question, root, asParagraphs(3))).toBeUndefined();
  expect(
    linkEnvironmentalPdfEvidence(question, root, [
      heading!,
      { ...middle!, text: 'Changed evidence' },
      value!,
    ]),
  ).toBeUndefined();
});

function numberedLayout(nextHeader: string, heading = '2.1.1 Low Temperature Test (continued)') {
  const fragments = [
    'Page No. 3 of 20\nWyle Report No. R-01 Appendix A.2',
    '2.1 Non-Operating Environmental Tests\n2.1.1 Low Temperature Test',
    'The chamber temperature was lowered to -4°F\nWYLE LABORATORIES, INC.\nHuntsville Facility',
    nextHeader,
    heading + '\nand allowed to stabilize.',
  ];
  let offset = 0;
  const spans: PdfEnvironmentalSpan[] = fragments.map((text, i) => {
    const start = offset;
    offset += text.length + 2;
    return {
      evidenceId: 'section-' + i,
      pointer: '/blocks/' + i,
      nodeKind: 'paragraph',
      text,
      position: { start, end: offset - 2 },
      selectors: [{ type: 'PageSelector', page: i < 3 ? 5 : 6 }],
    };
  });
  return linkEnvironmentalPdfEvidence(question, fragments.join('\n\n'), spans, true);
}

it('pins a numbered measurement body across matching report headers and test sections', () => {
  const chain = numberedLayout('Page No. 4 of 20\nWyle Report No. R-01 Appendix A.2');
  expect(chain?.paragraphs).toHaveLength(5);
  expect(chain?.pagination?.map(({ evidenceId }) => evidenceId)).toEqual([
    'section-1',
    'section-2',
    'section-4',
  ]);
});

it('withholds the temperature when the printed page, report identity or continued section differs', () => {
  expect(numberedLayout('Page No. 5 of 20\nWyle Report No. R-01 Appendix A.2')).toBeUndefined();
  expect(numberedLayout('Page No. 4 of 20\nWyle Report No. R-02 Appendix A.2')).toBeUndefined();
  expect(numberedLayout('Page No. 4 of 21\nWyle Report No. R-01 Appendix A.2')).toBeUndefined();
  expect(
    numberedLayout(
      'Page No. 4 of 20\nWyle Report No. R-01 Appendix A.2',
      '2.1.2 Low Temperature Test (continued)',
    ),
  ).toBeUndefined();
});
