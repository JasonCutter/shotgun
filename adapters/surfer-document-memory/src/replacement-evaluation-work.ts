import { ShotgunError } from '../../../packages/contracts/src/errors.js';
import type { SurferArtifactRef } from '../../../packages/contracts/src/surfer-knowledge.js';
import { surferDigest, surferFailure } from '../../../packages/contracts/src/surfer-learning.js';
import type {
  SurferRuleEvaluationSource,
  SurferScopedRuleMemorySessionPort,
} from '../../../packages/contracts/src/surfer-rule-memory.js';
import {
  readSurferRuleWorkEpisode,
  writeSurferRuleWorkEpisode,
} from '../../../modules/surfer-learning/src/policy-rule-work.js';
import { validateSurferReplacementMemory } from '../../../modules/surfer-learning/src/replacement-proof.js';
import { requalifySurferReplacement } from './replacement-requalification.js';

const workDomain = 'surfer.replacement-evaluation-work.v1';
const planDomain = 'surfer.replacement-evaluation-plan.v1';
const rejectionDomain = 'surfer.replacement-evaluation-rejection.v1';

export type SurferReplacementEditionTarget = {
  rule: SurferArtifactRef;
  sourceId: string;
  sourceVersionId: string;
  fingerprint: string;
};
export type SurferReplacementEvaluationApproval = (
  target: SurferReplacementEditionTarget,
) => Promise<boolean>;

type Plan = {
  schemaVersion: '1.0.0';
  contract: 'surfer.replacement-reevaluation.v1';
  expectedArtifact: SurferArtifactRef;
  expectedActiveSnapshotId: string;
  evaluationSource: SurferRuleEvaluationSource;
};

export function createSurferReplacementEvaluationWork(
  sessions: SurferScopedRuleMemorySessionPort,
  experiments: Parameters<typeof requalifySurferReplacement>[1],
  approve: SurferReplacementEvaluationApproval,
  observeEdition: (actor: unknown, target: SurferReplacementEditionTarget) => Promise<SurferRuleEvaluationSource>,
) {
  return {
    async cycle(actor: unknown) {
      const pending = await sessions.withSession(actor, async (session) => {
        const history = await session.readPolicyRequalification?.();
        if (!history) return [];
        const result = [];
        for (const stored of history.artifacts) {
          const payload = stored.payload as { contract?: string };
          if (stored.kind !== 'RULE' || payload.contract !== 'surfer.rule-replacement-memory.v1')
            continue;
          const { prepared } = validateSurferReplacementMemory(payload);
          const evaluation = prepared.futureSource?.basis.sources[0];
          if (!evaluation) continue;
          const head = history.heads.find(({ sourceId }) => sourceId === evaluation.sourceId);
          if (!head || head.readiness !== 'INDEXED' || head.fingerprint === evaluation.fingerprint)
            continue;
          const rule = { artifactId: stored.artifactId, revision: stored.revision, digest: stored.digest };
          const target = {
            rule, sourceId: head.sourceId, sourceVersionId: head.sourceVersionId,
            fingerprint: head.fingerprint,
          };
          const workId = 'replacement-work:' + surferDigest(target).slice(7);
          if (await readSurferRuleWorkEpisode(session, workId + ':reject', rejectionDomain)) continue;
          const witness = prepared.parent.proof.basis.sources[0]!.sourceId;
          if (!await readSurferRuleWorkEpisode(session, workId, workDomain))
            await writeSurferRuleWorkEpisode(session, workId, workDomain,
              { ...target, state: 'WAITING_APPROVAL' }, history.ownerScope, witness);
          result.push({ workId, target, witness, scope: history.ownerScope, snapshotId: history.snapshot.snapshotId });
        }
        return result;
      });
      for (const { workId, target, witness, scope, snapshotId } of pending) {
        if (!await approve(target)) continue;
        const planId = 'replacement-plan:' + surferDigest({ workId, snapshotId }).slice(7);
        try {
          const plan = await sessions.withSession(actor, async (session) => {
            const saved = await readSurferRuleWorkEpisode<Plan>(session, planId, planDomain);
            if (saved) return saved;
            return null;
          }) ?? await (async () => {
            const evaluationSource = await observeEdition(actor, target);
            return sessions.withSession(actor, async (session) => {
              const saved = await readSurferRuleWorkEpisode<Plan>(session, planId, planDomain);
              if (saved) return saved;
              const next: Plan = {
                schemaVersion: '1.0.0', contract: 'surfer.replacement-reevaluation.v1',
                expectedArtifact: target.rule, expectedActiveSnapshotId: snapshotId, evaluationSource,
              };
              if (evaluationSource.basis.sources[0]?.fingerprint !== target.fingerprint)
                throw surferFailure('Approved edition changed during preparation.');
              await writeSurferRuleWorkEpisode(session, planId, planDomain, next, scope, witness);
              return next;
            });
          })();
          if (!await approve(target)) continue;
          const result = await requalifySurferReplacement(sessions, experiments, actor, plan, () => approve(target));
          if (result.status === 'PUBLISHED') return { status: 'COMPLETED', workId, result } as const;
          await reject(workId, witness, scope, 'EVALUATION_REJECTED', result.receipt.correct);
        } catch (error) {
          if (error instanceof ShotgunError && error.code === 'STALE_VERSION') continue;
          if (!(error instanceof ShotgunError) || error.code !== 'VALIDATION_ERROR') throw error;
          await reject(workId, witness, scope, 'INVALID_EDITION');
        }
      }
      return pending.length ? { status: 'BLOCKED' } as const : { status: 'EMPTY' } as const;

      async function reject(
        workId: string, witness: string, scope: Parameters<typeof writeSurferRuleWorkEpisode>[4],
        reason: 'EVALUATION_REJECTED' | 'INVALID_EDITION', correct?: number,
      ) {
        await sessions.withSession(actor, async (session) => {
          const id = workId + ':reject';
          if (!await readSurferRuleWorkEpisode(session, id, rejectionDomain))
            await writeSurferRuleWorkEpisode(session, id, rejectionDomain,
              { reason, ...(correct === undefined ? {} : { correct }) }, scope, witness);
        });
      }
    },
  };
}
