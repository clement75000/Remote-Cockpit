import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import type { AircraftIdentityDto, CommandLogDto, SystemsDto } from '@remote-cockpit/shared';
import { AppProviders } from '../../../app/AppProviders';
import { queryKeys } from '../../../shared/api/query-keys';
import { usePairingStore } from '../../../shared/state/pairing-store';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { applyServerMessage } from '../../../shared/telemetry/bridge';
import { FlightDeckWorkspace } from '../components/FlightDeckWorkspace';
import { AUTOFLIGHT, IDENTITY, SYSTEMS, execution, log, position } from './fixtures';

const bodyOf = (init: RequestInit | undefined): unknown =>
  typeof init?.body === 'string' ? JSON.parse(init.body) : null;

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
let fetchMock: ReturnType<typeof vi.fn<Fetch>>;
let answer: (body: unknown, init?: RequestInit) => Response;

const posted = () =>
  fetchMock.mock.calls
    .filter(([url, init]) => url === '/api/v1/commands' && init?.method === 'POST')
    .map(([, init]) => bodyOf(init));

function renderPage(
  path: string,
  options: {
    readonly identity?: AircraftIdentityDto;
    readonly systems?: SystemsDto;
    readonly groundSpeed?: number;
    readonly log?: CommandLogDto;
  } = {},
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(queryKeys.aircraftIdentity(), options.identity ?? IDENTITY);
  queryClient.setQueryData(
    queryKeys.aircraftState(),
    position({ groundSpeed: options.groundSpeed ?? 0 }),
  );
  queryClient.setQueryData(queryKeys.autoflight(), AUTOFLIGHT);
  queryClient.setQueryData(
    queryKeys.systems(),
    options.systems === undefined ? SYSTEMS : options.systems,
  );
  queryClient.setQueryData(queryKeys.commandLog(), options.log ?? log());
  queryClient.setQueryData(queryKeys.simulatorConnection(), {
    provider: 'mock',
    connection: 'connected',
    transports: {},
    simulatorVersion: 'unknown',
  });
  render(
    <AppProviders queryClient={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/flight-deck/*" element={<FlightDeckWorkspace />} />
        </Routes>
      </MemoryRouter>
    </AppProviders>,
  );
  /** A WS `commands` event, as the telemetry bridge delivers it. */
  const push = (payload: CommandLogDto) => {
    act(() => {
      applyServerMessage(queryClient, {
        v: 1,
        kind: 'event',
        channel: 'commands',
        seq: 0,
        at: new Date().toISOString(),
        payload,
      });
    });
  };
  return { queryClient, push };
}

beforeEach(() => {
  usePairingStore.setState({ token: 'tok', deviceId: 'd1' });
  usePreferencesStore.setState({ theme: { kind: 'preset', id: 'dark' } });
  answer = () => Response.json({ commandId: 'c1', status: 'pending' }, { status: 202 });
  fetchMock = vi.fn<Fetch>((url, init) =>
    url === '/api/v1/commands' && init?.method === 'POST'
      ? Promise.resolve(answer(bodyOf(init), init))
      : Promise.reject(new TypeError('no network in tests')),
  );
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Flight Deck › FCU', () => {
  it('shows the FCU read-back and sends knob turns, then follows the lifecycle', async () => {
    const { push } = renderPage('/flight-deck/fcu');
    expect(screen.getByLabelText('Selected altitude: 5000 feet')).toBeDefined();
    expect(screen.getByLabelText('Selected speed: managed, dashes')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Selected altitude: increase by 1000' }));
    await waitFor(() => {
      expect(posted()).toEqual([
        { command: { type: 'fcu.setAltitude', altitude: 6000 }, guardConfirmed: false },
      ]);
    });
    push(log(execution({ status: 'pending' })));
    expect(
      await screen.findByRole('status', { name: 'Selected altitude: SENDING…' }),
    ).toBeDefined();
    push(log(execution({ status: 'confirmed', roundTripMs: 80 })));
    expect(
      await screen.findByRole('status', { name: 'Selected altitude: CONFIRMED' }),
    ).toBeDefined();
    push(
      log(execution({ status: 'failed', outcome: { code: 'NO_READBACK', detail: 'No change.' } })),
    );
    expect(
      await screen.findByRole('status', { name: 'Selected altitude: NOT CONFIRMED: No change.' }),
    ).toBeDefined();
  });

  it('pushes and pulls knobs and toggles autoflight pushbuttons from their read-back', async () => {
    renderPage('/flight-deck/fcu');
    fireEvent.click(screen.getByRole('button', { name: 'Pull HDG knob' }));
    fireEvent.click(screen.getByRole('button', { name: 'Autopilot 1, engaged' }));
    fireEvent.click(screen.getByRole('button', { name: 'Speed or Mach, now knots, off' }));
    await waitFor(() => {
      expect(posted().map((body) => (body as { command: unknown }).command)).toEqual([
        { type: 'fcu.pull', knob: 'heading' },
        { type: 'autoflight.set', button: 'ap1', on: false },
        { type: 'fcu.setSpeedUnit', unit: 'mach' },
      ]);
    });
  });
});

describe('Flight Deck › guarded actions', () => {
  it('asks before an engine master command and sends it only when confirmed', async () => {
    renderPage('/flight-deck/engines');
    const master = screen.getByRole('group', { name: 'Engine 1 master' });
    fireEvent.click(within(master).getByRole('button', { name: 'OFF' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('ENG 1 MASTER OFF')).toBeDefined();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });
    expect(posted()).toEqual([]);

    fireEvent.click(within(master).getByRole('button', { name: 'OFF' }));
    fireEvent.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Confirm' }),
    );
    await waitFor(() => {
      expect(posted()).toEqual([
        { command: { type: 'engine.master', engine: 1, on: false }, guardConfirmed: true },
      ]);
    });
  });

  it('opens the guard when the server asks for a confirmation the client did not expect', async () => {
    answer = (body) =>
      (body as { guardConfirmed: boolean }).guardConfirmed
        ? Response.json({ commandId: 'c2', status: 'pending' }, { status: 202 })
        : Response.json(
            {
              type: 'x',
              title: 'Command rejected',
              status: 422,
              code: 'GUARD_CONFIRMATION_REQUIRED',
              detail: 'PARKING BRAKE WHILE MOVING.',
            },
            { status: 422 },
          );
    renderPage('/flight-deck/ground');
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Parking brake' })).getByRole('button', {
        name: 'ON',
      }),
    );
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('PARKING BRAKE WHILE MOVING.')).toBeDefined();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }));
    await waitFor(() => {
      expect(posted()).toHaveLength(2);
    });
  });

  it('guards the parking brake while moving', async () => {
    renderPage('/flight-deck/ground', { groundSpeed: 20 });
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Parking brake' })).getByRole('button', {
        name: 'ON',
      }),
    );
    expect(
      within(await screen.findByRole('alertdialog')).getByText('PARKING BRAKE WHILE MOVING'),
    ).toBeDefined();
  });
});

describe('Flight Deck › systems pages', () => {
  it('sets lights from overhead-style switches', async () => {
    renderPage('/flight-deck/lighting');
    const strobe = screen.getByRole('group', { name: 'Strobe lights' });
    expect(within(strobe).getByRole('button', { name: 'AUTO' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(within(strobe).getByRole('button', { name: 'ON' }));
    await waitFor(() => {
      expect(posted()).toEqual([
        {
          command: { type: 'lighting.set', light: 'strobe', position: 'on' },
          guardConfirmed: false,
        },
      ]);
    });
  });

  it('works the APU and shows engine states', async () => {
    renderPage('/flight-deck/engines');
    expect(screen.getByText('ENG 2 STARTING')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'APU bleed, off' }));
    fireEvent.click(screen.getByRole('button', { name: 'APU fire pushbutton, off' }));
    expect(within(await screen.findByRole('alertdialog')).getByText('APU FIRE PUSH')).toBeDefined();
    await waitFor(() => {
      expect(posted()).toEqual([
        { command: { type: 'apu.bleed', on: true }, guardConfirmed: false },
      ]);
    });
  });

  it('tunes radios and the transponder, refusing what is not a channel', async () => {
    renderPage('/flight-deck/radios');
    expect(screen.getByLabelText('COM 1 active 121.805')).toBeDefined();
    fireEvent.change(screen.getByLabelText('COM 1 STBY'), { target: { value: '140.000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Set COM 1 STBY' }));
    expect(await screen.findByText(/Not a COM channel/)).toBeDefined();
    fireEvent.change(screen.getByLabelText('COM 1 STBY'), { target: { value: '121.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Set COM 1 STBY' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Transfer NAV 2: swap active and standby' }),
    );
    fireEvent.change(screen.getByLabelText('SQUAWK'), { target: { value: '7000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Set SQUAWK' }));
    await waitFor(() => {
      expect(posted().map((body) => (body as { command: unknown }).command)).toEqual([
        { type: 'radio.setStandby', radio: 'com1', frequency: 121_500 },
        { type: 'radio.swap', radio: 'nav2' },
        { type: 'transponder.setCode', code: '7000' },
      ]);
    });
  });

  it('shows moving doors and the refusal reason from the server', () => {
    renderPage('/flight-deck/ground', {
      log: log(
        execution({
          target: 'door.cargo',
          command: { type: 'door.set', door: 'cargo', open: false },
          status: 'rejected',
          outcome: {
            code: 'NOT_STOPPED_ON_GROUND',
            detail: 'Doors can only be operated when stopped on the ground.',
          },
        }),
      ),
    });
    expect(screen.getByText('MOVING')).toBeDefined();
    expect(
      screen.getByRole('status', {
        name: 'Forward cargo door: REFUSED: Doors can only be operated when stopped on the ground.',
      }),
    ).toBeDefined();
  });

  it('explains missing data, hides unsupported pages and shows the command round trip', () => {
    renderPage('/flight-deck/radios', {
      systems: null,
      identity: { ...IDENTITY, capabilities: ['radios'] },
      log: { recent: [], latency: { samples: 12, p50Ms: 61, p95Ms: 118, maxMs: 131 } },
    });
    expect(screen.getByText('Waiting for the flight deck state of the aircraft…')).toBeDefined();
    const pages = screen.getByRole('navigation', { name: 'Flight Deck pages' });
    expect(
      within(pages)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['RADIO', 'STATUS']);
    fireEvent.click(within(pages).getByText('STATUS'));
    expect(
      screen.getByRole('group', { name: '95th percentile round trip, 118 milliseconds' }),
    ).toBeDefined();
  });
});

describe('Flight Deck workspace', () => {
  it('lands on the FCU at the workspace root, without a redirect', () => {
    renderPage('/flight-deck');
    expect(screen.getByLabelText('Selected altitude: 5000 feet')).toBeDefined();
    const pages = screen.getByRole('navigation', { name: 'Flight Deck pages' });
    expect(within(pages).getByText('FCU').getAttribute('aria-current')).toBeNull();
    expect(within(pages).getByText('FCU').className).not.toBe(
      within(pages).getByText('ENG').className,
    );
  });
});
