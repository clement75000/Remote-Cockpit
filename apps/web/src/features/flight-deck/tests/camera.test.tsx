import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { MemoryRouter, Routes } from 'react-router';
import type {
  AircraftIdentityDto,
  AircraftStateDto,
  CommandLogDto,
  SystemsDto,
} from '@remote-cockpit/shared';
import { AppProviders } from '../../../app/AppProviders';
import { queryKeys } from '../../../shared/api/query-keys';
import { usePairingStore } from '../../../shared/state/pairing-store';
import { sectionRoutes } from '../../../test-utils/section-routes';
import {
  addShortcut,
  currentTarget,
  runningTravel,
  parseTargetKey,
  targetCommand,
  targetKey,
  targetGroups,
  targetLabel,
  viewIndices,
} from '../models/camera';
import { useCameraShortcutsStore } from '../state/camera-shortcuts-store';
import { useCameraTravelStore } from '../state/camera-travel-store';
import { CameraSettings } from '../components/CameraSettings';
import { AUTOFLIGHT, IDENTITY, SYSTEMS, execution, log, position } from './fixtures';

const WITH_CAMERA: NonNullable<AircraftIdentityDto> = {
  ...IDENTITY,
  capabilities: [...IDENTITY.capabilities, 'camera'],
};
const withCamera = (camera: NonNullable<SystemsDto>['camera']): SystemsDto => ({
  ...SYSTEMS,
  camera,
});

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
let fetchMock: ReturnType<typeof vi.fn<Fetch>>;
const posted = () =>
  fetchMock.mock.calls
    .filter(([url, init]) => url === '/api/v1/commands' && init?.method === 'POST')
    .map(([, init]): unknown => (typeof init?.body === 'string' ? JSON.parse(init.body) : null))
    .map((body) =>
      typeof body === 'object' && body !== null && 'command' in body ? body.command : null,
    );

const AIRCRAFT = 'FBW_A32NX@msfs2024';
/** The views the server holds for the aircraft flown now. */
let serverViews: Record<string, string[]> = {};
/** `PUT /api/v1/camera/shortcuts/:card` requests, as `[card, views]`. */
const saved = () =>
  fetchMock.mock.calls
    .filter(([url, init]) => url.startsWith('/api/v1/camera/shortcuts/') && init?.method === 'PUT')
    .map(([url, init]): unknown => [
      decodeURIComponent(url.split('/').at(-1) ?? ''),
      typeof init?.body === 'string' ? (JSON.parse(init.body) as { views: unknown }).views : null,
    ]);

function renderPage(
  path: string,
  options: {
    identity?: AircraftIdentityDto;
    systems?: SystemsDto;
    state?: AircraftStateDto;
    log?: CommandLogDto;
  } = {},
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(queryKeys.aircraftIdentity(), options.identity ?? WITH_CAMERA);
  queryClient.setQueryData(queryKeys.aircraftState(), options.state ?? position());
  queryClient.setQueryData(queryKeys.autoflight(), AUTOFLIGHT);
  queryClient.setQueryData(queryKeys.systems(), options.systems ?? SYSTEMS);
  queryClient.setQueryData(queryKeys.commandLog(), options.log ?? log());
  queryClient.setQueryData(queryKeys.cameraShortcuts(), {
    aircraft: AIRCRAFT,
    byCard: serverViews,
  });
  queryClient.setQueryData(queryKeys.simulatorConnection(), {
    provider: 'mock',
    connection: 'connected',
    transports: {},
    simulatorVersion: 'unknown',
  });
  render(
    <AppProviders queryClient={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>{sectionRoutes()}</Routes>
      </MemoryRouter>
    </AppProviders>,
  );
}

beforeEach(() => {
  usePairingStore.setState({ token: 'tok', deviceId: 'd1' });
  useCameraShortcutsStore.setState({ follow: false, previous: null, local: {} });
  useCameraTravelStore.setState({ holdSec: 6, showAbout: false });
  serverViews = {};
  fetchMock = vi.fn<Fetch>((url, init) => {
    if (url === '/api/v1/commands' && init?.method === 'POST')
      return Promise.resolve(
        Response.json({ commandId: 'c1', status: 'pending' }, { status: 202 }),
      );
    if (url.startsWith('/api/v1/camera/shortcuts/') && init?.method === 'PUT') {
      const card = decodeURIComponent(url.split('/').at(-1) ?? '');
      const body =
        typeof init.body === 'string' ? (JSON.parse(init.body) as { views: string[] }) : null;
      const others = Object.fromEntries(
        Object.entries(serverViews).filter(([key]) => key !== card),
      );
      serverViews = body && body.views.length > 0 ? { ...others, [card]: body.views } : others;
      return Promise.resolve(Response.json({ aircraft: AIRCRAFT, byCard: serverViews }));
    }
    return Promise.reject(new TypeError('no network in tests'));
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('camera models', () => {
  it('names views as the simulator numbers them', () => {
    expect(viewIndices('pilot', 5)).toEqual([1, 2, 4, 5]);
    expect(viewIndices('pilot', 2)).toEqual([1, 2]);
    expect(viewIndices('instrument', 3)).toEqual([0, 1, 2]);
    expect(targetLabel({ kind: 'view', view: 'pilot', index: 5 })).toBe('COPILOT');
    expect(targetLabel({ kind: 'view', view: 'pilot', index: 7 })).toBe('SEAT 7');
    expect(targetLabel({ kind: 'view', view: 'instrument', index: 0 })).toBe('INSTR 1');
    expect(targetLabel({ kind: 'mode', mode: 'drone' })).toBe('DRONE');
  });

  it('round-trips target keys and drops invalid ones', () => {
    for (const key of ['instrument:3', 'mode:drone', 'externalQuickview:0'])
      expect(targetKey(parseTargetKey(key) ?? { kind: 'mode', mode: 'cockpit' })).toBe(key);
    for (const key of ['', 'mode:warp', 'pilot:-1', 'pilot:x', 'seat:1', 'pilot:100'])
      expect(parseTargetKey(key)).toBeNull();
    expect(targetCommand({ kind: 'mode', mode: 'showcase' })).toEqual({
      type: 'camera.setMode',
      mode: 'showcase',
    });
  });

  it('keeps shortcuts distinct and few', () => {
    let list: readonly string[] = [];
    for (let index = 0; index < 9; index += 1)
      list = addShortcut(list, { kind: 'view', view: 'instrument', index });
    list = addShortcut(list, { kind: 'view', view: 'instrument', index: 0 });
    expect(list).toHaveLength(6);
    const groups = targetGroups({
      mode: 'cockpit',
      view: null,
      viewCounts: { pilot: 5, instrument: 2, quickview: 0, externalQuickview: 1, fixed: 0 },
    });
    expect(groups.map((group) => [group.title, group.targets.length])).toEqual([
      ['Cockpit seats', 4],
      ['Instruments', 2],
      ['External views', 1],
      ['Modes', 6],
    ]);
    expect(currentTarget(null)).toBeNull();
    const menu = {
      mode: 'other' as const,
      view: null,
      viewCounts: { pilot: 5, instrument: 8, quickview: 8, externalQuickview: 8, fixed: 0 },
    };
    expect(currentTarget(menu)).toBeNull();
  });
});

describe('Cameras › VIEWS', () => {
  it('switches modes and views from the page', async () => {
    renderPage('/camera/views');
    const mode = screen.getByRole('group', { name: 'Camera mode' });
    expect(within(mode).getByRole('button', { name: 'COCKPIT' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(within(mode).getByRole('button', { name: 'DRONE' }));
    // The views open on the family shown now (the pilot seats), the others one tab away.
    expect(
      screen.getByRole('tab', { name: /^SEATS\s+showing now$/ }).getAttribute('aria-selected'),
    ).toBe('true');
    expect(screen.getByText('COCKPIT › PILOT')).toBeDefined();
    fireEvent.click(screen.getByRole('tab', { name: /^INSTRUMENTS/ }));
    const instruments = screen.getByRole('group', { name: 'Camera instruments' });
    fireEvent.click(within(instruments).getByRole('button', { name: 'INSTR 3' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset view' }));
    await waitFor(() => {
      expect(posted()).toEqual([
        { type: 'camera.setMode', mode: 'drone' },
        { type: 'camera.selectView', view: 'instrument', index: 2 },
        { type: 'camera.reset' },
      ]);
    });
    expect(useCameraShortcutsStore.getState().previous).toEqual({
      kind: 'view',
      view: 'pilot',
      index: 2,
    });
  });

  it('is unavailable when the cameras are not read', () => {
    renderPage('/camera/views', { systems: withCamera(null) });
    expect(screen.queryByRole('group', { name: 'Camera mode' })).toBeNull();
  });
});

describe('Cameras › VIEWS › TRAVELLING', () => {
  const travelling = (plan: 'gateOrbit' | 'highOrbit', settledAt: number) =>
    log(
      execution({
        command: { type: 'camera.travel', plan },
        target: 'camera.travel',
        status: 'confirmed',
        settledAt,
      }),
    );
  const sixDof = withCamera({ ...SYSTEMS.camera!, mode: 'other', view: null });

  it('plays a plan that fits, and greys out the others with the reason', async () => {
    renderPage('/camera/views');
    const gate = screen.getByRole('button', { name: 'Gate orbit · 24 s' });
    const high = screen.getByRole('button', { name: /^High orbit/ });
    expect(high.hasAttribute('disabled')).toBe(true);
    expect(high.getAttribute('title')).toBe('Only in flight.');
    expect(screen.getByRole('button', { name: 'Stop' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(gate);
    await waitFor(() => {
      expect(posted()).toEqual([{ type: 'camera.travel', plan: 'gateOrbit' }]);
    });
  });

  it('holds each shot as long as this device says, and links to that setting', async () => {
    useCameraTravelStore.setState({ holdSec: 10 });
    renderPage('/camera/views');
    expect(screen.getByRole('button', { name: 'Gate orbit · 24 s' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Seats & windows · 70 s' }));
    await waitFor(() => {
      expect(posted()).toEqual([{ type: 'camera.travel', plan: 'interiorCuts', holdSec: 10 }]);
    });
    const hold = screen.getByRole('link', { name: /hold each shot 10 s: change in settings$/ });
    expect(hold.textContent).toBe('Hold 10 s');
    expect(hold.getAttribute('href')).toBe('/settings/preferences#cameras');
  });

  it('writes what each move does under its key only with ABOUT, and remembers it', () => {
    useCameraTravelStore.setState({ showAbout: false });
    renderPage('/camera/views');
    const gate = screen.getByRole('button', { name: /^Gate orbit/ });
    const note = document.getElementById(gate.getAttribute('aria-describedby') ?? '');
    expect(note?.hidden).toBe(true);
    // Hidden, the note still describes the key to a screen reader.
    expect(note?.textContent).toMatch(/full turn around the parked aircraft/);
    fireEvent.click(screen.getByRole('button', { name: 'About moves' }));
    expect(note?.hidden).toBe(false);
    expect(screen.getByText(/anti-aliasing to FXAA/)).toBeDefined();
    expect(useCameraTravelStore.getState().showAbout).toBe(true);
    useCameraTravelStore.setState({ showAbout: false });
  });

  it('offers the flight plans in flight', () => {
    renderPage('/camera/views', {
      state: position({ onGround: false, groundSpeed: 250 }),
    });
    expect(screen.getByRole('button', { name: /^High orbit/ }).hasAttribute('disabled')).toBe(
      false,
    );
    expect(screen.getByRole('button', { name: /^Gate orbit/ }).getAttribute('title')).toBe(
      'Only on the ground.',
    );
  });

  it('shows the playing plan with its time left, and STOP ends it', async () => {
    renderPage('/camera/views', { systems: sixDof, log: travelling('gateOrbit', Date.now()) });
    expect(
      screen.getByRole('button', { name: 'Gate orbit · 24 s' }).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(screen.getByText(/^PLAYING Gate orbit · 2[34] s$/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    await waitFor(() => {
      expect(posted()).toEqual([{ type: 'camera.stopTravel' }]);
    });
  });

  it('knows a plan is playing only while the 6DOF camera shows', () => {
    const camera = sixDof?.camera ?? null;
    if (!camera) throw new Error('camera expected');
    expect(runningTravel(travelling('gateOrbit', 1_000), camera, 11_000)).toMatchObject({
      plan: { id: 'gateOrbit' },
      remainingSec: 14,
    });
    expect(runningTravel(travelling('gateOrbit', 1_000), camera, 99_000)?.remainingSec).toBe(0);
    expect(runningTravel(travelling('gateOrbit', 1_000), SYSTEMS.camera!, 2_000)).toBeNull();
    expect(runningTravel(log(), camera, 2_000)).toBeNull();
    // A view sequence plays while one of its views shows, and is over after its length.
    const seat = {
      ...camera,
      mode: 'cockpit' as const,
      view: { type: 'pilot' as const, index: 1 },
    };
    const interior = log(
      execution({
        command: { type: 'camera.travel', plan: 'interiorCuts' },
        target: 'camera.travel',
        status: 'confirmed',
        settledAt: 1_000,
      }),
    );
    expect(runningTravel(interior, seat, 11_000)?.remainingSec).toBe(32);
    expect(runningTravel(interior, seat, 44_000)).toBeNull();
    // Played with a 10 s hold, the sequence lasts 70 s.
    const held = log(
      execution({
        command: { type: 'camera.travel', plan: 'interiorCuts', holdSec: 10 },
        target: 'camera.travel',
        status: 'confirmed',
        settledAt: 1_000,
      }),
    );
    expect(runningTravel(held, seat, 11_000)?.remainingSec).toBe(60);
    expect(runningTravel(held, seat, 72_000)).toBeNull();
    expect(runningTravel(interior, camera, 11_000)).toBeNull();
    expect(
      runningTravel(
        log(execution({ command: { type: 'camera.stopTravel' }, target: 'camera.travel' })),
        camera,
        2_000,
      ),
    ).toBeNull();
  });
});

describe('camera shortcuts on cards', () => {
  it('saves the current view on a card and brings it back with one press', async () => {
    renderPage('/overhead/press-lt');
    fireEvent.click(screen.getByRole('button', { name: 'Camera views for OVHD' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Save current view (PILOT)' }));
    const chip = await screen.findByRole('button', { name: 'Show PILOT camera view for OVHD' });
    await waitFor(() => {
      expect(saved()).toEqual([['overhead-page', ['pilot:2']]]);
    });
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    // Showing already: nothing to send.
    fireEvent.click(chip);
    expect(posted()).toEqual([]);
  });

  it('switches to a saved view, and FOLLOW switches before a control is used', async () => {
    serverViews = { 'overhead-page': ['instrument:4'] };
    useCameraShortcutsStore.setState({ follow: true });
    renderPage('/overhead/press-lt');
    const strobe = screen.getByRole('group', { name: 'Strobe lights' });
    fireEvent.click(within(strobe).getByRole('button', { name: 'ON' }));
    fireEvent.click(screen.getByRole('button', { name: 'Show INSTR 5 camera view for OVHD' }));
    await waitFor(() => {
      expect(posted()).toEqual([
        { type: 'camera.selectView', view: 'instrument', index: 4 },
        { type: 'lighting.set', light: 'strobe', position: 'on' },
        { type: 'camera.selectView', view: 'instrument', index: 4 },
      ]);
    });
  });

  it('adds any view by name without switching to it', async () => {
    renderPage('/overhead/press-lt');
    fireEvent.click(screen.getByRole('button', { name: 'Camera views for OVHD' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Add a view' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Instruments' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'INSTR 4' }));
    await waitFor(() => {
      expect(saved()).toEqual([['overhead-page', ['instrument:3']]]);
    });
    expect(posted()).toEqual([]);
  });

  it('has a camera button on the FCU page', async () => {
    serverViews = { 'fcu-page': ['instrument:0'] };
    renderPage('/flight/fcu');
    fireEvent.click(screen.getByRole('button', { name: 'Show INSTR 1 camera view for FCU' }));
    await waitFor(() => {
      expect(posted()).toEqual([{ type: 'camera.selectView', view: 'instrument', index: 0 }]);
    });
  });

  it('removes a saved view', async () => {
    serverViews = { 'overhead-page': ['mode:drone'] };
    renderPage('/overhead/press-lt');
    fireEvent.click(screen.getByRole('button', { name: 'Camera views for OVHD' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Remove DRONE' }));
    await waitFor(() => {
      expect(saved()).toEqual([['overhead-page', []]]);
    });
    expect(screen.queryByRole('button', { name: /Show DRONE/ })).toBeNull();
  });

  it('uploads views saved in this browser once, for cards without server views', async () => {
    serverViews = { 'fcu-page': ['pilot:2'] };
    useCameraShortcutsStore.setState({
      local: { 'fcu-page': ['instrument:1'], 'eng-title': ['mode:drone'] },
    });
    renderPage('/overhead/press-lt');
    await waitFor(() => {
      expect(saved()).toEqual([['eng-title', ['mode:drone']]]);
    });
    expect(useCameraShortcutsStore.getState().local).toEqual({});
  });

  it('shows no camera buttons without the camera capability', () => {
    renderPage('/overhead/press-lt', { identity: IDENTITY });
    expect(screen.queryByRole('button', { name: 'Camera views for OVHD' })).toBeNull();
  });
});

describe('Settings › Cameras', () => {
  it('turns FOLLOW on and off', () => {
    render(
      <AppProviders queryClient={new QueryClient()}>
        <CameraSettings />
      </AppProviders>,
    );
    const follow = screen.getByRole('switch', { name: /Follow/ });
    fireEvent.click(follow);
    expect(useCameraShortcutsStore.getState().follow).toBe(true);
    fireEvent.click(follow);
    expect(useCameraShortcutsStore.getState().follow).toBe(false);
  });

  it('sets how long Fixed cuts, Seats & windows and Exterior cams hold each shot, within 2 to 30 s', () => {
    render(
      <AppProviders queryClient={new QueryClient()}>
        <CameraSettings />
      </AppProviders>,
    );
    const hold = screen.getByRole('slider', { name: /hold each shot 6 s/ });
    fireEvent.change(hold, { target: { value: '12' } });
    expect(useCameraTravelStore.getState().holdSec).toBe(12);
    expect(screen.getByRole('slider', { name: /hold each shot 12 s/ })).toBeDefined();
    useCameraTravelStore.getState().setHoldSec(90);
    expect(useCameraTravelStore.getState().holdSec).toBe(30);
    useCameraTravelStore.getState().setHoldSec(0.4);
    expect(useCameraTravelStore.getState().holdSec).toBe(2);
  });
});
