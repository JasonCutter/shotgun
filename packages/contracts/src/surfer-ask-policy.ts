import { sha256Text, unicodeLength, unicodeSlice } from './document-evidence.js';
import { surferDigest, surferFailure } from './surfer-learning.js';

export const SURFER_SECTION_POLICY_REVISION = 'surfer.section-policy.v2';
export const SURFER_FAR_PDF_REVISIONS = {
  'surfer.section-policy.far-2024.v1': {
    hash: 'sha256:a6eec9e3d2834fd279c432e906baee19f13da79362d98506ba699f24eedc2353',
    amount: '10,000', start: '2024-10-01', end: '2025-09-30',
  },
  'surfer.section-policy.far-2025.v1': {
    hash: 'sha256:e78f4064903e8230655a46bf3cb05f22c08d1036156a8075f291bcde3006bae5',
    amount: '15,000', start: '2025-10-01', end: '2025-10-31',
  },
} as const;
export type SurferFarPdfRevision = keyof typeof SURFER_FAR_PDF_REVISIONS;
export function isSurferFarPdfRevision(revision: string): revision is SurferFarPdfRevision {
  return Object.hasOwn(SURFER_FAR_PDF_REVISIONS, revision);
}

type Passage = { start: number; end: number; quote: string };
export type SurferSectionPolicyCandidate = {
  section: Passage;
  scope: Passage[];
  clause: Passage;
};
export type SurferAskSectionPolicy = {
  revision: 'surfer.section-policy.v1' | typeof SURFER_SECTION_POLICY_REVISION | SurferFarPdfRevision;
  evidenceId: string;
  source: {
    sourceId: string;
    sourceVersionId: string;
    revisionId: string;
    indexingResultId: string;
  };
  contentHash: string;
  candidates: SurferSectionPolicyCandidate[];
};

const heading = /^(?<number>\d+(?:\.\d+){1,5})[ \t]+\p{L}/u;
const conditional = /^(?:If|When|Unless|Except)\b/iu;
const outcome =
  /\b(?:may|must|shall|cannot|can|will|is required|are required|is due|is exempted|does not have an obligation)\b/iu;
const passiveOutcome = /,.*\b(?:is|are) (?:not )?(?:[a-z]+ed|sent|held|withdrawn)\b/iu;
const sentence = /[.!?]$/u;
const numberPrefix = /^(?:\d+[.)]|[a-z][.)]|[-*])[ \t]+/iu;
const paragraphHeading = /^(?<label>\([a-z]\))\s+\p{L}[^.!?]*\.$/iu;
const paragraphItem = /^\(\d{1,3}\)[ \t]+/u;
const scopedList = /\b(?:if|when|unless|where|as follows)\b/iu;
const maxBytes = 16_000;
const maxSections = 48;
const maxCandidates = 24;
const isParent = (parent: string, child: string) =>
  parent.endsWith('.0')
    ? child !== parent && child.startsWith(parent.slice(0, -1))
    : child.startsWith(parent + '.');

const farDefinition =
  /(?<comparator>the\s+aggregate\s+amount\s+of\s+which\s+does\s+not\s+exceed\s+the\s+micro-purchase\s+threshold\.)\s+(?<clause>Micro-purchase\s+threshold\s+means\s+\$(?<amount>10,000|15,000),\s+except\s+it\s+means)/dgu;

export function readSurferFarPdfPolicy(text: string, revision?: SurferFarPdfRevision): SurferSectionPolicyCandidate[] {
  if (text.length > 768) return [];
  const matches = [...text.matchAll(farDefinition)];
  if (matches.length !== 1) return [];
  const matched = matches[0]!;
  if (revision && matched.groups?.amount !== SURFER_FAR_PDF_REVISIONS[revision].amount) return [];
  const range = (name: 'comparator' | 'clause') => {
    const [from, to] = matched.indices!.groups![name]!;
    const start = unicodeLength(text.slice(0, from));
    const quote = text.slice(from, to);
    return { start, end: start + unicodeLength(quote), quote };
  };
  return [{ section: range('comparator'), scope: [], clause: range('clause') }];
}

export function isSurferSectionPolicyText(text: string): boolean {
  return text.length <= maxBytes && heading.test(text.trimStart());
}

/** Discover stated conditional branches only. Each nested section keeps its own scope chain. */
export function readSurferSectionPolicy(text: string): SurferSectionPolicyCandidate[] {
  if (!isSurferSectionPolicyText(text)) return [];
  const candidates: SurferSectionPolicyCandidate[] = [];
  const stack: {
    number: string;
    heading: Passage;
    scope: Passage | null;
    count: number;
    paragraph?: boolean;
  }[] = [];
  let offset = 0;
  let sections = 0;
  for (const line of text.match(/[^\n]*\n|[^\n]+$/gu) ?? []) {
    const raw = line.trim();
    const itemPrefix = paragraphItem.exec(raw)?.[0];
    const prefix = itemPrefix ?? numberPrefix.exec(raw)?.[0] ?? '';
    const quote = raw.slice(prefix.length);
    const start =
      offset + unicodeLength(line.slice(0, line.length - line.trimStart().length) + prefix);
    offset += unicodeLength(line);
    if (!quote || quote.length > 768) continue;
    const passage = { start, end: start + unicodeLength(quote), quote };
    const number = heading.exec(quote)?.groups?.number;
    if (number) {
      if (++sections > maxSections) return [];
      while (stack.length && !isParent(stack.at(-1)!.number, number)) stack.pop();
      stack.push({ number, heading: passage, scope: null, count: 0 });
      continue;
    }
    const label = paragraphHeading.exec(quote)?.groups?.label;
    if (label && !outcome.test(quote) && stack.length) {
      if (++sections > maxSections) return [];
      if (stack.at(-1)!.paragraph) stack.pop();
      const parent = stack.at(-1)!;
      stack.push({
        number: parent.number + '.' + label,
        heading: passage,
        scope: null,
        count: 0,
        paragraph: true,
      });
      continue;
    }
    const current = stack.at(-1);
    if (!current) continue;
    if (
      quote.endsWith(':') &&
      (conditional.test(quote) || (outcome.test(quote) && scopedList.test(quote)))
    ) {
      current.scope = passage;
      continue;
    }
    const listBranch = Boolean(
      itemPrefix && current.scope && /[.;]$|;\s+(?:and|or)$/iu.test(quote),
    );
    const explicitCondition =
      (conditional.test(quote) || /\b(?:if|when|unless)\b/iu.test(quote)) &&
      (outcome.test(quote) || passiveOutcome.test(quote)) &&
      sentence.test(quote);
    if (!listBranch && !explicitCondition) continue;
    if (current.count >= 8) continue;
    const scope = stack.flatMap((section) => (section.scope ? [section.scope] : []));
    if (scope.length > 3 || candidates.length === maxCandidates) return [];
    candidates.push({ section: current.heading, scope, clause: passage });
    current.count++;
  }
  return candidates;
}

const keys = (item: object, expected: string) => Object.keys(item).sort().join(',') === expected;
const nonempty = (value: unknown) =>
  typeof value === 'string' && value.length > 0 && value.length <= 256;

export function assertSurferAskSectionPolicies(
  value: unknown,
): asserts value is SurferAskSectionPolicy[] {
  if (!Array.isArray(value) || !value.length || value.length > 2)
    throw surferFailure('Invalid section policy Evidence collection.');
  const verifyPassage = (p: Passage) =>
    p &&
    keys(p, 'end,quote,start') &&
    typeof p.quote === 'string' &&
    p.quote.length > 0 &&
    p.quote.length <= 768 &&
    Number.isSafeInteger(p.start) &&
    Number.isSafeInteger(p.end) &&
    p.start >= 0 &&
    p.end <= maxBytes &&
    p.end - p.start === unicodeLength(p.quote);
  const ids = new Set<string>();
  for (const item of value as SurferAskSectionPolicy[]) {
    if (
      !item ||
      !keys(item, 'candidates,contentHash,evidenceId,revision,source') ||
      (!['surfer.section-policy.v1', SURFER_SECTION_POLICY_REVISION].includes(item.revision) &&
        !isSurferFarPdfRevision(item.revision)) ||
      !nonempty(item.evidenceId) ||
      ids.has(item.evidenceId) ||
      !/^sha256:[a-f0-9]{64}$/u.test(item.contentHash) ||
      !item.source ||
      !keys(item.source, 'indexingResultId,revisionId,sourceId,sourceVersionId') ||
      !Object.values(item.source).every(nonempty) ||
      !Array.isArray(item.candidates) ||
      !item.candidates.length ||
      item.candidates.length > maxCandidates
    )
      throw surferFailure('Invalid Source-bound policy candidates.');
    ids.add(item.evidenceId);
    let previousEnd = 0;
    for (const c of item.candidates) {
      if (
        !c ||
        !keys(c, 'clause,scope,section') ||
        !verifyPassage(c.section) ||
        !verifyPassage(c.clause) ||
        c.clause.start < previousEnd ||
        c.clause.start < c.section.end ||
        !Array.isArray(c.scope) ||
        c.scope.length > 3 ||
        c.scope.some(
          (p, i) =>
            !verifyPassage(p) ||
            !p.quote.endsWith(':') ||
            p.end > c.clause.start ||
            (i > 0 && p.start < c.scope[i - 1]!.end),
        )
      )
        throw surferFailure('Invalid policy clause or shared scope passage.');
      previousEnd = c.clause.end;
    }
  }
}

export function matchesSurferAskSectionPolicy(
  policy: SurferAskSectionPolicy,
  evidence: { evidenceId: string; sourceId: string; sourceVersionId: string; exactQuote: string; pageNumbers?: readonly number[] },
): boolean {
  return (
    policy.evidenceId === evidence.evidenceId &&
    policy.source.sourceId === evidence.sourceId &&
    policy.source.sourceVersionId === evidence.sourceVersionId &&
    policy.contentHash === sha256Text(evidence.exactQuote) &&
    (!isSurferFarPdfRevision(policy.revision) ||
      (evidence.pageNumbers?.length === 1 && evidence.pageNumbers[0] === 16 &&
        surferDigest(readSurferFarPdfPolicy(evidence.exactQuote, policy.revision)) ===
          surferDigest(policy.candidates))) &&
    policy.candidates.every((c) =>
      [c.section, ...c.scope, c.clause].every(
        (p) => unicodeSlice(evidence.exactQuote, p.start, p.end) === p.quote,
      ),
    )
  );
}
