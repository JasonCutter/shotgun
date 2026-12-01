import { randomUUID } from 'node:crypto';
import { describe, it, expect } from 'vitest';
import type {
  SurferAccountCloseoutRequest,
  SurferAccountCloseoutPort,
} from '../../packages/contracts/src/surfer-runtime-controls.js';
/** Reusable fixture contract for an alternative administrative adapter. No runtime privileges implied. */
export function surferCloseoutContracts(
  label: string,
  make: () => Promise<{
    request: SurferAccountCloseoutRequest;
    port: SurferAccountCloseoutPort;
    isRootEnabled: () => Promise<boolean>;
  }>,
) {
  describe(label, () => {
    it('preserves settled/unknown grants and repeats exact closeout idempotently', async () => {
      const f = await make(),
        a = await f.port.close(f.request),
        b = await f.port.close(f.request);
      expect(a.grantsPreserved).toBe(2);
      expect(a.unsettledGrantsPreserved).toBe(1);
      expect(a.rootDisabled && a.registrationDisabled && a.legacyLinkAbsent).toBe(true);
      expect(a.alreadyClosed).toBe(false);
      expect(b.alreadyClosed).toBe(true);
      for (const k of ['counterDigest', 'grantDigest', 'legacyDigest'] as const)
        expect(b[k]).toBe(a[k]);
      expect(await f.isRootEnabled()).toBe(false);
    });
    it('rejects another stopped-run namespace without changing the root', async () => {
      const f = await make();
      await expect(f.port.close({ ...f.request, stoppedRunId: randomUUID() })).rejects.toThrow();
      expect(await f.isRootEnabled()).toBe(true);
    });
  });
}
