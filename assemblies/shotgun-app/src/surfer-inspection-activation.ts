import type { SurferProviderRuleExecution } from '../../../adapters/surfer-document-memory/src/provider-rule-activation.js';
import type { SurferBoundedActivationRegistration } from '../../../adapters/surfer-document-memory/src/bounded-rule-activation.js';
import type {
  SurferCognitiveSourcePort,
  SurferCognitiveView,
} from '../../../packages/contracts/src/surfer-cognition.js';
import { sha256Text, unicodeLength } from '../../../packages/contracts/src/document-evidence.js';
import { ShotgunError } from '../../../packages/contracts/src/errors.js';
import {
  surferDigest,
  surferFailure,
  type SurferLearningCase,
} from '../../../packages/contracts/src/surfer-learning.js';
import {
  decodeSurferSourceRequest,
  type SurferSourceMaterial,
  type SurferSourceSnapshot,
} from '../../../packages/contracts/src/surfer-source.js';
import { authorizeSurferExperimentScope } from '../../../modules/surfer-learning/src/experiment-service.js';
import {
  isSurferRecordedInspectionSource,
  readSurferInspectionDevelopment,
  readSurferInspectionLocked,
} from '../../../modules/surfer-learning/src/inspection-development.js';
import { isSurferBuildingEnergyCsv, isSurferBuildingEnergySource } from '../../../modules/surfer-learning/src/building-energy-records.js';
import { SURFER_HYDRAULIC_PUMP_DOMAIN } from '../../../modules/surfer-learning/src/hydraulic-pump-records.js';
import { isSurferDryBeanTable } from '../../../modules/surfer-learning/src/dry-bean-report.js';
import {
  isSurferFullNhcAdvisorySource,
  isSurferNhcAdvisorySource,
} from '../../../modules/surfer-learning/src/nhc-advisory-records.js';

import { isSurferElevatorCasebook } from '../../../modules/surfer-learning/src/elevator-maintenance-records.js';

import { isSurferChicagoReinspection, SURFER_CHICAGO_REINSPECTION_DOMAIN } from '../../../modules/surfer-learning/src/chicago-reinspection.js';
import { isSurferChicagoFullInspection, SURFER_CHICAGO_FULL_DOMAIN } from '../../../modules/surfer-learning/src/chicago-full-inspection.js';
import { isSurferGateArrivalSource } from '../../../modules/surfer-learning/src/gate-arrival-records.js';
import { isSurferKingCountyInspection } from '../../../modules/surfer-learning/src/king-county-inspection.js';

type DocumentPin = { sourceId: string; sourceVersionId: string };
type ApprovedInspectionSources = {
  developmentSourceIds: readonly string[];
  evaluationSourceIds: readonly string[];
};
export type SurferInspectionActivationOptions = Pick<
  SurferBoundedActivationRegistration,
  'context' | 'expectedActiveSnapshotId' | 'experiments' | 'ledger' | 'proposer'
> & {
  readonly runId: string;
  readonly requireGuardedEvaluation?: true;
  readonly empiricalDiagnostic?: true;
  readonly certifyIntegerBrackets?: true;
  readonly model?: SurferProviderRuleExecution;
} & (
    | {
        readonly resolveSources: () => Promise<{
          development: DocumentPin;
          evaluation: DocumentPin;
        } | null>;
        readonly resolveApprovedSources?: never;
      }
    | {
        readonly resolveApprovedSources: () => Promise<ApprovedInspectionSources | null>;
        readonly resolveSources?: never;
      }
  );

function independentInspectionCohorts(
  development: readonly SurferLearningCase[],
  locked: readonly SurferLearningCase[],
) {
  const first = development[0]!;
  const groups = new Set(development.map(({ eventGroup }) => eventGroup));
  for (const row of locked) {
    if (
      groups.has(row.eventGroup) ||
      row.domain !== first.domain ||
      surferDigest(row.scope) !== surferDigest(first.scope)
    )
      return false;
    groups.add(row.eventGroup);
  }
  if (first.domain === SURFER_HYDRAULIC_PUMP_DOMAIN) {
    const intervals = [...development, ...locked].map(({ eventGroup }) => {
      const match = /^uci-447:hydraulic-block:([1-9][0-9]*):([1-9][0-9]*)$/u.exec(eventGroup);
      if (!match) throw surferFailure('Invalid hydraulic inspection group.');
      return { start: Number(match[1]), end: Number(match[2]) };
    }).sort((a, b) => a.start - b.start);
    if (intervals.some(({ start }, index) => index > 0 && start <= intervals[index - 1]!.end))
      return false;
  }
  return (
    locked.some(({ observedOutcome }) => observedOutcome) &&
    locked.some(({ observedOutcome }) => !observedOutcome)
  );
}

export function inspectionSourceSelections(material: SurferSourceMaterial) {
  const root = material.evidence.find((span) => span.evidenceId === material.rootEvidenceId);
  const fullAdvisories = isSurferFullNhcAdvisorySource(root?.quote.exact);
  const fullInspection = isSurferChicagoFullInspection(root?.quote.exact);
  const indexedCsv = material.documentIR.mediaType === 'text/csv' &&
    (isSurferBuildingEnergyCsv(root?.quote.exact) || isSurferDryBeanTable(root?.quote.exact));
  if (
    (!indexedCsv && material.documentIR.mediaType !== 'text/plain') ||
    !root ||
    root.pointer !== '' ||
    root.quote.exact.length > (fullAdvisories || fullInspection ? 131_072 : 24_000) ||
    sha256Text(root.quote.exact) !== (indexedCsv ? root.exactHash : material.sourceContentHash)
  )
    throw surferFailure('Inspection learning requires a complete indexed text document.');
  if (indexedCsv) {
    const points = unicodeLength(root.quote.exact);
    return Array.from({ length: 16 }, (_, index) => ({
      sourceId: material.sourceId,
      evidenceId: root.evidenceId,
      start: Math.floor(index * points / 16),
      end: Math.floor((index + 1) * points / 16),
      targetUnit: null,
    }));
  }
  if (fullAdvisories || fullInspection || isSurferKingCountyInspection(root.quote.exact) ||
      isSurferGateArrivalSource(root.quote.exact)) {
    const count = unicodeLength(root.quote.exact);
    return Array.from({ length: Math.ceil(count / 2048) }, (_, index) => ({
      sourceId: material.sourceId,
      evidenceId: root.evidenceId,
      start: index * 2048,
      end: Math.min((index + 1) * 2048, count),
      targetUnit: null,
    }));
  }
  const paragraphRecords =
    isSurferRecordedInspectionSource(root.quote.exact) ||
    isSurferElevatorCasebook(root.quote.exact) ||
    isSurferBuildingEnergySource(root.quote.exact) ||
    isSurferNhcAdvisorySource(root.quote.exact);
  const separator = paragraphRecords ? '\n\n' : root.quote.exact.includes('\r\n') ? '\r\n' : '\n';
  const lines = root.quote.exact.split(separator);
  if (paragraphRecords && lines.length !== 16 && lines.length !== 32)
    throw surferFailure('Expected sixteen or thirty-two recorded inspection passages.');
  const contentLines = lines.flatMap((line, index) => (line.trim() ? [index] : []));
  if (contentLines.length < 16) {
    // Preserve all spacing for a compact report with several statements on one physical line.
    const text = root.quote.exact;
    const starts = [
      0,
      ...Array.from(
        text.matchAll(/(?<=\.)[ \t]+(?=검사 )|\r?\n(?=[ \t]*검사 )/gu),
        (match) => match.index + match[0].length,
      ),
    ];
    if (starts.length < 16)
      throw surferFailure('Inspection document has too few evidence passages.');
    const offsets = [
      ...Array.from({ length: 16 }, (_, i) =>
        unicodeLength(text.slice(0, starts[Math.floor((i * starts.length) / 16)]!)),
      ),
      unicodeLength(text),
    ];
    return Array.from({ length: 16 }, (_, i) => ({
      sourceId: material.sourceId,
      evidenceId: root.evidenceId,
      start: offsets[i]!,
      end: offsets[i + 1]!,
      targetUnit: null,
    }));
  }
  // Keep each Chicago record intact and keep existing line-delimited selections stable.
  const chicagoRows = isSurferChicagoReinspection(root.quote.exact) &&
    contentLines.length === lines.length && [17, 33].includes(lines.length)
    ? (lines.length - 1) / 16 : null;
  const boundaries = [
    0,
    ...Array.from(
      { length: 15 },
      (_, index) => chicagoRows ? 1 + (index + 1) * chicagoRows
        : contentLines[Math.floor(((index + 1) * contentLines.length) / 16)]!,
    ),
    lines.length,
  ];
  let start = 0;
  return Array.from({ length: 16 }, (_, i) => {
    const passage = lines.slice(boundaries[i], boundaries[i + 1]).join(separator);
    const end = start + unicodeLength(passage);
    const selection = {
      sourceId: material.sourceId,
      evidenceId: root.evidenceId,
      start,
      end,
      targetUnit: null,
    };
    start = end + separator.length;
    return selection;
  });
}

/** Registers exactly two indexed uploads supplied by the project owner's server capability. */
export function createSurferInspectionActivation(
  options: SurferInspectionActivationOptions,
  source: SurferCognitiveSourcePort,
  readMaterial: (actor: unknown, sourceId: string) => Promise<SurferSourceMaterial>,
  assertOwner: (actor: unknown) => Promise<SurferSourceSnapshot>,
  activate: (registration: SurferBoundedActivationRegistration, model?: SurferProviderRuleExecution) => {
    cycle(actor: unknown): Promise<{ status: 'EMPTY' | 'BLOCKED' | 'COMPLETED' }>;
  },
) {
  const {
    runId,
    resolveSources,
    resolveApprovedSources,
    expectedActiveSnapshotId,
    experiments,
    ledger,
    proposer,
  } = options;
  const context = structuredClone(options.context);
  if (!/^[A-Za-z0-9-]{1,40}$/u.test(runId))
    throw surferFailure('Invalid inspection activation run identity.');
  const datasetId = 'inspection-upload:' + runId;
  let worker: ReturnType<typeof activate> | undefined;
  let approvalDigest: string | undefined;
  let evaluationActor: ReturnType<typeof decodeSurferSourceRequest> | undefined;
  const assertApprovalCurrent = async () => {
    if (!resolveApprovedSources) return;
    const approved = await resolveApprovedSources();
    if (!approved || surferDigest(approved) !== approvalDigest) throw staleInspection();
  };
  const execute = async (request: ReturnType<typeof decodeSurferSourceRequest>) => {
    if (evaluationActor) throw surferFailure('This inspection activation is already running.');
    evaluationActor = request;
    try {
      return await worker!.cycle(request);
    } finally {
      evaluationActor = undefined;
    }
  };
  const observe = async (request: unknown, pin: DocumentPin) => {
    const material = await readMaterial(request, pin.sourceId);
    if (material.sourceVersionId !== pin.sourceVersionId) throw staleInspection();
    const selections = inspectionSourceSelections(material);
    const view = await source.observe(request, { schemaVersion: '1.0.0', selections });
    if (view.anchors.some((anchor) => anchor.source.sourceVersionId !== pin.sourceVersionId))
      throw staleInspection();
    return { view, selections };
  };
  const staleInspection = () =>
    new ShotgunError({
      code: 'STALE_VERSION',
      safeMessage: 'Approved inspection documents or permissions changed during preparation.',
      module: 'surfer.application',
      operation: 'select-inspection-cohorts',
    });
  const scan = async <T>(
    request: unknown,
    pins: readonly DocumentPin[],
    parse: (view: SurferCognitiveView) => T,
  ) => {
    const eligible = [];
    for (const pin of pins) {
      try {
        const observed = await observe(request, pin);
        eligible.push({ ...observed, corpus: parse(observed.view) });
      } catch (error) {
        if (!(error instanceof ShotgunError) || error.code !== 'VALIDATION_ERROR') throw error;
      }
    }
    return eligible;
  };
  const selectApproved = async (
    request: unknown,
    initial: SurferSourceSnapshot,
    approved: ApprovedInspectionSources,
  ) => {
    const { developmentSourceIds, evaluationSourceIds } = structuredClone(approved);
    const ids = [...developmentSourceIds, ...evaluationSourceIds];
    if (
      !developmentSourceIds.length ||
      developmentSourceIds.length > 4 ||
      !evaluationSourceIds.length ||
      evaluationSourceIds.length > 4 ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => typeof id !== 'string' || id.length === 0 || id.length > 256)
    )
      throw surferFailure('Invalid approved inspection Source sets.');
    const head = (snap: SurferSourceSnapshot, id: string) =>
      snap.heads.find((entry) => entry.sourceId === id);
    if (ids.some((id) => head(initial, id)?.readiness !== 'INDEXED'))
      return { status: 'EMPTY' } as const;
    for (const id of ids) authorizeSurferExperimentScope(context, head(initial, id)!.scope);
    const pins = (sourceIds: readonly string[]) => sourceIds.map((id) => head(initial, id)!);
    const a = await scan(request, pins(developmentSourceIds), (view) =>
      readSurferInspectionDevelopment(datasetId, view),
    );
    const b = await scan(request, pins(evaluationSourceIds), (view) =>
      readSurferInspectionLocked(datasetId, view),
    );
    const approval = await resolveApprovedSources!();
    const current = await assertOwner(request);
    if (
      !approval ||
      surferDigest(approval) !== surferDigest({ developmentSourceIds, evaluationSourceIds }) ||
      current.principalId !== initial.principalId ||
      current.knowledgeEpoch !== initial.knowledgeEpoch ||
      current.accessDigest !== initial.accessDigest ||
      current.policyRevision !== initial.policyRevision ||
      ids.some((id) => head(current, id)?.fingerprint !== head(initial, id)!.fingerprint)
    )
      throw staleInspection();
    const pairs = a.flatMap((training) =>
      b
        .filter((evaluation) =>
          independentInspectionCohorts(training.corpus.cases, evaluation.corpus),
        )
        .map((evaluation) => ({ training, evaluation })),
    );
    if (pairs.length !== 1) return { status: 'BLOCKED' } as const;
    return { status: 'READY', ...pairs[0]! } as const;
  };
  return {
    async cycle(actor: unknown): Promise<{ status: 'EMPTY' | 'BLOCKED' | 'COMPLETED' }> {
      const request = decodeSurferSourceRequest(actor);
      if (request.projectId !== context.spaceId)
        throw surferFailure('Inspection activation belongs to another project.');
      if (worker) return execute(request);
      const initial = await assertOwner(request);
      const selected = await (async () => {
        if (resolveApprovedSources) {
          const approved = await resolveApprovedSources();
          approvalDigest = approved ? surferDigest(approved) : undefined;
          return approved
            ? selectApproved(request, initial, approved)
            : ({ status: 'EMPTY' } as const);
        }
        const registered = await resolveSources!();
        if (!registered) return { status: 'EMPTY' } as const;
        const { development: training, evaluation } = structuredClone(registered);
        if (training.sourceId === evaluation.sourceId)
          throw surferFailure('Training and evaluation must use distinct inspection documents.');
        const a = await observe(request, training);
        const b = await observe(request, evaluation);
        return {
          status: 'READY',
          training: { ...a, corpus: readSurferInspectionDevelopment(datasetId, a.view) },
          evaluation: { ...b, corpus: readSurferInspectionLocked(datasetId, b.view) },
        } as const;
      })();
      if (selected.status !== 'READY') return { status: selected.status };
      const { training: a, evaluation: b } = selected;
      const development = a.corpus;
      const locked = b.corpus;
      const scope = development.cases[0]!.scope;
      authorizeSurferExperimentScope(context, scope);
      const developmentEventGroups = development.cases.map((row) => row.eventGroup);
      if (!independentInspectionCohorts(development.cases, locked))
        throw surferFailure('Inspection cohorts overlap or differ in scope.');
      const lockedDigest = surferDigest(locked);
      const descriptor = {
        datasetId,
        revision: 1,
        domain: development.cases[0]!.domain,
        scope,
        developmentCaseIds: development.cases.map((row) => row.caseId),
        developmentEventGroups,
        partitions: {
          locked: { count: locked.length, digest: lockedDigest },
          future: { count: 0, digest: surferDigest([]) },
        },
      };
      const evaluationSource = {
        basis: b.view.basis,
        selections: b.selections,
        viewDigest: b.view.viewDigest,
      };
      const readLocked = (view: SurferCognitiveView) => {
        const cases = readSurferInspectionLocked(datasetId, view);
        if (view.viewDigest !== evaluationSource.viewDigest || surferDigest(cases) !== lockedDigest)
          throw surferFailure(
            'The inspection evaluation evidence no longer matches its registration.',
          );
        return {
          inputs: cases.map(({ observedOutcome: _label, ...row }) => row),
          expected: cases.map(({ caseId, observedOutcome }) => ({
            caseId,
            outcome: observedOutcome,
          })),
        };
      };
      if (options.certifyIntegerBrackets &&
          (!options.model || !options.requireGuardedEvaluation || !resolveApprovedSources ||
            !isSurferBuildingEnergyCsv(a.view.anchors[0]?.rawLiteral) ||
            !isSurferBuildingEnergyCsv(b.view.anchors[0]?.rawLiteral))) {
        throw surferFailure('Numeric bracket certification requires approved original building-energy CSV sources.');
      }
      worker = activate({
        task: {
          schemaVersion: '1.0.0',
          runId,
          operationId: `semantic:${runId}:bounded-induction`,
          stepId: 'propose',
          attempt: 1,
          priority: 'FOREGROUND',
          basis: a.view.basis,
          selections: a.selections,
        },
        development,
        descriptor,
        evaluationSource,
        ...(resolveApprovedSources
          ? { lockEvaluationBeforeProposal: true as const, assertApprovalCurrent }
          : {}),
        ...(options.requireGuardedEvaluation ? {
          guardedEvaluationIdentity: surferDigest({
            domain: descriptor.domain,
            events: locked.map((row) => row.eventGroup.startsWith(datasetId + ':')
              ? row.eventGroup.slice(datasetId.length + 1)
              : row.eventGroup).sort(),
          }),
        } : {}),
        ...(options.certifyIntegerBrackets ? { certifyIntegerBrackets: true as const } : {}),
        ...(options.empiricalDiagnostic && [SURFER_CHICAGO_REINSPECTION_DOMAIN, SURFER_CHICAGO_FULL_DOMAIN].includes(descriptor.domain)
          ? { empiricalDiagnostic: true as const } : {}),
        expectedActiveSnapshotId,
        context,
        ledger,
        experiments,
        proposer,
        dataset: {
          async describe(access) {
            authorizeSurferExperimentScope(access, scope);
            return structuredClone(descriptor);
          },
          async describeDevelopment(access) {
            authorizeSurferExperimentScope(access, scope);
            return { datasetId, revision: 1, developmentDigest: surferDigest(development.cases) };
          },
          async read(access, partition) {
            authorizeSurferExperimentScope(access, scope);
            if (partition !== 'locked')
              throw surferFailure('Inspection evaluation is locked-only.');
            if (!evaluationActor)
              throw surferFailure('Inspection evaluation requires its active cycle.');
            await assertApprovalCurrent();
            return source.withCurrent(
              evaluationActor,
              evaluationSource.basis,
              evaluationSource.selections,
              readLocked,
            );
          },
        },
      }, options.model);
      return execute(request);
    },
  };
}
