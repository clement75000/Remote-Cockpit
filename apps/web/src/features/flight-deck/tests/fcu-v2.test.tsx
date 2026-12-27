import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { feet, knots } from '@remote-cockpit/domain';
import type { AutoflightDto } from '@remote-cockpit/shared';
import { AppProviders } from '../../../app/AppProviders';
import { queryKeys } from '../../../shared/api/query-keys';
import { usePairingStore } from '../../../shared/state/pairing-store';
import { FcuPage } from '../components/FcuPage';
import { windowKey } from '../components/FcuWindow';
import {
  acceleratedDelta,
  buttonArmed,
  buttonLegend,
  commandValue,
  fcuWindows,
  splitSteps,
  stepCommand,
} from '../models/fcu';
import {
  FAST_TURN_GAIN,
  TURN_PX_PER_DETENT,
  accumulateTurn,
  detentStep,
  turnDetents,
  turnText,
} from '../models/knob-turn';
import { AUTOFLIGHT, IDENTITY, SYSTEMS, log, position } from './fixtures';

const views = fcuWindows(AUTOFLIGHT, position({ groundSpeed: 0 }).position);
const altitude = views.find((view) => view.knob === 'altitude');
const heading = views.find((view) => view.knob === 'heading');

describe('FCU v2 models', () => {
  it('splits coarse from fine steps, each in increasing order', () => {
    if (!altitude) throw new Error('no ALT window');
    const { coarse, fine } = splitSteps(altitude.steps);
    expect(coarse.map((s) => s.delta)).toEqual([-1000, 1000]);
    expect(fine.map((s) => s.delta)).toEqual([-100, 100]);
  });

  it('turns a held fine key into the coarse step of the same sign', () => {
    if (!heading) throw new Error('no HDG window');
    expect(acceleratedDelta(heading, -1, false)).toBe(-1);
    expect(acceleratedDelta(heading, -1, true)).toBe(-10);
    expect(acceleratedDelta(heading, 1, true)).toBe(10);
  });

  it('chains auto-repeat steps from the value just sent', () => {
    const p = position({ groundSpeed: 0 }).position;
    expect(stepCommand('altitude', 100, AUTOFLIGHT, p, undefined, 5200)).toEqual({
      type: 'fcu.setAltitude',
      altitude: 5300,
    });
    expect(commandValue({ type: 'fcu.setAltitude', altitude: feet(5300) })).toBe(5300);
    expect(commandValue({ type: 'fcu.setSpeed', speed: knots(250) })).toBe(250);
    expect(commandValue({ type: 'fcu.push', knob: 'speed' })).toBeNull();
  });

  it('maps the window keyboard to knob actions', () => {
    if (!altitude) throw new Error('no ALT window');
    const key = (k: string, shiftKey = false) => windowKey({ key: k, shiftKey }, altitude);
    expect(key('ArrowUp')).toEqual({ kind: 'step', delta: 100 });
    expect(key('ArrowDown')).toEqual({ kind: 'step', delta: -100 });
    expect(key('PageUp')).toEqual({ kind: 'step', delta: 1000 });
    expect(key('PageDown')).toEqual({ kind: 'step', delta: -1000 });
    expect(key('Enter')).toEqual({ kind: 'push' });
    expect(key('Enter', true)).toEqual({ kind: 'pull' });
    expect(key('a')).toBeNull();
  });

  it('turns a knob by its coarse step per detent of vertical travel, up clockwise', () => {
    if (!altitude || !heading) throw new Error('no ALT or HDG window');
    expect(detentStep(altitude)).toBe(1000);
    expect(detentStep(heading)).toBe(10);
    // Slow moves: one detent per TURN_PX_PER_DETENT px, up adds, down takes away.
    const slow = (dy: number) => accumulateTurn(0, dy, 1_000);
    expect(turnDetents(slow(-TURN_PX_PER_DETENT * 3))).toBe(3);
    expect(turnDetents(slow(TURN_PX_PER_DETENT * 2))).toBe(-2);
    // Less than a detent turns nothing.
    expect(turnDetents(slow(-(TURN_PX_PER_DETENT - 1)))).toBe(0);
    // A fast spin counts FAST_TURN_GAIN times its travel.
    expect(turnDetents(accumulateTurn(0, -TURN_PX_PER_DETENT, 1))).toBe(FAST_TURN_GAIN);
    expect(turnText(altitude, 30)).toBe('+30000');
    expect(turnText(heading, -3)).toBe('−30');
    expect(turnText({ steps: [{ label: '+.05', accessibleLabel: '', delta: 0.05 }] }, 2)).toBe(
      '+0.10',
    );
    expect(turnText({ steps: [{ label: '+.5', accessibleLabel: '', delta: 0.5 }] }, -3)).toBe(
      '−1.5',
    );
  });

  it('says ARMED or ACTIVE on A/THR only', () => {
    expect(buttonLegend({ ...AUTOFLIGHT, autothrust: 'armed' }, 'athr')).toBe('ARMED');
    expect(buttonLegend({ ...AUTOFLIGHT, autothrust: 'active' }, 'athr')).toBe('ACTIVE');
    expect(buttonLegend({ ...AUTOFLIGHT, autothrust: 'off' }, 'athr')).toBeNull();
    expect(buttonLegend(AUTOFLIGHT, 'ap1')).toBeNull();
    expect(buttonArmed({ ...AUTOFLIGHT, autothrust: 'armed' }, 'athr')).toBe(true);
    expect(buttonArmed({ ...AUTOFLIGHT, autothrust: 'armed' }, 'ap1')).toBe(false);
  });
});

describe('FCU v2 page', () => {
  type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
  let fetchMock: ReturnType<typeof vi.fn<Fetch>>;
  const commandsPosted = (): unknown[] =>
    fetchMock.mock.calls
      .filter(([url, init]) => url === '/api/v1/commands' && init?.method === 'POST')
      .map(([, init]) => {
        const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : null;
        return typeof body === 'object' && body !== null && 'command' in body ? body.command : null;
      });

  beforeEach(() => {
    usePairingStore.setState({ token: 'tok', deviceId: 'd1' });
    fetchMock = vi.fn<Fetch>(() =>
      Promise.resolve(Response.json({ commandId: 'c1', status: 'pending' }, { status: 202 })),
    );
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const renderFcu = (phone = false, autoflight: AutoflightDto = AUTOFLIGHT) => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: phone && query === '(max-width: 599px)',
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(queryKeys.aircraftIdentity(), IDENTITY);
    queryClient.setQueryData(queryKeys.aircraftState(), position({ groundSpeed: 0 }));
    queryClient.setQueryData(queryKeys.autoflight(), autoflight);
    queryClient.setQueryData(queryKeys.systems(), SYSTEMS);
    queryClient.setQueryData(queryKeys.commandLog(), log());
    render(
      <AppProviders queryClient={queryClient}>
        <MemoryRouter>
          <FcuPage />
        </MemoryRouter>
      </AppProviders>,
    );
    return queryClient;
  };

  it('shows A/THR armed and the mode keys, and turns a knob from the keyboard', async () => {
    renderFcu();
    expect(screen.getByRole('button', { name: 'Autothrust, armed' }).textContent).toContain(
      'ARMED',
    );
    expect(screen.getByRole('button', { name: /Altitude increment, now 1000 feet/ })).toBeDefined();
    const alt = screen.getByRole('spinbutton', { name: 'Selected altitude: 5000 feet' });
    alt.focus();
    fireEvent.keyDown(alt, { key: 'PageUp' });
    fireEvent.keyDown(alt, { key: 'Enter', shiftKey: true });
    fireEvent.click(screen.getByRole('button', { name: /now heading/ }));
    await waitFor(() => {
      expect(commandsPosted()).toEqual([
        { type: 'fcu.setAltitude', altitude: 6000 },
        { type: 'fcu.pull', knob: 'altitude' },
        { type: 'fcu.setTrkFpa', on: true },
      ]);
    });
  });

  it('selects an angle, not a vertical speed, in TRK-FPA mode (#159)', async () => {
    const fpa = { ...AUTOFLIGHT, trkFpa: true, selectedFlightPathAngle: -3 };
    renderFcu(false, fpa);
    const window = screen.getByRole('spinbutton', {
      name: 'Selected flight path angle: −3.0 degrees',
    });
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    await waitFor(() => {
      expect(commandsPosted()).toEqual([{ type: 'fcu.setFlightPathAngle', flightPathAngle: -3.1 }]);
    });
  });

  it('does not chain a V/S just sent into an angle when the mode changes', async () => {
    const queryClient = renderFcu(false, { ...AUTOFLIGHT, selectedVerticalSpeed: 1000 });
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: /^Selected vertical speed/ }), {
      key: 'ArrowUp',
    });
    act(() => {
      queryClient.setQueryData(queryKeys.autoflight(), {
        ...AUTOFLIGHT,
        trkFpa: true,
        selectedFlightPathAngle: 2,
      });
    });
    fireEvent.keyDown(
      await screen.findByRole('spinbutton', { name: /^Selected flight path angle/ }),
      { key: 'ArrowUp' },
    );
    await waitFor(() => {
      expect(commandsPosted()).toEqual([
        { type: 'fcu.setVerticalSpeed', verticalSpeed: 1100 },
        { type: 'fcu.setFlightPathAngle', flightPathAngle: 2.1 },
      ]);
    });
  });

  it('repeats a held key and chains the steps', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    renderFcu();
    const up = screen.getByRole('button', { name: 'Selected altitude: increase by 100' });
    fireEvent.pointerDown(up, { button: 0, pointerId: 1 });
    act(() => {
      vi.advanceTimersByTime(400 + 120);
    });
    fireEvent.pointerUp(up, { pointerId: 1 });
    // The click that ends a pointer press does not step again.
    fireEvent.click(up);
    vi.useRealTimers();
    await waitFor(() => {
      expect(commandsPosted()).toEqual([
        { type: 'fcu.setAltitude', altitude: 5100 },
        { type: 'fcu.setAltitude', altitude: 5200 },
        { type: 'fcu.setAltitude', altitude: 5300 },
      ]);
    });
  });

  it('turns a knob with a finger up its window: one command when the finger lifts', async () => {
    renderFcu();
    const alt = screen.getByRole('spinbutton', { name: 'Selected altitude: 5000 feet' });
    const well = alt.parentElement;
    if (!well) throw new Error('no ALT window');
    fireEvent.pointerDown(well, { button: 0, pointerId: 7, clientX: 100, clientY: 100 });
    // A horizontal swipe turns nothing.
    fireEvent.pointerMove(well, { pointerId: 7, clientX: 200, clientY: 100 });
    expect(screen.queryByText(/^TURN /)).toBeNull();
    for (const y of [90, 80, 70, 60, 50, 40]) {
      fireEvent.pointerMove(well, { pointerId: 7, clientX: 200, clientY: y });
    }
    expect(screen.getByText(/^TURN \+\d+000$/)).toBeDefined();
    expect(commandsPosted()).toEqual([]);
    fireEvent.pointerUp(well, { pointerId: 7, clientX: 200, clientY: 40 });
    await waitFor(() => {
      expect(commandsPosted()).toHaveLength(1);
    });
    const [command] = commandsPosted();
    expect(command).toMatchObject({ type: 'fcu.setAltitude' });
    const turned =
      typeof command === 'object' && command !== null && 'altitude' in command
        ? Number(command.altitude)
        : Number.NaN;
    expect(turned).toBeGreaterThan(5000);
    expect(turned % 1000).toBe(0);
  });

  it('turns nothing for a touch that does not travel a detent', () => {
    renderFcu();
    const alt = screen.getByRole('spinbutton', { name: 'Selected altitude: 5000 feet' });
    const well = alt.parentElement;
    if (!well) throw new Error('no ALT window');
    fireEvent.pointerDown(well, { button: 0, pointerId: 3, clientX: 100, clientY: 100 });
    fireEvent.pointerUp(well, { pointerId: 3, clientX: 100, clientY: 100 });
    fireEvent.pointerDown(well, { button: 0, pointerId: 4, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(well, { pointerId: 4, clientX: 100, clientY: 40 });
    fireEvent.pointerCancel(well, { pointerId: 4 });
    expect(commandsPosted()).toEqual([]);
  });

  it('on a phone, keeps the four windows in a strip and the tapped one on the big knob', async () => {
    renderFcu(true);
    const strip = screen.getByRole('group', { name: 'FCU windows' });
    expect(within(strip).getAllByRole('button')).toHaveLength(4);
    fireEvent.click(within(strip).getByRole('button', { name: /Selected heading/ }));
    const knob = screen.getByRole('group', { name: 'HDG knob' });
    fireEvent.click(within(knob).getByRole('button', { name: 'Selected heading: increase by 10' }));
    await waitFor(() => {
      expect(commandsPosted()).toEqual([{ type: 'fcu.setHeading', heading: 280 }]);
    });
  });
});
