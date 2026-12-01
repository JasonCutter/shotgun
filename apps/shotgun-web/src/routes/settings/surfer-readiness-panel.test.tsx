import { render, screen, waitFor, act, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { QueryClient } from '@tanstack/react-query';
import { describe, it, expect, vi, afterEach } from 'vitest';
import type {
  SurferReadinessClient,
  SurferReadiness,
  GlobalShellView,
  ShotgunApiClient,
  AISettingsReadModel,
} from '@shotgun/api-client';
import { SurferReadinessPanel } from './surfer-readiness-panel.js';
import { AIWorkspace } from './ai-workspace.js';
import { AppProviders } from '../../app/providers.js';
import { createSessionCycleState } from '../../session/session-query.js';
const data = (state: SurferReadiness['state'] = 'PROFILE_CONNECTED'): SurferReadiness => ({
  schemaVersion: '1.0.0',
  state,
});
const fixture = () => ({
  inspect: vi.fn<SurferReadinessClient['inspect']>().mockResolvedValue(data()),
});
const mount = (client: SurferReadinessClient, key = 'scope', processingEnabled = true) => (
  <MemoryRouter>
    <SurferReadinessPanel key={key} client={client} processingEnabled={processingEnabled} />
  </MemoryRouter>
);
afterEach(() => vi.unstubAllGlobals());
describe('Surfer execution settings metadata UI', () => {
  it('loads only on explicit click and shows connected profile without an activation action', async () => {
    const c = fixture();
    render(mount(c));
    expect(c.inspect).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: '실행 설정 확인' }));
    expect(await screen.findByText('실행 프로필 연결 확인')).toBeVisible();
    expect(screen.getByText(/모델을 호출하거나 실행을 시작하지/)).toBeVisible();
    expect(screen.queryByRole('button', { name: /활성화|등록|재개/ })).not.toBeInTheDocument();
  });
  it('explains missing,changed,revoked,expired and separately managed settings', async () => {
    const c = fixture(),
      view = render(mount(c));
    for (const [state, label] of [
      ['NOT_CONFIGURED', '실행 설정 필요'],
      ['CONFIGURATION_CHANGED', 'AI 설정 변경 확인 필요'],
      ['CREDENTIAL_UNAVAILABLE', 'AI 자격 확인 필요'],
      ['ACCOUNT_REVIEW_REQUIRED', '계정 등록 확인 필요'],
      ['RUN_EXPIRED', '실행 기간 만료'],
      ['EXTERNAL_EXECUTION', '별도 서버 설정 사용 중'],
      ['UNAVAILABLE', '상태 확인 불가'],
    ] as const) {
      c.inspect.mockResolvedValue(data(state));
      view.rerender(mount(c, state));
      await userEvent.click(screen.getByRole('button', { name: '실행 설정 확인' }));
      expect(await screen.findByText(label)).toBeVisible();
    }
  });
  it('keeps the automatic processing switch separate from a connected profile', async () => {
    const c = fixture();
    render(mount(c, 'off', false));
    expect(screen.getByText(/AI 자동 처리가 꺼져/)).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: '실행 설정 확인' }));
    expect(await screen.findByText('실행 프로필 연결 확인')).toBeVisible();
  });
  it('prevents duplicate requests and aborts on close without displaying late success', async () => {
    const c = fixture();
    let resolve!: (v: SurferReadiness) => void;
    c.inspect.mockImplementation(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    );
    render(mount(c));
    fireEvent.click(screen.getByRole('button', { name: '실행 설정 확인' }));
    fireEvent.click(screen.getByRole('button', { name: '확인 중…' }));
    expect(c.inspect).toHaveBeenCalledTimes(1);
    const signal = c.inspect.mock.calls[0]![0]!;
    await userEvent.click(screen.getByRole('button', { name: '닫기' }));
    expect(signal.aborted).toBe(true);
    await act(async () => resolve(data()));
    expect(screen.queryByText('실행 프로필 연결 확인')).not.toBeInTheDocument();
  });
  it('drops a previous principal/session/project/access result after identity remount', async () => {
    const c = fixture();
    let resolve!: (v: SurferReadiness) => void;
    c.inspect.mockImplementation(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    );
    const view = render(mount(c, 'owner-a'));
    fireEvent.click(screen.getByRole('button', { name: '실행 설정 확인' }));
    const signal = c.inspect.mock.calls[0]![0]!;
    view.rerender(mount(c, 'owner-b'));
    expect(signal.aborted).toBe(true);
    await act(async () => resolve(data()));
    expect(screen.queryByText('실행 프로필 연결 확인')).not.toBeInTheDocument();
    expect(c.inspect).toHaveBeenCalledTimes(1);
  });
  it('clears a prior successful state on refresh failure without rendering server error text', async () => {
    const c = fixture();
    render(mount(c));
    await userEvent.click(screen.getByRole('button', { name: '실행 설정 확인' }));
    await screen.findByText('실행 프로필 연결 확인');
    c.inspect.mockRejectedValue(Error('postgres://private-secret'));
    await userEvent.click(screen.getByRole('button', { name: '새로 확인' }));
    await screen.findByRole('alert');
    expect(screen.queryByText('실행 프로필 연결 확인')).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain('private-secret');
  });
  it('does not let a cancelled request overwrite a newer explicit inspection', async () => {
    const c = fixture();
    let resolve!: (v: SurferReadiness) => void;
    c.inspect
      .mockImplementationOnce(
        () =>
          new Promise((r) => {
            resolve = r;
          }),
      )
      .mockResolvedValueOnce(data('CONFIGURATION_CHANGED'));
    render(mount(c));
    fireEvent.click(screen.getByRole('button', { name: '실행 설정 확인' }));
    await userEvent.click(screen.getByRole('button', { name: '닫기' }));
    await userEvent.click(screen.getByRole('button', { name: '실행 설정 확인' }));
    await screen.findByText('AI 설정 변경 확인 필요');
    await act(async () => resolve(data()));
    expect(screen.getByText('AI 설정 변경 확인 필요')).toBeVisible();
    expect(screen.queryByText('실행 프로필 연결 확인')).not.toBeInTheDocument();
  });
  it('clears a shown result for changed settings and never polls or probes a model', async () => {
    const c = fixture(),
      view = render(mount(c, 'revision-1'));
    await userEvent.click(screen.getByRole('button', { name: '실행 설정 확인' }));
    await screen.findByText('실행 프로필 연결 확인');
    view.rerender(mount(c, 'revision-2'));
    expect(screen.queryByText('실행 프로필 연결 확인')).not.toBeInTheDocument();
    expect(c.inspect).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('link', { name: '자료 처리 상태 보기' })).toHaveAttribute(
      'href',
      '/sources',
    );
  });
  it('connects the panel to current owner AI settings and rejects a foreign settings response', async () => {
    const session = {
      apiVersion: '2.0.0',
      principal: { id: 'p', actor: { type: 'user', id: 'p' }, authenticationMethod: 'session' },
      activeProject: { id: 'project' },
      accessibleProjects: [{ id: 'project', isOwner: true }],
      session: { expiresAt: null },
    };
    const shell: GlobalShellView = {
      schemaVersion: '1.0.0',
      principalId: 'p',
      sessionId: 's',
      activeProject: { id: 'project', label: 'Project', sensitivityClearance: 'private' },
      accessibleProjects: [
        { id: 'project', label: 'Project', sensitivityClearance: 'private', isOwner: true },
      ],
      navigation: [],
      features: [],
      readiness: [],
      background: { activeCount: 0, failedCount: 0 },
      notifications: { unreadCount: 0, presentationRevision: '1' },
      projectionRevision: '1',
      fetchedAt: '2026-11-03T00:00:00.000Z',
      accessRevision: '1',
      policyContextRevision: '1',
    };
    const settings = {
      projectId: 'project',
      mode: 'UNCONFIGURED',
      defaultProviderId: 'deepseek',
      providers: [],
      credentialStatuses: [],
      privacy: [],
      vaultAvailability: { state: 'AVAILABLE', keyVersion: 'fixture' },
      legacyGeminiCredentialConfigured: false,
    } as AISettingsReadModel;
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
      api = {
        getSession: vi.fn().mockResolvedValue(session),
        getAISettings: vi.fn().mockResolvedValue(settings),
      } as unknown as ShotgunApiClient;
    const router = createMemoryRouter(
      [
        {
          path: '/',
          element: <Outlet context={{ shell, requestConfirmation: vi.fn() }} />,
          children: [{ path: 'settings/ai', element: <AIWorkspace /> }],
        },
      ],
      { initialEntries: ['/settings/ai'] },
    );
    render(
      <AppProviders
        runtime={{
          apiClient: api,
          queryClient: client,
          sessionCycleState: createSessionCycleState(),
        }}
      >
        <RouterProvider router={router} />
      </AppProviders>,
    );
    expect(await screen.findByRole('region', { name: '서퍼 실행 설정' })).toBeVisible();
    await act(async () => {
      client.setQueryData(
        ['settings', 'ai', 'project'],
        { ...settings, projectId: 'other' },
        { updatedAt: Date.now() + 1 },
      );
    });
    // A server response for a different project must not keep the current owner panel.
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: '서퍼 실행 설정' })).not.toBeInTheDocument(),
    );
    client.clear();
  });
});
