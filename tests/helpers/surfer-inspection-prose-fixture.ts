import { expect, vi } from 'vitest';
import type { boundedSourceFixture } from './surfer-bounded-source-fixture.js';
import { readSurferInspectionDevelopment } from '../../modules/surfer-learning/src/inspection-development.js';
import { SurferBoundedInductionTrial } from '../../adapters/surfer-document-memory/src/bounded-induction-trial.js';
import { SurferBoundedRuleProofReader } from '../../adapters/surfer-document-memory/src/bounded-rule-proof.js';
import { unicodeLength } from '../../packages/contracts/src/document-evidence.js';
import {
  decodeSurferLearningCase,
  surferDigest,
} from '../../packages/contracts/src/surfer-learning.js';
import type { SurferInductionDatasetPort } from '../../packages/contracts/src/surfer-induction.js';

export async function inspectionProseFixture(
  f: Awaited<ReturnType<typeof boundedSourceFixture>>,
  format: 'paired' | 'split' = 'paired',
) {
  const datasetId = 'inspection:' + f.task.runId;
  const records = Array.from({ length: 16 }, (_, i) => {
    const n = Math.floor(i / 2);
    const t = i % 2 ? 50 + n : 50;
    const h = i % 2 ? 60 : 60 + n;
    const grade = format === 'split' && i % 4 >= 2 ? 'B' : 'A';
    return [
      { id: `A${i}`, temperature: t, humidity: h, grade, outcome: '합격' },
      {
        id: `B${i}`,
        temperature: i % 2 ? t : 49,
        humidity: i % 2 ? 59 : h,
        grade,
        outcome: '불합격',
      },
    ];
  });
  const passages = records.map((observations, i) =>
    observations
      .map(({ id, temperature, humidity, outcome }, j) =>
        (i + j) % 2 === 0
          ? `검사 ${id}에서 온도는 ${temperature} °C, 습도는 ${humidity}%였고 재료 등급은 A였다. 판정은 ${outcome}이었다.`
          : `검사 ${id}의 판정은 ${outcome}이었다. 재료 등급 A, 습도 ${humidity} %, 온도 ${temperature} ℃로 기록했다.`,
      )
      .join('\n'),
  );
  if (format === 'split') {
    for (let i = 0; i < records.length; i++) {
      const observations = records[i]!;
      const previous = records[(i + records.length - 1) % records.length]!;
      passages[i] = [
        ...[...previous]
          .reverse()
          .map(({ id, outcome }) => `검사 ${id}의 판정은 ${outcome}으로 기록했다.`),
        ...[...observations]
          .reverse()
          .map(({ id, grade }) => `검사 ${id}에서는 재료 등급 ${grade}를 사용했다.`),
        ...observations.flatMap(({ id, temperature, humidity }) => [
          `검사 ${id}의 계획값은 온도 ${temperature + 12} °C, 습도 ${humidity - 4}%였다.`,
          `검사 ${id}의 실측값은 온도 ${temperature} °C 및 습도 ${humidity}%였다.`,
        ]),
      ].join('\n');
    }
  }
  const bindPassages = async (sourcePassages: string[]) => {
    const text = sourcePassages.join('\n');
    const stored = await f.actual.source(text);
    const { rootEvidenceId: evidenceId } = await f.sessions.withSnapshotV2(
      f.actual.request,
      async (s) => (await s.readMaterialV2(stored.sourceId)).material,
    );
    let start = 0;
    const selections = sourcePassages.map((passage) => {
      const end = start + unicodeLength(passage);
      const selection = { sourceId: stored.sourceId, evidenceId, start, end, targetUnit: null };
      start = end + 1;
      return selection;
    });
    const view = await f.source.observe(f.actual.request, { schemaVersion: '1.0.0', selections });
    return { stored, text, evidenceId, selections, view };
  };
  const { stored, text, evidenceId, selections, view } = await bindPassages(passages);
  const development = readSurferInspectionDevelopment(datasetId, view);
  expect(development.cases).toHaveLength(32);
  for (const { id, temperature, humidity, grade, outcome } of records.flat()) {
    expect(development.cases.find((row) => row.caseId.endsWith(':' + id))).toMatchObject({
      features: {
        temperature: { value: temperature, unit: 'Cel' },
        humidity: { value: humidity, unit: '%' },
        materialGrade: { value: grade },
      },
      observedOutcome: outcome === '합격',
    });
  }
  const first = development.cases[0]!;
  const heldOut = Array.from({ length: 16 }, (_, i) => {
    const temperature = i < 8 ? 51 + (i % 7) : i < 12 ? 49 : 57 + i;
    const humidity = i < 8 ? 61 + (i % 6) : i < 12 ? 59 - (i - 8) : 59;
    return decodeSurferLearningCase({
      ...first,
      caseId: datasetId + ':locked:' + i,
      eventGroup: datasetId + ':separate-inspection:' + i,
      features: {
        ...first.features,
        temperature: { value: temperature, unit: 'Cel' },
        humidity: { value: humidity, unit: '%' },
      },
      observedOutcome: i < 8,
      witnesses: [
        {
          sourceId: 'authored-holdout',
          sourceVersionId: 'v1',
          evidenceId: 'row:' + i,
          materialDigest: surferDigest([i, temperature, humidity]),
        },
      ],
    });
  });
  const trainingFeatures = new Set(development.cases.map((row) => surferDigest(row.features)));
  expect(heldOut.every((row) => !trainingFeatures.has(surferDigest(row.features)))).toBe(true);
  const descriptor = {
    datasetId,
    revision: 1,
    domain: first.domain,
    scope: first.scope,
    developmentCaseIds: development.cases.map((row) => row.caseId),
    developmentEventGroups: development.cases.map((row) => row.eventGroup),
    partitions: {
      locked: { count: 16, digest: surferDigest(heldOut) },
      future: { count: 0, digest: surferDigest([]) },
    },
  };
  const dataset: SurferInductionDatasetPort = {
    describe: async () => descriptor,
    describeDevelopment: async () => ({
      datasetId,
      revision: 1,
      developmentDigest: surferDigest(development.cases),
    }),
    read: vi.fn(async () => ({
      inputs: heldOut.map(({ observedOutcome: _outcome, ...row }) => row),
      expected: heldOut.map(({ caseId, observedOutcome }) => ({
        caseId,
        outcome: observedOutcome,
      })),
    })),
  };
  const task = { ...f.task, basis: view.basis, selections };
  const { development: _structuredInput, ...options } = f.options;
  const trial = new SurferBoundedInductionTrial({
    ...options,
    inspectionDatasetId: datasetId,
    dataset,
  });
  const proof = new SurferBoundedRuleProofReader(
    { task, development, descriptor },
    f.ledger,
    f.experiments,
  );
  return {
    stored,
    text,
    selections,
    task,
    trial,
    dataset,
    proof,
    heldOut,
    evidenceId,
    bindPassages,
    passages,
  };
}
