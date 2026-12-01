import { randomUUID } from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { createSurferSemanticSuite } from '../../adapters/surfer-reference-corpus/src/semantic.js';
import { cognitiveFixture } from './surfer-cognitive-fixture.js';
import { providerFixture } from './surfer-provider-contracts.js';
import {
  buildSurferObservationAnchor,
  cognitiveViewDigest,
} from '../../modules/surfer-core/src/cognition.js';
import {
  SurferExecutionLedger,
  SurferProviderInterpreter,
  SurferSemanticBatchRunner,
} from '../../modules/surfer-execution/src/index.js';
import { sourceBindingContentDigestV2 } from '../../packages/contracts/src/surfer-source-binding-v2.js';
import { surferDigest } from '../../packages/contracts/src/surfer-learning.js';
import {
  zeroSurferUsage,
  type SurferExecutionStorePort,
} from '../../packages/contracts/src/surfer-execution.js';
import {
  bindSurferSemanticSources,
  type SurferSemanticProtocol,
  type SurferSemanticRunStorePort,
  type SurferSemanticApprovalPort,
} from '../../packages/contracts/src/surfer-semantic-run.js';
import type { SurferCognitiveSourcePort } from '../../packages/contracts/src/surfer-cognition.js';
import { SURFER_SEMANTIC_FIELDS } from '../../packages/contracts/src/surfer-cognition.js';
import type { SurferProviderGatewayPort } from '../../packages/contracts/src/surfer-provider.js';
import { InMemorySurferExecutionStore } from '../../adapters/surfer-execution-in-memory/src/index.js';

export async function semanticRunFixture(
  journal: SurferSemanticRunStorePort,
  execution: SurferExecutionStorePort = new InMemorySurferExecutionStore(),
) {
  const suite = createSurferSemanticSuite(),
    cases = suite.manifest.records.map((r) => {
      const text = suite.input(r.id).text;
      return cognitiveFixture(text, text, null);
    }),
    f = providerFixture(execution),
    runId = randomUUID();
  const basis = {
    ...cases[0]!.basis,
    sources: cases
      .flatMap((f) => f.basis.sources)
      .sort((a, b) => a.sourceId.localeCompare(b.sourceId)),
  };
  basis.contentDigest = sourceBindingContentDigestV2(basis);
  const anchors = cases.map((c) => buildSurferObservationAnchor(c.material, basis, c.selection));
  const control = {
    sourceValid: true,
    approved: true,
    recovery: true,
    approvalRef: 'fixture-approval-' + runId,
    sends: 0,
    unknownAt: 0,
    invalidAt: 0,
    onGenerate: async () => {},
  };
  const source: SurferCognitiveSourcePort = {
    observe: async (_actor, input) => {
      const a = (input as { selections: (typeof cases)[number]['selection'][] }).selections.map(
        (s) => anchors.find((a) => a.source.sourceId === s.sourceId)!,
      );
      return {
        schemaVersion: '1.0.0',
        basis,
        anchors: a,
        viewDigest: cognitiveViewDigest(basis, a),
        readReceipt: cases[0]!.view.readReceipt,
      };
    },
    withCurrent: async (actor, b, selections, apply) => {
      if (actor === 'deny' || !control.sourceValid || b.contentDigest !== basis.contentDigest)
        throw new Error('fixture source unavailable');
      const a = selections.map((s) => anchors.find((a) => a.source.sourceId === s.sourceId)!);
      return apply({
        schemaVersion: '1.0.0',
        basis,
        anchors: a,
        viewDigest: cognitiveViewDigest(basis, a),
        readReceipt: cases[0]!.view.readReceipt,
      });
    },
  };
  const policy = {
    ...f.policy,
    maxConcurrent: 1,
    maxBackgroundConcurrent: 0,
    backgroundLimits: zeroSurferUsage(),
    limits: {
      calls: 24,
      inputTokens: 240000,
      outputTokens: 24000,
      moneyMicros: 480000,
      elapsedMs: 24000,
    },
  };
  const ledger = new SurferExecutionLedger(execution, policy);
  const gateway: SurferProviderGatewayPort = {
    prepare: async (binding, request) => ({
      inputBoundRevision: f.profile.inputBoundRevision,
      inputTokensUpperBound: 100,
      discard: () => {},
      generate: async () => {
        control.sends++;
        await control.onGenerate();
        if (control.sends === control.unknownAt) throw new Error('fixture uncertain HTTP');
        const input = JSON.parse(request.prompt) as { observations: { anchorRef: unknown }[] };
        return {
          receipt: {
            workloadClass: 'SURFER_COGNITION',
            mode: 'ISOLATED_CONTRACT',
            receiptId: 'fixture-' + control.sends,
            authorityRef: f.profile.authorityRef,
            bindingDigest: surferDigest(binding),
          },
          response: {
            rawText:
              control.sends === control.invalidAt
                ? '{invalid'
                : JSON.stringify({
                    fields: SURFER_SEMANTIC_FIELDS.map((name) => ({
                      name,
                      state: 'MISSING',
                      reason: 'ISOLATED_CONTRACT_NOT_MODEL_OUTPUT',
                      anchorRefs: input.observations.map((a) => a.anchorRef),
                    })),
                  }),
            providerResponseId: 'fixture-' + control.sends,
            modelVersion: f.profile.identity.modelId,
            inputTokens: 4,
            outputTokens: 3,
          },
        };
      },
    }),
    reconcile: async () => {},
  };
  const interpreter = new SurferProviderInterpreter(source, ledger, gateway, f.profile),
    pins = {
      profile: f.profile,
      codeDigest: surferDigest('fixture-code'),
      metadataDigest: surferDigest('fixture-metadata'),
      pricingDigest: surferDigest('fixture-price'),
    };
  const protocol: SurferSemanticProtocol = {
    schemaVersion: '1.0.0',
    runId,
    mode: 'ISOLATED_CONTRACT',
    reviewDigest: surferDigest('fixture-review'),
    profileDigest: surferDigest(f.profile),
    budgetPolicyDigest: surferDigest(ledger.policy),
    codeDigest: pins.codeDigest,
    metadataDigest: pins.metadataDigest,
    pricingDigest: pins.pricingDigest,
    datasetDigest: surferDigest(suite.manifest),
    sourceDigest: suite.manifest.sourceDigest,
    oracleDigest: suite.manifest.oracleDigest,
    evaluatorRevision: suite.manifest.evaluatorRevision,
    caseIds: suite.manifest.records.map((r) => r.id),
    maxProviderCalls: 24,
    maxRepairs: 0,
    concurrency: 1,
    expiresAtMs: Date.now() + 600000,
  };
  const spec = await bindSurferSemanticSources(
    source,
    'allow',
    protocol,
    suite,
    cases.map((f) => f.selection),
  );
  const approval: SurferSemanticApprovalPort = {
    verify: async (s) => {
      if (!control.approved) throw new Error('fixture no approval');
      return {
        approvalRef: control.approvalRef,
        specDigest: surferDigest(s),
        reviewDigest: s.protocol.reviewDigest,
        profileDigest: s.protocol.profileDigest,
        mode: s.protocol.mode,
        expiresAtMs: s.protocol.expiresAtMs,
      };
    },
    recover: async () => {
      if (!control.recovery) throw new Error('fixture no recovery');
    },
  };
  const runner = () =>
    new SurferSemanticBatchRunner(journal, source, ledger, interpreter, suite, approval, pins);
  return {
    journal,
    execution,
    suite,
    cases,
    basis,
    anchors,
    source,
    control,
    policy,
    ledger,
    gateway,
    interpreter,
    pins,
    protocol,
    spec,
    approval,
    runner,
  };
}

export function semanticRunContracts(
  label: string,
  make: () => SurferSemanticRunStorePort,
  execution?: () => SurferExecutionStorePort,
) {
  describe(label, () => {
    it('runs 24 source-bound cases, evaluates only durable responses, and labels fixture evidence', async () => {
      const f = await semanticRunFixture(make(), execution?.()),
        out = await f.runner().run('allow', f.spec);
      expect(out.status).toBe('COMPLETED');
      expect(out.completedCases).toBe(24);
      expect(out.possibleProviderCalls).toBe(24);
      expect(out.evidenceKind).toBe('ISOLATED_CONTRACT_NOT_MODEL_EVALUATION');
      expect(f.control.sends).toBe(24);
      expect((out.evaluation as { executedCases: number }).executedCases).toBe(24);
    });
    it('replays completed summaries through a new coordinator without calling provider again', async () => {
      const f = await semanticRunFixture(make(), execution?.());
      const a = await f.runner().run('allow', f.spec),
        b = await f.runner().run('allow', f.spec);
      expect(b).toEqual(a);
      expect(f.control.sends).toBe(24);
    });
    it('fences two concurrent coordinators to 24 total sends', async () => {
      const f = await semanticRunFixture(make(), execution?.());
      const results = await Promise.all([
        f.runner().run('allow', f.spec),
        f.runner().run('allow', f.spec),
      ]);
      expect(results.some((r) => r.status === 'COMPLETED')).toBe(true);
      expect(f.control.sends).toBe(24);
    });
    it('does not expose results or manufacture zero usage when approval is unavailable', async () => {
      const f = await semanticRunFixture(make(), execution?.());
      f.control.approved = false;
      const r = await f.runner().run('allow', f.spec);
      expect(r.status).toBe('APPROVAL_UNAVAILABLE');
      expect(r.possibleProviderCalls).toBeNull();
      expect(f.control.sends).toBe(0);
    });
    it('rejects changed dataset, oracle, profile, code and evaluator revisions before sending', async () => {
      const f = await semanticRunFixture(make(), execution?.());
      for (const k of [
        'datasetDigest',
        'oracleDigest',
        'profileDigest',
        'codeDigest',
        'evaluatorRevision',
      ] as const)
        await expect(
          f
            .runner()
            .run('allow', { ...f.spec, protocol: { ...f.protocol, [k]: surferDigest('changed') } }),
        ).rejects.toThrow('pin');
      expect(f.control.sends).toBe(0);
    });
    it('never turns unknown into another call or calls the remaining cases', async () => {
      const f = await semanticRunFixture(make(), execution?.());
      f.control.unknownAt = 1;
      const a = await f.runner().run('allow', f.spec),
        b = await f.runner().run('allow', f.spec, { recover: true });
      expect(a.status).toBe('STOPPED');
      expect(a.possibleProviderCalls).toBe(1);
      expect(a.confirmedProviderResponses).toBe(0);
      expect(b.status).toBe('STOPPED');
      expect(f.control.sends).toBe(1);
      expect(a.evaluation).toBeNull();
    });
    it('counts invalid structured output as an executed failure without repair or retry', async () => {
      const f = await semanticRunFixture(make(), execution?.());
      f.control.invalidAt = 1;
      const r = await f.runner().run('allow', f.spec);
      expect(r.status).toBe('COMPLETED');
      expect(f.control.sends).toBe(24);
      expect((r.evaluation as { scores: { status: string }[] }).scores[0]!.status).toBe(
        'INVALID_OUTPUT',
      );
    });
    it('preserves incurred response/call counts after Source is revoked during generation', async () => {
      const f = await semanticRunFixture(make(), execution?.());
      f.control.onGenerate = async () => {
        f.control.sourceValid = false;
      };
      const r = await f.runner().run('allow', f.spec);
      expect(r.status).toBe('STOPPED');
      expect(r.possibleProviderCalls).toBe(1);
      expect(r.confirmedProviderResponses).toBe(1);
      expect(r.evaluation).toBeNull();
      expect(f.control.sends).toBe(1);
    });
    it('blocks cached evaluation after Source access is revoked', async () => {
      const f = await semanticRunFixture(make(), execution?.());
      await f.runner().run('allow', f.spec);
      f.control.sourceValid = false;
      const r = await f.runner().run('allow', f.spec);
      expect(r.status).toBe('SOURCE_UNAVAILABLE');
      expect(r.evaluation).toBeNull();
      expect(r.possibleProviderCalls).toBe(24);
      expect(f.control.sends).toBe(24);
    });
    it('cancels before the next case and preserves the unfinished denominator', async () => {
      const f = await semanticRunFixture(make(), execution?.()),
        c = new AbortController();
      f.control.onGenerate = async () => {
        c.abort();
      };
      const r = await f.runner().run('allow', f.spec, { signal: c.signal });
      expect(r.status).toBe('STOPPED');
      expect(r.completedCases).toBe(1);
      expect(r.uncommittedCases).toBe(23);
      expect(f.control.sends).toBe(1);
    });
    it('does not accept duplicate/partial case lists or model-supplied approval flags', async () => {
      const f = await semanticRunFixture(make(), execution?.());
      await expect(f.runner().run('allow', { ...f.spec, approved: true })).rejects.toThrow();
      await expect(
        f.runner().run('allow', { ...f.spec, cases: [f.spec.cases[0], f.spec.cases[0]] }),
      ).rejects.toThrow();
      expect(f.control.sends).toBe(0);
    });
    it('refuses asynchronous callbacks and approval-key reuse across namespaces', async () => {
      const store = make();
      await expect(store.transaction('async', async () => null)).rejects.toThrow();
      await store.transaction('first', (s) => {
        s.sequence++;
        s.approvalRef = 'same-authority';
      });
      await expect(
        store.transaction('second', (s) => {
          s.sequence++;
          s.approvalRef = 'same-authority';
        }),
      ).rejects.toThrow();
    });
    it('recovers an interrupted case from durable provider output without resending it', async () => {
      const base = make();
      let lost = false;
      const wrapped: SurferSemanticRunStorePort = {
        transaction: async (id, apply) =>
          base.transaction(id, (state) => {
            const result = apply(state);
            if (!lost && state.rows.length === 1) {
              lost = true;
              throw new Error('crash after provider result before batch row');
            }
            return result;
          }),
      };
      const f = await semanticRunFixture(wrapped, execution?.());
      await expect(f.runner().run('allow', f.spec)).rejects.toThrow('crash');
      expect(f.control.sends).toBe(1);
      expect((await f.runner().run('allow', f.spec)).status).toBe('RECOVERY_REQUIRED');
      const r = await f.runner().run('allow', f.spec, { recover: true });
      expect(r.status).toBe('COMPLETED');
      expect(f.control.sends).toBe(24);
    });
    it('does not steal an interrupted writer without the trusted recovery capability', async () => {
      const f = await semanticRunFixture(make(), execution?.());
      await f.journal.transaction(f.protocol.runId, (s) => {
        s.sequence++;
        s.specDigest = surferDigest(f.spec);
        s.approvalRef = f.control.approvalRef;
        s.stage = 'RUNNING';
        s.owner = 'interrupted';
        s.inflight = f.spec.cases[0]!.caseId;
      });
      f.control.recovery = false;
      await expect(f.runner().run('allow', f.spec, { recover: true })).rejects.toThrow('recovery');
      expect(f.control.sends).toBe(0);
    });
    it('retains a possible dispatch when the interpreter acknowledgement is lost', async () => {
      const f = await semanticRunFixture(make(), execution?.());
      const original = f.interpreter.interpret.bind(f.interpreter);
      f.interpreter.interpret = async (...args) => {
        await original(...args);
        throw new Error('interpreter acknowledgement lost');
      };
      const out = await f.runner().run('allow', f.spec);
      expect(out.status).toBe('STOPPED');
      expect(out.possibleProviderCalls).toBe(1);
      expect(out.uncommittedCases).toBe(24);
      expect(f.control.sends).toBe(1);
      expect((await f.runner().run('allow', f.spec)).possibleProviderCalls).toBe(1);
      expect(f.control.sends).toBe(1);
    });
  });
}
