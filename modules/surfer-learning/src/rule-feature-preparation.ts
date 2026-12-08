import { ShotgunError } from '../../../packages/contracts/src/errors.js';
import { readSurferRulePolicyView } from './rule-policy-source.js';
import {
  decodeSurferObservationSelections,
  type SurferObservationSelection,
} from '../../../packages/contracts/src/surfer-cognition.js';
import {
  assertSurferJson,
  surferDigest,
  surferFailure,
} from '../../../packages/contracts/src/surfer-learning.js';
import {
  readSurferRuleMemorySession,
  type SurferScopedRuleMemorySessionPort,
} from '../../../packages/contracts/src/surfer-rule-memory.js';
import {
  assertSurferSourceBasisV2,
  type SurferSourceBasisV2,
} from '../../../packages/contracts/src/surfer-source-binding-v2.js';
import { enrichSurferRuleDevelopment } from './rule-measurement-source.js';
import {
  buildSurferRepairDevelopment,
  decodeSurferReplacementCommand,
  sealSurferRuleFeaturePreparation,
  type SurferReplacementCommand,
} from './replacement-proof.js';
import {
  readSurferRuleReviewViews,
  SURFER_RULE_MEMORY_DOMAIN,
  validateSurferRuleMemoryBinding,
  type SurferReviewedRuleMemoryPayload,
} from './rule-memory-state.js';

type Request = {
  contract: 'surfer.rule-feature-preparation.v1';
  replacement: SurferReplacementCommand;
  datasetId: string;
  featureVersion: string;
  basis: SurferSourceBasisV2;
  selections: SurferObservationSelection[];
};
const hasKeys = (value: unknown, keys: string): boolean =>
  !!value &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  Object.keys(value).sort().join(',') === keys;

/** Pins additional measured premises for a quarantined rule without changing its knowledge state. */
export async function prepareSurferRuleFeatures(
  sessions: SurferScopedRuleMemorySessionPort,
  actor: unknown,
  input: unknown,
) {
  assertSurferJson(input);
  const request = structuredClone(input) as Request;
  if (
    !hasKeys(request, 'basis,contract,datasetId,featureVersion,replacement,selections') ||
    request.contract !== 'surfer.rule-feature-preparation.v1' ||
    typeof request.datasetId !== 'string' ||
    typeof request.featureVersion !== 'string' ||
    !/^[A-Za-z0-9][A-Za-z0-9.:_-]{0,127}$/.test(request.featureVersion)
  )
    throw surferFailure('Invalid rule feature preparation.');
  const replacement = decodeSurferReplacementCommand(request.replacement);
  if (replacement.featureSource)
    throw surferFailure('Feature preparation requires an unprepared replacement command.');
  assertSurferSourceBasisV2(request.basis);
  const { selections } = decodeSurferObservationSelections({
    schemaVersion: '1.0.0',
    selections: request.selections,
  });
  return readSurferRuleMemorySession(sessions, actor, async (session) => {
    const current = await session.read(replacement.expectedActiveSnapshotId);
    const stored =
      current.status === 'CURRENT' && current.result.isActive
        ? current.result.artifacts.find(
            (artifact) => artifact.artifactId === replacement.expectedArtifact.artifactId,
          )
        : undefined;
    const ref = replacement.expectedArtifact;
    if (!stored || stored.revision !== ref.revision || stored.digest !== ref.digest)
      throw new ShotgunError({
        code: 'STALE_VERSION',
        safeMessage: 'The parent rule or its active snapshot changed.',
        module: 'surfer.learning',
        operation: 'prepare-rule-features',
      });
    if (stored.kind !== 'RULE' || stored.domain !== SURFER_RULE_MEMORY_DOMAIN)
      throw surferFailure('Feature preparation needs a scoped rule parent.');
    const parent = validateSurferRuleMemoryBinding(
      stored.payload as unknown as SurferReviewedRuleMemoryPayload,
    );
    if (
      parent.contract !== 'surfer.scoped-rule-memory.v2' ||
      parent.state !== 'QUARANTINED' ||
      surferDigest(stored.basis) !== surferDigest(parent.knowledgeBasis.coreBasis) ||
      surferDigest(stored.scope) !== surferDigest(parent.proof.candidate.scope) ||
      request.datasetId === parent.proof.development.datasetId
    )
      throw surferFailure(
        'Feature preparation needs a quarantined parent and a new dataset identity.',
      );

    const reviews = await readSurferRuleReviewViews(session.source, actor, parent);
    await readSurferRulePolicyView(session.source, actor, parent.proof);
    const training = await session.source.withCurrent(
      actor,
      parent.proof.basis,
      parent.proof.selections,
      (view) => view,
    );
    const original = buildSurferRepairDevelopment(
      parent,
      training,
      reviews,
      request.datasetId,
      true,
    );
    const additional = await session.source.withCurrent(
      actor,
      request.basis,
      selections,
      (view) => view,
    );
    const development = enrichSurferRuleDevelopment(original, additional, {
      datasetId: parent.proof.development.datasetId,
      domain: parent.proof.candidate.domain,
      featureVersion: request.featureVersion,
      scope: stored.scope,
    }, { training, reviews });
    return sealSurferRuleFeaturePreparation(request, development, training, reviews, additional);
  });
}
