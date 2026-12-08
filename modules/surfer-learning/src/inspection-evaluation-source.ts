import {
  decodeSurferObservationSelections,
  type SurferCognitiveSourcePort,
} from '../../../packages/contracts/src/surfer-cognition.js';
import type {
  SurferRuleEvaluationSource,
  SurferScopedRuleProof,
} from '../../../packages/contracts/src/surfer-rule-memory.js';
import { assertSurferSourceBasisV2 } from '../../../packages/contracts/src/surfer-source-binding-v2.js';
import { surferDigest, surferFailure } from '../../../packages/contracts/src/surfer-learning.js';
import { SURFER_NHC_ADVISORY_DOMAIN } from '../../../packages/contracts/src/surfer-nhc-advisory.js';
import { SURFER_BRACKETED_RULE_VALIDATOR } from '../../../packages/contracts/src/surfer-experiment.js';
import { applySurferIntegerBracket } from './bracketed-rule-application.js';
import { readSurferInspectionLocked } from './inspection-development.js';
import { SURFER_CHICAGO_FULL_DOMAIN } from './chicago-full-inspection.js';
import { SURFER_KING_COUNTY_INSPECTION_DOMAIN } from './king-county-inspection.js';
import { SURFER_GATE_ARRIVAL_DOMAIN } from './gate-arrival-records.js';

export function assertSurferInspectionEvaluationSource(
  pin: SurferRuleEvaluationSource,
  developmentDomain: string,
) {
  if (
    !pin ||
    Object.keys(pin).sort().join(',') !== 'basis,selections,viewDigest' ||
    typeof pin.viewDigest !== 'string' ||
    !/^sha256:[a-f0-9]{64}$/u.test(pin.viewDigest)
  )
    throw surferFailure('Invalid inspection evaluation Source pin.');
  assertSurferSourceBasisV2(pin.basis);
  const { selections } = decodeSurferObservationSelections({
    schemaVersion: '1.0.0',
    selections: pin.selections,
  });
  const fullArchive =
    [SURFER_NHC_ADVISORY_DOMAIN, SURFER_CHICAGO_FULL_DOMAIN,
      SURFER_KING_COUNTY_INSPECTION_DOMAIN, SURFER_GATE_ARRIVAL_DOMAIN].includes(developmentDomain) &&
    selections.every(({ start }, index) => start === (selections[index - 1]?.end ?? 0));
  if (
    pin.basis.sources.length !== 1 ||
    pin.basis.queries.length ||
    pin.basis.dependencies.length ||
    (selections.length !== 16 && !fullArchive) ||
    selections.some(
      (selection) =>
        selection.targetUnit !== null ||
        selection.sourceId !== pin.basis.sources[0]!.sourceId ||
        selection.evidenceId !== selections[0]!.evidenceId,
    )
  )
    throw surferFailure('The inspection evaluation must bind the complete held-out Source.');
}

export async function verifySurferInspectionEvaluationSource(
  source: SurferCognitiveSourcePort,
  actor: unknown,
  proof: SurferScopedRuleProof,
) {
  const pin = proof.evaluationSource;
  if (!pin) return;
  assertSurferInspectionEvaluationSource(pin, proof.development.cases[0]!.domain);
  await source.withCurrent(actor, pin.basis, pin.selections, (view) => {
    const cases = readSurferInspectionLocked(proof.development.datasetId, view);
    if (view.viewDigest !== pin.viewDigest || surferDigest(cases) !== proof.receipt.datasetDigest)
      throw surferFailure('Inspection evaluation evidence differs from the completed experiment.');
    if (proof.receipt.validatorRevision === SURFER_BRACKETED_RULE_VALIDATOR) {
      const outcomes = new Map(proof.receipt.caseResults.map((result) => [result.caseId, result]));
      for (const row of cases) {
        const saved = outcomes.get(row.caseId);
        const result = applySurferIntegerBracket(
          proof.candidate,
          proof.development.cases,
          row.features,
        );
        const bracket = result.bracket && {
          lowerCaseId: result.bracket.lower.caseId,
          upperCaseId: result.bracket.upper.caseId,
        };
        if (
          !saved?.correct ||
          result.outcome !== (row.observedOutcome ? 'TRUE' : 'FALSE') ||
          saved.prediction !== result.outcome ||
          surferDigest(saved.verifiedBracket ?? null) !== surferDigest(bracket)
        )
          throw surferFailure('Verified numeric bracket differs from its locked Source.');
      }
    }
  });
}
