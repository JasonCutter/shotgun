import { describe, it, expect } from 'vitest';
import { structureCases, structureFixture } from './surfer-structure-fixture.js';
import type { SurferStructureComparisonPort } from '../../packages/contracts/src/surfer-structure.js';
import { groundSurferStructure } from '../../modules/surfer-core/src/structure.js';
/** Hand-authored cases sealed before implementation. Reusable comparator Port contract. */
export function surferStructureContracts(label: string, make: () => SurferStructureComparisonPort) {
  describe(label, () => {
    it.each(structureCases)('$id preserves its same declaration', (item) => {
      const f = structureFixture(item),
        p = groundSurferStructure(f.proposal, f.frame, f.view),
        r = make().compare(p, p);
      expect(r.status).toBe('EXACT');
      expect(r.witness).toBeNull();
    });
    it.each(structureCases)('$id detects $mutation as $expected', (item) => {
      const f = structureFixture(item),
        l = groundSurferStructure(f.changed, f.frame, f.view),
        r = groundSurferStructure(f.proposal, f.frame, f.view),
        result = make().compare(l, r);
      expect(result.status).toBe(item.expected);
      if (result.status === 'CONTRADICTED') {
        expect(result.witness).not.toBeNull();
        expect(result.witness!.left).not.toBe(result.witness!.right);
      } else expect(result.witness).toBeNull();
    });
  });
}
