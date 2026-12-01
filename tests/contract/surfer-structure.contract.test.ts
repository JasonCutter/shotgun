import { describe, it, expect } from 'vitest';
import { surferStructureContracts } from '../helpers/surfer-structure-contracts.js';
import { structureFixture, structureCases } from '../helpers/surfer-structure-fixture.js';
import { SurferDeclaredStructureComparator } from '../../adapters/surfer-structure-comparison/src/index.js';
import {
  SurferSourceStructureComparator,
  groundSurferStructure,
} from '../../modules/surfer-core/src/structure.js';
import {
  decodeSurferStructureProposal,
  assertSurferStructureComparison,
} from '../../packages/contracts/src/surfer-structure.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
surferStructureContracts(
  'Declared structure comparison Port',
  () => new SurferDeclaredStructureComparator(),
);
describe('Source-bound additive structure codec', () => {
  it('does not declare equivalence after matching all finite probes for an extra declaration', () => {
    const f = structureFixture(),
      p = structuredClone(f.proposal);
    if (p.interpretation.state !== 'RESOLVED') throw new Error();
    p.interpretation.structure.predicates.push({
      id: 'extra',
      subject: 'subject',
      attribute: 'extra',
      comparison: 'eq',
      operand: { type: 'BOOLEAN', value: true },
      anchorRefs: [f.ref],
    });
    const r = new SurferDeclaredStructureComparator().compare(p, f.proposal);
    expect(r.status).toBe('NOT_COMPARABLE');
    expect(r.probes).toBeGreaterThan(0);
    expect(r.reasons).toContain('DIFFERENT_DECLARATIONS_WITHOUT_EQUIVALENCE_PROOF');
  });
  it('rejects fabricated witness fields, missing witness and incorrect probe accounting', () => {
    const f = structureFixture(),
      r = new SurferDeclaredStructureComparator().compare(f.changed, f.proposal);
    expect(() => assertSurferStructureComparison({ ...r, witness: null })).toThrow();
    expect(() => assertSurferStructureComparison({ ...r, kernelOperations: 0 })).toThrow();
    expect(() =>
      assertSurferStructureComparison({ ...r, witness: { ...r.witness, approved: true } }),
    ).toThrow();
    expect(() =>
      assertSurferStructureComparison({
        ...r,
        witness: { ...r.witness, features: { safe: { value: true, approved: true } } },
      }),
    ).toThrow();
  });
  it('rejects calendar boundaries that are not explicitly present in the Source', () => {
    const f = structureFixture(structureCases[8]),
      p = structuredClone(f.proposal);
    if (p.interpretation.state !== 'RESOLVED') throw new Error();
    p.interpretation.structure.assertion.scope.time!.to = '2029-04-16';
    expect(() => groundSurferStructure(p, f.frame, f.view)).toThrow('not explicitly stated');
  });
  it('does not treat different document roles as the same typed assertion', () => {
    const f = structureFixture(),
      p = structuredClone(f.proposal);
    if (p.interpretation.state !== 'RESOLVED') throw new Error();
    p.interpretation.structure.assertion.documentRole = 'OBSERVATION';
    const r = new SurferDeclaredStructureComparator().compare(p, f.proposal);
    expect(r.status).toBe('NOT_COMPARABLE');
    expect(r.reasons).toContain('DOCUMENT_ROLE_CHANGED');
  });
  it.each(['MISSING', 'UNMODELED', 'AMBIGUOUS'] as const)(
    'never promotes %s, even against itself',
    (state) => {
      const f = structureFixture(),
        p = structuredClone(f.proposal);
      if (
        f.proposal.interpretation.state !== 'RESOLVED' ||
        f.changed.interpretation.state !== 'RESOLVED'
      )
        throw new Error('Fixture interpretation');
      p.interpretation =
        state === 'AMBIGUOUS'
          ? {
              state,
              reason: 'fixture unresolved',
              candidates: [f.proposal.interpretation.structure, f.changed.interpretation.structure],
            }
          : { state, reason: 'fixture unresolved' };
      expect(new SurferDeclaredStructureComparator().compare(p, p).status).toBe('NOT_COMPARABLE');
    },
  );
  it('rejects unknown authority fields, duplicate IDs and dangling predicate references', () => {
    const f = structureFixture();
    expect(() => decodeSurferStructureProposal({ ...f.proposal, approved: true })).toThrow();
    for (const what of ['duplicate', 'reference']) {
      const p = structuredClone(f.proposal);
      if (p.interpretation.state !== 'RESOLVED') throw new Error();
      if (what === 'duplicate')
        p.interpretation.structure.entities.push(p.interpretation.structure.entities[0]!);
      else p.interpretation.structure.assertion.target = 'unknown';
      expect(() => decodeSurferStructureProposal(p)).toThrow();
    }
  });
  it('checks parent frame digest, current view and exact anchor set', () => {
    const f = structureFixture();
    for (const patch of [
      { parentFrame: { ...f.proposal.parentFrame, digest: surferDigest('fake') } },
      { viewDigest: surferDigest('fake') },
      { anchorRefs: [f.ref, f.ref] },
    ])
      expect(() => groundSurferStructure({ ...f.proposal, ...patch }, f.frame, f.view)).toThrow();
  });
  it('rejects fabricated stated numeric values/units and Unicode intervals', () => {
    const f = structureFixture();
    for (const kind of ['number', 'unit', 'span', 'partialNumber', 'droppedUnit', 'partialUnit']) {
      const p = structuredClone(f.proposal);
      if (p.interpretation.state !== 'RESOLVED') throw new Error();
      const n = p.interpretation.structure.predicates.find((p) => p.id === 'amount')!.operand;
      if (n.type !== 'NUMBER') throw new Error();
      if (kind === 'number') n.decimal = '999';
      if (kind === 'unit') n.unit = 'kg';
      if (kind === 'span') n.mention.end = 2048;
      if (kind === 'partialNumber') {
        n.decimal = '4';
        n.mention.start++;
      }
      if (kind === 'droppedUnit') {
        n.unit = null;
        n.mention.end = n.mention.start + 2;
      }
      if (kind === 'partialUnit') {
        n.unit = 'm';
        n.mention.end--;
      }
      expect(() => groundSurferStructure(p, f.frame, f.view)).toThrow();
    }
  });
  it('rejects deep/oversized AST, invalid dates, empty scopes and untyped operators', () => {
    for (const kind of ['depth', 'date', 'scope', 'type']) {
      const f = structureFixture(structureCases[8]),
        p = structuredClone(f.proposal);
      if (p.interpretation.state !== 'RESOLVED') throw new Error();
      const s = p.interpretation.structure;
      if (kind === 'depth') {
        let e: unknown = { op: 'predicate', id: 'action' };
        for (let i = 0; i < 10; i++) e = { op: 'not', arg: e };
        s.assertion.scope.condition = e as never;
      }
      if (kind === 'date') s.assertion.scope.time!.from = '2029-02-30';
      if (kind === 'scope') s.assertion.scope.entities = [];
      if (kind === 'type') s.predicates[0]!.comparison = 'gt';
      expect(() => decodeSurferStructureProposal(p)).toThrow();
    }
  });
  it('uses current Source twice and does not publish a Fact', async () => {
    const f = structureFixture(),
      r = await new SurferSourceStructureComparator(
        f.source,
        f.references,
        new SurferDeclaredStructureComparator(),
      ).compare('allow', f.request);
    expect(r.comparison.status).toBe('CONTRADICTED');
    expect(r.authority).toBe('NO_FACT_OR_PUBLICATION_AUTHORITY');
    expect(f.control.referenceReads).toBe(1);
  });
  it('denies Source access before reference lookup', async () => {
    const f = structureFixture();
    await expect(
      new SurferSourceStructureComparator(
        f.source,
        f.references,
        new SurferDeclaredStructureComparator(),
      ).compare('deny', f.request),
    ).rejects.toThrow();
    expect(f.control.referenceReads).toBe(0);
  });
  it('blocks access revoked while resolving an independent reference', async () => {
    const f = structureFixture(),
      resolve = f.references.resolve;
    f.references.resolve = async (input) => {
      const r = await resolve(input);
      f.control.valid = false;
      return r;
    };
    await expect(
      new SurferSourceStructureComparator(
        f.source,
        f.references,
        new SurferDeclaredStructureComparator(),
      ).compare('allow', f.request),
    ).rejects.toThrow();
  });
  it('rejects changed reference/comparator generations and forged port authority', async () => {
    for (const kind of ['reference', 'revision', 'authority']) {
      const f = structureFixture(),
        resolve = f.references.resolve;
      f.references.resolve = async (input) => {
        const r = await resolve(input);
        if (kind === 'reference') r.referenceDigest = surferDigest('fake');
        if (kind === 'revision') r.comparatorRevision = 'other';
        return r;
      };
      const base = new SurferDeclaredStructureComparator(),
        port =
          kind === 'authority'
            ? {
                revision: base.revision,
                compare: () => ({ ...base.compare(f.changed, f.proposal), approved: true }),
              }
            : base;
      await expect(
        new SurferSourceStructureComparator(f.source, f.references, port).compare(
          'allow',
          f.request,
        ),
      ).rejects.toThrow();
    }
  });
  it('does not infer equivalence from exhausted probes or a finite set of matching points', () => {
    const f = structureFixture();
    const r = new SurferDeclaredStructureComparator({
      maxProbes: 1,
      maxKernelOperations: 32,
    }).compare(f.changed, f.proposal);
    expect(r.status).toBe('NOT_COMPARABLE');
    expect(r.witness).toBeNull();
  });
  it('keeps unsupported precision and incompatible units NOT_COMPARABLE', () => {
    for (const kind of ['precision', 'unit']) {
      const f = structureFixture(),
        p = structuredClone(f.changed);
      if (p.interpretation.state !== 'RESOLVED') throw new Error();
      const n = p.interpretation.structure.predicates.find((p) => p.id === 'amount')!.operand;
      if (n.type !== 'NUMBER') throw new Error();
      if (kind === 'precision') n.decimal = '0.000000001';
      else n.unit = 'unknown-unit';
      expect(new SurferDeclaredStructureComparator().compare(p, f.proposal).status).toBe(
        'NOT_COMPARABLE',
      );
    }
  });
});
