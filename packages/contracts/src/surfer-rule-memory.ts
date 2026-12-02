import type { SurferCognitiveView, SurferObservationSelection } from './surfer-cognition.js';
import type { SurferSourceBasisV2 } from './surfer-source-binding-v2.js';
import type { SurferInductionDevelopment } from './surfer-induction.js';
import type { SurferRuleCandidate, SurferScope } from './surfer-learning.js';
import type { SurferExperimentReceipt } from './surfer-experiment.js';
import type { SurferDirectiveMemorySession } from './surfer-directive-memory.js';
import type {
  SurferArtifactRef,
  SurferKnowledgeArtifact,
  SurferKnowledgeSnapshot,
} from './surfer-knowledge.js';
import type { SurferSourceHead } from './surfer-source.js';
import type { SurferBindingCaptureV2 } from './surfer-source-binding-v2.js';
export const SURFER_CONFLICTING_OBSERVED_OUTCOMES = 'CONFLICTING_OBSERVED_OUTCOMES';
export type SurferScopedRuleMemorySession = SurferDirectiveMemorySession & {
  captureChain(input: SurferBindingCaptureV2): ReturnType<SurferDirectiveMemorySession['capture']>;
  captureRule(input: SurferBindingCaptureV2): ReturnType<SurferDirectiveMemorySession['capture']>;
  readPolicyRequalification?(): Promise<{
    snapshot: SurferKnowledgeSnapshot;
    artifacts: SurferKnowledgeArtifact[];
    heads: readonly SurferSourceHead[];
    authority: SurferSourceBasisV2['authority'];
    ownerScope: SurferScope;
  } | null>;
};
export interface SurferScopedRuleMemorySessionPort {
  withReadSession?<T>(
    actor: unknown,
    apply: (session: SurferScopedRuleMemorySession) => Promise<T>,
  ): Promise<T>;
  withSession<T>(
    actor: unknown,
    apply: (session: SurferScopedRuleMemorySession) => Promise<T>,
  ): Promise<T>;
}
export function readSurferRuleMemorySession<T>(
  port: SurferScopedRuleMemorySessionPort,
  actor: unknown,
  apply: (session: SurferScopedRuleMemorySession) => Promise<T>,
): Promise<T> {
  return port.withReadSession ? port.withReadSession(actor, apply) : port.withSession(actor, apply);
}
export interface SurferCompletedExperimentPort {
  readCompleted(experimentId: string): Promise<SurferExperimentReceipt | null>;
}
export type SurferTemporalClock = 'TIMESTAMP' | 'CYCLE_INDEX';
export type SurferTemporalWindowSeal = {
  start: string;
  end: string;
  digest: string;
  revision: number;
};
export type SurferTemporalTimeline = {
  clock: SurferTemporalClock;
  windows: readonly [SurferTemporalWindowSeal, SurferTemporalWindowSeal, SurferTemporalWindowSeal];
};
export type SurferRulePolicySource = {
  basis: SurferSourceBasisV2;
  selections: SurferObservationSelection[];
  viewDigest: string;
};
export type SurferRuleEvaluationSource = SurferRulePolicySource;
export type SurferPolicyRuleLineage = {
  previous: SurferArtifactRef;
  previousSnapshotId: string;
  previousProofId: string;
  changedSources: {
    sourceId: string;
    previousSourceVersionId: string;
    currentSourceVersionId: string;
  }[];
};
export type SurferPolicyRuleBatch = {
  schemaVersion: '1.0.0';
  contract: 'surfer.policy-rule-requalification-batch.v1';
  operationId: string;
  expectedActiveSnapshotId: string;
  replacements: { policyParent: SurferArtifactRef; proofId: string }[];
};
export type SurferScopedRuleProof = {
  contract: 'surfer.scoped-rule-proof.v1';
  proofId: string;
  basis: SurferSourceBasisV2;
  selections: SurferObservationSelection[];
  development: SurferInductionDevelopment;
  candidate: SurferRuleCandidate;
  receipt: SurferExperimentReceipt;
  proposalDigest: string;
  modelProfileDigest?: string;
  executionRequestDigest: string;
  policySource?: SurferRulePolicySource;
  evaluationSource?: SurferRuleEvaluationSource;
  empirical?: {
    scenario: string;
    stability: [SurferExperimentReceipt, SurferExperimentReceipt];
    timeline?: SurferTemporalTimeline;
  };
};
/** Server-owned capability. No raw client candidate/score, worker or holdout-read Port. */
export interface SurferScopedRuleProofPort {
  prepared(proofId: string): {
    basis: SurferSourceBasisV2;
    selections: SurferObservationSelection[];
    policySource?: SurferRulePolicySource;
    evaluationSource?: SurferRuleEvaluationSource;
  };
  read(proofId: string, currentView: SurferCognitiveView): Promise<SurferScopedRuleProof>;
}
