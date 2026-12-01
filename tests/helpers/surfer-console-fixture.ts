import type { SurferConsoleReview } from '../../scripts/surfer-account-console.js';
export const consoleReviewFixture = (): SurferConsoleReview => ({
  requestDigest: 'sha256:' + 'a'.repeat(64),
  kind: 'BOOTSTRAP',
  action: 'INITIALIZE',
  commandId: '11111111-1111-4111-8111-111111111111',
  rootId: '22222222-2222-4222-8222-222222222222',
  rootExpiresAtMs: Date.now() + 60000,
  dailyCallLimit: null,
  proposal: {
    storeId: '33333333-3333-4333-8333-333333333333',
    registrationId: '44444444-4444-4444-8444-444444444444',
    profileDigest: 'sha256:' + 'b'.repeat(64),
    expected: 'ABSENT',
    createStore: true,
    legacyAuthorityIds: [],
  },
  currentState: { state: 'ABSENT', store: 'ABSENT', pin: null, legacyAuthorityIds: [] },
});
