import {
  assertSurferAskMeaningReview,
  type SurferAskMeaningReview,
} from './surfer-ask-adoption.js';
import type { SurferArtifactRef } from './surfer-knowledge.js';
import { assertSurferJson, surferDigest, surferFailure } from './surfer-learning.js';
import { SURFER_ACTION_MODES } from './surfer-directive.js';
import { unicodeSlice } from './document-evidence.js';
import { assertSurferAskSectionPolicies, isSurferFarPdfRevision, matchesSurferAskSectionPolicy, type SurferAskSectionPolicy } from './surfer-ask-policy.js';
import { assertSurferAskDiscoveryPin, type SurferAskDiscoveryPin } from './surfer-ask-discovery.js';
import {
  assertSurferAskEnvironmentalReports,
  type SurferAskEnvironmentalReport,
} from './surfer-ask-environment.js';
import {
  assertSurferAskPumpReview,
  type SurferAskPumpReview,
} from './surfer-ask-pump-review.js';
type AskSpan = { start: number; end: number; quote: string };
export type SurferDatedPolicyCalculation = {
  operator: 'LTE';
  unit: 'USD';
  amountCents: number;
  limitCents: number;
};
export type SurferDatedPolicyPin = {
  date: (AskSpan & { isoDate: string }) | null;
  policyCitationIndexes: number[];
  calculation?: SurferDatedPolicyCalculation;
  developmentSourceId?: string;
  archive?: {
    snapshot: SurferAskMemoryPacket['snapshot'];
    successor: SurferArtifactRef;
    source: SurferAskMemoryPacket['sources'][number];
    attachment?: { developmentSourceIds: string[] };
  };
};
export type SurferAskPremiseGrounding = {
  revision:
    | 'surfer.ask-declared-field-clauses.v1'
    | 'surfer.ask-source-field-meanings.v1'
    | 'surfer.ask-reviewed-proposal-meanings.v1'
    | 'surfer.ask-gwr-journey.v1'
    | 'surfer.ask-rail-journey.v1'
    | 'surfer.ask-dated-policy.v1';
  reviews?: SurferAskMeaningReview[];
  questionDigest: string;
  bindings: {
    name: string;
    label?: string;
    syntax: 'ASSIGNMENT' | 'DECLARED_FIELD_CLAUSE' | 'JOURNEY' | 'POLICY';
    start: number;
    end: number;
    quote: string;
    literal: { start: number; end: number; quote: string };
  }[];
  journey?: SurferDatedPolicyPin;
  datedPolicy?: SurferDatedPolicyPin;
  sources?: SurferAskMemoryPacket['items'][number]['citations'];
  aliases?: {
    field: string;
    term: string;
    sourceIndex: number;
    lexiconDigest: string;
    status:
      'SOURCE_DECLARED' | 'UNSUPPORTED_SCOPE' | 'FIELD_CONTRACT_MISMATCH' | 'PROPOSAL_REJECTED';
  }[];
};
export type SurferAskRule = {
  memory: SurferArtifactRef;
  description: string;
  domain: string;
  state: 'ACTIVE' | 'QUARANTINED' | 'RETRACTED';
  qualification: {
    proofId: string;
    receiptDigest: string;
    reviewDigest: string;
    generationDigest: string;
    status: 'SCOPE_VALIDATED';
  };
  outcome: 'TRUE' | 'FALSE' | 'UNKNOWN';
  reasons: string[];
  fields: { name: string; type: 'NUMBER' | 'BOOLEAN' | 'TEXT'; unit: string | null }[];
  premises: { name: string; value: string | number | boolean; unit: string | null }[];
  citations: SurferAskMemoryPacket['items'][number]['citations'];
  grounding?: SurferAskPremiseGrounding;
  sourceObservation?: {
    revision: 'surfer.ask-source-observation.v1';
    questionDigest: string;
    records: {
      recordId: string;
      evidenceId: string;
      pdf?: {
        completeScope: boolean;
        measurementEvidenceId: string | null;
        continuationEvidenceIds?: string[];
        paginationEvidenceIds?: string[];
      };
    }[];
  };
};
export type SurferAskMemoryPacket = {
  storage: 'LEGACY' | 'ROWS';
  snapshot: { snapshotId: string; digest: string };
  sources: {
    sourceId: string;
    sourceVersionId: string;
    revisionId: string;
    indexingResultId: string;
  }[];
  items: {
    memory: SurferArtifactRef;
    subject: string;
    operation: string;
    declaredMode: string;
    citations: {
      evidenceId: string;
      sourceId: string;
      sourceVersionId: string;
      revisionId: string;
      quote: string;
    }[];
  }[];
  rules?: SurferAskRule[];
  discovery?: SurferAskDiscoveryPin;
};
export type SurferAskSourceHead = { sourceId: string; latestSourceVersionId: string };
/** Internal audit pin. The provider gets a deliberately smaller projection of this packet. */
export type SurferAskMemoryContext = {
  revision:
    | 'surfer.ask-memory.v1'
    | 'surfer.ask-memory.v2'
    | 'surfer.ask-memory.v3'
    | 'surfer.ask-memory.v4'
    | 'surfer.ask-memory.v5'
    | 'surfer.ask-memory.v6'
    | 'surfer.ask-memory.v7'
    | 'surfer.ask-memory.v8'
    | 'surfer.ask-memory.v9';
  baseContextDigest: string;
  packet: SurferAskMemoryPacket | null;
  environmentalReports?: SurferAskEnvironmentalReport[];
  pumpReview?: SurferAskPumpReview;
  sectionPolicies?: SurferAskSectionPolicy[];
  farPdfArchive?: { date: string; evidenceId: string; exactQuote: string };
  sourceHeads?: SurferAskSourceHead[];
  digest: string;
};
const keys = (o: object, k: string) => Object.keys(o).sort().join(',') === k;
const text = (s: unknown, n = 256) => typeof s === 'string' && s.length > 0 && s.length <= n;
export function readSurferDatedPolicy(grounding?: SurferAskPremiseGrounding) {
  return grounding?.datedPolicy ?? grounding?.journey;
}

function validateSurferAskPremiseGrounding(input: unknown, names: string[]) {
  const g = input as SurferAskPremiseGrounding;
  const reviewed = g?.revision === 'surfer.ask-reviewed-proposal-meanings.v1';
  const meaning = reviewed || g?.revision === 'surfer.ask-source-field-meanings.v1';
  const journey = g?.revision === 'surfer.ask-gwr-journey.v1' || g?.revision === 'surfer.ask-rail-journey.v1';
  const datedPolicy = g?.revision === 'surfer.ask-dated-policy.v1';
  if (
    !g ||
    !keys(
      g,
      reviewed
        ? 'aliases,bindings,questionDigest,reviews,revision,sources'
        : meaning
          ? 'aliases,bindings,questionDigest,revision,sources'
          : journey ? 'bindings,journey,questionDigest,revision'
            : datedPolicy ? 'bindings,datedPolicy,questionDigest,revision' : 'bindings,questionDigest,revision',
    ) ||
    ![
      'surfer.ask-declared-field-clauses.v1',
      'surfer.ask-source-field-meanings.v1',
      'surfer.ask-reviewed-proposal-meanings.v1',
      'surfer.ask-gwr-journey.v1',
      'surfer.ask-rail-journey.v1',
      'surfer.ask-dated-policy.v1',
    ].includes(g.revision) ||
    !/^sha256:[a-f0-9]{64}$/.test(g.questionDigest) ||
    !Array.isArray(g.bindings) ||
    g.bindings.length > 8 ||
    JSON.stringify(g.bindings.map((b) => b?.name).sort()) !== JSON.stringify([...names].sort())
  )
    throw surferFailure('Invalid Ask premise grounding.');
  for (const b of g.bindings) {
    if (
      !b ||
      !keys(
        b,
        meaning
          ? 'end,label,literal,name,quote,start,syntax'
          : 'end,literal,name,quote,start,syntax',
      ) ||
      (meaning && !text(b.label, 64)) ||
      !text(b.name, 64) ||
      !(journey ? b.syntax === 'JOURNEY' : datedPolicy ? b.syntax === 'POLICY'
        : ['ASSIGNMENT', 'DECLARED_FIELD_CLAUSE'].includes(b.syntax)) ||
      !b.literal ||
      !keys(b.literal, 'end,quote,start') ||
      [b, b.literal].some(
        (s) =>
          !Number.isSafeInteger(s.start) ||
          !Number.isSafeInteger(s.end) ||
          s.start < 0 ||
          s.end <= s.start ||
          s.end > 10000 ||
          !text(s.quote, 4096),
      ) ||
      b.literal.start < b.start ||
      b.literal.end > b.end ||
      unicodeSlice(b.quote, b.literal.start - b.start, b.literal.end - b.start) !== b.literal.quote
    )
      throw surferFailure('Invalid Ask premise span.');
  }
  if (journey || datedPolicy) {
    const pin = readSurferDatedPolicy(g);
    if (!pin || !keys(pin, (pin.archive === undefined ? '' : 'archive,') +
      (pin.calculation === undefined ? '' : 'calculation,') + 'date,' +
      (pin.developmentSourceId === undefined ? '' : 'developmentSourceId,') + 'policyCitationIndexes') ||
      !Array.isArray(pin.policyCitationIndexes) || pin.policyCitationIndexes.length > 8 ||
      pin.policyCitationIndexes.some((index, i) => !Number.isSafeInteger(index) || index < 0 || index >= 32 ||
        (i > 0 && index <= pin.policyCitationIndexes[i - 1]!)) ||
      (pin.date !== null && (!pin.date || !keys(pin.date, 'end,isoDate,quote,start') ||
        !/^\d{4}-\d{2}-\d{2}$/u.test(pin.date.isoDate) ||
        !Number.isSafeInteger(pin.date.start) || !Number.isSafeInteger(pin.date.end) ||
        pin.date.start < 0 || pin.date.end <= pin.date.start || pin.date.end > 10000 || !text(pin.date.quote, 40))))
      throw surferFailure('Invalid Ask journey grounding.');
    if (pin.calculation !== undefined) {
      const calculation = pin.calculation;
      if (!datedPolicy || !pin.date || !pin.policyCitationIndexes.length || !calculation ||
        !keys(calculation, 'amountCents,limitCents,operator,unit') ||
        calculation.operator !== 'LTE' || calculation.unit !== 'USD' ||
        !Number.isSafeInteger(calculation.amountCents) || calculation.amountCents < 0 ||
        !Number.isSafeInteger(calculation.limitCents) || calculation.limitCents <= 0)
        throw surferFailure('Invalid dated policy calculation.');
    }
    if (pin.developmentSourceId !== undefined &&
      (!pin.calculation || pin.archive !== undefined || pin.policyCitationIndexes.length !== 1 ||
        pin.policyCitationIndexes[0] !== 0 || !text(pin.developmentSourceId)))
      throw surferFailure('Invalid current policy development pin.');
    if (pin.archive !== undefined) {
      const a = pin.archive;
      if (!a || !keys(a, a.attachment === undefined ? 'snapshot,source,successor' : 'attachment,snapshot,source,successor') || !pin.date || !pin.policyCitationIndexes.length ||
        !a.snapshot || !keys(a.snapshot, 'digest,snapshotId') || !text(a.snapshot.snapshotId) ||
        !/^sha256:[a-f0-9]{64}$/u.test(a.snapshot.digest) ||
        !a.successor || !keys(a.successor, 'artifactId,digest,revision') || !text(a.successor.artifactId) ||
        !Number.isSafeInteger(a.successor.revision) || a.successor.revision < 2 ||
        !/^sha256:[a-f0-9]{64}$/u.test(a.successor.digest) || !a.source ||
        !keys(a.source, 'indexingResultId,revisionId,sourceId,sourceVersionId') || Object.values(a.source).some((v) => !text(v)))
        throw surferFailure('Invalid archived Ask policy pin.');
      if (a.attachment !== undefined) {
        const development = a.attachment?.developmentSourceIds;
        if (!a.attachment || !keys(a.attachment, 'developmentSourceIds') || pin.policyCitationIndexes.length !== 1 ||
          !Array.isArray(development) || development.length !== 1 || !text(development[0]) || development[0] === a.source.sourceId)
          throw surferFailure('Invalid automatic historical policy evidence pin.');
      }
    }
  }
  if (meaning) {
    if (reviewed) {
      if (!Array.isArray(g.reviews) || !g.reviews.length || g.reviews.length > 8)
        throw surferFailure('Invalid meaning review list.');
      for (const r of g.reviews) assertSurferAskMeaningReview(r);
    }
    if (
      !Array.isArray(g.sources) ||
      !g.sources.length ||
      g.sources.length > 16 ||
      !Array.isArray(g.aliases) ||
      !g.aliases.length ||
      g.aliases.length > 16
    )
      throw surferFailure('Invalid Ask meaning sources.');
    for (const a of g.aliases)
      if (
        !a ||
        !keys(a, 'field,lexiconDigest,sourceIndex,status,term') ||
        !text(a.field, 64) ||
        !text(a.term, 64) ||
        !Number.isSafeInteger(a.sourceIndex) ||
        a.sourceIndex < 0 ||
        a.sourceIndex >= g.sources.length ||
        !/^sha256:[a-f0-9]{64}$/.test(a.lexiconDigest) ||
        ![
          'SOURCE_DECLARED',
          'UNSUPPORTED_SCOPE',
          'FIELD_CONTRACT_MISMATCH',
          ...(reviewed ? ['PROPOSAL_REJECTED'] : []),
        ].includes(a.status)
      )
        throw surferFailure('Invalid Ask source meaning.');
  }
}
/** Question provenance is not Source Evidence and never grants an E citation identity. */
export function assertSurferAskPremiseQuestion(g: SurferAskPremiseGrounding, question: string) {
  validateSurferAskPremiseGrounding(
    g,
    g.bindings.map((b) => b.name),
  );
  const date = readSurferDatedPolicy(g)?.date;
  if (
    g.questionDigest !== surferDigest(question) ||
    (date && unicodeSlice(question, date.start, date.end) !== date.quote) ||
    g.bindings.some(
      (b) =>
        unicodeSlice(question, b.start, b.end) !== b.quote ||
        unicodeSlice(question, b.literal.start, b.literal.end) !== b.literal.quote,
    )
  )
    throw surferFailure('Ask premise anchors differ from the pinned question.');
}
export function decodeSurferAskMemoryContext(value: unknown): SurferAskMemoryContext {
  assertSurferJson(value);
  const r = value as SurferAskMemoryContext;
  if (
    !r ||
    !keys(
      r,
      'baseContextDigest,digest,' +
        (r.environmentalReports === undefined ? '' : 'environmentalReports,') +
        (r.farPdfArchive === undefined ? '' : 'farPdfArchive,') +
        'packet,' +
        (r.pumpReview === undefined ? '' : 'pumpReview,') +
        'revision' +
        (r.sectionPolicies === undefined ? '' : ',sectionPolicies') +
        (r.sourceHeads === undefined ? '' : ',sourceHeads'),
    ) ||
    ![
      'surfer.ask-memory.v1',
      'surfer.ask-memory.v2',
      'surfer.ask-memory.v3',
      'surfer.ask-memory.v4',
      'surfer.ask-memory.v5',
      'surfer.ask-memory.v6',
      'surfer.ask-memory.v7',
      'surfer.ask-memory.v8',
      'surfer.ask-memory.v9',
    ].includes(r.revision) ||
    !text(r.baseContextDigest) ||
    !/^sha256:[a-f0-9]{64}$/.test(r.digest) ||
    JSON.stringify(r).length > 65536
  )
    throw surferFailure('Invalid Ask memory context.');
  if (r.environmentalReports !== undefined)
    assertSurferAskEnvironmentalReports(r.environmentalReports);
  if (r.sectionPolicies !== undefined) {
    assertSurferAskSectionPolicies(r.sectionPolicies);
    if (!Array.isArray(r.sourceHeads) || r.sectionPolicies.some(({ source, revision }) =>
      !r.sourceHeads!.some((head) => head?.sourceId === source.sourceId &&
        (isSurferFarPdfRevision(revision) || head.latestSourceVersionId === source.sourceVersionId))))
      throw surferFailure('Section policies require their current Source head.');
  }
  if (r.farPdfArchive !== undefined) {
    const archive = r.farPdfArchive;
    const previous = r.sectionPolicies?.find(({ evidenceId }) => evidenceId === archive?.evidenceId);
    const head = r.sourceHeads?.find(({ sourceId }) => sourceId === previous?.source.sourceId);
    const current = r.sectionPolicies?.find(({ source }) => source.sourceId === head?.sourceId &&
      source.sourceVersionId === head?.latestSourceVersionId);
    if (!archive || !keys(archive, 'date,evidenceId,exactQuote') ||
        typeof archive.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(archive.date) ||
        typeof archive.exactQuote !== 'string' || archive.exactQuote.length > 768 ||
        r.packet !== null || r.sectionPolicies?.length !== 2 || !previous || !current ||
        previous === current || !isSurferFarPdfRevision(current.revision) ||
        !isSurferFarPdfRevision(previous.revision) || !matchesSurferAskSectionPolicy(previous, {
          ...previous.source, evidenceId: archive.evidenceId, exactQuote: archive.exactQuote,
          pageNumbers: [16],
        })) throw surferFailure('Invalid archived FAR PDF evidence.');
  }
  if (r.pumpReview !== undefined) {
    if (r.packet !== null || r.environmentalReports !== undefined || r.sectionPolicies !== undefined)
      throw surferFailure('Ask pump review requires an independent memory context.');
    assertSurferAskPumpReview(r.pumpReview);
  }
  if (
    r.sourceHeads !== undefined &&
    (!Array.isArray(r.sourceHeads) ||
      !r.sourceHeads.length ||
      r.sourceHeads.some(
        (head) =>
          !head ||
          !keys(head, 'latestSourceVersionId,sourceId') ||
          !text(head.sourceId) ||
          !text(head.latestSourceVersionId),
      ) ||
      new Set(r.sourceHeads.map((head) => head.sourceId)).size !== r.sourceHeads.length)
  )
    throw surferFailure('Invalid selected Ask Source heads.');
  const p = r.packet;
  if (
    r.revision === 'surfer.ask-memory.v7' &&
    p?.discovery?.revision !== 'surfer.ask-meaning-discovery.v2'
  )
    throw surferFailure('Missing semantic scope discovery profile.');
  if (p !== null) {
    if (
      !p ||
      !keys(
        p,
        r.revision === 'surfer.ask-memory.v5' ||
          ([
            'surfer.ask-memory.v6',
            'surfer.ask-memory.v7',
            'surfer.ask-memory.v8',
            'surfer.ask-memory.v9',
          ].includes(r.revision) &&
            p.discovery)
          ? 'discovery,items,rules,snapshot,sources,storage'
          : r.revision !== 'surfer.ask-memory.v1'
            ? 'items,rules,snapshot,sources,storage'
            : 'items,snapshot,sources,storage',
      ) ||
      !['LEGACY', 'ROWS'].includes(p.storage) ||
      !p.snapshot ||
      !keys(p.snapshot, 'digest,snapshotId') ||
      !text(p.snapshot.snapshotId) ||
      !/^sha256:[a-f0-9]{64}$/.test(p.snapshot.digest) ||
      !Array.isArray(p.items) ||
      (!p.items.length && !p.rules?.length) ||
      p.items.length > 16 ||
      !Array.isArray(p.sources) ||
      !p.sources.length ||
      p.sources.length > 16
    )
      throw surferFailure('Invalid bounded Ask memory packet.');
    if (r.revision !== 'surfer.ask-memory.v1') {
      if (!Array.isArray(p.rules) || p.rules.length > 8)
        throw surferFailure('Invalid Ask rule list.');
      if (p.rules.filter((rule) => readSurferDatedPolicy(rule?.grounding)?.archive?.attachment).length > 1)
        throw surferFailure('Only one historical policy excerpt may be attached to Ask.');
      if (new Set(p.rules.map((v) => v?.memory?.artifactId)).size !== p.rules.length)
        throw surferFailure('Duplicate Ask rule.');
      for (const rule of p.rules) {
        if (
          !rule ||
          !keys(
            rule,
            ([
              'surfer.ask-memory.v3',
              'surfer.ask-memory.v4',
              'surfer.ask-memory.v5',
              'surfer.ask-memory.v6',
              'surfer.ask-memory.v7',
              'surfer.ask-memory.v8',
              'surfer.ask-memory.v9',
            ].includes(r.revision)
              ? 'citations,description,domain,fields,grounding,memory,outcome,premises,qualification,reasons'
              : 'citations,description,domain,fields,memory,outcome,premises,qualification,reasons') +
              (rule.sourceObservation === undefined ? '' : ',sourceObservation') + ',state',
          ) ||
          !text(rule.description, 4096) ||
          !text(rule.domain) ||
          !['ACTIVE', 'QUARANTINED', 'RETRACTED'].includes(rule.state) ||
          !['TRUE', 'FALSE', 'UNKNOWN'].includes(rule.outcome) ||
          !Array.isArray(rule.reasons) ||
          rule.reasons.length > 32 ||
          rule.reasons.some((v) => !text(v)) ||
          !rule.qualification ||
          !keys(rule.qualification, 'generationDigest,proofId,receiptDigest,reviewDigest,status') ||
          rule.qualification.status !== 'SCOPE_VALIDATED' ||
          ['proofId', 'receiptDigest', 'reviewDigest', 'generationDigest'].some(
            (k) => !/^sha256:[a-f0-9]{64}$/.test(rule.qualification[k as 'proofId']),
          ) ||
          !Array.isArray(rule.fields) ||
          rule.fields.length > 8 ||
          !Array.isArray(rule.premises) ||
          rule.premises.length > 8 ||
          (rule.state !== 'ACTIVE' && rule.outcome !== 'UNKNOWN') ||
          (rule.outcome !== 'UNKNOWN' && rule.reasons.length > 0)
        )
          throw surferFailure('Invalid Ask rule qualification.');
        if (
          [
            'surfer.ask-memory.v3',
            'surfer.ask-memory.v4',
            'surfer.ask-memory.v5',
            'surfer.ask-memory.v6',
            'surfer.ask-memory.v7',
            'surfer.ask-memory.v8',
            'surfer.ask-memory.v9',
          ].includes(r.revision)
        )
          validateSurferAskPremiseGrounding(
            rule.grounding,
            rule.sourceObservation ? [] : rule.premises.map((p) => p.name),
          );
        if (rule.sourceObservation !== undefined) {
          const observation = rule.sourceObservation;
          if (
            !observation ||
            !keys(observation, 'questionDigest,records,revision') ||
            observation.revision !== 'surfer.ask-source-observation.v1' ||
            rule.grounding?.revision !== 'surfer.ask-declared-field-clauses.v1' ||
            rule.grounding.questionDigest !== observation.questionDigest ||
            !/^sha256:[a-f0-9]{64}$/.test(observation.questionDigest) ||
            !Array.isArray(observation.records) ||
            !observation.records.length ||
            observation.records.length > 4 ||
            !Array.isArray(rule.citations) ||
            observation.records.some((record) =>
              !record ||
              !keys(record, record.pdf === undefined ? 'evidenceId,recordId' : 'evidenceId,pdf,recordId') ||
              !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(record.recordId) ||
              !text(record.evidenceId) ||
              !rule.citations.some((citation) => citation?.evidenceId === record.evidenceId) ||
              (record.pdf !== undefined && (
                !record.pdf ||
                !keys(record.pdf,
                  'completeScope,' +
                  (record.pdf.continuationEvidenceIds === undefined ? '' : 'continuationEvidenceIds,') +
                  'measurementEvidenceId' +
                  (record.pdf.paginationEvidenceIds === undefined ? '' : ',paginationEvidenceIds')) ||
                typeof record.pdf.completeScope !== 'boolean' ||
                (!record.pdf.completeScope &&
                  (rule.outcome !== 'UNKNOWN' || record.pdf.measurementEvidenceId !== null)) ||
                (record.pdf.measurementEvidenceId !== null &&
                  (!text(record.pdf.measurementEvidenceId) ||
                    record.pdf.measurementEvidenceId === record.evidenceId ||
                    !rule.citations.some((citation) => citation?.evidenceId === record.pdf!.measurementEvidenceId))) ||
                (record.pdf.continuationEvidenceIds !== undefined &&
                  (!Array.isArray(record.pdf.continuationEvidenceIds) ||
                    record.pdf.continuationEvidenceIds.length > 6 ||
                    (record.pdf.continuationEvidenceIds.length > 0 && !record.pdf.completeScope) ||
                    new Set(record.pdf.continuationEvidenceIds).size !== record.pdf.continuationEvidenceIds.length ||
                    record.pdf.continuationEvidenceIds.some((evidenceId) =>
                      !text(evidenceId) ||
                      evidenceId === record.evidenceId || evidenceId === record.pdf!.measurementEvidenceId ||
                      !rule.citations.some((citation) => citation?.evidenceId === evidenceId)))) ||
                (record.pdf.paginationEvidenceIds !== undefined &&
                  (!Array.isArray(record.pdf.paginationEvidenceIds) ||
                    record.pdf.paginationEvidenceIds.length !== 3 ||
                    !record.pdf.completeScope || record.pdf.measurementEvidenceId !== null ||
                    !record.pdf.continuationEvidenceIds?.length ||
                    record.pdf.paginationEvidenceIds.some((id) =>
                      id !== record.evidenceId && !record.pdf!.continuationEvidenceIds!.includes(id))))
              )),
            ) ||
            new Set(observation.records.map(({ evidenceId }) => evidenceId)).size !== observation.records.length ||
            (rule.outcome !== 'UNKNOWN' && observation.records.length !== 1)
          )
            throw surferFailure('Invalid Ask Source observation pin.');
        }
        if (
          r.revision === 'surfer.ask-memory.v3' &&
          rule.grounding?.revision !== 'surfer.ask-declared-field-clauses.v1'
        )
          throw surferFailure('Historical v3 cannot acquire source aliases.');
        const policy = readSurferDatedPolicy(rule.grounding);
        if (policy && (!Array.isArray(rule.citations) ||
          policy.policyCitationIndexes.some((index) => index >= rule.citations.length)))
          throw surferFailure('Dated policy citation indexes are outside the rule evidence.');
        if (policy?.calculation && (rule.state !== 'ACTIVE' ||
          rule.outcome !== (policy.calculation.amountCents <= policy.calculation.limitCents ? 'TRUE' : 'FALSE')))
          throw surferFailure('Dated policy result differs from its calculation.');
        if (policy?.developmentSourceId) {
          const citation = rule.citations[0];
          if (rule.citations.length !== 1 || !citation ||
            citation.sourceId === policy.developmentSourceId ||
            !p.sources.some((pin) => pin?.sourceId === policy.developmentSourceId) ||
            !p.sources.some((pin) => pin?.sourceId === citation.sourceId &&
              pin.sourceVersionId === citation.sourceVersionId && pin.revisionId === citation.revisionId) ||
            r.sourceHeads?.length !== 1 ||
            !r.sourceHeads?.some((head) => head.sourceId === citation.sourceId &&
              head.latestSourceVersionId === citation.sourceVersionId))
            throw surferFailure('Current policy calculation lacks its selected edition or verified development source.');
        }
        if (policy?.archive) {
          const { source, successor, snapshot } = policy.archive;
          if (rule.memory?.artifactId !== successor.artifactId || rule.memory.revision + 1 !== successor.revision ||
            snapshot.snapshotId === p.snapshot.snapshotId || policy.policyCitationIndexes.some((index) => {
              const c = rule.citations[index];
              return !c || c.sourceId !== source.sourceId || c.sourceVersionId !== source.sourceVersionId || c.revisionId !== source.revisionId;
            })) throw surferFailure('Archived Ask policy differs from its rule lineage or source.');
          const attachment = policy.archive.attachment;
          if (attachment && (rule.outcome === 'UNKNOWN' || rule.citations.length !== 1 ||
            !attachment.developmentSourceIds.every((id) => p.sources.some((pin) => pin?.sourceId === id))))
            throw surferFailure('Automatic historical policy evidence lacks a qualified rule or development pin.');
        }
        if (
          rule.grounding?.reviews &&
          ![
            'surfer.ask-memory.v6',
            'surfer.ask-memory.v7',
            'surfer.ask-memory.v8',
            'surfer.ask-memory.v9',
          ].includes(r.revision)
        )
          throw surferFailure('Historical Ask cannot acquire meaning reviews.');
        if (
          rule.grounding?.reviews?.some(
            (review) => review.revision === 'surfer.ask-meaning-review.v2',
          ) &&
          !['surfer.ask-memory.v8', 'surfer.ask-memory.v9'].includes(r.revision)
        )
          throw surferFailure('Historical Ask cannot acquire scope-aware meaning reviews.');
        if (
          rule.grounding?.reviews?.some(
            (review) => review.revision === 'surfer.ask-meaning-review.v3',
          ) &&
          r.revision !== 'surfer.ask-memory.v9'
        )
          throw surferFailure('Historical Ask cannot acquire cross-review pins.');

        if (
          rule.grounding?.reviews?.some(
            (review) =>
              surferDigest(review.candidate.rule) !== surferDigest(rule.memory) ||
              review.sources.some(
                (c) => !rule.citations.some((x) => surferDigest(x) === surferDigest(c)),
              ),
          )
        )
          throw surferFailure('Meaning review differs from the pinned rule or citations.');
        if (
          rule.grounding?.sources?.some(
            (c) => !rule.citations.some((x) => surferDigest(x) === surferDigest(c)),
          )
        )
          throw surferFailure('Meaning Source is outside rule citations.');
        for (const f of rule.fields)
          if (
            !f ||
            !keys(f, 'name,type,unit') ||
            !text(f.name, 64) ||
            !['NUMBER', 'BOOLEAN', 'TEXT'].includes(f.type) ||
            (f.unit !== null && !text(f.unit, 64))
          )
            throw surferFailure('Invalid Ask rule field.');
        for (const f of rule.premises)
          if (
            !f ||
            !keys(f, 'name,unit,value') ||
            !text(f.name, 64) ||
            !['string', 'number', 'boolean'].includes(typeof f.value) ||
            (typeof f.value === 'number' && !Number.isFinite(f.value)) ||
            (f.unit !== null && !text(f.unit, 64))
          )
            throw surferFailure('Invalid Ask rule premise.');
        if (
          new Set(rule.fields.map((f) => f.name)).size !== rule.fields.length ||
          new Set(rule.premises.map((f) => f.name)).size !== rule.premises.length ||
          rule.premises.some((p) => {
            const f = rule.fields.find((f) => f.name === p.name);
            return (
              !f ||
              f.unit !== p.unit ||
              typeof p.value !==
                (f.type === 'NUMBER' ? 'number' : f.type === 'BOOLEAN' ? 'boolean' : 'string')
            );
          }) ||
          (rule.outcome !== 'UNKNOWN' &&
            (!rule.fields.length || rule.fields.length !== rule.premises.length))
        )
          throw surferFailure('Ask rule premises differ from their field contract.');
        // Reuse the same bounded ref/citation validator as interpretation memory.
        const check = pinSurferAskMemory(r.baseContextDigest, {
          storage: p.storage,
          snapshot: p.snapshot,
          sources: p.sources,
          items: [
            {
              memory: rule.memory,
              subject: rule.domain,
              operation: 'scoped-rule',
              declaredMode: 'ASSERTED',
              citations: rule.citations,
            },
          ],
        });
        if (!check.packet) throw surferFailure('Invalid Ask rule citations.');
      }
    }
    if (
      r.revision === 'surfer.ask-memory.v5' ||
      ([
        'surfer.ask-memory.v6',
        'surfer.ask-memory.v7',
        'surfer.ask-memory.v8',
        'surfer.ask-memory.v9',
      ].includes(r.revision) &&
        p.discovery)
    ) {
      assertSurferAskDiscoveryPin(p.discovery);
      if (
        ['surfer.ask-memory.v7', 'surfer.ask-memory.v8', 'surfer.ask-memory.v9'].includes(
          r.revision,
        ) !==
        (p.discovery.revision === 'surfer.ask-meaning-discovery.v2')
      )
        throw surferFailure('Historical Ask cannot acquire semantic scope discovery.');
      if (
        !p.rules?.some(
          (r) =>
            r.state === 'ACTIVE' &&
            r.outcome === 'UNKNOWN' &&
            r.reasons.some((x) => x.startsWith('MISSING_PREMISE:')),
        ) ||
        p.discovery.evidence.some(
          (e) =>
            !p.sources.some(
              (s) =>
                s.sourceId === e.sourceId &&
                s.sourceVersionId === e.sourceVersionId &&
                s.revisionId === e.revisionId,
            ),
        )
      )
        throw surferFailure('Discovery is outside current eligible rules or Sources.');
    }
    for (const s of p.sources)
      if (
        !s ||
        !keys(s, 'indexingResultId,revisionId,sourceId,sourceVersionId') ||
        Object.values(s).some((x) => !text(x))
      )
        throw surferFailure('Invalid Ask memory Source pin.');
    for (const i of p.items) {
      if (
        !i ||
        !keys(i, 'citations,declaredMode,memory,operation,subject') ||
        !i.memory ||
        !keys(i.memory, 'artifactId,digest,revision') ||
        !text(i.memory.artifactId) ||
        !Number.isSafeInteger(i.memory.revision) ||
        i.memory.revision < 1 ||
        !/^sha256:[a-f0-9]{64}$/.test(i.memory.digest) ||
        !text(i.subject, 2048) ||
        !text(i.operation, 2048) ||
        !(SURFER_ACTION_MODES as readonly string[]).includes(i.declaredMode) ||
        !Array.isArray(i.citations) ||
        !i.citations.length ||
        i.citations.length > 32
      )
        throw surferFailure('Invalid Ask memory item.');
      for (const c of i.citations)
        if (
          !c ||
          !keys(c, 'evidenceId,quote,revisionId,sourceId,sourceVersionId') ||
          !text(c.evidenceId) ||
          !text(c.sourceId) ||
          !text(c.sourceVersionId) ||
          !text(c.revisionId) ||
          !text(c.quote, 4096)
        )
          throw surferFailure('Invalid Ask memory citation.');
    }
  }
  if (
    surferDigest({
      revision: r.revision,
      baseContextDigest: r.baseContextDigest,
      packet: r.packet,
      ...(r.environmentalReports ? { environmentalReports: r.environmentalReports } : {}),
      ...(r.farPdfArchive ? { farPdfArchive: r.farPdfArchive } : {}),
      ...(r.pumpReview ? { pumpReview: r.pumpReview } : {}),
      ...(r.sectionPolicies ? { sectionPolicies: r.sectionPolicies } : {}),
      ...(r.sourceHeads ? { sourceHeads: r.sourceHeads } : {}),
    }) !== r.digest
  )
    throw surferFailure('Ask memory context digest changed.');
  return structuredClone(r);
}

/** Extract the sole public clause from an already decoded, server-owned memory pin. */
export function readSurferAttachedPolicyEvidence(context: SurferAskMemoryContext) {
  if (context.farPdfArchive) {
    const { evidenceId, exactQuote } = context.farPdfArchive;
    const { sourceId, sourceVersionId } = context.sectionPolicies!.find((p) => p.evidenceId === evidenceId)!.source;
    return { evidenceId, sourceId, sourceVersionId, exactQuote, sensitivity: 'public' as const, pageNumbers: [16] };
  }
  const rule = context.packet?.rules?.find((r) => readSurferDatedPolicy(r.grounding)?.archive?.attachment);
  if (!rule) return null;
  const citation = rule.citations[readSurferDatedPolicy(rule.grounding)!.policyCitationIndexes[0]!]!;
  return {
    evidenceId: citation.evidenceId,
    sourceId: citation.sourceId,
    sourceVersionId: citation.sourceVersionId,
    exactQuote: citation.quote,
    sensitivity: 'public' as const,
  };
}
export function pinSurferAskMemory(
  baseContextDigest: string,
  packet: SurferAskMemoryPacket | null,
  environmentalReports?: SurferAskEnvironmentalReport[],
  sourceHeads?: SurferAskSourceHead[],
  pumpReview?: SurferAskPumpReview,
  sectionPolicies?: SurferAskSectionPolicy[],
  farPdfArchive?: SurferAskMemoryContext['farPdfArchive'],
): SurferAskMemoryContext {
  const body = {
    revision: packet?.rules?.some((r) =>
      r.grounding?.reviews?.some((v) => v.revision === 'surfer.ask-meaning-review.v3'),
    )
      ? ('surfer.ask-memory.v9' as const)
      : packet?.rules?.some((r) =>
            r.grounding?.reviews?.some((v) => v.revision === 'surfer.ask-meaning-review.v2'),
          )
        ? ('surfer.ask-memory.v8' as const)
        : packet?.discovery?.revision === 'surfer.ask-meaning-discovery.v2'
          ? ('surfer.ask-memory.v7' as const)
          : packet?.rules?.some((r) => r.grounding?.reviews?.length)
            ? ('surfer.ask-memory.v6' as const)
            : packet?.discovery
              ? ('surfer.ask-memory.v5' as const)
              : packet?.rules?.some(
                    (r) => r.grounding?.revision === 'surfer.ask-source-field-meanings.v1' || !!readSurferDatedPolicy(r.grounding),
                  )
                ? ('surfer.ask-memory.v4' as const)
                : packet?.rules?.some((r) => r.grounding)
                  ? ('surfer.ask-memory.v3' as const)
                  : packet?.rules
                    ? ('surfer.ask-memory.v2' as const)
                    : ('surfer.ask-memory.v1' as const),
    baseContextDigest,
    packet,
    ...(environmentalReports ? { environmentalReports } : {}),
    ...(farPdfArchive ? { farPdfArchive } : {}),
    ...(pumpReview ? { pumpReview } : {}),
    ...(sectionPolicies ? { sectionPolicies } : {}),
    ...(sourceHeads ? { sourceHeads } : {}),
  };
  return decodeSurferAskMemoryContext({ ...body, digest: surferDigest(body) });
}
