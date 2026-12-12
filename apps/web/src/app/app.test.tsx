import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { QueryClient } from '@tanstack/react-query';
import type {
  AircraftIdentityDto,
  AircraftStateDto,
  HealthResponse,
  SimulatorConnectionDto,
} from '@remote-cockpit/shared';
import { App } from './App';
import { AppProviders } from './AppProviders';
import { routes } from './routes';
import { toConnectionViewModel } from './shell/connection-view-model';
import { formatZulu } from './shell/use-utc-clock';
import { normalizePairingCode, suggestDeviceName } from './pairing/device-name';
import { parseThemeSelection, usePreferencesStore } from '../shared/state/preferences-store';
import { useLayoutStore } from '../shared/state/layout-store';
import { useAlertStore } from '../features/alerts';
import { usePairingStore } from '../shared/state/pairing-store';

const simulator: SimulatorConnectionDto = {
  provider: 'mock',
  connection: 'connected',
  transports: {},
  simulatorVersion: 'unknown',
};
const health: HealthResponse = {
  status: 'ok',
  version: '0.1.0',
  commit: 'abc1234',
  uptimeSeconds: 1,
  simulator,
};
const identity: AircraftIdentityDto = {
  typeId: 'FBW_A32NX',
  title: 'FlyByWire A320neo (LEAP) [MOCK]',
  capabilities: ['fcu'],
};
const state: AircraftStateDto = {
  sampledAt: Date.now(),
  position: {
    lat: 49.0097,
    lon: 2.5479,
    altitudeMsl: 392,
    indicatedAltitude: 392,
    heading: 268,
    track: 268,
    groundSpeed: 15,
    indicatedAirspeed: 0,
    verticalSpeed: 0,
    onGround: true,
  },
};

type Handler = (init: RequestInit | undefined) => Response;
let routesByPath: Record<string, Handler>;

function stubFetch() {
  vi.stubGlobal(
    'fetch',
    vi.fn((input: string, init?: RequestInit) => {
      const handler = routesByPath[`${init?.method ?? 'GET'} ${input}`];
      return handler
        ? Promise.resolve(handler(init))
        : Promise.reject(new TypeError(`unexpected ${input}`));
    }),
  );
}

function renderApp(path = '/') {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <AppProviders queryClient={queryClient}>
      <App router={router} telemetry={false} />
    </AppProviders>,
  );
  return router;
}

beforeEach(() => {
  routesByPath = {
    'GET /api/v1/health': () => Response.json(health),
    'GET /api/v1/aircraft': () => Response.json(identity),
    'GET /api/v1/aircraft/state': () => Response.json(state),
  };
  stubFetch();
  usePreferencesStore.setState({ theme: { kind: 'preset', id: 'dark' } });
  useLayoutStore.setState({
    lastPageBySection: {},
    lastPage: null,
    pinned: null,
    navHidden: false,
  });
  useAlertStore.setState({ entries: [], listOpen: false });
  usePairingStore.setState({ token: 'device-token', deviceId: 'd1' });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('pairing', () => {
  it('asks an unpaired device for the pairing code, then opens the shell', async () => {
    usePairingStore.setState({ token: null, deviceId: null });
    routesByPath['POST /api/v1/pairing'] = () =>
      Response.json({ deviceId: 'd9', token: 'x'.repeat(43) });
    renderApp();

    const submit = screen.getByRole('button', { name: 'Pair device' });
    expect(submit).toHaveProperty('disabled', true);
    fireEvent.change(screen.getByPlaceholderText('000000'), { target: { value: '424 242' } });
    fireEvent.click(submit);

    expect(await screen.findByRole('navigation', { name: 'Sections' })).toBeDefined();
    expect(usePairingStore.getState()).toMatchObject({ deviceId: 'd9' });
  });

  it('shows the server explanation for a wrong code', async () => {
    usePairingStore.setState({ token: null, deviceId: null });
    routesByPath['POST /api/v1/pairing'] = () =>
      Response.json(
        {
          type: 'x',
          title: 'Wrong pairing code',
          status: 401,
          code: 'INVALID_PAIRING_CODE',
          detail: 'Check the code shown on the simulator PC.',
        },
        { status: 401 },
      );
    renderApp();
    fireEvent.change(screen.getByPlaceholderText('000000'), { target: { value: '111111' } });
    fireEvent.click(screen.getByRole('button', { name: 'Pair device' }));
    expect(await screen.findByText('Check the code shown on the simulator PC.')).toBeDefined();
    expect(usePairingStore.getState().token).toBeNull();
  });

  it('returns to pairing when the server no longer knows the device', async () => {
    routesByPath['GET /api/v1/aircraft'] = () =>
      Response.json(
        { type: 'x', title: 'Device not paired', status: 401, code: 'UNPAIRED_DEVICE' },
        { status: 401 },
      );
    renderApp();
    expect(await screen.findByRole('button', { name: 'Pair device' })).toBeDefined();
  });
});

describe('AppShell', () => {
  it('lands on Home and offers the eight sections', async () => {
    const router = renderApp();
    expect(await screen.findByRole('heading', { level: 1, name: 'Home' })).toBeDefined();
    expect(router.state.location.pathname).toBe('/');
    const nav = screen.getByRole('navigation', { name: 'Sections' });
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['HOME', 'FLT', 'ACFT', 'OVHD', 'APT', 'OPS', 'NET', 'CAM']);
    expect(within(nav).getByRole('link', { name: 'Home' }).getAttribute('aria-current')).toBe(
      'page',
    );
  });

  it('sends the old overhead page to the OVHD section', async () => {
    const router = renderApp('/aircraft/overhead');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/overhead/adirs');
    });
  });

  it('hides and shows the section rail from the strip menu key, and remembers it', async () => {
    renderApp();
    const menu = await screen.findByRole('button', { name: 'Section menu' });
    expect(menu.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(menu);
    await waitFor(() => {
      expect(screen.queryByRole('navigation', { name: 'Sections' })).toBeNull();
    });
    expect(menu.getAttribute('aria-expanded')).toBe('false');
    expect(useLayoutStore.getState().navHidden).toBe(true);
    fireEvent.click(menu);
    expect(await screen.findByRole('navigation', { name: 'Sections' })).toBeDefined();
    expect(useLayoutStore.getState().navHidden).toBe(false);
  });

  it('reopens the page the pilot left in a section, its first page when shown again', async () => {
    useLayoutStore.setState({ lastPageBySection: { flight: '/flight/vnav' } });
    const router = renderApp();
    const nav = await screen.findByRole('navigation', { name: 'Sections' });
    fireEvent.click(within(nav).getByRole('link', { name: 'Flight' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/flight/vnav');
    });
    fireEvent.click(within(nav).getByRole('link', { name: 'Flight' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/flight');
    });
    expect(screen.getByRole('heading', { level: 1, name: 'Flight' })).toBeDefined();
    fireEvent.click(within(nav).getByRole('link', { name: 'Operations' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/ops');
    });
    await router.navigate('/ops/weather');
    await waitFor(() => {
      expect(useLayoutStore.getState().lastPageBySection.ops).toBe('/ops/weather');
    });
    expect(useLayoutStore.getState().lastPage).toBe('/ops/weather');
  });

  it('switches pages without nesting URLs and recovers from unknown ones', async () => {
    const router = renderApp('/flight/map');
    const pages = await screen.findByRole('navigation', { name: 'Flight pages' });
    fireEvent.click(within(pages).getByText('F-PLN'));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/flight/plan');
    });
    // Used to loop forever (/navigation/map/taxi/map/map/…).
    await router.navigate('/flight/map/taxi');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/flight/fcu');
    });
  });

  it('sends old workspace URLs to their new page', async () => {
    const router = renderApp('/navigation/taxi');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/airport/taxi');
    });
    await router.navigate('/somewhere/else');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
  });

  it('toggles Night in one tap and back to the theme before', () => {
    usePreferencesStore.setState({ theme: { kind: 'preset', id: 'glass' } });
    renderApp();
    fireEvent.click(screen.getByRole('button', { name: 'Night theme' }));
    expect(usePreferencesStore.getState().theme).toEqual({ kind: 'preset', id: 'night' });
    expect(document.documentElement.dataset.theme).toBe('night');
    fireEvent.click(screen.getByRole('button', { name: 'Night theme' }));
    expect(usePreferencesStore.getState().theme).toEqual({ kind: 'preset', id: 'glass' });
  });

  it('shows simulator connection and aircraft type in the status strip', async () => {
    renderApp();
    expect(await screen.findByText('Sim connected (mock)')).toBeDefined();
    expect(await screen.findByText('A32NX')).toBeDefined();
  });

  it('flags an unreachable API, also as a warning in the alert stack', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('offline'))),
    );
    renderApp();
    expect(await screen.findByText('API offline')).toBeDefined();
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('SERVER OFFLINE')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: /1 active alert, worst warning/ }));
    expect(screen.getByRole('heading', { name: 'ALL ALERTS' })).toBeDefined();
  });

  it('moves between sections and pages from the keyboard', async () => {
    const router = renderApp();
    await screen.findByRole('navigation', { name: 'Sections' });
    fireEvent.keyDown(window, { key: '1', code: 'Digit1', altKey: true });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/flight');
    });
    // The aircraft has only the FCU: EFIS and RADIO are hidden, so the next page is F-PLN.
    fireEvent.keyDown(window, { key: 'ArrowRight', code: 'ArrowRight', altKey: true });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/flight/plan');
    });
    fireEvent.keyDown(window, { key: '0', code: 'Digit0', altKey: true });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
  });
});

describe('Aircraft status panel', () => {
  it('shows live flight data on the Flight Deck status page', async () => {
    renderApp('/settings/diagnostics');
    await waitFor(() => {
      expect(screen.getByRole('group', { name: 'Ground speed, 15 knots' })).toBeDefined();
    });
    expect(screen.getByRole('group', { name: 'Heading true, 268 degrees true' })).toBeDefined();
    expect(screen.getByLabelText('Aircraft position').textContent).toBe("N49°00.58' E002°32.87'");
  });

  it('judges staleness on the client clock, whatever the sim PC clock says', async () => {
    // The sim PC clock is a minute behind this device: fresh samples must not read as stale.
    routesByPath['GET /api/v1/aircraft/state'] = () =>
      Response.json({ ...state, sampledAt: Date.now() - 60_000 });
    renderApp('/settings/diagnostics');
    await waitFor(() => {
      expect(screen.getByRole('group', { name: 'Ground speed, 15 knots' })).toBeDefined();
    });
    expect(screen.queryByText('AIRCRAFT DATA STALE')).toBeNull();
    expect(screen.queryByText('⚠ STALE')).toBeNull();
  });

  it('explains why there is no data while the simulator is disconnected', async () => {
    routesByPath['GET /api/v1/health'] = () =>
      Response.json({ ...health, simulator: { ...simulator, connection: 'disconnected' } });
    routesByPath['GET /api/v1/aircraft'] = () => Response.json(null);
    routesByPath['GET /api/v1/aircraft/state'] = () => Response.json(null);
    renderApp('/settings/diagnostics');
    expect(await screen.findByText('Waiting for the simulator…')).toBeDefined();
    expect(screen.getByRole('group', { name: 'Altitude, not available' })).toBeDefined();
  });
});

describe('Settings › Appearance', () => {
  it('opens the section a link names, such as Cameras from CAM › VIEWS', async () => {
    renderApp('/settings/preferences#cameras');
    expect(await screen.findByRole('slider', { name: /hold each shot/ })).toBeDefined();
    expect(screen.queryByRole('radio', { name: /High contrast/ })).toBeNull();
  });

  it('opens from the status strip and applies a preset everywhere', async () => {
    const router = renderApp('/flight/fcu');
    fireEvent.click(screen.getByRole('link', { name: 'Settings' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeDefined();
    expect(router.state.location.pathname).toBe('/settings/preferences');

    fireEvent.click(screen.getByRole('button', { name: /Appearance/ }));
    fireEvent.click(screen.getByRole('radio', { name: /High contrast/ }));
    expect(usePreferencesStore.getState().theme).toEqual({ kind: 'preset', id: 'high-contrast' });
    expect(document.documentElement.dataset.theme).toBe('high-contrast');
    expect(document.body.style.backgroundColor).toBe('rgb(0, 0, 0)');
  });

  it('applies a custom accent and reports its accessibility', async () => {
    renderApp('/settings');
    fireEvent.click(await screen.findByRole('button', { name: /Appearance/ }));
    fireEvent.input(await screen.findByLabelText('Accent colour'), {
      target: { value: '#ffff00' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Light base' }));
    expect(usePreferencesStore.getState().theme).toEqual({
      kind: 'custom',
      accent: '#FFFF00',
      mode: 'light',
    });
    expect(document.documentElement.dataset.theme).toBe('custom');
    expect(document.documentElement.dataset.themeMode).toBe('light');
    expect(await screen.findByText(/meet WCAG AA contrast/)).toBeDefined();
  });
});

describe('parseThemeSelection', () => {
  it('reads current and legacy persisted values and rejects garbage', () => {
    expect(parseThemeSelection('night')).toEqual({ kind: 'preset', id: 'night' });
    expect(parseThemeSelection({ kind: 'preset', id: 'glass' })).toEqual({
      kind: 'preset',
      id: 'glass',
    });
    expect(parseThemeSelection({ kind: 'custom', accent: '#00ff00', mode: 'dark' })).toEqual({
      kind: 'custom',
      accent: '#00ff00',
      mode: 'dark',
    });
    expect(parseThemeSelection({ kind: 'custom', accent: 'red', mode: 'dark' })).toBeNull();
    expect(parseThemeSelection({ kind: 'custom', accent: '#00ff00', mode: 'sepia' })).toBeNull();
    expect(parseThemeSelection({ kind: 'preset', id: 'neon' })).toBeNull();
    expect(parseThemeSelection(null)).toBeNull();
  });
});

describe('toConnectionViewModel', () => {
  const ready = (overrides: Partial<SimulatorConnectionDto>) =>
    toConnectionViewModel({
      kind: 'ready',
      simulator: {
        ...simulator,
        provider: 'simbridge',
        simulatorVersion: 'msfs2024',
        ...overrides,
      },
    });

  it('maps every simulator connection state to a tone, label and detail', () => {
    expect(ready({ connection: 'connected' })).toEqual({
      tone: 'normal',
      label: 'Sim connected',
      detail: 'Connected to MSFS 2024',
    });
    expect(ready({ connection: 'connecting' }).tone).toBe('caution');
    expect(
      ready({ connection: 'degraded', transports: { simbridge: 'disconnected' } }).detail,
    ).toContain('SimBridge not running');
    expect(
      ready({ connection: 'degraded', transports: { simbridge: 'connected' } }).detail,
    ).toContain('Some simulator services');
    expect(ready({ connection: 'disconnected' }).tone).toBe('warning');
    expect(ready({ provider: 'none' }).label).toBe('No sim provider');
    expect(ready({ simulatorVersion: null }).detail).toBe('Connected to simulator');
    expect(toConnectionViewModel({ kind: 'loading' }).tone).toBe('neutral');
  });
});

describe('pairing helpers', () => {
  it.each([
    ['Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)', 'iPad'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)', 'iPhone'],
    ['Mozilla/5.0 (Linux; Android 15; SM-X910) Safari', 'Android tablet'],
    ['Mozilla/5.0 (Linux; Android 15; Pixel 9) Mobile Safari', 'Android phone'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Windows PC'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0)', 'Mac'],
    ['Mozilla/5.0 (X11; Linux x86_64)', 'Linux PC'],
    ['curl/8', 'Browser'],
  ])('suggests a device name for %s', (userAgent, name) => {
    expect(suggestDeviceName(userAgent)).toBe(name);
  });

  it('normalises pasted pairing codes', () => {
    expect(normalizePairingCode('424 242')).toBe('424242');
    expect(normalizePairingCode('12-34-56-78')).toBe('123456');
  });
});

describe('formatZulu', () => {
  it('formats UTC time with leading zeros', () => {
    expect(formatZulu(new Date('2026-11-20T04:07:59Z'))).toBe('04:07Z');
  });
});
