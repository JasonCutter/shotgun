import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import type {
  SurferRuleClient,
  SurferGuidedRuleCatalog,
  SurferGuidedRuleAnswer,
} from '@shotgun/api-client';
import { SurferRulePanel } from './surfer-rule-panel.js';
const catalog: SurferGuidedRuleCatalog = {
  schemaVersion: '1.0.0',
  status: 'READY',
  snapshot: { snapshotId: 'private-snapshot', digest: 's' },
  items: [
    {
      memory: { artifactId: 'private-rule', revision: 1, digest: 'r' },
      description: '점검 조건',
      domain: 'inspection',
      state: 'ACTIVE',
      applySupported: true,
      fields: [
        { name: '정비상태', type: 'BOOLEAN', unit: null, values: [false, true] },
        { name: '온도', type: 'NUMBER', unit: '°C', values: [38, 40] },
        { name: '재질', type: 'TEXT', unit: null, values: ['A', 'B'] },
      ],
    },
  ],
};
const answer: SurferGuidedRuleAnswer = {
  schemaVersion: '1.0.0',
  status: 'ANSWER',
  answers: [
    {
      description: '점검 조건',
      state: 'ACTIVE',
      outcome: 'TRUE',
      reasons: [],
      citations: [
        {
          sourceId: 's',
          sourceVersionId: 'v',
          evidenceId: 'e',
          revisionId: 'r',
          start: 0,
          end: 5,
          quote: '<script>bad()</script> 관측 근거',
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
    catalog: vi.fn<SurferRuleClient['catalog']>().mockResolvedValue(structuredClone(catalog)),
    ask: vi.fn<SurferRuleClient['ask']>().mockResolvedValue(structuredClone(answer)),
  };
}
const open = async () => {
  await userEvent.click(screen.getByRole('button', { name: '학습 규칙 확인' }));
  await screen.findByRole('button', { name: '규칙과 근거 보기' });
};
describe('Learned rule guided UI', () => {
  it('loads only on demand and submits observed indexes including zero instead of raw feature values', async () => {
    const client = fixture();
    render(<SurferRulePanel client={client} />);
    expect(client.catalog).not.toHaveBeenCalled();
    await open();
    await userEvent.selectOptions(screen.getByLabelText('정비상태'), '0');
    await userEvent.selectOptions(screen.getByLabelText('온도'), '1');
    await userEvent.selectOptions(screen.getByLabelText('재질'), '0');
    await userEvent.click(screen.getByRole('button', { name: '선택한 값으로 규칙 확인' }));
    await screen.findByText(/규칙의 결론이 성립합니다/);
    expect(client.ask.mock.calls[0]![0]).toEqual({
      schemaVersion: '1.0.0',
      snapshot: catalog.snapshot,
      memory: catalog.items[0]!.memory,
      kind: 'APPLY',
      values: [
        { name: '정비상태', valueIndex: 0 },
        { name: '온도', valueIndex: 1 },
        { name: '재질', valueIndex: 0 },
      ],
    });
    expect(screen.queryByText('private-rule')).not.toBeInTheDocument();
  });
  it('omits unknown values and consumes no scenario values on recall', async () => {
    const client = fixture();
    render(<SurferRulePanel client={client} />);
    await open();
    await userEvent.click(screen.getByRole('button', { name: '선택한 값으로 규칙 확인' }));
    await waitFor(() => expect(client.ask).toHaveBeenCalled());
    expect(client.ask.mock.calls[0]![0].values).toEqual([]);
    await userEvent.selectOptions(screen.getByLabelText('정비상태'), '1');
    await userEvent.click(screen.getByRole('button', { name: '규칙과 근거 보기' }));
    await waitFor(() => expect(client.ask).toHaveBeenCalledTimes(2));
    expect(client.ask.mock.calls[1]![0]).toMatchObject({ kind: 'RECALL', values: [] });
  });
  it('shows quarantined and withdrawn rules without offering application', async () => {
    const client = fixture();
    client.catalog.mockResolvedValue({
      ...catalog,
      items: catalog.items.map((i) => ({ ...i, state: 'QUARANTINED', applySupported: false })),
    });
    const { rerender } = render(<SurferRulePanel key="a" client={client} />);
    await open();
    expect(screen.getByText('적용 상태: 반례로 적용 보류')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '선택한 값으로 규칙 확인' }),
    ).not.toBeInTheDocument();
    client.catalog.mockResolvedValue({
      ...catalog,
      items: catalog.items.map((i) => ({ ...i, state: 'RETRACTED', applySupported: false })),
    });
    rerender(<SurferRulePanel key="b" client={client} />);
    await open();
    expect(screen.getByText('적용 상태: 철회됨')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: '선택한 값으로 규칙 확인' }),
    ).not.toBeInTheDocument();
  });
  it('clears answers on edits and treats markup in citations as text', async () => {
    const client = fixture(),
      { container } = render(<SurferRulePanel client={client} />);
    await open();
    await userEvent.click(screen.getByRole('button', { name: '규칙과 근거 보기' }));
    await screen.findByText(/규칙의 결론이 성립합니다/);
    expect(screen.getByText('<script>bad()</script> 관측 근거')).toBeInTheDocument();
    expect(container.querySelector('script')).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText('정비상태'), '0');
    expect(screen.queryByText(/규칙의 결론이 성립합니다/)).not.toBeInTheDocument();
  });
  it('aborts and ignores a late result after close or project remount', async () => {
    const client = fixture();
    let complete!: (v: SurferGuidedRuleAnswer) => void;
    client.ask.mockImplementation(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    );
    const { rerender } = render(<SurferRulePanel key="project-a" client={client} />);
    await open();
    await userEvent.click(screen.getByRole('button', { name: '규칙과 근거 보기' }));
    rerender(<SurferRulePanel key="project-b" client={client} />);
    complete(answer);
    await waitFor(() => expect(screen.queryByRole('combobox')).not.toBeInTheDocument());
    expect(client.ask.mock.calls[0]![1]?.aborted).toBe(true);
  });
  it('clears protected fields after a stale/access failure and allows explicit reload', async () => {
    const client = fixture();
    client.ask.mockRejectedValue(new Error('private server diagnostic'));
    render(<SurferRulePanel client={client} />);
    await open();
    await userEvent.click(screen.getByRole('button', { name: '규칙과 근거 보기' }));
    await screen.findByRole('alert');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByText('private server diagnostic')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '규칙 다시 불러오기' }));
    await screen.findByLabelText('정비상태');
  });
  it('shows empty/unavailable and missing-premise states without inventing an answer', async () => {
    const client = fixture();
    client.catalog.mockResolvedValueOnce({
      ...catalog,
      status: 'UNAVAILABLE',
      snapshot: null,
      items: [],
    });
    render(<SurferRulePanel client={client} />);
    await userEvent.click(screen.getByRole('button', { name: '학습 규칙 확인' }));
    await screen.findByText('현재 확인할 수 있는 학습 규칙이 없습니다.');
    await userEvent.click(screen.getByRole('button', { name: '규칙 다시 불러오기' }));
    await screen.findByLabelText('정비상태');
    client.ask.mockResolvedValue({
      ...answer,
      status: 'UNKNOWN',
      answers: [{ ...answer.answers[0]!, outcome: 'UNKNOWN', reasons: ['MISSING_PREMISE:온도'] }],
    });
    await userEvent.click(screen.getByRole('button', { name: '선택한 값으로 규칙 확인' }));
    await screen.findByText('추가 확인: 온도');
    expect(screen.getByText(/정보 또는 검증 범위가 부족/)).toBeInTheDocument();
  });
});
