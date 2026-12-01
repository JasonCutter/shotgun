import {
  decodeSurferObservationSelections,
  type SurferCognitiveSourcePort,
  type SurferCognitiveView,
} from '../../../packages/contracts/src/surfer-cognition.js';
import { assertSurferSourceBasisV2 } from '../../../packages/contracts/src/surfer-source-binding-v2.js';
import type {
  SurferRulePolicySource,
  SurferScopedRuleProof,
} from '../../../packages/contracts/src/surfer-rule-memory.js';
import { surferDigest, surferFailure } from '../../../packages/contracts/src/surfer-learning.js';

export function assertSurferRulePolicySource(policy: SurferRulePolicySource) {
  if (
    !policy ||
    Object.keys(policy).sort().join(',') !== 'basis,selections,viewDigest' ||
    typeof policy.viewDigest !== 'string' ||
    !/^sha256:[a-f0-9]{64}$/u.test(policy.viewDigest)
  )
    throw surferFailure('Invalid rule policy Source pin.');
  assertSurferSourceBasisV2(policy.basis);
  const { selections } = decodeSurferObservationSelections({
    schemaVersion: '1.0.0',
    selections: policy.selections,
  });
  const sourceIds = [...new Set(selections.map(({ sourceId }) => sourceId))].sort();
  if (
    selections.length < 1 ||
    selections.length > 8 ||
    selections.some(({ targetUnit }) => targetUnit !== null) ||
    policy.basis.queries.length ||
    policy.basis.dependencies.length ||
    surferDigest(sourceIds) !==
      surferDigest(policy.basis.sources.map(({ sourceId }) => sourceId).sort())
  )
    throw surferFailure('Policy Source selections do not match their bound Source set.');
}

export async function readSurferRulePolicyView(
  source: SurferCognitiveSourcePort,
  actor: unknown,
  proof: SurferScopedRuleProof,
): Promise<SurferCognitiveView | null> {
  const pin = proof.policySource;
  if (!pin) return null;
  assertSurferRulePolicySource(pin);
  return source.withCurrent(actor, pin.basis, pin.selections, (view) => {
    if (
      view.viewDigest !== pin.viewDigest ||
      view.anchors.length !== pin.selections.length ||
      view.anchors.some(
        ({ source: a }) =>
          !proof.development.cases.every(({ witnesses }) =>
            witnesses.some(
              (w) =>
                w.sourceId === a.sourceId &&
                w.sourceVersionId === a.sourceVersionId &&
                w.evidenceId === a.evidenceId &&
                w.materialDigest === a.sourceContentHash,
            ),
          ),
      )
    )
      throw surferFailure(
        'Current policy passages differ from the qualified development witnesses.',
      );
    return view;
  });
}
