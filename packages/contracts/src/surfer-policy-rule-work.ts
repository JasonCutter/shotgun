import type { SurferPolicyRuleLineage, SurferScopedRuleProofPort } from './surfer-rule-memory.js';

export type SurferPolicyEvaluationTarget = {
  evaluationId: string;
  lineage: SurferPolicyRuleLineage;
};

export type SurferPolicyEvaluation =
  { status: 'QUALIFIED'; proofId: string } | { status: 'REJECTED' };

/** Trusted server registration. An evaluation ID must bind the same inputs and replay its durable execution. */
export interface SurferPolicyRuleEvaluator {
  readonly profileDigest: string;
  readonly proofs: SurferScopedRuleProofPort;
  evaluate(actor: unknown, target: SurferPolicyEvaluationTarget): Promise<SurferPolicyEvaluation>;
}
