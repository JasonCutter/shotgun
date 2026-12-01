import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import type {
  SurferGuidedCatalog,
  SurferGuidedAnswer,
  SurferMemoryClient,
} from '@shotgun/api-client';
import { SurferMemoryPanel } from './surfer-memory-panel.js';

const catalog: SurferGuidedCatalog = {
  schemaVersion: '1.0.0',
  status: 'READY',
  snapshot: { snapshotId: 'private-snapshot', digest: 'sha256:catalog' },
  items: [
    {
      memory: { artifactId: 'private-memory', revision: 1, digest: 'sha256:memory' },
      subject: '장치 A',
      operation: '점검',
      applySupported: true,
      dateRequired: true,
      fields: [
        { predicateId: 'measure1', quote: '온도가 38°C 이상', type: 'NUMBER', unit: '°C' },
        { predicateId: 'exception1', quote: '정비 중', type: 'BOOLEAN', unit: null },
      ],
    },
  ],
};
const answer: SurferGuidedAnswer = {
  schemaVersion: '1.0.0',
  status: 'ANSWER',
  answers: [
    {
      outcome: 'REQUIRED',
      declaredMode: 'REQUIRED',
      needed: [],
      citations: [
        {
          role: 'ACTION',
          predicateId: 'target',
          sourceId: 's',
          sourceVersionId: 'v',
          revisionId: 'r',
          evidenceId: 'e',
          start: 0,
          end: 9,
          quote: '<script>bad()</script> 원문',
        },
      ],
    },
  ],
  semanticAssessment: 'NOT_EVALUATED',
  execution: 'ADVISORY_NOT_ACTION',
  premisesOrigin: 'CALLER_SUPPLIED_SCENARIO',
  modelCalls: 0,
};
function fixture() {
  return {
    catalog: vi.fn<SurferMemoryClient['catalog']>().mockResolvedValue(structuredClone(catalog)),
    ask: vi.fn<SurferMemoryClient['ask']>().mockResolvedValue(structuredClone(answer)),
  };
}
async function open() {
  await userEvent.click(screen.getByRole('button', { name: '기억으로 확인' }));
  await screen.findByRole('button', { name: '이 조건으로 확인' });
}
describe('Surfer guided memory question UI', () => {
  it('loads only on demand and submits exact decimals, explicit false and a date without authority fields', async () => {
    const client = fixture();
    render(<SurferMemoryPanel client={client} />);
    expect(client.catalog).not.toHaveBeenCalled();
    await open();
    await userEvent.type(screen.getByLabelText('온도가 38°C 이상'), '38.00000000000000001');
    await userEvent.selectOptions(screen.getByLabelText('정비 중'), 'false');
    await userEvent.type(screen.getByLabelText('적용 날짜'), '2026-11-02');
    await userEvent.click(screen.getByRole('button', { name: '이 조건으로 확인' }));
    await screen.findByText('수행 필요');
    expect(client.ask.mock.calls[0]![0]).toEqual({
      schemaVersion: '1.0.0',
      snapshot: catalog.snapshot,
      memory: catalog.items[0]!.memory,
      kind: 'APPLY',
      observations: [
        {
          predicateId: 'measure1',
          value: { type: 'NUMBER', decimal: '38.00000000000000001', unit: '°C' },
        },
        { predicateId: 'exception1', value: { type: 'BOOLEAN', value: false } },
      ],
      atDate: '2026-11-02',
    });
    expect(screen.queryByText('private-snapshot')).not.toBeInTheDocument();
    expect(screen.queryByText('private-memory')).not.toBeInTheDocument();
  });
  it('leaves unknown values absent and recall consumes no scenario premises', async () => {
    const client = fixture();
    render(<SurferMemoryPanel client={client} />);
    await open();
    await userEvent.click(screen.getByRole('button', { name: '이 조건으로 확인' }));
    await waitFor(() => expect(client.ask).toHaveBeenCalled());
    expect(client.ask.mock.calls[0]![0].observations).toEqual([]);
    await userEvent.type(screen.getByLabelText('온도가 38°C 이상'), '39');
    await userEvent.click(screen.getByRole('button', { name: '저장된 내용 보기' }));
    await waitFor(() => expect(client.ask).toHaveBeenCalledTimes(2));
    expect(client.ask.mock.calls[1]![0]).toMatchObject({
      kind: 'RECALL',
      observations: [],
      atDate: null,
    });
  });
  it('clears previous answers on edits and renders source text without executing markup', async () => {
    const client = fixture(),
      { container } = render(<SurferMemoryPanel client={client} />);
    await open();
    await userEvent.click(screen.getByRole('button', { name: '저장된 내용 보기' }));
    await screen.findByText('수행 필요');
    expect(container.querySelector('script')).toBeNull();
    expect(screen.getByText('<script>bad()</script> 원문')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('온도가 38°C 이상'), '40');
    expect(screen.queryByText('수행 필요')).not.toBeInTheDocument();
  });
  it('suppresses a late answer after the panel closes', async () => {
    const client = fixture();
    let complete!: (a: SurferGuidedAnswer) => void;
    client.ask.mockImplementation(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    );
    render(<SurferMemoryPanel client={client} />);
    await open();
    await userEvent.click(screen.getByRole('button', { name: '저장된 내용 보기' }));
    await userEvent.click(screen.getByRole('button', { name: '기억으로 확인' }));
    complete(answer);
    await waitFor(() => expect(screen.queryByText('수행 필요')).not.toBeInTheDocument());
    expect(client.ask.mock.calls[0]![1]?.aborted).toBe(true);
  });
  it('discards old project state and in-flight catalog data on remount', async () => {
    const client = fixture();
    let complete!: (a: SurferGuidedCatalog) => void;
    client.catalog.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    );
    const { rerender } = render(<SurferMemoryPanel key="project-a" client={client} />);
    await userEvent.click(screen.getByRole('button', { name: '기억으로 확인' }));
    rerender(<SurferMemoryPanel key="project-b" client={client} />);
    complete(catalog);
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    await open();
    expect(client.catalog).toHaveBeenCalledTimes(2);
  });
  it('clears protected content after stale/permission failures and requires reloading', async () => {
    const client = fixture();
    client.ask.mockRejectedValue(new Error('private diagnostic'));
    render(<SurferMemoryPanel client={client} />);
    await open();
    await userEvent.click(screen.getByRole('button', { name: '저장된 내용 보기' }));
    await screen.findByRole('alert');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByText('private diagnostic')).not.toBeInTheDocument();
    expect(screen.queryByText('<script>bad()</script> 원문')).not.toBeInTheDocument();
  });
  it('supports unavailable and incompatible memories without silently applying them', async () => {
    const client = fixture();
    client.catalog.mockResolvedValueOnce({
      ...catalog,
      status: 'UNAVAILABLE',
      snapshot: null,
      items: [],
    });
    render(<SurferMemoryPanel client={client} />);
    await userEvent.click(screen.getByRole('button', { name: '기억으로 확인' }));
    await screen.findByText('현재 확인할 수 있는 해석 기억이 없습니다.');
    client.catalog.mockResolvedValue({
      ...catalog,
      items: catalog.items.map((i) => ({ ...i, applySupported: false })),
    });
    await userEvent.click(screen.getByRole('button', { name: '기억 다시 불러오기' }));
    await screen.findByRole('button', { name: '저장된 내용 보기' });
    expect(screen.queryByRole('button', { name: '이 조건으로 확인' })).not.toBeInTheDocument();
  });
  it('shows conflicts and needed premises and rejects exponent notation before transport', async () => {
    const client = fixture();
    client.ask.mockResolvedValue({
      ...answer,
      status: 'CONFLICT',
      answers: [
        {
          ...answer.answers[0]!,
          outcome: 'UNKNOWN',
          needed: [{ predicateId: 'x', quote: '현장 상태', reason: 'MISSING_OBSERVATION' }],
        },
      ],
    });
    render(<SurferMemoryPanel client={client} />);
    await open();
    await userEvent.type(screen.getByLabelText('온도가 38°C 이상'), '3e1');
    await userEvent.click(screen.getByRole('button', { name: '이 조건으로 확인' }));
    await screen.findByRole('alert');
    expect(client.ask).not.toHaveBeenCalled();
    await userEvent.clear(screen.getByLabelText('온도가 38°C 이상'));
    await userEvent.click(screen.getByRole('button', { name: '이 조건으로 확인' }));
    await screen.findByText('저장된 해석이 서로 충돌합니다');
    expect(screen.getByText('추가 확인: 현장 상태')).toBeInTheDocument();
  });
});
