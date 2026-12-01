import { describe, expect, it } from 'vitest';
import { cognitiveFixture } from '../helpers/surfer-cognitive-fixture.js';
import {
  sourceBindingValidator,
  sourceInputContent,
  sourceInputChanged,
  inputId,
  queryDigest,
  owner,
  type SurferSourceValidationSession,
  type SurferSourceValidationBackend,
} from '../../adapters/surfer-shotgun-bridge/src/source-validation.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import { sourceBindingContentDigestV2 } from '../../packages/contracts/src/surfer-source-binding-v2.js';

function fixture() {
  const f = cognitiveFixture(),
    m = f.material,
    b = f.basis;
  const s: SurferSourceValidationSession = {
    snapshot: {
      schemaVersion: '1.0.0',
      ...b.authority,
      context: { spaceId: m.scope.spaceId, accessScope: ['owner'], clearance: 'private' },
      canSynchronize: true,
      digest: b.readWatermark.sourceSnapshotDigest,
      observedAt: b.readWatermark.observedAt,
      heads: [
        {
          sourceId: m.sourceId,
          originalAssetId: m.originalAssetId,
          sourceVersionId: m.sourceVersionId,
          versionNumber: 1,
          sourceContentHash: m.sourceContentHash,
          scope: m.scope,
          observedAt: b.readWatermark.observedAt,
          readiness: 'INDEXED',
          revisionId: m.revisionId,
          indexingResultId: m.indexingResultId,
          fingerprint: b.sources[0]!.fingerprint,
        },
      ],
      coverage: {
        accessibleSources: 1,
        indexedSources: 1,
        unavailableSources: 0,
        closedWorld: false,
      },
      consistency: 'SOURCE_KNOWLEDGE_AS_OF_SNAPSHOT',
    },
    readMaterialV2: async () => ({ material: m, proof: b.sources[0]!.materialProof }),
    readContentProofV2: async () => b.sources[0]!.materialProof,
    metrics: { metadataHeads: 0, materialLoads: 0, proofReads: 0, cacheHits: 0, materialBytes: 0 },
  };
  const input = { ...sourceInputContent(s, m), revision: 1 };
  const backend: SurferSourceValidationBackend = {
    captureIssued: async () => true,
    inputs: async () => [input],
    binding: async () => undefined,
    captureBasis: async () => b.coreBasis,
    readCurrentArtifact: async () => undefined,
  };
  return { ...f, s, input, backend };
}
describe('Shared Source validator adapter contract', () => {
  it('preserves Source input identity/witness semantics while ignoring observation time alone', () => {
    const f = fixture(),
      content = sourceInputContent(f.s, f.material);
    expect(content.inputId).toBe(inputId(f.s, f.material.sourceId));
    expect(content.witnesses[0]!.evidenceId).toBe(f.material.rootEvidenceId);
    expect(
      sourceInputChanged(f.input, { ...content, observedAt: '2026-01-01T00:00:00.000Z' }),
    ).toBe(false);
    expect(
      sourceInputChanged(f.input, { ...content, contentDigest: surferDigest('changed') }),
    ).toBe(true);
    expect(sourceInputChanged(undefined, content)).toBe(true);
  });
  it('requires issued capture and exact current authority for both storage backends', async () => {
    const f = fixture();
    await expect(
      sourceBindingValidator(f.s, { ...f.backend, captureIssued: async () => false }).checkBasis(
        f.basis,
      ),
    ).rejects.toThrow(/not issued/);
    const changed = { ...f.basis, authority: { ...f.basis.authority, policyRevision: 'changed' } };
    changed.contentDigest = sourceBindingContentDigestV2(changed);
    await expect(sourceBindingValidator(f.s, f.backend).checkBasis(changed)).rejects.toMatchObject({
      code: 'STALE_VERSION',
    });
    expect(() => owner({ ...f.s, snapshot: { ...f.s.snapshot, canSynchronize: false } })).toThrow(
      /owner/,
    );
  });
  it('checks current material proof and every Source witness field', async () => {
    const f = fixture();
    await sourceBindingValidator(f.s, f.backend).checkBasis(f.basis);
    await expect(
      sourceBindingValidator(
        {
          ...f.s,
          readMaterialV2: async () => ({ material: f.material, proof: surferDigest('other') }),
        },
        f.backend,
      ).checkBasis(f.basis),
    ).rejects.toMatchObject({ code: 'STALE_VERSION' });
    await expect(
      sourceBindingValidator(f.s, {
        ...f.backend,
        inputs: async () => [
          { ...f.input, witnesses: [{ ...f.input.witnesses[0]!, evidenceId: 'forged' }] },
        ],
      }).checkBasis(f.basis),
    ).rejects.toMatchObject({ code: 'STALE_VERSION' });
  });
  it('rejects missing explicit Source membership and includes proof changes in query identity', async () => {
    const f = fixture(),
      q = { kind: 'EXPLICIT_SOURCE_SET' as const, sourceIds: [f.material.sourceId] },
      a = await queryDigest(f.s, q),
      b = await queryDigest({ ...f.s, readContentProofV2: async () => surferDigest('changed') }, q);
    expect(a).not.toBe(b);
    await expect(
      queryDigest(f.s, { kind: 'EXPLICIT_SOURCE_SET', sourceIds: ['missing'] }),
    ).rejects.toMatchObject({ code: 'STALE_VERSION' });
  });
  it('checks immutable binding digests and revalidates each transitive record only once per view', async () => {
    const f = fixture(),
      artifact = { artifactId: 'a', revision: 1, digest: surferDigest('a') },
      record = {
        artifact,
        basis: f.basis,
        digest: surferDigest({ artifact, contentDigest: f.basis.contentDigest }),
      };
    let reads = 0;
    const v = sourceBindingValidator(f.s, {
      ...f.backend,
      readCurrentArtifact: async () => {
        reads++;
      },
    });
    await v.checkRecord(record);
    await v.checkRecord(record);
    expect(reads).toBe(1);
    await expect(v.checkRecord({ ...record, digest: surferDigest('bad') })).rejects.toThrow(
      /digest/,
    );
  });
});
