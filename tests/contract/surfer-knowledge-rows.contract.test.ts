import { describe, expect, it } from 'vitest';
import {
  knowledgeStateView,
  prepareKnowledgeTransition,
  applyKnowledgeTransition,
  captureKnowledgeView,
  inspectKnowledgeSnapshot,
} from '../../modules/surfer-core/src/index.js';
import {
  emptySurferKnowledgeState,
  type SurferKnowledgeCommand,
} from '../../packages/contracts/src/surfer-knowledge.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';

describe('Surfer explicit lookup/pure transition contract', () => {
  const context = {
    spaceId: 'lookup-contract',
    accessScope: ['team'],
    clearance: 'private' as const,
  };
  const command: SurferKnowledgeCommand = {
    action: 'OBSERVE_INPUT',
    operationId: 'source',
    expectedRevision: null,
    input: {
      inputId: 'source',
      revision: 1,
      kind: 'SOURCE',
      scope: { spaceId: context.spaceId, accessScope: ['team'], sensitivity: 'private' },
      contentDigest: surferDigest('source'),
      observedAt: '2026-11-02T00:00:00.000Z',
      retired: false,
      witnesses: [
        {
          sourceId: 'source',
          sourceVersionId: 'v1',
          evidenceId: 'e1',
          materialDigest: surferDigest('source'),
        },
      ],
    },
    affectedFootprints: [{ domain: 'd', predicate: 'p' }],
  };
  it('prepares an explicit delta without mutating the full aggregate or exposing State arrays', () => {
    const state = emptySurferKnowledgeState(context.spaceId),
      before = structuredClone(state);
    Object.freeze(state.inputs);
    Object.freeze(state.epochs);
    Object.freeze(state.commands);
    Object.freeze(state);
    const view = knowledgeStateView(state);
    expect('artifacts' in view).toBe(false);
    expect('commands' in view).toBe(false);
    const patch = prepareKnowledgeTransition(view, command, context);
    expect(state).toEqual(before);
    expect(patch.input).toEqual(command.input);
    expect(patch.epochs).toEqual([{ domain: 'd', predicate: 'p', epoch: 1 }]);
    applyKnowledgeTransition(before, patch);
    expect(before.sequence).toBe(1);
    expect(before.commands[0]!.commit).toEqual(patch.result.commit);
  });
  it('retains exact replay/meaning guards and applies a replay as no state change', () => {
    const state = emptySurferKnowledgeState(context.spaceId);
    applyKnowledgeTransition(
      state,
      prepareKnowledgeTransition(knowledgeStateView(state), command, context),
    );
    const before = structuredClone(state);
    const replay = prepareKnowledgeTransition(knowledgeStateView(state), command, context);
    expect(replay.result.replayed).toBe(true);
    applyKnowledgeTransition(state, replay);
    expect(state).toEqual(before);
    expect(() =>
      prepareKnowledgeTransition(
        knowledgeStateView(state),
        { ...command, affectedFootprints: [] },
        context,
      ),
    ).toThrow(/different input/);
  });
  it('uses explicit lookup completeness rather than silently assuming absent epochs', () => {
    const state = emptySurferKnowledgeState(context.spaceId),
      view = knowledgeStateView(state);
    expect(() =>
      captureKnowledgeView(
        {
          ...view,
          epoch: () => {
            throw new Error('lookup not loaded');
          },
        },
        { inputIds: [], artifacts: [], footprints: [{ domain: 'd', predicate: 'p' }] },
        context,
      ),
    ).toThrow(/not loaded/);
    expect(
      captureKnowledgeView(
        view,
        { inputIds: [], artifacts: [], footprints: [{ domain: 'd', predicate: 'p' }] },
        context,
      ).footprints,
    ).toEqual([{ domain: 'd', predicate: 'p', exactEpoch: 0, domainEpoch: 0, globalEpoch: 0 }]);
  });
  it('keeps authorization and root witness validation on the shared transition', () => {
    const view = knowledgeStateView(emptySurferKnowledgeState(context.spaceId));
    expect(() =>
      prepareKnowledgeTransition(view, command, { ...context, accessScope: [] }),
    ).toThrow();
    expect(() =>
      prepareKnowledgeTransition(
        view,
        { ...command, input: { ...command.input, witnesses: [] } },
        context,
      ),
    ).toThrow(/witness/);
  });
  it('checks snapshot envelope and complete dependency closure using the same lookup functions', () => {
    const view = knowledgeStateView(emptySurferKnowledgeState(context.spaceId));
    const body = {
      schemaVersion: '1.0.0' as const,
      snapshotId: 's',
      spaceId: context.spaceId,
      sequence: 0,
      createdAt: '2026-11-02T00:00:00.000Z',
      engineRevision: 'contract',
      entries: [],
      closure: [],
      semanticAssessment: 'NOT_EVALUATED' as const,
    };
    const snapshot = { ...body, digest: surferDigest(body) };
    expect(inspectKnowledgeSnapshot(view, snapshot, context).artifacts).toEqual([]);
    expect(() =>
      inspectKnowledgeSnapshot(view, { ...snapshot, digest: surferDigest('bad') }, context),
    ).toThrow(/digest/);
    const changed = {
      ...body,
      closure: [{ artifactId: 'missing', revision: 1, digest: surferDigest('missing') }],
    };
    expect(() =>
      inspectKnowledgeSnapshot(view, { ...changed, digest: surferDigest(changed) }, context),
    ).toThrow(/closure/);
  });
});
