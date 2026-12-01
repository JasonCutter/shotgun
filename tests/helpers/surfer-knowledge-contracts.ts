import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { SurferKnowledgeService } from '../../modules/surfer-core/src/index.js';
import { sha256Text } from '../../packages/contracts/src/document-evidence.js';
import type {
  SurferArtifactDraft,
  SurferArtifactRef,
  SurferKnowledgeCommand,
  SurferKnowledgeInput,
  SurferKnowledgeStorePort,
} from '../../packages/contracts/src/surfer-knowledge.js';

const time = '2026-10-27T01:00:00.000Z';
const affected = [{ domain: 'quality', predicate: 'anomaly' }];

export function surferKnowledgeContracts(
  label: string,
  createStore: () => SurferKnowledgeStorePort,
): void {
  describe(label, () => {
    async function setup() {
      const store = createStore(),
        service = new SurferKnowledgeService(store);
      const spaceId = `surfer-contract-${randomUUID()}`;
      const scope = { spaceId, accessScope: ['team'], sensitivity: 'private' as const };
      const context = { spaceId, accessScope: ['team', 'admin'], clearance: 'restricted' as const };
      function input(inputId = 'source-one', revision = 1): SurferKnowledgeInput {
        const contentDigest = sha256Text(`${inputId}:${revision}:material`);
        return {
          inputId,
          revision,
          kind: 'SOURCE',
          scope,
          contentDigest,
          retired: false,
          observedAt: time,
          witnesses: [
            {
              sourceId: inputId,
              sourceVersionId: `${inputId}-v${revision}`,
              evidenceId: `${inputId}-e${revision}`,
              materialDigest: contentDigest,
            },
          ],
        };
      }
      function observe(
        value: SurferKnowledgeInput,
        operationId = `input-${value.inputId}-${value.revision}`,
      ): SurferKnowledgeCommand {
        return {
          action: 'OBSERVE_INPUT',
          operationId,
          expectedRevision: value.revision === 1 ? null : value.revision - 1,
          input: value,
          affectedFootprints: affected,
        };
      }
      await service.execute(observe(input()), context);
      async function draft(
        id = 'interpretation',
        artifacts: readonly SurferArtifactRef[] = [],
      ): Promise<SurferArtifactDraft> {
        return {
          schemaVersion: '1.0.0',
          artifactId: id,
          revision: 1,
          kind: 'INTERPRETATION',
          origin: 'INTERPRETATION',
          scope,
          domain: 'quality',
          createdAt: time,
          observedAt: time,
          producer: {
            engineRevision: 'engine-1',
            modelRevision: 'offline-test-double',
            policyRevision: 'policy-1',
            executionId: 'execution-1',
          },
          payloadSchema: 'surfer.opaque.v1',
          payload: { statement: 'An unverified document interpretation.' },
          basis: await service.captureBasis(
            { inputIds: ['source-one'], artifacts, footprints: affected },
            context,
          ),
        };
      }
      async function append(
        value: SurferArtifactDraft,
        operationId = `append-${value.artifactId}-${value.revision}`,
      ) {
        const command: SurferKnowledgeCommand = {
          action: 'APPEND_ARTIFACT',
          operationId,
          expectedRevision: value.revision === 1 ? null : value.revision - 1,
          draft: value,
        };
        const result = await service.execute(command, context);
        return {
          command,
          result,
          ref: {
            artifactId: result.commit.subjectId,
            revision: result.commit.revision,
            digest: result.commit.digest,
          },
        };
      }
      function publish(
        entries: readonly SurferArtifactRef[],
        snapshotId = 'snapshot-one',
        expectedActiveSnapshotId: string | null = null,
      ): SurferKnowledgeCommand {
        return {
          action: 'PUBLISH_SNAPSHOT',
          operationId: `publish-${snapshotId}`,
          snapshotId,
          expectedActiveSnapshotId,
          entries,
          engineRevision: 'engine-1',
          createdAt: time,
        };
      }
      return { store, service, scope, context, input, observe, draft, append, publish };
    }

    it('stores immutable envelopes and root witnesses without certifying opaque content', async () => {
      const { service, context, draft, append, publish } = await setup();
      const value = await draft();
      const { ref } = await append(value);
      const read = await service.readArtifact(ref, 'CURRENT', context);
      expect(read.isCurrent).toBe(true);
      expect(read.artifact.semanticAssessment).toBe('NOT_EVALUATED');
      expect(read.artifact.rootWitnesses).toHaveLength(1);
      expect(read.artifact.rootWitnesses[0]?.sourceVersionId).toBe('source-one-v1');
      (value.payload as Record<string, unknown>).statement = 'caller mutation';
      (read.artifact.payload as Record<string, unknown>).statement = 'reader mutation';
      expect((await service.readArtifact(ref, 'CURRENT', context)).artifact.payload.statement).toBe(
        'An unverified document interpretation.',
      );
      await service.execute(publish([ref]), context);
      const snapshot = await service.readSnapshot(null, 'CURRENT', context);
      expect(snapshot.snapshot.closure).toEqual([ref]);
      expect(snapshot.snapshot.semanticAssessment).toBe('NOT_EVALUATED');
      expect(snapshot.isActive).toBe(true);
    });

    it('rejects unsupported schemas, authority injection, source origin and forged source witnesses', async () => {
      const { service, context, input, observe, draft } = await setup();
      const command = {
        action: 'APPEND_ARTIFACT',
        operationId: 'invalid',
        expectedRevision: null,
        draft: await draft(),
      };
      for (const value of [
        { ...command, approved: true },
        { ...command, draft: { ...command.draft, digest: 'chosen' } },
        { ...command, draft: { ...command.draft, schemaVersion: '2.0.0' } },
        { ...command, draft: { ...command.draft, origin: 'SOURCE' } },
        { ...command, draft: { ...command.draft, kind: 'RULE' } },
      ])
        await expect(service.execute(value, context)).rejects.toThrow();
      await expect(
        service.execute(
          observe({
            ...input('bad'),
            witnesses: [{ ...input('bad').witnesses[0]!, materialDigest: sha256Text('forged') }],
          }),
          context,
        ),
      ).rejects.toThrow('witness');
      await expect(
        service.execute(
          { ...command, draft: { ...command.draft, createdAt: '2026-02-31T00:00:00.000Z' } },
          context,
        ),
      ).rejects.toThrow('timestamp');
      await expect(
        service.execute(
          {
            ...command,
            draft: { ...command.draft, validTime: { from: time, to: '2026-01-01T00:00:00.000Z' } },
          },
          context,
        ),
      ).rejects.toThrow('valid-time');
    });

    it('replays only identical operations and does not switch the active snapshot on replay', async () => {
      const { service, context, draft, append, publish, store } = await setup();
      const { ref, command, result } = await append(await draft());
      expect(await service.execute(command, context)).toEqual({
        commit: result.commit,
        replayed: true,
      });
      await expect(service.execute({ ...command, expectedRevision: 1 }, context)).rejects.toThrow(
        'different input',
      );
      const first = publish([ref]);
      const one = await service.execute(first, context);
      await service.execute(publish([ref], 'snapshot-two', 'snapshot-one'), context);
      expect(await service.execute(first, context)).toEqual({ commit: one.commit, replayed: true });
      expect((await service.readSnapshot(null, 'CURRENT', context)).snapshot.snapshotId).toBe(
        'snapshot-two',
      );
      expect(await store.transaction(context.spaceId, (s) => s.sequence)).toBe(4);
    });

    it('detects exact input changes and preserves the historical snapshot with a stale marker', async () => {
      const { service, context, draft, append, publish, observe, input } = await setup();
      const { ref } = await append(await draft());
      await service.execute(publish([ref]), context);
      await service.execute(observe(input('source-one', 2)), context);
      await expect(service.readArtifact(ref, 'CURRENT', context)).rejects.toThrow('INPUT_CHANGED');
      await expect(service.readSnapshot(null, 'CURRENT', context)).rejects.toThrow('INPUT_CHANGED');
      const historical = await service.readSnapshot('snapshot-one', 'HISTORICAL', context);
      expect(historical.isCurrent).toBe(false);
      expect(historical.artifacts[0]?.rootWitnesses[0]?.sourceVersionId).toBe('source-one-v1');
    });

    it('invalidates new matching evidence without invalidating on unrelated domains', async () => {
      const { service, context, draft, append, observe, input } = await setup();
      const { ref } = await append(await draft());
      await service.execute(
        {
          ...observe(input('unrelated')),
          affectedFootprints: [{ domain: 'other', predicate: 'anomaly' }],
        },
        context,
      );
      expect((await service.readArtifact(ref, 'CURRENT', context)).isCurrent).toBe(true);
      await service.execute(observe(input('new-counterexample')), context);
      await expect(service.readArtifact(ref, 'CURRENT', context)).rejects.toThrow(
        'QUERY_FOOTPRINT_CHANGED',
      );
    });

    it('invalidates domain and global wildcard footprints conservatively', async () => {
      for (const f of [
        { domain: 'quality', predicate: '*' },
        { domain: '*', predicate: '*' },
      ]) {
        const { service, context, draft, append, observe, input } = await setup();
        const { ref } = await append(await draft());
        await service.execute(
          { ...observe(input('uncertain-change')), affectedFootprints: [f] },
          context,
        );
        await expect(service.readArtifact(ref, 'CURRENT', context)).rejects.toThrow(
          'QUERY_FOOTPRINT_CHANGED',
        );
      }
    });

    it('requires learned-rule footprints and propagates source changes through the dependency DAG', async () => {
      const { service, context, draft, append, observe, input } = await setup();
      const ruleDraft = {
        ...(await draft('rule')),
        kind: 'RULE' as const,
        origin: 'INDUCTION' as const,
      };
      await expect(
        append({ ...ruleDraft, basis: { ...ruleDraft.basis, footprints: [] } }),
      ).rejects.toThrow('footprint');
      const { ref: rule } = await append(ruleDraft);
      const derivedDraft = await draft('derived', [rule]);
      const { ref: derived } = await append({
        ...derivedDraft,
        kind: 'DERIVATION',
        origin: 'DERIVATION',
        basis: { ...derivedDraft.basis, inputs: [], footprints: [] },
      });
      expect(
        (await service.readArtifact(derived, 'CURRENT', context)).artifact.rootWitnesses,
      ).toHaveLength(1);
      await service.execute(observe(input('new-case')), context);
      await expect(service.readArtifact(derived, 'CURRENT', context)).rejects.toThrow(
        'QUERY_FOOTPRINT_CHANGED',
      );
    });

    it('blocks stale publication and stale result writes after a captured basis changes', async () => {
      const { service, context, draft, append, publish, observe, input } = await setup();
      const value = await draft(),
        { ref } = await append(value);
      const pending = await draft('pending');
      await service.execute(observe(input('source-one', 2)), context);
      await expect(append(pending)).rejects.toThrow('INPUT_CHANGED');
      await expect(service.execute(publish([ref]), context)).rejects.toThrow('INPUT_CHANGED');
      await expect(service.readSnapshot(null, 'CURRENT', context)).rejects.toThrow('not available');
    });

    it('rejects revision cycles, duplicate logical dependencies and forged reference digests', async () => {
      const { service, context, draft, append } = await setup();
      const { ref: a } = await append(await draft('a'));
      const { ref: b } = await append(await draft('b', [a]));
      await expect(append({ ...(await draft('a', [b])), revision: 2 })).rejects.toThrow('cycle');
      const value = await draft('duplicates');
      await expect(
        append({
          ...value,
          basis: { ...value.basis, inputs: [...value.basis.inputs, ...value.basis.inputs] },
        }),
      ).rejects.toThrow();
      await expect(
        service.captureBasis(
          { inputIds: [], artifacts: [{ ...a, digest: sha256Text('forged') }], footprints: [] },
          context,
        ),
      ).rejects.toThrow('does not exist');
    });

    it('enforces input privacy inheritance and cross-space/read clearance boundaries', async () => {
      const { service, scope, context, draft, append } = await setup();
      const value = await draft();
      await expect(
        append({ ...value, scope: { ...scope, sensitivity: 'public' } }),
      ).rejects.toThrow('broaden');
      await expect(
        append({ ...value, scope: { ...scope, accessScope: ['admin'] } }),
      ).rejects.toThrow('broaden');
      await expect(append({ ...value, scope: { ...scope, spaceId: 'other' } })).rejects.toThrow(
        'authorized',
      );
      const { ref } = await append(value);
      await expect(
        service.readArtifact(ref, 'CURRENT', { ...context, accessScope: ['admin'] }),
      ).rejects.toThrow('authorized');
      await expect(
        service.readArtifact(ref, 'CURRENT', { ...context, clearance: 'public' }),
      ).rejects.toThrow('authorized');
      await expect(
        service.readArtifact(ref, 'CURRENT', { ...context, spaceId: 'other' }),
      ).rejects.toThrow();
    });

    it('rechecks current source ACL on historical reads, snapshots and idempotent replay', async () => {
      const { service, scope, context, draft, append, publish, observe, input } = await setup();
      const team = { ...context, accessScope: ['team'] };
      const { ref, command } = await append(await draft());
      const pub = publish([ref]);
      await service.execute(pub, context);
      const tightened = {
        ...input('source-one', 2),
        scope: { ...scope, accessScope: ['team', 'admin'], sensitivity: 'restricted' as const },
      };
      await service.execute(observe(tightened), context);
      await expect(service.readArtifact(ref, 'HISTORICAL', team)).rejects.toThrow('authorized');
      await expect(service.readSnapshot(null, 'HISTORICAL', team)).rejects.toThrow('authorized');
      await expect(service.execute(command, team)).rejects.toThrow('authorized');
      await expect(service.execute(pub, team)).rejects.toThrow('authorized');
      expect((await service.readArtifact(ref, 'HISTORICAL', context)).isCurrent).toBe(false);
    });

    it('withdraws retired-source derivatives even in history and prevents input resurrection', async () => {
      const { service, context, draft, append, publish, observe, input } = await setup();
      const { ref } = await append(await draft());
      await service.execute(publish([ref]), context);
      await service.execute(observe({ ...input('source-one', 2), retired: true }), context);
      for (const mode of ['CURRENT', 'HISTORICAL'] as const) {
        await expect(service.readArtifact(ref, mode, context)).rejects.toThrow('retired');
        await expect(service.readSnapshot(null, mode, context)).rejects.toThrow('retired');
      }
      await expect(service.execute(observe(input('source-one', 3)), context)).rejects.toThrow(
        'resurrected',
      );
    });

    it('allows correction to a new witness after source retirement while preserving old withdrawal', async () => {
      const { service, context, draft, append, observe, input } = await setup();
      const { ref } = await append(await draft());
      await service.execute(observe({ ...input('source-one', 2), retired: true }), context);
      await service.execute(observe(input('replacement')), context);
      const basis = await service.captureBasis(
        { inputIds: ['replacement'], artifacts: [], footprints: affected },
        context,
      );
      // Old payload is not read to build a correction; the new producer supplies its own content/basis.
      const nextDraft: SurferArtifactDraft = {
        schemaVersion: '1.0.0',
        artifactId: ref.artifactId,
        revision: 2,
        kind: 'INTERPRETATION',
        origin: 'INTERPRETATION',
        scope: input().scope,
        domain: 'quality',
        createdAt: time,
        observedAt: time,
        producer: {
          engineRevision: 'engine-1',
          modelRevision: 'test-double',
          policyRevision: 'policy-1',
          executionId: 'correction',
        },
        payloadSchema: 'surfer.opaque.v1',
        payload: { statement: 'Replacement interpretation' },
        basis,
      };
      const replacement = await append(nextDraft);
      expect(
        (await service.readArtifact(replacement.ref, 'CURRENT', context)).artifact.rootWitnesses[0]
          ?.sourceId,
      ).toBe('replacement');
      await expect(service.readArtifact(ref, 'HISTORICAL', context)).rejects.toThrow('retired');
    });

    it('serializes concurrent artifact and active-snapshot compare-and-swap', async () => {
      const { service, context, draft, append, publish } = await setup();
      const value = await draft();
      const attempts = await Promise.allSettled([
        append(value, 'writer-one'),
        append(value, 'writer-two'),
      ]);
      expect(attempts.filter((a) => a.status === 'fulfilled')).toHaveLength(1);
      const winner = attempts.find((a) => a.status === 'fulfilled');
      if (winner?.status !== 'fulfilled') throw new Error('missing winner');
      const publications = await Promise.allSettled([
        service.execute(publish([winner.value.ref], 'snapshot-one'), context),
        service.execute(publish([winner.value.ref], 'snapshot-two'), context),
      ]);
      expect(publications.filter((p) => p.status === 'fulfilled')).toHaveLength(1);
      expect(publications.filter((p) => p.status === 'rejected')).toHaveLength(1);
      expect((await service.readSnapshot(null, 'CURRENT', context)).artifacts).toHaveLength(1);
    });

    it('never serves a current snapshot after a simultaneous input-change/publication race', async () => {
      const { service, context, draft, append, publish, observe, input } = await setup();
      const { ref } = await append(await draft());
      await Promise.allSettled([
        service.execute(publish([ref]), context),
        service.execute(observe(input('source-one', 2)), context),
      ]);
      await expect(service.readSnapshot(null, 'CURRENT', context)).rejects.toThrow();
      await expect(service.readArtifact(ref, 'CURRENT', context)).rejects.toThrow('INPUT_CHANGED');
    });

    it('marks prior revisions and their dependents stale when the stable artifact advances', async () => {
      const { service, context, draft, append } = await setup();
      const { ref: first } = await append(await draft('a'));
      const { ref: dependent } = await append(await draft('dependent', [first]));
      const { ref: next } = await append({
        ...(await draft('a')),
        revision: 2,
        payload: { statement: 'revised' },
      });
      expect((await service.readArtifact(next, 'CURRENT', context)).isCurrent).toBe(true);
      expect((await service.readArtifact(first, 'HISTORICAL', context)).isCurrent).toBe(false);
      await expect(service.readArtifact(dependent, 'CURRENT', context)).rejects.toThrow(
        'ARTIFACT_HEAD_CHANGED',
      );
      await expect(append({ ...(await draft('a')), revision: 2 }, 'bad-cas')).rejects.toThrow(
        'head changed',
      );
    });

    it('invalidates on policy/access revision even when exact source IDs are unchanged', async () => {
      const { service, context, scope, draft, append, observe, input } = await setup();
      const { ref } = await append(await draft());
      const policy = { ...input('policy'), kind: 'POLICY' as const, scope, witnesses: [] };
      await service.execute(observe(policy), context);
      await expect(service.readArtifact(ref, 'CURRENT', context)).rejects.toThrow(
        'AUTHORITY_CHANGED',
      );
    });

    it('rolls back failed callbacks, rejects async mutation and isolates returned references', async () => {
      const { store, context } = await setup();
      const before = await store.transaction(context.spaceId, (s) => s.sequence);
      await expect(
        store.transaction(context.spaceId, (s) => {
          s.sequence++;
          s.activeSnapshotId = 'invalid';
          throw new Error('rollback-required');
        }),
      ).rejects.toThrow('rollback-required');
      await expect(
        store.transaction(context.spaceId, async (s) => {
          s.sequence++;
          return 'async-unsafe';
        }),
      ).rejects.toThrow();
      expect(
        await store.transaction(context.spaceId, (s) => ({
          sequence: s.sequence,
          active: s.activeSnapshotId,
        })),
      ).toEqual({ sequence: before, active: null });
    });
  });
}
