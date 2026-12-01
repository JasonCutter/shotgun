import { randomUUID, createHash } from 'node:crypto';
import type { SurferAccountCloseoutRequest } from '../../packages/contracts/src/surfer-runtime-controls.js';
import { providerFixture } from './surfer-provider-contracts.js';
import { InMemorySurferExecutionStore } from '../../adapters/surfer-execution-in-memory/src/index.js';
export function closeoutFixture(): SurferAccountCloseoutRequest {
  const f = providerFixture(new InMemorySurferExecutionStore()),
    rootId = randomUUID();
  f.profile.authorityRef = rootId;
  f.profile.accountFingerprint = createHash('sha256').update(rootId).digest('hex');
  return {
    schemaVersion: '1.0.0',
    config: {
      rootPolicy: {
        schemaVersion: '1.0.0',
        rootId,
        storeId: randomUUID(),
        provider: 'deepseek',
        accountScopeId: 'fixture-' + rootId,
        mode: 'ISOLATED_CONTRACT',
        currency: 'USD',
        revision: 'fixture-v1',
        expiresAtMs: Date.now() + 600000,
        dailyCallLimit: 4,
        surferDailyLimits: {
          calls: 4,
          inputTokens: 100000,
          outputTokens: 10000,
          moneyMicros: 100000,
          elapsedMs: 10000,
        },
      },
      registrationId: randomUUID(),
      profile: f.profile,
    },
    legacyAuthorityId: randomUUID(),
    stoppedRunId: randomUUID(),
    closureRef: 'fixture-close-' + rootId,
  };
}
