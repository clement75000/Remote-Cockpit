import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { QueryClient } from '@tanstack/react-query';
import type { HealthResponse } from '@remote-cockpit/shared';
import { AppProviders } from './AppProviders';
import { routes } from './routes';
import { toConnectionViewModel } from './shell/connection-view-model';
import { formatZulu } from './shell/use-utc-clock';
import { usePreferencesStore } from '../shared/state/preferences-store';
import { useLayoutStore } from '../shared/state/layout-store';

const health: HealthResponse = {
  status: 'ok',
  version: '0.0.0',
  uptimeSeconds: 1,
  simulator: { provider: 'none', connection: 'disconnected' },
};

function renderApp(path = '/') {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <AppProviders queryClient={queryClient}>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return router;
}

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(Response.json(health))),
  );
  usePreferencesStore.setState({ theme: 'dark' });
  useLayoutStore.setState({ lastWorkspace: 'flight-deck' });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AppShell', () => {
  it('offers the four operational workspaces', () => {
    renderApp();
    const nav = screen.getByRole('navigation', { name: 'Workspaces' });
    expect(nav.querySelectorAll('a')).toHaveLength(4);
  });

  it('opens the last used workspace and remembers new ones', async () => {
    useLayoutStore.setState({ lastWorkspace: 'navigation' });
    const router = renderApp();
    expect(await screen.findByRole('heading', { level: 1, name: 'Navigation' })).toBeDefined();

    fireEvent.click(screen.getByTitle('Online Flying'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Online Flying' })).toBeDefined();
    expect(router.state.location.pathname).toBe('/online');
    expect(useLayoutStore.getState().lastWorkspace).toBe('online');
  });

  it('switches theme in one tap and reflects it on the document', () => {
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: 'Night theme' }));
    expect(usePreferencesStore.getState().theme).toBe('night');
    expect(document.documentElement.dataset.theme).toBe('night');
  });

  it('shows the backend health in the status strip', async () => {
    renderApp();
    expect(await screen.findByText('No sim provider')).toBeDefined();
  });

  it('flags an unreachable API', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('offline'))),
    );
    renderApp();
    expect(await screen.findByText('API offline')).toBeDefined();
  });
});

describe('toConnectionViewModel', () => {
  const ready = (connection: HealthResponse['simulator']['connection']) =>
    toConnectionViewModel({
      kind: 'ready',
      health: { ...health, simulator: { provider: 'simbridge', connection } },
    });

  it('maps every simulator connection state to a tone and label', () => {
    expect(ready('connected')).toEqual({ tone: 'normal', label: 'Sim connected' });
    expect(ready('connecting').tone).toBe('caution');
    expect(ready('degraded').tone).toBe('caution');
    expect(ready('disconnected').tone).toBe('warning');
    expect(toConnectionViewModel({ kind: 'loading' }).tone).toBe('neutral');
  });
});

describe('formatZulu', () => {
  it('formats UTC time with leading zeros', () => {
    expect(formatZulu(new Date('2026-11-20T04:07:59Z'))).toBe('04:07Z');
  });
});
