import type { SurferScopedRuleProof } from '../../../packages/contracts/src/surfer-rule-memory.js';
import type { SurferCognitiveView } from '../../../packages/contracts/src/surfer-cognition.js';
import { decodeSurferObservationSelections } from '../../../packages/contracts/src/surfer-cognition.js';
import { assertSurferSourceBasisV2 } from '../../../packages/contracts/src/surfer-source-binding-v2.js';
import {
  decodeSurferInductionDevelopment,
  surferInductionPages,
} from '../../../packages/contracts/src/surfer-induction.js';
import {
  assertSurferJson,
  decodeSurferRuleCandidate,
  surferDigest,
  surferFailure,
} from '../../../packages/contracts/src/surfer-learning.js';
import { assessSurferInductionDevelopment } from './development-assessment.js';
import {
  isSurferInspectionDevelopment,
  readSurferInspectionDevelopment,
} from './inspection-development.js';
import {
  qualifiesSurferEmpiricalDevelopment,
  qualifiesSurferEmpiricalHoldout,
} from './empirical-policy.js';
import type { SurferExperimentReceipt } from '../../../packages/contracts/src/surfer-experiment.js';
import { SURFER_BRACKETED_RULE_VALIDATOR, SURFER_GUARDED_RULE_VALIDATOR } from '../../../packages/contracts/src/surfer-experiment.js';
import { surferTemporalSpecs } from './empirical-temporal-evaluation.js';
import { assertSurferRulePolicySource } from './rule-policy-source.js';
import { assertSurferInspectionEvaluationSource } from './inspection-evaluation-source.js';
import { isSurferBuildingEnergyCsv } from './building-energy-records.js';
import { isSurferFullNhcAdvisorySource } from './nhc-advisory-records.js';
import { SURFER_NHC_ADVISORY_DOMAIN } from '../../../packages/contracts/src/surfer-nhc-advisory.js';
import { isSurferChicagoFullInspection, SURFER_CHICAGO_FULL_DOMAIN } from './chicago-full-inspection.js';

/** Structural/content checks supplement the trusted execution/experiment owner, never replace it. */
export function surferScopedRuleSourceMatches(
  development: unknown,
  view: SurferCognitiveView,
): boolean {
  // JSONB may reorder payload object keys. Compare parsed page content while the execution
  // request's Source/view digest continues to pin the original raw bytes and positions.
  try {
    if (isSurferInspectionDevelopment(view.anchors[0]?.rawLiteral)) {
      const expected = decodeSurferInductionDevelopment(development);
      return (
        surferDigest(readSurferInspectionDevelopment(expected.datasetId, view)) ===
        surferDigest(expected)
      );
    }
    const pages = surferInductionPages(development);
    return (
      view.anchors.length === pages.length &&
      pages.every(
        (page, i) =>
          surferDigest(JSON.parse(page)) === surferDigest(JSON.parse(view.anchors[i]!.rawLiteral)),
      )
    );
  } catch {
    return false;
  }
}
export function validateSurferScopedRuleProof(
  input: unknown,
  view: SurferCognitiveView,
): SurferScopedRuleProof {
  assertSurferJson(input);
  const p = structuredClone(input) as SurferScopedRuleProof;
  if (
    !p ||
    Object.keys(p).sort().join(',') !==
      'basis,candidate,contract,development,' +
        (p.empirical ? 'empirical,' : '') +
        (p.evaluationSource ? 'evaluationSource,' : '') +
        'executionRequestDigest,' +
        (p.modelProfileDigest ? 'modelProfileDigest,' : '') +
        (p.policySource ? 'policySource,' : '') +
        'proofId,proposalDigest,receipt,selections' ||
    p.contract !== 'surfer.scoped-rule-proof.v1' ||
    [
      p.proofId, p.proposalDigest, p.executionRequestDigest,
      ...(p.modelProfileDigest ? [p.modelProfileDigest] : []),
    ].some(
      (v) => typeof v !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(v),
    )
  )
    throw surferFailure('Invalid scoped rule proof.');
  assertSurferSourceBasisV2(p.basis);
  p.selections = decodeSurferObservationSelections({
    schemaVersion: '1.0.0',
    selections: p.selections,
  }).selections;
  p.development = decodeSurferInductionDevelopment(p.development);
  p.candidate = decodeSurferRuleCandidate(p.candidate);
  if (p.evaluationSource) {
    assertSurferInspectionEvaluationSource(p.evaluationSource, p.development.cases[0]!.domain);
    if (p.empirical || p.policySource ||
        surferDigest(p.evaluationSource.basis.authority) !== surferDigest(p.basis.authority) ||
        p.basis.sources.some(({ sourceId }) => sourceId === p.evaluationSource!.basis.sources[0]!.sourceId))
      throw surferFailure('Inspection evaluation requires a distinct Source under the same authority.');
  }
  if (p.policySource) {
    assertSurferRulePolicySource(p.policySource);
    if (
      surferDigest(p.policySource.basis.authority) !== surferDigest(p.basis.authority) ||
      p.policySource.basis.sources.some(({ sourceId }) =>
        p.basis.sources.some((entry) => entry.sourceId === sourceId),
      )
    )
      throw surferFailure(
        'Policy and development require distinct Sources under the same authority.',
      );
  }
  const r = p.receipt,
    levels = { public: 0, internal: 1, private: 2, restricted: 3 },
    scope = {
      spaceId: p.basis.authority.projectId,
      accessScope: [...new Set(view.anchors.flatMap((a) => a.scope.accessScope))].sort(),
      sensitivity: view.anchors.reduce(
        (s, a) => (levels[a.scope.sensitivity] > levels[s] ? a.scope.sensitivity : s),
        'public' as keyof typeof levels,
      ),
    };
  const invalidReceipt = (r: SurferExperimentReceipt) =>
    !r ||
    r.status !== 'SCOPE_VALIDATED' ||
    r.candidateDigest !== surferDigest(p.candidate) ||
    surferDigest(r.scope) !== surferDigest(scope) ||
    r.total !== 16 ||
    !Number.isSafeInteger(r.correct) ||
    r.correct < 14 ||
    r.correct > 16 ||
    r.unknown !== 0 ||
    r.accuracy !== r.correct / r.total ||
    r.coverage !== 1 ||
    r.evidenceLevel !== 'CONTROLLED_DATASET_ONLY' ||
    r.semanticAssessment !== 'NOT_EVALUATED' ||
    (r.validatorRevision !== 'surfer-typed-rule-validator-v1' &&
      r.validatorRevision !== SURFER_GUARDED_RULE_VALIDATOR &&
      r.validatorRevision !== SURFER_BRACKETED_RULE_VALIDATOR) ||
    !Array.isArray(r.caseResults) ||
    r.caseResults.length !== 16 ||
    new Set(r.caseResults.map((c) => c.caseId)).size !== 16 ||
    r.caseResults.some(
      (c) => !['TRUE', 'FALSE'].includes(c.prediction) || typeof c.correct !== 'boolean',
    ) ||
    r.caseResults.filter((c) => c.correct).length !== r.correct;
  const bracketed = r?.validatorRevision === SURFER_BRACKETED_RULE_VALIDATOR;
  const developmentIds = new Set(p.development.cases.map(({ caseId }) => caseId));
  const validBrackets = () => {
    const checked = r.caseResults.filter(({ verifiedBracket }) => verifiedBracket !== undefined);
    return new Set(checked.map(({ prediction }) => prediction)).size === 2 &&
      checked.every(({ verifiedBracket: bracket, correct }) => bracket &&
        correct && bracket.lowerCaseId !== bracket.upperCaseId &&
        developmentIds.has(bracket.lowerCaseId) && developmentIds.has(bracket.upperCaseId)
      );
  };
  const assessment = assessSurferInductionDevelopment(p.development, p.candidate);
  const fullArchive = (p.development.cases[0]?.domain === SURFER_NHC_ADVISORY_DOMAIN &&
    isSurferFullNhcAdvisorySource(view.anchors[0]?.rawLiteral)) ||
    (p.development.cases[0]?.domain === SURFER_CHICAGO_FULL_DOMAIN &&
      isSurferChicagoFullInspection(view.anchors[0]?.rawLiteral));
  if (
    !p.selections.length ||
    (p.selections.length > 16 && !fullArchive) ||
    surferDigest(view.basis) !== surferDigest(p.basis) ||
    !surferScopedRuleSourceMatches(p.development, view) ||
    surferDigest(scope) !== surferDigest(p.candidate.scope) ||
    (p.modelProfileDigest
      ? p.candidate.proposer.provider !== 'deepseek' ||
        !p.evaluationSource || !!p.empirical || !!p.policySource ||
        (r?.validatorRevision !== SURFER_GUARDED_RULE_VALIDATOR && !bracketed) || r.correct !== r.total
      : p.candidate.proposer.provider !== 'local-symbolic') ||
    invalidReceipt(r) ||
    (bracketed
      ? !p.modelProfileDigest || !isSurferBuildingEnergyCsv(view.anchors[0]?.rawLiteral) || !validBrackets()
      : r.caseResults.some(({ verifiedBracket }) => verifiedBracket !== undefined)) ||
    (!!p.policySource && r.correct !== r.total) ||
    (p.empirical
      ? Object.keys(p.empirical).sort().join(',') !==
          (p.empirical.timeline ? 'scenario,stability,timeline' : 'scenario,stability') ||
        typeof p.empirical.scenario !== 'string' ||
        p.empirical.scenario.length === 0 ||
        p.empirical.scenario.length > 256 ||
        p.development.cases.some(
          (row) =>
            surferDigest(row.features.scenario ?? null) !==
            surferDigest({ value: p.empirical!.scenario }),
        ) ||
        !qualifiesSurferEmpiricalDevelopment(p.development, assessment) ||
        !Array.isArray(p.empirical.stability) ||
        p.empirical.stability.length !== 2 ||
        new Set([...p.empirical.stability, r].map((receipt) => receipt?.datasetDigest)).size !==
          3 ||
        [...p.empirical.stability, r].some(
          (receipt) =>
            invalidReceipt(receipt) ||
            !qualifiesSurferEmpiricalHoldout(receipt) ||
            (!!p.policySource && receipt.correct !== receipt.total),
        )
      : !assessment.eligible)
  )
    throw surferFailure('Scoped rule proof is unvalidated or differs from current Source.');
  const temporal = p.empirical?.timeline;
  if (temporal && p.empirical) {
    if (
      Object.keys(temporal).sort().join(',') !== 'clock,windows' ||
      !['CYCLE_INDEX', 'TIMESTAMP'].includes(temporal.clock) ||
      !Array.isArray(temporal.windows) ||
      temporal.windows.some(
        (window) =>
          Object.keys(window).sort().join(',') !== 'digest,end,revision,start' ||
          !Number.isSafeInteger(window.revision) ||
          window.revision < 1,
      )
    )
      throw surferFailure('Invalid temporal proof timeline.');
    const specs = surferTemporalSpecs(
      p.development,
      p.candidate,
      temporal.windows,
      temporal.clock,
      p.empirical.scenario,
    );
    for (const [index, receipt] of [...p.empirical.stability, r].entries()) {
      const spec = specs[index]!;
      if (
        receipt.experimentId !== spec.experimentId ||
        receipt.specDigest !== surferDigest(spec) ||
        receipt.datasetDigest !== temporal.windows[index]!.digest
      )
        throw surferFailure('Temporal proof differs from its sealed windows.');
    }
  }
  return p;
}
