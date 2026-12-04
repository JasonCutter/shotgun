import { ShotgunError } from '../../../packages/contracts/src/errors.js';
import {
  assertSurferJson,
  surferDigest,
  surferFailure,
} from '../../../packages/contracts/src/surfer-learning.js';
import type {
  SurferPolicyEvaluation,
  SurferPolicyEvaluationTarget,
  SurferPolicyRuleEvaluator,
} from '../../../packages/contracts/src/surfer-policy-rule-work.js';
import type {
  SurferScopedRuleMemorySession,
  SurferScopedRuleMemorySessionPort,
} from '../../../packages/contracts/src/surfer-rule-memory.js';
import { requalifyPolicyRules, verifyPolicyReplacement } from './policy-rule-batch.js';
import { affectedPolicyRules, checkPolicyPredecessor } from './policy-rule-requalification.js';

const preparation = 'surfer.policy-rule-work.v1';
const checkpoint = 'surfer.policy-rule-evaluation.v1';
const completion = 'surfer.policy-rule-work-completion.v1';
const hash = /^sha256:[a-f0-9]{64}$/u;
type History = NonNullable<
  Awaited<ReturnType<NonNullable<SurferScopedRuleMemorySession['readPolicyRequalification']>>>
>;
type Work = {
  workId: string;
  authorityDigest: string;
  profileDigest: string;
  snapshotId: string;
  witnessSourceId: string;
  targets: SurferPolicyEvaluationTarget[];
};
type Evaluation = SurferPolicyEvaluation & { evaluationId: string };
type Completion = { snapshotId: string; snapshotDigest: string; ruleCount: number };
type Result =
  | { status: 'EMPTY' }
  | { status: 'BLOCKED'; workId: string; reason: 'EVALUATION_REJECTED' | 'SUPERSEDED' }
  | ({ status: 'COMPLETED'; workId: string; replayed: boolean } & Completion);

function affectedWork(history: History, profileDigest: string) {
  const parents = affectedPolicyRules(history).sort((a, b) => {
    const left = a.lineage.previous.artifactId;
    const right = b.lineage.previous.artifactId;
    return left < right ? -1 : left > right ? 1 : 0;
  });
  const identity = {
    authorityDigest: surferDigest(history.authority),
    profileDigest,
    snapshotId: history.snapshot.snapshotId,
  };
  const lineages = parents.map(({ lineage }) => lineage);
  if (!lineages.length) return null;
  const witnessSourceId = parents[0]!.payload.proof.basis.sources[0]?.sourceId;
  if (!witnessSourceId) throw surferFailure('Policy work requires a retained development Source.');
  const workId = 'policy-work:' + surferDigest({ ...identity, lineages, witnessSourceId }).slice(7);
  const work: Work = {
    ...identity,
    workId,
    witnessSourceId,
    targets: lineages.map((lineage) => ({
      lineage,
      evaluationId:
        'policy-evaluation:' + surferDigest({ workId, parent: lineage.previous }).slice(7),
    })),
  };
  return { work, parents, ownerScope: history.ownerScope };
}

export async function readSurferRuleWorkEpisode<T>(session: SurferScopedRuleMemorySession, id: string, domain: string) {
  const commit = await session.findCommit(id);
  if (!commit) return null;
  if (commit.subjectKind !== 'ARTIFACT' || commit.subjectId !== id || commit.revision !== 1)
    throw surferFailure('Policy work record identity differs.');
  const artifact = await session.readArtifact({
    artifactId: id,
    revision: 1,
    digest: commit.digest,
  });
  if (artifact.kind !== 'EPISODE' || artifact.domain !== domain)
    throw surferFailure('Policy work record has a different contract.');
  return artifact.payload as unknown as T;
}

export async function writeSurferRuleWorkEpisode(
  session: SurferScopedRuleMemorySession,
  id: string,
  domain: string,
  payload: Record<string, unknown>,
  ownerScope: History['ownerScope'],
  witnessSourceId: string,
) {
  // Bind workflow records to retained development evidence. Policy editions are checked separately.
  const { basis } = await session.capture({
    schemaVersion: '2.0.0',
    sourceIds: [witnessSourceId],
    artifacts: [],
    queries: [{ kind: 'EXPLICIT_SOURCE_SET', sourceIds: [witnessSourceId] }],
  });
  const time = basis.readWatermark.observedAt;
  await session.commit({
    schemaVersion: '2.0.0',
    basis,
    command: {
      action: 'APPEND_ARTIFACT',
      operationId: id,
      expectedRevision: null,
      draft: {
        schemaVersion: '1.0.0',
        artifactId: id,
        revision: 1,
        kind: 'EPISODE',
        origin: 'EXPERIENCE',
        domain,
        scope: ownerScope,
        createdAt: time,
        observedAt: time,
        producer: {
          engineRevision: domain,
          modelRevision: 'NONE_METADATA_ONLY',
          policyRevision: basis.authority.policyRevision,
          executionId: surferDigest(payload),
        },
        payloadSchema: 'surfer.opaque.v1',
        payload,
        basis: basis.coreBasis,
      },
    },
  });
}

const readEpisode = readSurferRuleWorkEpisode;
const writeEpisode = writeSurferRuleWorkEpisode;

function decodeEvaluation(input: unknown): SurferPolicyEvaluation {
  assertSurferJson(input);
  const candidate = input as SurferPolicyEvaluation | null;
  if (
    candidate?.status === 'QUALIFIED' &&
    Object.keys(candidate).sort().join(',') === 'proofId,status' &&
    typeof candidate.proofId === 'string' &&
    hash.test(candidate.proofId)
  )
    return { status: candidate.status, proofId: candidate.proofId };
  if (candidate?.status === 'REJECTED' && Object.keys(candidate).join(',') === 'status')
    return { status: 'REJECTED' };
  throw surferFailure('Invalid policy evaluation decision.');
}

/** Prepares current Source work and resumes it using checkpoints owned by the existing knowledge store. */
export class SurferPolicyRuleWork {
  private readonly profileDigest: string;

  constructor(
    private readonly sessions: SurferScopedRuleMemorySessionPort,
    private readonly evaluator: SurferPolicyRuleEvaluator,
  ) {
    this.profileDigest = evaluator.profileDigest;
    if (typeof this.profileDigest !== 'string' || !hash.test(this.profileDigest))
      throw surferFailure('Policy work requires a fixed evaluator profile.');
  }

  private inspect(session: SurferScopedRuleMemorySession) {
    if (!session.readPolicyRequalification)
      throw surferFailure('Policy work is unavailable for this storage owner.');
    return session.readPolicyRequalification();
  }

  prepare(actor: unknown) {
    return this.sessions.withSession(actor, async (session) => {
      const history = await this.inspect(session);
      if (!history) return null;
      const current = affectedWork(history, this.profileDigest);
      if (!current) return null;
      const { work } = current;
      const existing = await readEpisode<Work>(session, work.workId, preparation);
      if (!existing) {
        for (const parent of current.parents)
          await checkPolicyPredecessor(session, actor, parent.payload);
        await writeEpisode(
          session,
          work.workId,
          preparation,
          work,
          current.ownerScope,
          work.witnessSourceId,
        );
      } else if (surferDigest(existing) !== surferDigest(work))
        throw surferFailure('Prepared policy work differs.');
      return { workId: work.workId, targets: work.targets.length, replayed: existing !== null };
    });
  }

  async cycle(actor: unknown): Promise<Result> {
    const ready = await this.prepare(actor);
    return ready ? this.resume(actor, ready.workId) : { status: 'EMPTY' };
  }

  async resume(actor: unknown, workId: string): Promise<Result> {
    if (typeof workId !== 'string' || !/^policy-work:[a-f0-9]{64}$/u.test(workId))
      throw surferFailure('Invalid prepared policy work ID.');
    while (true) {
      const step = await this.sessions.withSession(actor, async (session) => {
        const history = await this.inspect(session);
        const work = await readEpisode<Work>(session, workId, preparation);
        if (!work || work.workId !== workId || work.profileDigest !== this.profileDigest)
          throw surferFailure('Prepared policy work is unavailable for this evaluator.');
        const saved = await readEpisode<Completion>(session, workId + ':complete', completion);
        if (saved)
          return { result: { status: 'COMPLETED', workId, ...saved, replayed: true } } as const;
        const current = history && affectedWork(history, this.profileDigest);
        if (!current || surferDigest(work) !== surferDigest(current.work))
          return { result: { status: 'BLOCKED', workId, reason: 'SUPERSEDED' } } as const;
        const replacements = [];
        for (const [index, target] of work.targets.entries()) {
          const stored = await readEpisode<Evaluation>(session, target.evaluationId, checkpoint);
          if (!stored) {
            await checkPolicyPredecessor(session, actor, current.parents[index]!.payload);
            return { target } as const;
          }
          if (stored.evaluationId !== target.evaluationId)
            throw surferFailure('Policy checkpoint belongs to another evaluation.');
          const { evaluationId: _, ...decision } = stored;
          const decoded = decodeEvaluation(decision);
          if (decoded.status === 'REJECTED')
            return {
              result: { status: 'BLOCKED', workId, reason: 'EVALUATION_REJECTED' },
            } as const;
          replacements.push({ policyParent: target.lineage.previous, proofId: decoded.proofId });
        }
        const published = await requalifyPolicyRules(
          { withSession: (_actor, apply) => apply(session) },
          this.evaluator.proofs,
          actor,
          {
            schemaVersion: '1.0.0',
            contract: 'surfer.policy-rule-requalification-batch.v1',
            operationId: workId,
            expectedActiveSnapshotId: work.snapshotId,
            replacements,
          },
        );
        const receipt = {
          snapshotId: published.snapshotId,
          snapshotDigest: published.snapshotDigest,
          ruleCount: published.artifacts.length,
        };
        await writeEpisode(
          session,
          workId + ':complete',
          completion,
          receipt,
          current.ownerScope,
          work.witnessSourceId,
        );
        return { result: { status: 'COMPLETED', workId, ...receipt, replayed: false } } as const;
      });
      if (step.result) return step.result;

      // The registered evaluator uses this stable ID to resume its own durable execution/holdout.
      const target = step.target;
      const decision = decodeEvaluation(
        await this.evaluator.evaluate(actor, structuredClone(target)),
      );
      await this.sessions.withSession(actor, async (session) => {
        const history = await this.inspect(session);
        const current = history && affectedWork(history, this.profileDigest);
        if (current?.work.workId !== workId) return;
        const expected = { evaluationId: target.evaluationId, ...decision };
        const saved = await readEpisode<Evaluation>(session, target.evaluationId, checkpoint);
        if (saved) {
          if (surferDigest(saved) !== surferDigest(expected))
            throw new ShotgunError({
              code: 'REVISION_CONFLICT',
              safeMessage: 'Policy evaluation replay differs.',
              module: 'surfer.learning',
              operation: 'checkpoint-policy-evaluation',
            });
          return;
        }
        if (decision.status === 'QUALIFIED') {
          const parent = current.parents.find(
            ({ lineage }) => lineage.previous.artifactId === target.lineage.previous.artifactId,
          );
          if (!parent) throw surferFailure('Policy evaluation target changed.');
          await verifyPolicyReplacement(
            session,
            actor,
            this.evaluator.proofs,
            parent,
            decision.proofId,
          );
        }
        await writeEpisode(
          session,
          target.evaluationId,
          checkpoint,
          expected,
          current.ownerScope,
          current.work.witnessSourceId,
        );
      });
    }
  }
}
