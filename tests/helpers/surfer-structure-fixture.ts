import { readFileSync } from 'node:fs';
import { cognitiveFixture } from './surfer-cognitive-fixture.js';
import { parseSurferLiteral } from '../../modules/surfer-core/src/cognition.js';
import {
  SURFER_SEMANTIC_FIELDS,
  type SurferSemanticFrameProposal,
  type SurferCognitiveSourcePort,
} from '../../packages/contracts/src/surfer-cognition.js';
import type {
  SurferStructureProposal,
  SurferDeclaredStructure,
  SurferStructureExpression,
  SurferStructureMention,
  SurferStructureReferencePort,
} from '../../packages/contracts/src/surfer-structure.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
export type StructureCase = {
  id: string;
  kind: string;
  text: string;
  entity: string;
  otherEntity?: string;
  number?: string;
  equivalentNumber?: string;
  mutation: string;
  expected: string;
};
export const structureCases = (
  JSON.parse(
    readFileSync(
      new URL('../fixtures/surfer-structure-independent-v1.json', import.meta.url),
      'utf8',
    ),
  ) as { cases: StructureCase[] }
).cases;
export function structureFixture(item: StructureCase = structureCases[0]!) {
  const f = cognitiveFixture(item.text, item.text, null),
    ref = { anchorId: f.anchor.anchorId, revision: 1 as const, digest: f.anchor.digest };
  const mention = (text: string): SurferStructureMention => {
    const start = item.text.indexOf(text);
    if (start < 0) throw new Error('Authored literal missing');
    const offset = Array.from(item.text.slice(0, start)).length;
    return { anchorRef: ref, start: offset, end: offset + Array.from(text).length };
  };
  const frame: SurferSemanticFrameProposal = {
    schemaVersion: '1.0.0',
    frameId: 'authored-' + item.id,
    viewDigest: f.view.viewDigest,
    anchorRefs: [ref],
    fields: SURFER_SEMANTIC_FIELDS.map((name) => ({
      name,
      state: 'MISSING',
      reason: 'AUTHORED_CONTRACT_NOT_MODEL_EXTRACTION',
      anchorRefs: [ref],
    })),
    producer: {
      modelRevision: 'AUTHORED_NOT_MODEL',
      promptRevision: 'NO_PROMPT_EXECUTED',
      executionRef: 'fixture-' + item.id,
    },
  };
  const p = (id: string): SurferStructureExpression => ({ op: 'predicate', id });
  const s: SurferDeclaredStructure = {
    entities: [
      { id: 'subject', mention: mention(item.entity) },
      ...(item.otherEntity ? [{ id: 'object', mention: mention(item.otherEntity) }] : []),
    ],
    predicates: [
      {
        id: 'action',
        subject: 'subject',
        attribute: 'action',
        comparison: 'eq',
        operand: { type: 'BOOLEAN', value: item.kind !== 'polarity' },
        anchorRefs: [ref],
      },
    ],
    assertion: {
      target: 'action',
      condition: null,
      direction: 'UNCONDITIONAL',
      quantifier: null,
      exceptions: [],
      scope: { entities: ['subject'], condition: null, time: null },
      documentRole: 'NORMATIVE',
    },
  };
  const addBoolean = (id: string) =>
    s.predicates.push({
      id,
      subject: 'subject',
      attribute: id,
      comparison: 'eq',
      operand: { type: 'BOOLEAN', value: true },
      anchorRefs: [ref],
    });
  if (['direction', 'conjunction', 'renaming', 'exception', 'form'].includes(item.kind)) {
    addBoolean('check');
    s.assertion.condition = p('check');
    s.assertion.direction = item.kind === 'direction' ? 'ONLY_IF' : 'IF';
  }
  if (['conjunction', 'renaming'].includes(item.kind)) {
    addBoolean('permit');
    s.assertion.condition = { op: 'all', args: [p('check'), p('permit')] };
  }
  if (item.number) {
    const n = parseSurferLiteral(item.number);
    if (n.kind !== 'NUMBER') throw new Error('Authored number unsupported');
    s.predicates.push({
      id: 'amount',
      subject: 'subject',
      attribute: 'amount',
      comparison: 'gte',
      operand: { type: 'NUMBER', decimal: n.decimal, unit: n.unit, mention: mention(item.number) },
      anchorRefs: [ref],
    });
    s.assertion.condition = p('amount');
    s.assertion.direction = 'IF';
  }
  if (item.kind === 'quantifier' || item.kind === 'quantifier-domain')
    s.assertion.quantifier = {
      kind: 'ALL',
      domain: item.otherEntity ? 'object' : 'subject',
      predicate: 'action',
    };
  if (item.kind === 'exception') {
    addBoolean('maintenance');
    s.assertion.exceptions = [{ appliesTo: 'action', when: p('maintenance') }];
  }
  if (item.kind === 'time')
    s.assertion.scope.time = {
      from: '2029-04-12',
      to: '2029-04-15',
      fromInclusive: true,
      toInclusive: true,
      anchorRefs: [ref],
    };
  const proposal: SurferStructureProposal = {
    schemaVersion: '1.0.0',
    contract: 'surfer.semantic-structure.v1',
    proposalId: 'authored-' + item.id,
    parentFrame: { frameId: frame.frameId, digest: surferDigest(frame) },
    viewDigest: f.view.viewDigest,
    anchorRefs: [ref],
    rendering: item.text,
    interpretation: { state: 'RESOLVED', structure: s },
  };
  const changed = structuredClone(proposal);
  const c = changed.interpretation;
  if (c.state !== 'RESOLVED') throw new Error('Fixture state');
  const a = c.structure.assertion;
  switch (item.mutation) {
    case 'STRICT_BOUNDARY':
      c.structure.predicates.find((x) => x.id === 'amount')!.comparison = 'gt';
      break;
    case 'ONLY_IF_TO_IF':
      a.direction = 'IF';
      break;
    case 'AND_TO_OR':
      if (a.condition?.op === 'all') a.condition.op = 'any';
      break;
    case 'FALSE_TO_TRUE':
      c.structure.predicates[0]!.operand = { type: 'BOOLEAN', value: true };
      break;
    case 'ALL_TO_SOME':
      a.quantifier!.kind = 'SOME';
      break;
    case 'QUANTIFIER_TARGET':
      a.quantifier!.domain = 'subject';
      break;
    case 'EXCEPTION_TARGET':
      a.exceptions[0]!.appliesTo = 'check';
      break;
    case 'SCOPE_EXPANSION':
      a.scope.entities.push('object');
      break;
    case 'TIME_BOUNDARY':
      a.scope.time!.fromInclusive = false;
      break;
    case 'EXACT_UNIT_CONVERSION': {
      const n = parseSurferLiteral(item.equivalentNumber!);
      if (n.kind !== 'NUMBER') throw new Error('Fixture conversion');
      c.structure.predicates.find((p) => p.id === 'amount')!.operand = {
        type: 'NUMBER',
        decimal: n.decimal,
        unit: n.unit,
        mention: mention(item.equivalentNumber!),
      };
      break;
    }
    case 'DISPLAY_WHITESPACE_ONLY':
      changed.rendering = '  ' + item.text.replaceAll(' ', '  ') + '  ';
      break;
    case 'RENAME_AND_REORDER': {
      const entities = new Map(c.structure.entities.map((e, i) => [e.id, 'E' + i])),
        predicates = new Map(c.structure.predicates.map((p, i) => [p.id, 'P' + i]));
      const e = (id: string) => entities.get(id)!,
        p = (id: string) => predicates.get(id)!;
      const visit = (x: SurferStructureExpression): SurferStructureExpression =>
        x.op === 'predicate'
          ? { op: 'predicate', id: p(x.id) }
          : x.op === 'not'
            ? { op: 'not', arg: visit(x.arg) }
            : { op: x.op, args: x.args.map(visit).reverse() };
      c.structure.entities = c.structure.entities.map((x) => ({ ...x, id: e(x.id) })).reverse();
      c.structure.predicates = c.structure.predicates
        .map((x) => ({ ...x, id: p(x.id), subject: e(x.subject) }))
        .reverse();
      a.target = p(a.target);
      a.condition = a.condition ? visit(a.condition) : null;
      a.scope.entities = a.scope.entities.map(e);
      break;
    }
  }
  const control = { valid: true, referenceReads: 0, portCalls: 0 };
  const source: SurferCognitiveSourcePort = {
    observe: async () => structuredClone(f.view),
    withCurrent: async (actor, basis, selections, apply) => {
      if (
        actor === 'deny' ||
        !control.valid ||
        basis.contentDigest !== f.basis.contentDigest ||
        surferDigest(selections) !== surferDigest([f.selection])
      )
        throw new Error('fixture Source unavailable');
      return apply(structuredClone(f.view));
    },
  };
  const references: SurferStructureReferencePort = {
    resolve: async () => {
      control.referenceReads++;
      return {
        frame: structuredClone(frame),
        proposal: structuredClone(proposal),
        referenceDigest: surferDigest({ frame, proposal }),
        comparatorRevision: 'surfer.declared-structure-comparison.v1',
      };
    },
  };
  return {
    ...f,
    item,
    ref,
    mention,
    frame,
    proposal,
    changed,
    control,
    source,
    references,
    request: {
      schemaVersion: '1.0.0' as const,
      basis: f.basis,
      selections: [f.selection],
      frame,
      proposal: changed,
      referenceId: item.id,
    },
  };
}
