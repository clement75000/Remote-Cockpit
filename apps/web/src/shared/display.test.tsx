import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import type { ReactNode } from 'react';
import { scaleTypography, resolveTheme } from '@remote-cockpit/ui';
import { AppProviders } from '../app/AppProviders';
import { SecondaryPane } from '../app/shell/SecondaryPane';
import { PreferencesPage } from '../features/settings';
import { queryKeys } from './api/query-keys';
import { MEDIA, useMediaQuery } from './hooks/use-media-query';
import { useWakeLock } from './hooks/use-wake-lock';
import { useLayoutStore } from './state/layout-store';
import { usePairingStore } from './state/pairing-store';
import { usePreferencesStore } from './state/preferences-store';
import { LARGE_TEXT_FACTOR } from './theme/use-theme';

const matchMediaFor = (matching: string) => (query: string) => ({
  matches: query === matching,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
});

beforeEach(() => {
  usePairingStore.setState({ token: 'tok', deviceId: 'd1' });
  usePreferencesStore.setState({
    theme: { kind: 'preset', id: 'dark' },
    density: 'comfortable',
    largeText: false,
    wakeLock: true,
    haptics: false,
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.reject(new TypeError('no network'))),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('large text and density', () => {
  it('scales every font size and line height, and leaves the rest', () => {
    const { theme } = resolveTheme({ kind: 'preset', id: 'dark' });
    const scaled = scaleTypography(theme, LARGE_TEXT_FACTOR);
    expect(scaled.fontSizeBase300).toBe('18px');
    expect(scaled.lineHeightBase300).toBe('25px');
    expect(scaled.colorNeutralBackground1).toBe(theme.colorNeutralBackground1);
    expect(scaleTypography(theme, 1)).toBe(theme);
  });

  it('sets the density on the document, cockpit-size with large text', () => {
    render(
      <AppProviders queryClient={new QueryClient()}>
        <MemoryRouter>
          <PreferencesPage />
        </MemoryRouter>
      </AppProviders>,
    );
    expect(document.documentElement.dataset.density).toBe('comfortable');
    expect(screen.queryByRole('radio', { name: /Compact/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Display and accessibility/ }));
    fireEvent.click(screen.getByRole('radio', { name: /Compact/ }));
    expect(document.documentElement.dataset.density).toBe('compact');
    fireEvent.click(screen.getByRole('radio', { name: /Comfortable/ }));
    fireEvent.click(screen.getByRole('switch', { name: /Large text/ }));
    expect(document.documentElement.dataset.density).toBe('cockpit');
    expect(document.documentElement.dataset.largeText).toBe('true');
    fireEvent.click(screen.getByRole('switch', { name: /Keep the screen awake/ }));
    expect(usePreferencesStore.getState().wakeLock).toBe(false);
    fireEvent.click(screen.getByRole('switch', { name: /Vibrate/ }));
    expect(usePreferencesStore.getState().haptics).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Checklist' }));
    expect(useLayoutStore.getState().pinned).toBe('/ops/checklists');
    fireEvent.click(screen.getByRole('radio', { name: 'None' }));
    expect(useLayoutStore.getState().pinned).toBeNull();
  });

  it('keeps stored display preferences and drops invalid ones', async () => {
    localStorage.setItem(
      'rc.preferences',
      JSON.stringify({
        state: { density: 'huge', largeText: true, wakeLock: 'yes', haptics: true },
        version: 2,
      }),
    );
    await usePreferencesStore.persist.rehydrate();
    expect(usePreferencesStore.getState()).toMatchObject({
      density: 'comfortable',
      largeText: true,
      wakeLock: true,
      haptics: true,
    });
  });
});

describe('media queries', () => {
  it('follows matchMedia and is false without it', () => {
    vi.stubGlobal('matchMedia', matchMediaFor(MEDIA.phone));
    expect(renderHook(() => useMediaQuery(MEDIA.phone)).result.current).toBe(true);
    expect(renderHook(() => useMediaQuery(MEDIA.ultrawide)).result.current).toBe(false);
    vi.stubGlobal('matchMedia', undefined);
    expect(renderHook(() => useMediaQuery(MEDIA.phone)).result.current).toBe(false);
  });
});

describe('wake lock', () => {
  const wrapper = (client: QueryClient) =>
    function Wrapper({ children }: { readonly children: ReactNode }) {
      return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    };
  const connected = () => {
    const client = new QueryClient();
    client.setQueryData(queryKeys.simulatorConnection(), {
      provider: 'mock',
      connection: 'connected',
      transports: {},
      simulatorVersion: 'unknown',
    });
    return client;
  };

  it('holds the screen awake while connected, and releases it', async () => {
    const release = vi.fn(() => Promise.resolve());
    const request = vi.fn(() => Promise.resolve({ release }));
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });
    const { unmount } = renderHook(useWakeLock, { wrapper: wrapper(connected()) });
    await waitFor(() => {
      expect(request).toHaveBeenCalledWith('screen');
    });
    unmount();
    expect(release).toHaveBeenCalled();
  });

  it('does nothing when the pilot turned it off', () => {
    const request = vi.fn(() => Promise.resolve({ release: vi.fn() }));
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });
    usePreferencesStore.setState({ wakeLock: false });
    renderHook(useWakeLock, { wrapper: wrapper(connected()) });
    expect(request).not.toHaveBeenCalled();
  });
});

describe('secondary pane', () => {
  it('shows the pinned page beside the primary one on an ultrawide screen', () => {
    vi.stubGlobal('matchMedia', matchMediaFor(MEDIA.ultrawide));
    useLayoutStore.setState({ pinned: '/flight/vnav' });
    const client = new QueryClient();
    client.setQueryData(queryKeys.flightPlan(), null);
    render(
      <AppProviders queryClient={client}>
        <MemoryRouter>
          <SecondaryPane />
        </MemoryRouter>
      </AppProviders>,
    );
    expect(screen.getByRole('heading', { name: 'FLT › VNAV' })).toBeDefined();
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /Unpin/ }));
    });
    expect(useLayoutStore.getState().pinned).toBeNull();
    expect(screen.queryByRole('heading', { name: 'FLT › VNAV' })).toBeNull();
  });
});
