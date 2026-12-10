import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { MemoryRouter, Routes } from 'react-router';
import type { AircraftIdentityDto, CommandLogDto, SystemsDto } from '@remote-cockpit/shared';
import { AppProviders } from '../../../app/AppProviders';
import { queryKeys } from '../../../shared/api/query-keys';
import { usePairingStore } from '../../../shared/state/pairing-store';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { applyServerMessage } from '../../../shared/telemetry/bridge';
import { sectionRoutes } from '../../../test-utils/section-routes';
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
        <Routes>{sectionRoutes()}</Routes>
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
  usePreferencesStore.setState({ theme: { kind: 'preset', id: 'dark' }, confirmDestructive: true });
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
    const { push } = renderPage('/flight/fcu');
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
    renderPage('/flight/fcu');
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

describe('Flight Deck › MASTER WARN and MASTER CAUT', () => {
  it('lights them from the read-back and sends a press', async () => {
    renderPage('/flight/fcu', {
      systems: { ...SYSTEMS, masterLights: { warning: true, caution: false } },
    });
    const getters = screen.getByRole('region', { name: 'Attention getters' });
    expect(within(getters).getByRole('button', { name: 'Master caution, off' })).toBeDefined();
    fireEvent.click(within(getters).getByRole('button', { name: 'Master warning, lit' }));
    await waitFor(() => {
      expect(posted()).toEqual([
        { command: { type: 'master.press', light: 'warning' }, guardConfirmed: false },
      ]);
    });
  });
});

describe('Flight Deck › guarded actions', () => {
  it('asks before an engine master command and sends it only when confirmed', async () => {
    renderPage('/aircraft/controls');
    const master = screen.getByRole('group', { name: 'Engine 1 master' });
    fireEvent.click(within(master).getByRole('button', { name: 'OFF' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('ENG 1 MASTER OFF')).toBeDefined();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    // Gone from the page, not only hidden: a dialog still closing would hide the next one.
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog', { hidden: true })).toBeNull();
    });
    expect(posted()).toEqual([]);

    fireEvent.click(within(master).getByRole('button', { name: 'OFF' }));
    // Under a full parallel test run the modal can take over a second to become accessible.
    const confirm = await screen.findByRole('alertdialog', {}, { timeout: 5000 });
    fireEvent.click(
      await within(confirm).findByRole('button', { name: 'Confirm' }, { timeout: 5000 }),
    );
    await waitFor(() => {
      expect(posted()).toEqual([
        { command: { type: 'engine.master', engine: 1, on: false }, guardConfirmed: true },
      ]);
    });
    // Room for the two 5 s waits above: the default 5 s per test is too short on a busy runner.
  }, 15_000);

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
    renderPage('/aircraft/controls');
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
    renderPage('/aircraft/controls', { groundSpeed: 20 });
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
    renderPage('/overhead/press-lt');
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

  it('shows engine states on F/CTL, the APU being on the overhead', () => {
    renderPage('/aircraft/controls');
    expect(screen.getByText('ENG 2 STARTING')).toBeDefined();
    expect(screen.queryByRole('button', { name: /^APU master switch/ })).toBeNull();
  });

  it('works APU BLEED in AIR COND on the overhead', async () => {
    renderPage('/overhead/elec-air');
    fireEvent.click(screen.getByRole('button', { name: /^APU bleed, off/ }));
    await waitFor(() => {
      expect(posted()).toEqual([
        { command: { type: 'apu.bleed', on: true }, guardConfirmed: false },
      ]);
    });
  });

  it('keeps the FIRE panel on the overhead, the first press lifting the guard', async () => {
    renderPage('/overhead/adirs');
    fireEvent.click(screen.getByRole('button', { name: 'APU fire pushbutton, guarded' }));
    await waitFor(() => {
      expect(posted()).toEqual([
        { command: { type: 'fire.guard', zone: 'apu', open: true }, guardConfirmed: false },
      ]);
    });
  });

  it('tunes radios and the transponder, refusing what is not a channel', async () => {
    renderPage('/flight/radio');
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

  it('shows moving doors and the refusal reason from the server', async () => {
    const refused = execution({
      target: 'door.cargo',
      command: { type: 'door.set', door: 'cargo', open: false },
      status: 'rejected',
      outcome: {
        code: 'NOT_STOPPED_ON_GROUND',
        detail: 'Doors can only be operated when stopped on the ground.',
      },
    });
    const { push } = renderPage('/airport/services');
    expect(
      within(screen.getByRole('region', { name: 'AIRCRAFT' })).getByText('MOVING'),
    ).toBeDefined();
    push(log(refused));
    expect(
      await screen.findByRole('status', {
        name: 'Forward cargo door: REFUSED: Doors can only be operated when stopped on the ground.',
      }),
    ).toBeDefined();
  });

  it('does not replay a refusal that settled before the page opened', () => {
    renderPage('/airport/services', {
      log: log(
        execution({
          target: 'door.cargo',
          command: { type: 'door.set', door: 'cargo', open: false },
          status: 'rejected',
          outcome: { code: 'NOT_STOPPED_ON_GROUND', detail: 'Doors only on the ground.' },
        }),
      ),
    });
    expect(screen.queryByText(/REFUSED/)).toBeNull();
  });

  it('calls ground services from the aircraft view, showing the GPU state', async () => {
    renderPage('/airport/services');
    // Fixture: no external power. The view is the page's only door and service controls.
    expect(screen.queryByRole('region', { name: 'DOORS' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'GROUND SERVICES' })).toBeNull();
    const view = within(screen.getByRole('region', { name: 'AIRCRAFT' }));
    expect(view.getByText('NOT CONNECTED')).toBeDefined();
    fireEvent.click(view.getByRole('button', { name: /^Jet bridge on the aircraft view/ }));
    fireEvent.click(view.getByRole('button', { name: /^Ground power unit on the aircraft view/ }));
    await waitFor(() => {
      expect(posted().map((body) => (body as { command: unknown }).command)).toEqual([
        { type: 'groundService.toggle', service: 'jetway' },
        { type: 'groundService.toggle', service: 'gpu' },
      ]);
    });
  });

  it('shows the aircraft from above and works its doors and vehicles (#117)', async () => {
    renderPage('/airport/services');
    // Fixture: main door closed, cargo door open, catering door moving, no external power.
    const view = within(screen.getByRole('region', { name: 'AIRCRAFT' }));
    // No boarding and no refuelling: two displays, not keys.
    expect(view.getAllByText('IDLE')).toHaveLength(2);
    expect(view.getByText('FUEL').closest('button')).toBeNull();
    expect(view.getByText('Refuelling: IDLE. Set the fuel on Weight & Balance.')).toBeDefined();
    const moving = view.getByRole('button', {
      name: 'Catering door, aft right on the aircraft view: MOVING.',
    });
    expect((moving as HTMLButtonElement).disabled).toBe(true);
    expect(
      view.getByRole('button', {
        name: 'Main door, forward left on the aircraft view: CLOSED. Press to open.',
      }),
    ).toBeDefined();
    fireEvent.click(view.getByRole('button', { name: /^Ground power unit on the aircraft view/ }));
    await waitFor(() => {
      expect(posted()).toEqual([
        { command: { type: 'groundService.toggle', service: 'gpu' }, guardConfirmed: false },
      ]);
    });
    // A door is guarded.
    fireEvent.click(
      view.getByRole('button', {
        name: 'Forward cargo door on the aircraft view: OPEN. Press to close.',
      }),
    );
    const confirm = await screen.findByRole('alertdialog', {}, { timeout: 5000 });
    expect(within(confirm).getByText('CARGO DOOR CLOSE')).toBeDefined();
    fireEvent.click(
      await within(confirm).findByRole('button', { name: 'Confirm' }, { timeout: 5000 }),
    );
    await waitFor(() => {
      expect(posted()).toContainEqual({
        command: { type: 'door.set', door: 'cargo', open: false },
        guardConfirmed: true,
      });
    });
  }, 15_000);

  it('calls the pushback tug, then drives it with the sliders and STOP once attached', async () => {
    renderPage('/airport/services');
    expect(screen.getByText('NO TUG')).toBeDefined();
    const speed = screen.getByRole('slider', { name: 'Tug speed' });
    expect((speed as HTMLInputElement).disabled).toBe(true);
    const tug = screen.getByRole('group', { name: 'Pushback tug' });
    fireEvent.click(within(tug).getByRole('button', { name: 'CALL' }));
    await waitFor(() => {
      expect(posted().map((body) => (body as { command: unknown }).command)).toEqual([
        { type: 'pushback.tug', attached: true },
      ]);
    });
  });

  it('sends the slider position and STOP to an attached tug', async () => {
    const attached: NonNullable<SystemsDto> = {
      ...SYSTEMS,
      ground: {
        ...SYSTEMS.ground,
        parkingBrake: false,
        pushback: true,
        tug: { status: 'attached', systemEnabled: true, speedFactor: 0, steerFactor: 0 },
      },
    };
    renderPage('/airport/services', { systems: attached });
    expect(screen.getByText('ATTACHED')).toBeDefined();
    fireEvent.change(screen.getByRole('slider', { name: 'Tug speed' }), {
      target: { value: '-0.4' },
    });
    expect(screen.getByText('BACK 40 %')).toBeDefined();
    fireEvent.click(
      screen.getByRole('button', { name: 'Stop the tug: speed and steering to zero' }),
    );
    await waitFor(() => {
      expect(posted().map((body) => (body as { command: unknown }).command)).toEqual([
        { type: 'pushback.speed', factor: -0.4 },
        { type: 'pushback.speed', factor: 0 },
        { type: 'pushback.steer', factor: 0 },
      ]);
    });
  });

  it('explains missing data, hides unsupported pages and shows the command round trip', () => {
    renderPage('/flight/radio', {
      systems: null,
      identity: { ...IDENTITY, capabilities: ['radios'] },
      log: { recent: [], latency: { samples: 12, p50Ms: 61, p95Ms: 118, maxMs: 131 } },
    });
    expect(screen.getByText('Waiting for the flight deck state of the aircraft…')).toBeDefined();
    // With one page left, the Flight section shows its F-PLN/VNAV/MAP keys beside RADIO.
    const pages = screen.getByRole('navigation', { name: 'Flight pages' });
    expect(
      within(pages)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['RADIO', 'F-PLN', 'VNAV', 'MAP']);
    cleanup();
    renderPage('/settings/diagnostics', {
      log: { recent: [], latency: { samples: 12, p50Ms: 61, p95Ms: 118, maxMs: 131 } },
    });
    expect(
      screen.getByRole('group', { name: '95th percentile round trip, 118 milliseconds' }),
    ).toBeDefined();
  });
});

describe('Flight Deck › overhead, cabin, EFIS and brakes', () => {
  it('works the ADIRS page from its read-back', async () => {
    renderPage('/overhead/adirs');
    const ir3 = screen.getByRole('radiogroup', { name: 'ADIRS 3 mode selector' });
    expect(within(ir3).getByRole('radio', { name: 'ATT' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    fireEvent.click(within(ir3).getByRole('radio', { name: 'NAV' }));
    await waitFor(() => {
      expect(posted()).toEqual([
        { command: { type: 'adirs.mode', adirs: 'ir3', mode: 'nav' }, guardConfirmed: false },
      ]);
    });
  });

  it('works the wipers on PRESS/LT', async () => {
    renderPage('/overhead/press-lt');
    const wiper = screen.getByRole('radiogroup', { name: "First officer's wiper" });
    fireEvent.click(within(wiper).getByRole('radio', { name: 'FAST' }));
    await waitFor(() => {
      expect(posted()).toEqual([
        { command: { type: 'wiper.set', wiper: 'right', speed: 'fast' }, guardConfirmed: false },
      ]);
    });
  });

  it('works the fuel pumps on the OVHD page', async () => {
    renderPage('/overhead/adirs');
    fireEvent.click(screen.getByRole('button', { name: /^Centre tank left transfer, off/ }));
    await waitFor(() => {
      expect(posted()).toEqual([
        { command: { type: 'fuel.pump', pump: 'c1', on: true }, guardConfirmed: false },
      ]);
    });
  });

  it('shows EXT PWR as one lighted pushbutton on ELEC/AIR', () => {
    renderPage('/overhead/elec-air');
    // Its AVAIL/ON legends come from the aircraft.
    expect(screen.getByRole('button', { name: /^External power, off/ })).toBeDefined();
  });

  it('draws the BUS TIE lines as on the panel: raised onto the tie line, legs below (#94)', () => {
    renderPage('/overhead/elec-air');
    const busTie = screen.getByRole('button', { name: /^Bus tie/ });
    const item = busTie.closest('[data-raised]');
    // The tie line runs into its side: it sits up on the line, not under a bracket fed from above.
    expect(item).not.toBeNull();
    expect(item?.querySelector('[data-schematic]') ?? null).toBeNull();
    // APU GEN and EXT PWR turn up into its bottom edge, one leg each side of its centre.
    const grid = item?.parentElement;
    expect(grid?.querySelectorAll('[data-legs]')).toHaveLength(1);
  });

  it('draws IDG 1 and IDG 2 under their red guards, kept to the aircraft (#87)', () => {
    renderPage('/overhead/elec-air');
    for (const idg of ['IDG 1', 'IDG 2']) {
      const button = screen.getByRole('button', {
        name: new RegExp(`^${idg} disconnect \\(guarded`),
      });
      expect(button.hasAttribute('disabled')).toBe(true);
      const housing = button.closest('[data-guarded]');
      expect(housing).not.toBeNull();
      expect(housing?.querySelector('[data-guard="closed"]') ?? null).not.toBeNull();
    }
  });

  it('draws RAT MAN ON under its red guard, and the PTU key under its PTU box', () => {
    renderPage('/overhead/adirs');
    const rat = screen.getByRole('button', { name: /^RAT manual on \(guarded/ });
    expect(rat.hasAttribute('disabled')).toBe(true);
    const housing = rat.closest('[data-guarded]');
    expect(housing?.querySelector('[data-guard="closed"]')?.getAttribute('data-guard-tone')).toBe(
      'red',
    );
    // The PTU box over the key names it: no bracket, its own title left to the compact layout.
    const ptu = screen.getByRole('button', { name: /^Power transfer unit/ });
    const item = ptu.closest('[data-boxed]');
    expect(item).not.toBeNull();
    expect(item?.querySelector('[data-legend]')?.textContent).toBe('PTU');
    expect(item?.querySelector('[data-schematic]') ?? null).toBeNull();
  });

  it('draws RAM AIR under its black guard, lifted before the command is sent (#90)', async () => {
    renderPage('/overhead/elec-air');
    const covered = screen.getByRole('button', { name: /^Ram air \(guarded, press to lift/ });
    const housing = covered.closest('[data-guarded]');
    expect(housing?.querySelector('[data-guard="closed"]')?.getAttribute('data-guard-tone')).toBe(
      'black',
    );
    fireEvent.click(covered);
    // The first press only lifts the guard.
    expect(housing?.querySelector('[data-guard="open"]') ?? null).not.toBeNull();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(posted()).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: /^Ram air \(guard open\)/ }));
    const dialog = await screen.findByRole('alertdialog', {}, { timeout: 5000 });
    expect(within(dialog).getByText('RAM AIR ON')).toBeDefined();
    expect(posted()).toEqual([]);
    fireEvent.click(
      await within(dialog).findByRole('button', { name: 'Confirm' }, { timeout: 5000 }),
    );
    await waitFor(() => {
      expect(posted()).toEqual([
        {
          command: { type: 'overhead.pushbutton', button: 'ramAir', on: false },
          guardConfirmed: true,
        },
      ]);
    });
  }, 15_000);

  it('never presses RAM AIR through its closed guard, even without confirmations', async () => {
    usePreferencesStore.setState({ confirmDestructive: false });
    renderPage('/overhead/elec-air');
    fireEvent.click(screen.getByRole('button', { name: /^Ram air \(guarded/ }));
    expect(posted()).toEqual([]);
    // Closed again with its ×: the next press lifts it again instead of pressing.
    fireEvent.click(screen.getByRole('button', { name: 'Close the RAM AIR guard' }));
    const guarded = screen.getByRole('button', { name: /^Ram air \(guarded/ });
    expect(document.activeElement).toBe(guarded);
    fireEvent.click(guarded);
    expect(posted()).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: /^Ram air \(guard open\)/ }));
    await waitFor(() => {
      expect(posted()).toEqual([
        {
          command: { type: 'overhead.pushbutton', button: 'ramAir', on: false },
          guardConfirmed: true,
        },
      ]);
    });
  });

  it('calls the cabin and sets the signs from the overhead', async () => {
    renderPage('/overhead/press-lt');
    fireEvent.click(screen.getByRole('button', { name: 'Call the mechanic' }));
    const belts = screen.getByRole('group', { name: 'Seat belt signs' });
    fireEvent.click(within(belts).getByRole('button', { name: 'OFF' }));
    await waitFor(() => {
      expect(posted()).toEqual([
        { command: { type: 'calls.press', call: 'mech' }, guardConfirmed: false },
        {
          command: { type: 'lighting.set', light: 'seatBelts', position: 'off' },
          guardConfirmed: false,
        },
      ]);
    });
  });

  it('sets QNH in the unit shown, the ND mode, LS, brightness and radar', async () => {
    renderPage('/flight/efis');
    expect(screen.getByRole('status', { name: 'Captain baro 1018' })).toBeDefined();
    expect(screen.getByLabelText('First officer baro STD')).toBeDefined();
    expect(screen.getByRole('button', { name: 'First officer QNH: type a value' })).toHaveProperty(
      'disabled',
      true,
    );
    expect(screen.queryByLabelText('QNH (hPa)')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Captain QNH: type a value' }));
    fireEvent.change(screen.getByLabelText('QNH (hPa)'), { target: { value: '1009' } });
    fireEvent.click(screen.getByRole('button', { name: 'Set QNH (hPa)' }));
    expect(screen.queryByLabelText('QNH (hPa)')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Captain QNH: type a value' }));
    expect(document.activeElement).toBe(screen.getByLabelText('QNH (hPa)'));
    fireEvent.keyDown(screen.getByLabelText('QNH (hPa)'), { key: 'Escape' });
    expect(screen.queryByLabelText('QNH (hPa)')).toBeNull();
    expect(
      screen.getByRole('button', { name: 'First officer QNH: set the simulator value 30.17 inHg' }),
    ).toHaveProperty('disabled', true);
    fireEvent.click(
      screen.getByRole('button', { name: 'Captain QNH: set the simulator value 1022 hPa' }),
    );
    const nd = screen.getByRole('radiogroup', { name: 'First officer ND mode' });
    fireEvent.click(within(nd).getByRole('radio', { name: 'PLAN' }));
    const range = screen.getByRole('radiogroup', { name: 'Captain ND range' });
    fireEvent.click(within(range).getByRole('radio', { name: '160' }));
    fireEvent.click(screen.getByRole('button', { name: 'First officer ADF/VOR 2: move right' }));
    expect(screen.getByLabelText('Lower ECAM brightness 42%')).toBeDefined();
    const lower = screen.getByRole('radiogroup', { name: 'Lower ECAM brightness' });
    fireEvent.click(within(lower).getByRole('radio', { name: '50' }));
    fireEvent.click(screen.getByRole('button', { name: 'Multiscan: move left' }));
    await waitFor(() => {
      expect(posted()).toEqual([
        { command: { type: 'efis.setBaro', side: 'capt', pressure: 1009 }, guardConfirmed: false },
        { command: { type: 'efis.setBaro', side: 'capt', pressure: 1022 }, guardConfirmed: false },
        { command: { type: 'efis.ndMode', side: 'fo', mode: 'plan' }, guardConfirmed: false },
        { command: { type: 'efis.ndRange', side: 'capt', range: 160 }, guardConfirmed: false },
        {
          command: { type: 'efis.navaid', side: 'fo', navaid: 2, mode: 'vor' },
          guardConfirmed: false,
        },
        {
          command: { type: 'display.brightness', display: 'ecamLower', brightness: 50 },
          guardConfirmed: false,
        },
        { command: { type: 'radar.multiscan', auto: false }, guardConfirmed: false },
      ]);
    });
  });

  it('arms the autobrake from the Ground page', async () => {
    renderPage('/aircraft/controls');
    const autobrake = screen.getByRole('group', { name: 'Autobrake' });
    fireEvent.click(within(autobrake).getByRole('button', { name: 'MAX' }));
    await waitFor(() => {
      expect(posted()).toEqual([
        { command: { type: 'brakes.autobrake', mode: 'max' }, guardConfirmed: false },
      ]);
    });
  });
});

describe('Flight Deck › flight controls', () => {
  it('moves the levers to a detent at once, without asking', async () => {
    renderPage('/aircraft/controls');
    const detent = screen.getByRole('group', { name: 'Thrust lever detent' });
    expect(within(detent).getByRole('button', { name: 'CL' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(within(detent).getByRole('button', { name: 'FLX/MCT' }));
    fireEvent.click(within(detent).getByRole('button', { name: 'MAX REV' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await waitFor(() => {
      expect(posted()).toEqual([
        { command: { type: 'thrust.set', angle: 35 }, guardConfirmed: false },
        { command: { type: 'thrust.set', angle: -20 }, guardConfirmed: false },
      ]);
    });
  });

  it('shows each brake control in its own card on the flight controls page', () => {
    renderPage('/aircraft/controls');
    for (const [card, group] of [
      ['PARK BRK', 'Parking brake'],
      ['AUTO BRK', 'Autobrake'],
      ['A/SKID & N/W STRG', 'Anti-skid and nose wheel steering'],
    ] as const) {
      const region = screen.getByRole('region', { name: card });
      expect(within(region).getByRole('group', { name: group })).toBeDefined();
    }
  });

  it('shows the gear legs and moves the gear lever', async () => {
    renderPage('/aircraft/controls');
    const gear = screen.getByRole('region', { name: 'LDG GEAR' });
    expect(within(gear).getAllByText('DOWN')).toHaveLength(4); // the lever key and three legs
    fireEvent.click(
      within(within(gear).getByRole('group', { name: 'Landing gear lever' })).getByRole('button', {
        name: 'UP',
      }),
    );
    await waitFor(() => {
      expect(posted()).toEqual([
        { command: { type: 'gear.lever', down: false }, guardConfirmed: false },
      ]);
    });
  });

  it('moves both levers from one by default (SYNC), and one alone with SYNC off', async () => {
    usePreferencesStore.setState({ thrustLeverSync: true });
    renderPage('/aircraft/controls');
    const sync = screen.getByRole('button', { name: /Move both thrust levers together/ });
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Thrust lever 1' }), { key: 'PageUp' });
    await waitFor(() => {
      expect(posted()).toEqual([
        { command: { type: 'thrust.set', angle: 35 }, guardConfirmed: false },
      ]);
    });
    fireEvent.click(sync);
    expect(usePreferencesStore.getState().thrustLeverSync).toBe(false);
    const lever2 = screen.getByRole('slider', { name: 'Thrust lever 2' });
    expect(lever2.getAttribute('aria-valuetext')).toBe('CL, 56%');
    fireEvent.keyDown(lever2, { key: 'PageUp' });
    fireEvent.keyDown(lever2, { key: 'ArrowDown' });
    const lever1 = screen.getByRole('slider', { name: 'Thrust lever 1' });
    fireEvent.keyDown(lever1, { key: 'Enter' });
    await waitFor(() => {
      expect(posted()).toEqual([
        { command: { type: 'thrust.set', angle: 35 }, guardConfirmed: false },
        { command: { type: 'thrust.set', angle: 35, lever: 2 }, guardConfirmed: false },
        { command: { type: 'thrust.set', angle: 22.5, lever: 2 }, guardConfirmed: false },
      ]);
    });
  });

  it('drags a lever and drops it into the detent it is near', async () => {
    usePreferencesStore.setState({ thrustLeverSync: false });
    renderPage('/aircraft/controls');
    const quadrant = screen.getByTitle('Thrust levers').closest('svg');
    if (!quadrant) throw new Error('quadrant expected');
    // Drawn 560 units tall at 560 px: the track runs from y 30 (TOGA) to 530 (MAX REV).
    quadrant.getBoundingClientRect = () => new DOMRect(0, 0, 380, 560);
    const pointer = (type: string, target: Element, clientY: number) => {
      fireEvent(target, new MouseEvent(type, { bubbles: true, clientY }));
    };
    const lever1 = screen.getByRole('slider', { name: 'Thrust lever 1' });
    pointer('pointerdown', lever1, 184);
    pointer('pointermove', quadrant, 107); // ≈ 35°: FLX/MCT
    expect(lever1.getAttribute('aria-valuetext')).not.toBe('CL');
    pointer('pointerup', quadrant, 107);
    await waitFor(() => {
      expect(posted()).toEqual([
        { command: { type: 'thrust.set', angle: 35, lever: 1 }, guardConfirmed: false },
      ]);
    });
  });

  it('turns the pitch trim wheel beside the levers', async () => {
    renderPage('/aircraft/controls');
    const wheel = screen.getByRole('slider', { name: 'Pitch trim wheel' });
    expect(wheel.getAttribute('aria-valuetext')).toBe('1.2 UP');
    fireEvent.keyDown(wheel, { key: 'PageDown' });
    await waitFor(() => {
      expect(posted()).toEqual([
        { command: { type: 'trim.pitch', angle: 0.2 }, guardConfirmed: false },
      ]);
    });
    // Shown where it was turned until the aircraft reads it back.
    expect(wheel.getAttribute('aria-valuetext')).toBe('0.2 UP');
  });

  it('sets the speed brake, flaps and trims', async () => {
    renderPage('/aircraft/controls');
    expect(screen.getByLabelText('Pitch trim 1.2 UP')).toBeDefined();
    expect(screen.getByLabelText('Rudder trim L 0.5')).toBeDefined();
    const handle = screen.getByRole('group', { name: 'Speed brake handle' });
    fireEvent.click(within(handle).getByRole('button', { name: '1/2' }));
    const flaps = screen.getByRole('group', { name: 'Flaps lever' });
    fireEvent.click(within(flaps).getByRole('button', { name: '2' }));
    fireEvent.change(screen.getByLabelText('T.O. TRIM'), { target: { value: '0.8 DN' } });
    fireEvent.click(screen.getByRole('button', { name: 'Set T.O. TRIM' }));
    fireEvent.click(screen.getByRole('button', { name: 'Rudder trim: reset' }));
    await waitFor(() => {
      expect(posted()).toEqual([
        { command: { type: 'speedbrake.set', handle: 50 }, guardConfirmed: false },
        { command: { type: 'flaps.set', position: '2' }, guardConfirmed: false },
        { command: { type: 'trim.pitch', angle: -0.8 }, guardConfirmed: false },
        { command: { type: 'trim.rudder', angle: 0 }, guardConfirmed: false },
      ]);
    });
  });
});

describe('Flight section', () => {
  it('lands on the FCU at the section root, without a redirect', () => {
    renderPage('/flight');
    expect(screen.getByLabelText('Selected altitude: 5000 feet')).toBeDefined();
    const pages = screen.getByRole('navigation', { name: 'Flight pages' });
    const fcu = within(pages).getByRole('link', { name: 'FCU' });
    expect(fcu.getAttribute('aria-current')).toBeNull();
    expect(fcu.className).not.toBe(within(pages).getByRole('link', { name: 'EFIS' }).className);
    // Each page key carries its icon above the legend.
    expect(fcu.querySelector('svg')).not.toBeNull();
  });
});
