import { requireTestDatabaseTarget } from '../../scripts/database-target-guard.js';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { PostgresVPAskEvidenceSearch } from '../../adapters/vp-knowledge-postgres/src/ask-evidence-search.js';
import {
  answerCitations,
  createVPFullApplicationFixture,
  waitForProduct,
} from '../helpers/vp-full-application-fixture.js';

const root = '.data/surfer-turn-01-inspections';
const manifestSha256 = '33d7ff97db512704bdcdbe884d8a9a7e8ce6e759154b8cc174bc416bad9daa2c';
const hash = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex');
type Inspection = {
  caseId: string;
  inspectionDate: string;
  inspectionType: string;
  score: number;
  observedGrade?: string;
};

it.skipIf(process.env.SHOTGUN_TURN_01_VP_BASELINE !== '1')(
  'measures legacy VP retrieval and citations on the frozen inspections in the isolated product',
  async () => {
    await requireTestDatabaseTarget();
    const manifestBytes = await readFile(root + '/freeze-manifest.json');
    expect(hash(manifestBytes)).toBe(manifestSha256);
    const manifest = JSON.parse(manifestBytes.toString('utf8')) as {
      artifactSha256: Record<string, string>;
    };
    const readInspections = async (name: string) => {
      const content = await readFile(root + '/' + name);
      expect(hash(content)).toBe(manifest.artifactSha256[name]);
      return JSON.parse(content.toString('utf8')) as Inspection[];
    };
    const development = await readInspections('learner/development.json');
    const blind = (await readInspections('evaluation/locked-inputs.json'))[0]!;
    expect(Object.hasOwn(blind, 'observedGrade')).toBe(false);
    expect(Object.hasOwn(blind, 'observedOutcome')).toBe(false);
    const publishedCases = ['A', 'B', 'C'].map((grade) => {
      const row = development.find(({ observedGrade }) => observedGrade === grade);
      expect(row).toBeDefined();
      return row!;
    });
    const fixture = await createVPFullApplicationFixture();
    const samples = [];
    try {
      const search = new PostgresVPAskEvidenceSearch(fixture.pool);
      for (const row of [...publishedCases, blind]) {
        const identifier = row.caseId.replace('-', '');
        const text = `${identifier} records an official inspection on ${row.inspectionDate} with inspection type ${row.inspectionType} and a score of ${row.score} points${row.observedGrade ? ` and recorded grade ${row.observedGrade}` : ''}.`;
        const stored = await fixture.submit(text, row.caseId + '.txt');
        const evidence = await waitForProduct(async () => {
          const result = await fixture.pool.query<{ evidence_id: string }>(
            'SELECT evidence_id::text FROM vp.current_assertions WHERE project_id=$1 AND source_version_id=$2',
            [fixture.projectId, stored.sourceVersionId],
          );
          return result.rowCount ? result.rows.map((record) => record.evidence_id) : undefined;
        }, 'the published VP assertion for ' + row.caseId);
        const result = await search.search({
          projectId: fixture.projectId,
          question: identifier,
          accessScope: ['owner'],
          authorizedSensitivities: ['public', 'internal', 'private', 'restricted'],
          limit: 12,
        });
        const run = await fixture.ask(identifier);
        samples.push({
          caseId: row.caseId,
          mode: row.observedGrade ? 'RECORDED_GRADE_LOOKUP' : 'GRADE_REDACTED',
          state: run.state,
          observedGrade: row.observedGrade ?? null,
          retrieved: result.evidenceIds.some((id) => evidence.includes(id)),
          cited: answerCitations(run).some(({ evidenceId }) => evidence.includes(evidenceId)),
          sourceTextHasGrade: /recorded grade [ABC]/u.test(text),
        });
      }
      fixture.assertNoLiveEgress();
    } finally {
      await fixture.cleanup();
    }
    expect(samples.every((sample) => sample.state === 'SUCCEEDED')).toBe(true);
    expect(samples.every((sample) => sample.retrieved && sample.cited)).toBe(true);
    expect(samples.map((sample) => sample.sourceTextHasGrade)).toEqual([true, true, true, false]);
    await writeFile(
      root + '/baseline-result.json',
      JSON.stringify({ manifestSha256, transport: 'STUB', modelQuality: null, samples }, null, 2) +
        '\n',
    );
  },
  150_000,
);
