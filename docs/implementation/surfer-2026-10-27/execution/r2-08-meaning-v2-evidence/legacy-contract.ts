import type { SurferAskMeaningProposalReceipt } from '../../../../../packages/contracts/src/surfer-ask-discovery.js';
import { assertSurferSourceBasisV2, type SurferSourceBasisV2 } from '../../../../../packages/contracts/src/surfer-source-binding-v2.js';
import {
  decodeSurferObservationSelections,
  type SurferCognitiveView,
  type SurferObservationSelection,
} from '../../../../../packages/contracts/src/surfer-cognition.js';
import { assertSurferJson, surferDigest, surferFailure } from '../../../../../packages/contracts/src/surfer-learning.js';
import { unicodeLength, unicodeSlice } from '../../../../../packages/contracts/src/document-evidence.js';

export const SURFER_MEANING_VERIFIER_REVISION = 'surfer-meaning-cross-review-v1';
export type SurferMeaningVerificationWork = {
  revision: 'surfer.meaning-verification-work.v1';
  proposal: {
    attemptId: string;
    receiptDigest: string;
    contextDigest: string;
    candidateIndex: number;
  };
  candidate: SurferAskMeaningProposalReceipt['candidates'][number];
  target: {
    domain: string;
    description: string;
    field: { name: string; type: 'NUMBER' | 'BOOLEAN' | 'TEXT'; unit: string | null };
  };
  proposer: SurferAskMeaningProposalReceipt['producer'];
  basis: SurferSourceBasisV2;
  selections: SurferObservationSelection[];
  viewDigest: string;
  profileDigest: string;
  digest: string;
};
const keys = (v: object, s: string) => Object.keys(v).sort().join(',') === s;
const hash = (v: unknown): v is string => typeof v === 'string' && /^sha256:[a-f0-9]{64}$/.test(v);
const text = (v: unknown, max = 256): v is string =>
  typeof v === 'string' &&
  v.length > 0 &&
  v.length <= max &&
  !v.includes('\u0000') &&
  !/[\uD800-\uDFFF]/u.test(v);
export function decodeSurferMeaningVerificationWork(value: unknown): SurferMeaningVerificationWork {
  assertSurferJson(value);
  const w = value as SurferMeaningVerificationWork;
  if (
    !w ||
    !keys(
      w,
      'basis,candidate,digest,profileDigest,proposal,proposer,revision,selections,target,viewDigest',
    ) ||
    w.revision !== 'surfer.meaning-verification-work.v1' ||
    !w.proposal ||
    !keys(w.proposal, 'attemptId,candidateIndex,contextDigest,receiptDigest') ||
    !text(w.proposal.attemptId) ||
    !hash(w.proposal.receiptDigest) ||
    !hash(w.proposal.contextDigest) ||
    !Number.isSafeInteger(w.proposal.candidateIndex) ||
    w.proposal.candidateIndex < 0 ||
    w.proposal.candidateIndex > 7 ||
    !w.target ||
    !keys(w.target, 'description,domain,field') ||
    !text(w.target.domain) ||
    !text(w.target.description, 4096) ||
    !w.target.field ||
    !keys(w.target.field, 'name,type,unit') ||
    !text(w.target.field.name, 64) ||
    !['NUMBER', 'BOOLEAN', 'TEXT'].includes(w.target.field.type) ||
    !(w.target.field.unit === null || text(w.target.field.unit, 64)) ||
    !w.candidate ||
    !w.proposer ||
    !text(w.proposer.provider) ||
    !text(w.proposer.model) ||
    !hash(w.viewDigest) ||
    !hash(w.profileDigest) ||
    !hash(w.digest) ||
    JSON.stringify(w).length > 32768
  )
    throw surferFailure('Invalid bounded meaning verification work.');
  const c = w.candidate;
  const span = (s: typeof c.sourceSpan, maximum: number) =>
    !!s &&
    keys(s, 'end,quote,start') &&
    text(s.quote, maximum) &&
    Number.isSafeInteger(s.start) &&
    s.start >= 0 &&
    Number.isSafeInteger(s.end) &&
    s.end > s.start &&
    s.end - s.start === unicodeLength(s.quote);
  if (
    !keys(c, 'assessment,field,label,questionSpan,rule,source,sourceSpan,uncertainties') ||
    !text(c.label, 64) ||
    c.field !== w.target.field.name ||
    !c.rule ||
    !keys(c.rule, 'artifactId,digest,revision') ||
    !text(c.rule.artifactId) ||
    !hash(c.rule.digest) ||
    !Number.isSafeInteger(c.rule.revision) ||
    c.rule.revision < 1 ||
    !c.source ||
    !keys(c.source, 'evidenceId,revisionId,sourceId,sourceVersionId') ||
    Object.values(c.source).some((v) => !text(v)) ||
    !span(c.sourceSpan, 1024) ||
    !span(c.questionSpan, 64) ||
    c.assessment !== 'ANCHORED_UNVERIFIED' ||
    JSON.stringify(c.uncertainties) !==
      '["SEMANTIC_EQUIVALENCE_UNVERIFIED","SUBJECT_TIME_UNVERIFIED"]' ||
    !keys(
      w.proposer,
      Object.hasOwn(w.proposer, 'adapterVersion')
        ? 'adapterVersion,model,provider'
        : 'model,provider',
    ) ||
    (Object.hasOwn(w.proposer, 'adapterVersion') && !text(w.proposer.adapterVersion))
  )
    throw surferFailure('Invalid fixed meaning candidate or producer.');
  assertSurferSourceBasisV2(w.basis);
  const selected = decodeSurferObservationSelections({
    schemaVersion: '1.0.0',
    selections: w.selections,
  });
  if (
    selected.selections.length < 2 ||
    selected.selections.length > 8 ||
    new Set(selected.selections.map((s) => s.sourceId)).size < 2
  )
    throw surferFailure('Meaning verification requires bounded separate passages.');
  const { digest, ...body } = w;
  if (surferDigest(body) !== digest) throw surferFailure('Meaning verification work changed.');
  return structuredClone(w);
}
type Citation = {
  sourceId: string;
  sourceVersionId: string;
  evidenceId: string;
  revisionId: string;
  anchorDigest: string;
  start: number;
  end: number;
  quote: string;
};
export type SurferMeaningVerificationFindings = {
  relation: 'EQUIVALENT' | 'DISTINCT' | 'RELATED' | 'UNRESOLVED';
  typeAssessment: 'MATCH' | 'MISMATCH' | 'UNRESOLVED';
  unitAssessment: 'MATCH' | 'MISMATCH' | 'UNRESOLVED';
  documentRole: 'DEFINITION' | 'NORMATIVE' | 'OBSERVATION' | 'EXAMPLE' | 'UNRESOLVED';
  roleCitations: Citation[];
  facets: Record<
    'subject' | 'time' | 'condition' | 'exception',
    { state: 'STATED' | 'UNSTATED' | 'AMBIGUOUS'; reason: string; quotes: Citation[] }
  >;
  support: Citation[];
  counter: Citation[];
  reason: string;
};
export type SurferMeaningVerificationResult = {
  revision: 'surfer.meaning-cross-review.v1';
  workDigest: string;
  proposal: SurferMeaningVerificationWork['proposal'];
  viewDigest: string;
  assessment: 'MODEL_SUPPORTED_UNVERIFIED' | 'MODEL_CONTRADICTED_UNVERIFIED' | 'MODEL_UNRESOLVED';
  findings: SurferMeaningVerificationFindings;
  producer: { provider: string; model: string; promptRevision: string; executionRef: string };
  reviewerSeparation: 'SAME_CONFIGURED_MODEL' | 'DIFFERENT_CONFIGURED_MODEL';
  semanticAssessment: 'MODEL_REVIEW_NOT_TRUTH_VALIDATED';
  evidenceCoverage: 'SELECTED_PASSAGES_ONLY';
  ruleCurrentness: 'NOT_ASSESSED_NO_APPLICATION';
  effect: 'NO_RULE_OR_KNOWLEDGE_CHANGE';
  responseDigest: string;
  digest: string;
};
export function surferMeaningVerificationSchema() {
  const obj = (properties: Record<string, unknown>) => ({
    type: 'object',
    additionalProperties: false,
    required: Object.keys(properties),
    properties,
  });
  const quote = obj({
    passageRef: { type: 'string', pattern: '^P[1-8]$' },
    quote: { type: 'string', minLength: 1, maxLength: 512 },
  });
  const citations = { type: 'array', maxItems: 4, items: quote };
  return obj({
    relation: { enum: ['EQUIVALENT', 'DISTINCT', 'RELATED', 'UNRESOLVED'] },
    typeAssessment: { enum: ['MATCH', 'MISMATCH', 'UNRESOLVED'] },
    unitAssessment: { enum: ['MATCH', 'MISMATCH', 'UNRESOLVED'] },
    documentRole: { enum: ['DEFINITION', 'NORMATIVE', 'OBSERVATION', 'EXAMPLE', 'UNRESOLVED'] },
    roleCitations: citations,
    facets: obj(
      Object.fromEntries(
        ['subject', 'time', 'condition', 'exception'].map((k) => [
          k,
          obj({
            state: { enum: ['STATED', 'UNSTATED', 'AMBIGUOUS'] },
            reason: { type: 'string', minLength: 1, maxLength: 256 },
            quotes: citations,
          }),
        ]),
      ),
    ),
    support: citations,
    counter: citations,
    reason: { type: 'string', minLength: 1, maxLength: 512 },
  });
}
/** Verifies only quoted Source positions and output shape, never semantic correctness. */
export function groundSurferMeaningVerification(
  value: unknown,
  view: SurferCognitiveView,
): SurferMeaningVerificationFindings {
  assertSurferJson(value);
  const w = value as Record<string, unknown>;
  if (
    !w ||
    !keys(
      w,
      'counter,documentRole,facets,reason,relation,roleCitations,support,typeAssessment,unitAssessment',
    ) ||
    JSON.stringify(w).length > 12000 ||
    !['EQUIVALENT', 'DISTINCT', 'RELATED', 'UNRESOLVED'].includes(w.relation as string) ||
    !['MATCH', 'MISMATCH', 'UNRESOLVED'].includes(w.typeAssessment as string) ||
    !['MATCH', 'MISMATCH', 'UNRESOLVED'].includes(w.unitAssessment as string) ||
    !['DEFINITION', 'NORMATIVE', 'OBSERVATION', 'EXAMPLE', 'UNRESOLVED'].includes(
      w.documentRole as string,
    ) ||
    !text(w.reason, 512) ||
    !w.facets ||
    typeof w.facets !== 'object' ||
    !keys(w.facets, 'condition,exception,subject,time')
  )
    throw surferFailure('Invalid meaning verification findings.');
  const quotes = (input: unknown): Citation[] => {
    if (!Array.isArray(input) || input.length > 4)
      throw surferFailure('Invalid bounded review citations.');
    const seen = new Set<string>();
    return input.map((raw) => {
      const q = raw as { passageRef: string; quote: string };
      if (
        !q ||
        !keys(q, 'passageRef,quote') ||
        !/^P[1-8]$/.test(q.passageRef) ||
        !text(q.quote, 512) ||
        q.quote.includes('\u0000') ||
        /[\uD800-\uDFFF]/u.test(q.quote)
      )
        throw surferFailure('Invalid meaning review quote.');
      const a = view.anchors[Number(q.passageRef.slice(1)) - 1],
        i = a?.rawLiteral.indexOf(q.quote) ?? -1;
      if (!a || i < 0 || a.rawLiteral.indexOf(q.quote, i + 1) >= 0)
        throw surferFailure('Review quote is absent or ambiguous.');
      const start = a.position.start + unicodeLength(a.rawLiteral.slice(0, i)),
        end = start + unicodeLength(q.quote);
      if (unicodeSlice(a.rawLiteral, start - a.position.start, end - a.position.start) !== q.quote)
        throw surferFailure('Review quote splits Unicode.');
      const id = [a.anchorId, start, end].join(':');
      if (seen.has(id)) throw surferFailure('Repeated review quote.');
      seen.add(id);
      return {
        sourceId: a.source.sourceId,
        sourceVersionId: a.source.sourceVersionId,
        evidenceId: a.source.evidenceId,
        revisionId: a.source.revisionId,
        anchorDigest: a.digest,
        start,
        end,
        quote: q.quote,
      };
    });
  };
  const facets = {} as SurferMeaningVerificationFindings['facets'];
  for (const k of ['subject', 'time', 'condition', 'exception'] as const) {
    const f = (w.facets as Record<string, { state: string; reason: string; quotes: unknown }>)[k];
    if (
      !f ||
      !keys(f, 'quotes,reason,state') ||
      !['STATED', 'UNSTATED', 'AMBIGUOUS'].includes(f.state) ||
      !text(f.reason)
    )
      throw surferFailure('Invalid meaning scope finding.');
    const cited = quotes(f.quotes);
    if (f.state === 'STATED' ? !cited.length : f.state === 'UNSTATED' && cited.length > 0)
      throw surferFailure('Scope state differs from its quotes.');
    facets[k] = {
      state: f.state as 'STATED' | 'UNSTATED' | 'AMBIGUOUS',
      reason: f.reason,
      quotes: cited,
    };
  }
  const support = quotes(w.support),
    counter = quotes(w.counter),
    roleCitations = quotes(w.roleCitations);
  if (
    (w.documentRole !== 'UNRESOLVED' && !roleCitations.length) ||
    (w.relation === 'DISTINCT' && !counter.length) ||
    (w.relation === 'EQUIVALENT' &&
      (!support.length ||
        new Set(support.map((s) => s.sourceId)).size < 2 ||
        new Set(
          support.map((s) =>
            s.quote
              .normalize('NFKC')
              .replace(/\s+/gu, ' ')
              .trim()
              .replace(/[.!。]$/u, ''),
          ),
        ).size < 2))
  )
    throw surferFailure('Meaning review lacks separately quoted support or counterevidence.');
  return {
    relation: w.relation as SurferMeaningVerificationFindings['relation'],
    typeAssessment: w.typeAssessment as 'MATCH' | 'MISMATCH' | 'UNRESOLVED',
    unitAssessment: w.unitAssessment as 'MATCH' | 'MISMATCH' | 'UNRESOLVED',
    documentRole: w.documentRole as SurferMeaningVerificationFindings['documentRole'],
    roleCitations,
    facets,
    support,
    counter,
    reason: w.reason,
  };
}
