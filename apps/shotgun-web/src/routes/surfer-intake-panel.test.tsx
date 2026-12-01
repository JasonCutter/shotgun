import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, it, expect, vi } from 'vitest';
import type { SurferIntakeClient, SurferIntakeStatusPage } from '@shotgun/api-client';
import { SurferIntakePanel } from './surfer-intake-panel.js';
const jobId = 'intake:' + 'a'.repeat(64),
  uuid = '11111111-1111-4111-8111-111111111111';
const page: SurferIntakeStatusPage = {
  executionConfigured: true,
  items: [
    {
      jobId,
      sourceId: uuid,
      sourceVersionId: uuid,
      revisionId: uuid,
      revision: '9',
      state: 'RUNNING',
      code: null,
      updatedAt: '2026-11-03T00:00:00.000Z',
      recovery: 'AVAILABLE',
    },
  ],
  nextCursor: null,
};
const fixture = () => ({
  status: vi.fn<SurferIntakeClient['status']>().mockResolvedValue(structuredClone(page)),
  resume: vi.fn<SurferIntakeClient['resume']>().mockResolvedValue({ status: 'COMPLETED', jobId }),
});
const mount = (client: SurferIntakeClient, key = 'p', label = '안전 점검 자료') => (
  <MemoryRouter>
    <SurferIntakePanel key={key} client={client} sourceLabels={{ [uuid]: label }} />
  </MemoryRouter>
);
const open = async () => {
  await userEvent.click(screen.getByRole('button', { name: '서퍼 처리 상태' }));
  await screen.findAllByRole('link');
};
describe('Surfer intake status and recovery UI', () => {
  it('loads only on demand and displays a permitted source link without technical authority', async () => {
    const client = fixture();
    render(mount(client));
    expect(client.status).not.toHaveBeenCalled();
    await open();
    expect(screen.getByRole('link', { name: '안전 점검 자료' })).toHaveAttribute(
      'href',
      `/sources/${uuid}?version=${uuid}`,
    );
    expect(screen.getByText(/호출 비용/)).toBeVisible();
    expect(document.body.textContent).not.toContain(jobId);
    expect(client.resume).not.toHaveBeenCalled();
  });
  it('shows the unconfigured execution state without a resume action', async () => {
    const client = fixture();
    client.status.mockResolvedValue({
      ...page,
      executionConfigured: false,
      items: [{ ...page.items[0]!, recovery: 'NOT_CONFIGURED' }],
    });
    render(mount(client));
    await open();
    expect(screen.getByText(/관리자가 실행 설정/)).toBeVisible();
    expect(screen.queryByRole('button', { name: '이어서 처리' })).not.toBeInTheDocument();
  });
  it('keeps UNKNOWN, completed, source changes and mismatched or active leases non-resumable', async () => {
    const client = fixture();
    client.status.mockResolvedValue({
      ...page,
      items: [
        { ...page.items[0]!, state: 'BLOCKED', code: 'OUTCOME_UNKNOWN', recovery: 'UNAVAILABLE' },
        { ...page.items[0]!, jobId: 'b', state: 'COMPLETED', recovery: 'UNAVAILABLE' },
        ...(['WAIT_LEASE', 'SOURCE_CHANGED', 'CONFIGURATION_MISMATCH'] as const).map(
          (recovery, i) => ({ ...page.items[0]!, jobId: 'job' + i, recovery }),
        ),
      ],
    });
    render(mount(client));
    await open();
    expect(screen.getByText(/응답 확인 필요/)).toBeVisible();
    expect(screen.getByText(/결과가 미확정/)).toBeVisible();
    expect(screen.queryByRole('button', { name: '이어서 처리' })).not.toBeInTheDocument();
  });
  it('submits the exact selected revision once and reloads current state after completion', async () => {
    const client = fixture();
    client.status.mockResolvedValueOnce(page).mockResolvedValueOnce({
      ...page,
      items: [{ ...page.items[0]!, state: 'COMPLETED', recovery: 'UNAVAILABLE' }],
    });
    render(mount(client));
    await open();
    await userEvent.click(screen.getByRole('button', { name: '이어서 처리' }));
    await screen.findByText(/기억 등록 완료/);
    expect(client.resume).toHaveBeenCalledWith(
      { jobId, expectedRevision: '9' },
      expect.any(AbortSignal),
    );
    expect(client.resume).toHaveBeenCalledTimes(1);
    expect(client.status).toHaveBeenCalledTimes(2);
  });
  it('removes old recovery buttons after an uncertain response and requires status inspection before another action', async () => {
    const client = fixture();
    client.resume.mockRejectedValue(Error('lost reply'));
    render(mount(client));
    await open();
    await userEvent.click(screen.getByRole('button', { name: '이어서 처리' }));
    await screen.findByRole('alert');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '이어서 처리' })).not.toBeInTheDocument();
    expect(client.status).toHaveBeenCalledTimes(1);
    expect(client.resume).toHaveBeenCalledTimes(1);
    client.status.mockResolvedValue({
      ...page,
      items: [{ ...page.items[0]!, state: 'COMPLETED', recovery: 'UNAVAILABLE' }],
    });
    await userEvent.click(screen.getByRole('button', { name: '상태 다시 확인' }));
    await screen.findByText(/기억 등록 완료/);
    expect(client.resume).toHaveBeenCalledTimes(1);
  });
  it('ignores repeated activation while a recovery is pending', async () => {
    const client = fixture();
    let finish!: (v: { status: 'COMPLETED'; jobId: string }) => void;
    client.resume.mockImplementation(
      () =>
        new Promise((r) => {
          finish = r;
        }),
    );
    render(mount(client));
    await open();
    const button = screen.getByRole('button', { name: '이어서 처리' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(client.resume).toHaveBeenCalledTimes(1);
    await act(async () => {
      finish({ status: 'COMPLETED', jobId });
    });
    await waitFor(() => expect(client.status).toHaveBeenCalledTimes(2));
  });
  it('replaces pages using the server cursor and can return to the newest page', async () => {
    const client = fixture(),
      cursor = { jobId, createdAt: '2026-11-03T00:00:00.123456Z' };
    client.status
      .mockResolvedValueOnce({ ...page, nextCursor: cursor })
      .mockResolvedValueOnce({ ...page, items: [] });
    render(mount(client));
    await open();
    await userEvent.click(screen.getByRole('button', { name: '다음 작업 보기' }));
    await screen.findByText(/표시할 작업이 없습니다/);
    expect(client.status).toHaveBeenLastCalledWith(cursor, expect.any(AbortSignal));
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '상태 다시 확인' }));
    expect(client.status).toHaveBeenLastCalledWith(null, expect.any(AbortSignal));
  });
  it('clears protected labels when refresh fails after access changes', async () => {
    const client = fixture();
    render(mount(client));
    await open();
    client.status.mockRejectedValue(Error('revoked'));
    await userEvent.click(screen.getByRole('button', { name: '상태 다시 확인' }));
    await screen.findByRole('alert');
    expect(screen.queryByText('안전 점검 자료')).not.toBeInTheDocument();
  });
  it('discards a late prior-project response and aborts its request on remount', async () => {
    const client = fixture();
    let finish!: (v: SurferIntakeStatusPage) => void;
    client.status.mockImplementationOnce(
      () =>
        new Promise((r) => {
          finish = r;
        }),
    );
    const view = render(mount(client, 'a'));
    await userEvent.click(screen.getByRole('button', { name: '서퍼 처리 상태' }));
    const signal = client.status.mock.calls[0]![1]!;
    view.rerender(mount(client, 'b'));
    expect(signal.aborted).toBe(true);
    await act(async () => {
      finish(page);
    });
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '서퍼 처리 상태' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });
  it('suppresses a recovery response after closing without submitting another write', async () => {
    const client = fixture();
    let finish!: (v: { status: 'COMPLETED'; jobId: string }) => void;
    client.resume.mockImplementation(
      () =>
        new Promise((r) => {
          finish = r;
        }),
    );
    render(mount(client));
    await open();
    await userEvent.click(screen.getByRole('button', { name: '이어서 처리' }));
    await userEvent.click(screen.getByRole('button', { name: '서퍼 처리 상태' }));
    await act(async () => {
      finish({ status: 'COMPLETED', jobId });
    });
    expect(client.status).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('작업이 완료됐습니다.')).not.toBeInTheDocument();
    expect(client.resume).toHaveBeenCalledTimes(1);
  });
  it('renders source labels as text and displays an empty page without claiming whole-queue completion', async () => {
    const client = fixture(),
      label = '<img src=x onerror=alert(1)>';
    const view = render(mount(client, 'a', label));
    await open();
    expect(screen.getByRole('link', { name: label })).toBeVisible();
    expect(view.container.querySelector('img')).toBeNull();
    client.status.mockResolvedValue({ ...page, items: [] });
    await userEvent.click(screen.getByRole('button', { name: '상태 다시 확인' }));
    await screen.findByText('현재 조회 범위에 표시할 작업이 없습니다.');
    expect(client.resume).not.toHaveBeenCalled();
  });
  it('handles blocked and unconfigured recovery replies by reading current state instead of retrying', async () => {
    const client = fixture();
    client.resume.mockResolvedValue({ status: 'NOT_CONFIGURED' });
    client.status
      .mockResolvedValueOnce(page)
      .mockResolvedValueOnce({ ...page, executionConfigured: false, items: [] });
    render(mount(client));
    await open();
    await userEvent.click(screen.getByRole('button', { name: '이어서 처리' }));
    await screen.findByText('실행 설정이 없어 재개하지 않았습니다.');
    expect(client.resume).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: '이어서 처리' })).not.toBeInTheDocument();
  });
});
