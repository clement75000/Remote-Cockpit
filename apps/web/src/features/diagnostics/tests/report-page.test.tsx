import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, createMemoryRouter, RouterProvider } from 'react-router';
import type { RecordingStatusDto, ReportDto } from '@remote-cockpit/shared';
import { AppProviders } from '../../../app/AppProviders';
import { usePairingStore } from '../../../shared/state/pairing-store';
import { useCaptureStore } from '../../../shared/diagnostics/client-capture';
import { RecordingIndicator } from '../components/RecordingIndicator';
import { ReportPage } from '../components/ReportPage';
import { RouteErrorPage } from '../components/RouteErrorPage';

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
let fetchMock: ReturnType<typeof vi.fn<Fetch>>;
let status: RecordingStatusDto;

const IDLE: RecordingStatusDto = {
  state: 'idle',
  id: null,
  startedAt: null,
  elapsedSeconds: 0,
  sizeBytes: 0,
  startedBy: null,
  stoppedReason: null,
  maxSeconds: 7200,
};
const RECORDING: RecordingStatusDto = {
  ...IDLE,
  state: 'recording',
  id: '2026-12-03T10-00-00',
  startedAt: new Date().toISOString(),
  elapsedSeconds: 5,
  sizeBytes: 4096,
  startedBy: 'Pilot tablet',
};
const REPORT: ReportDto = {
  id: '2026-12-03T10-00-00',
  kind: 'recording',
  createdAt: '2026-12-03T10:05:00.000Z',
  description: 'AP1 does not engage',
  expected: null,
  reportedBy: 'Pilot tablet',
  apiVersion: '0.1.0',
  apiCommit: 'abc1234',
  sizeBytes: 2048,
  digest: {
    durationSeconds: 300,
    aircraft: null,
    simulator: 'mock connected',
    commands: { total: 0, failed: 0, rejected: 0 },
    failedCommands: [],
    http: { errors: 0, serverErrors: 0 },
    serverLog: { warnings: 0, errors: 0 },
    serverMessages: [],
    client: { taps: 0, errors: 0, failedRequests: 0 },
    clientErrors: [],
    notes: 0,
    telemetryGaps: 0,
  },
};

const calls = (path: string, method: string) =>
  fetchMock.mock.calls
    .filter(([url, init]) => url === path && (init?.method ?? 'GET') === method)
    .map(([, init]): unknown => (typeof init?.body === 'string' ? JSON.parse(init.body) : null));

beforeEach(() => {
  usePairingStore.setState({ token: 'tok', deviceId: 'd1' });
  useCaptureStore.setState({ recording: false, pending: [], recentErrors: [] });
  status = IDLE;
  fetchMock = vi.fn<Fetch>((url, init) => {
    const method = init?.method ?? 'GET';
    if (url === '/api/v1/diagnostics/recording' && method === 'GET')
      return Promise.resolve(Response.json(status));
    if (url === '/api/v1/diagnostics/recording' && method === 'POST') {
      status = RECORDING;
      return Promise.resolve(Response.json(status));
    }
    if (url === '/api/v1/diagnostics/recording/notes')
      return Promise.resolve(new Response(null, { status: 204 }));
    if (url === '/api/v1/diagnostics/reports' && method === 'GET')
      return Promise.resolve(Response.json({ reports: [] }));
    if (url === '/api/v1/diagnostics/reports' && method === 'POST') {
      status = IDLE;
      return Promise.resolve(Response.json(REPORT, { status: 201 }));
    }
    return Promise.reject(new TypeError('no network in tests'));
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const renderPage = () =>
  render(
    <AppProviders queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/settings/report']}>
        <RecordingIndicator />
        <Routes>
          <Route path="/settings/report" element={<ReportPage />} />
        </Routes>
      </MemoryRouter>
    </AppProviders>,
  );

describe('Settings › Report a problem', () => {
  it('records, takes a note, and turns the recording into a report with its GitHub issue', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Start recording' }));
    expect(await screen.findByText(/Recording for/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Recording a problem/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'This button did nothing' }));
    await waitFor(() => {
      expect(calls('/api/v1/diagnostics/recording/notes', 'POST')).toEqual([
        { text: 'This button did nothing' },
      ]);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Stop and report' }));
    fireEvent.change(screen.getByRole('textbox', { name: /What went wrong/ }), {
      target: { value: 'AP1 does not engage' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create the report' }));

    const issue = await screen.findByRole('link', { name: /Open the GitHub issue/ });
    const url = new URL(issue.getAttribute('href') ?? '');
    expect(url.hostname).toBe('github.com');
    expect(url.searchParams.get('template')).toBe('in-app-report.yml');
    expect(issue.getAttribute('target')).toBe('_blank');
    expect(calls('/api/v1/diagnostics/reports', 'POST')[0]).toMatchObject({
      description: 'AP1 does not engage',
      context: { type: 'context' },
    });
    expect(screen.getByRole('button', { name: /Download the report/ })).toBeTruthy();
  });

  it('reports without recording, with this device recent errors', async () => {
    useCaptureStore.setState({
      recentErrors: [
        {
          t: new Date().toISOString(),
          type: 'error',
          source: 'window',
          message: 'boom',
          route: '/',
        },
      ],
    });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Report without recording' }));
    fireEvent.change(screen.getByRole('textbox', { name: /What went wrong/ }), {
      target: { value: 'The map is blank' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create the report' }));
    await screen.findByRole('link', { name: /Open the GitHub issue/ });
    expect(calls('/api/v1/diagnostics/reports', 'POST')[0]).toMatchObject({
      description: 'The map is blank',
      recentErrors: [{ message: 'boom' }],
    });
  });
});

describe('a page that crashes', () => {
  it('shows the error and offers to report it', async () => {
    const Crash = () => {
      throw new Error('kaboom');
    };
    const router = createMemoryRouter(
      [{ path: '/', element: <Crash />, errorElement: <RouteErrorPage /> }],
      { initialEntries: ['/'] },
    );
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <AppProviders queryClient={new QueryClient()}>
        <RouterProvider router={router} />
      </AppProviders>,
    );
    expect(await screen.findByText(/This page stopped working: kaboom/)).toBeTruthy();
    expect(useCaptureStore.getState().recentErrors[0]).toMatchObject({
      source: 'react',
      message: 'Error: kaboom',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Report this problem' }));
    expect(
      screen.getByRole<HTMLTextAreaElement>('textbox', { name: /What went wrong/ }).value,
    ).toContain('kaboom');
  });
});
