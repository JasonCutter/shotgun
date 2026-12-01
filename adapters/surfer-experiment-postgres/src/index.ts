import type { Pool } from 'pg';
import type {
  SurferExperimentClaim,
  SurferExperimentReceipt,
  SurferExperimentReservation,
  SurferExperimentStorePort,
} from '../../../packages/contracts/src/surfer-experiment.js';
import { surferFailure } from '../../../packages/contracts/src/surfer-learning.js';

type Record = {
  selection_key: string;
  meaning_digest: string;
  state: 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'OUTCOME_UNKNOWN';
  receipt: SurferExperimentReceipt | null;
};

/** One project per store. An uncertain or failed write never frees a holdout. */
export class PostgresSurferExperimentStore implements SurferExperimentStorePort {
  constructor(
    private readonly pool: Pick<Pool, 'query'>,
    private readonly projectId: string,
  ) {}

  private async find(experimentId: string) {
    const result = await this.pool.query<Record>(
      `SELECT selection_key, meaning_digest, state, receipt
       FROM frontend_ask.surfer_inspection_experiments WHERE project_id=$1 AND experiment_id=$2`,
      [this.projectId, experimentId],
    );
    return result.rows[0];
  }

  async readCompleted(experimentId: string) {
    if (!experimentId.length || experimentId.length > 256)
      throw surferFailure('Invalid completed experiment reference.');
    const row = await this.find(experimentId);
    return row?.state === 'SUCCEEDED' ? row.receipt : null;
  }

  async claim(input: SurferExperimentReservation): Promise<SurferExperimentClaim> {
    const inserted = await this.pool.query(
      `INSERT INTO frontend_ask.surfer_inspection_experiments
         (project_id, experiment_id, selection_key, meaning_digest, state)
       VALUES ($1,$2,$3,$4,'RUNNING') ON CONFLICT DO NOTHING`,
      [this.projectId, input.experimentId, input.selectionKey, input.meaningDigest],
    );
    if (inserted.rowCount) return { state: 'CLAIMED' };
    const row = await this.find(input.experimentId);
    if (!row)
      throw surferFailure(
        'This holdout partition has already been reserved; create a new evaluation generation.',
      );
    if (row.meaning_digest !== input.meaningDigest || row.selection_key !== input.selectionKey)
      throw surferFailure('Experiment idempotency key was reused with different input.');
    return row.state === 'SUCCEEDED'
      ? { state: 'COMPLETED', receipt: row.receipt! }
      : { state: row.state };
  }

  private async settle(
    input: SurferExperimentReservation,
    state: 'SUCCEEDED' | 'FAILED' | 'OUTCOME_UNKNOWN',
    receipt: SurferExperimentReceipt | null,
  ) {
    return this.pool.query(
      `UPDATE frontend_ask.surfer_inspection_experiments SET state=$5, receipt=$6::jsonb
       WHERE project_id=$1 AND experiment_id=$2 AND selection_key=$3 AND meaning_digest=$4 AND state='RUNNING'`,
      [this.projectId, input.experimentId, input.selectionKey, input.meaningDigest, state, receipt],
    );
  }

  async complete(input: SurferExperimentReservation, receipt: SurferExperimentReceipt) {
    if (
      receipt.experimentId !== input.experimentId ||
      !(await this.settle(input, 'SUCCEEDED', receipt)).rowCount
    )
      throw surferFailure('Invalid experiment completion.');
  }

  async fail(input: SurferExperimentReservation, state: 'FAILED' | 'OUTCOME_UNKNOWN') {
    if ((await this.settle(input, state, null)).rowCount) return;
    const row = await this.find(input.experimentId);
    if (
      row &&
      (row.selection_key !== input.selectionKey || row.meaning_digest !== input.meaningDigest)
    )
      throw surferFailure('Experiment idempotency key was reused with different input.');
  }
}
