import { describe, expect, it } from 'vitest';
import type { ProviderEvent } from '@remote-cockpit/application';
import { ManualClock } from '@remote-cockpit/application/testing';
import {
  degreesMagnetic,
  feet,
  feetPerMinute,
  kilohertz,
  knots,
  mach,
  timestamp,
  type AircraftCommand,
  type CockpitState,
} from '@remote-cockpit/domain';
import { SimConnectTransport } from '../../simconnect-transport';
import {
  A32NX_COCKPIT_FIRST_VARIABLE,
  FakeSimConnectConnector,
  a32nxCockpitValues,
} from '../../testing';
import { a32nxProfile, genericProfile } from '../profiles';
import {
  A32NX_COCKPIT_SIMVARS,
  decodeSquawk,
  encodeSquawk,
  toA32nxCockpitState,
} from './a32nx-cockpit-state';
import { translateA32nxCommand } from './a32nx-commands';

const at = timestamp(1_000);
const parked = (): CockpitState => {
  const state = toA32nxCockpitState(a32nxCockpitValues(), at);
  if (!state) throw new Error('sample must parse');
  return state;
};

describe('A32NX cockpit read-back (ACL)', () => {
  it('maps the parked sample to the domain state', () => {
    const state = parked();
    expect(state.autoflight).toMatchObject({
      speedUnit: 'kt',
      selectedSpeed: null,
      speedManaged: true,
      selectedHeading: 270,
      selectedAltitude: 5000,
      selectedVerticalSpeed: null,
      autothrust: 'off',
      flightDirector: true,
    });
    expect(state.lighting).toEqual({
      beacon: 'on',
      wing: 'off',
      navLogo: 'on',
      runwayTurnoff: 'off',
      landing: 'retract',
      nose: 'off',
      strobe: 'auto',
      seatBelts: 'on',
      noSmoking: 'auto',
      emerExit: 'arm',
    });
    expect(state.engines).toEqual({
      engine1: { master: true, state: 'running' },
      engine2: { master: true, state: 'running' },
      mode: 'norm',
    });
    expect(state.radios.com1).toEqual({ active: 121_800, standby: 118_150 });
    expect(state.radios.transponderCode).toBe('2000');
    expect(state.ground).toEqual({
      parkingBrake: true,
      doors: { main: 'closed', catering: 'closed', cargo: 'closed' },
    });
  });

  it('reads selected values, Mach, modes and moving doors', () => {
    const state = toA32nxCockpitState(
      a32nxCockpitValues({
        speedSelected: 0.784,
        speedDashes: 0,
        speedDot: 0,
        speedInMach: 1,
        headingDashes: 1,
        headingDot: 1,
        vsSelected: -1500,
        vsDashes: 0,
        autothrust: 2,
        eng1State: 2,
        eng2State: 4,
        engMode: 2,
        com2Active: 121_504.6,
        transponder: 0x7700,
        doorMain: 0.4,
        doorCargo: 1,
      }),
      at,
    );
    expect(state?.autoflight).toMatchObject({
      speedUnit: 'mach',
      selectedMach: 0.78,
      selectedSpeed: null,
      selectedHeading: null,
      headingManaged: true,
      selectedVerticalSpeed: -1500,
      autothrust: 'active',
    });
    expect(state?.engines.engine1.state).toBe('starting');
    expect(state?.engines.engine2.state).toBe('shuttingDown');
    expect(state?.engines.mode).toBe('ignStart');
    expect(state?.radios.com2.active).toBe(121_505);
    expect(state?.radios.transponderCode).toBe('7700');
    expect(state?.ground.doors).toEqual({ main: 'moving', catering: 'closed', cargo: 'open' });
  });

  it('reads the documented FCU display and pushbutton-light L-vars (a320-simvars.md)', () => {
    const state = toA32nxCockpitState(
      a32nxCockpitValues({
        speedDashes: 0,
        speedDot: 0,
        speedDashesAfs: 1,
        speedDotAfs: 1,
        headingDotAfs: 1,
        altitudeManagedAfs: 1,
        altitudeDisplay: 2100,
        ap1Light: 1,
        loc: 1,
        appr: 1,
        expedLight: 1,
      }),
      at,
    );
    expect(state?.autoflight).toMatchObject({
      selectedSpeed: null,
      speedManaged: true,
      headingManaged: true,
      altitudeManaged: true,
      selectedAltitude: 2100, // the FCU window, not AUTOPILOT ALTITUDE LOCK VAR:3 (5000)
      ap1: true,
      ap2: false,
      loc: true,
      appr: true,
      exped: true,
    });
    const mach = toA32nxCockpitState(
      a32nxCockpitValues({ speedSelected: 0.8, speedDashes: 0, machModeAfs: 1 }),
      at,
    );
    expect(mach?.autoflight).toMatchObject({ speedUnit: 'mach', selectedMach: 0.8 });
  });

  it('reads NAV & LOGO on for either system', () => {
    expect(toA32nxCockpitState(a32nxCockpitValues({ nav: 2 }), at)?.lighting.navLogo).toBe('on');
    expect(toA32nxCockpitState(a32nxCockpitValues({ nav: 0 }), at)?.lighting.navLogo).toBe('off');
  });

  it('reads selected knots when the speed window is not dashed', () => {
    const state = toA32nxCockpitState(
      a32nxCockpitValues({ speedSelected: 249.6, speedDashes: 0 }),
      at,
    );
    expect(state?.autoflight.selectedSpeed).toBe(250);
  });

  it('rejects malformed samples', () => {
    expect(toA32nxCockpitState(a32nxCockpitValues().slice(1), at)).toBeNull();
    expect(toA32nxCockpitState(a32nxCockpitValues({ strobe: 7 }), at)).toBeNull();
    expect(toA32nxCockpitState(a32nxCockpitValues({ autothrust: 3 }), at)).toBeNull();
    const withText = a32nxCockpitValues();
    withText[3] = 'x';
    expect(toA32nxCockpitState(withText, at)).toBeNull();
  });

  it('encodes squawks as packed BCD', () => {
    expect(encodeSquawk('7000')).toBe(0x7000);
    expect(decodeSquawk(encodeSquawk('1234'))).toBe('1234');
  });

  it('declares one read definition per variable, L-vars as numbers', () => {
    expect(A32NX_COCKPIT_SIMVARS).toHaveLength(a32nxCockpitValues().length);
    expect(
      A32NX_COCKPIT_SIMVARS.filter((v) => v.name.startsWith('L:')).every(
        (v) => v.unit === 'number',
      ),
    ).toBe(true);
  });
});

describe('A32NX command translation', () => {
  const state = parked();
  const actions = (command: AircraftCommand, current = state) =>
    translateA32nxCommand(command, current);
  const ev = (name: string, value = 0) => ({ kind: 'sendEvent', name, value });
  const lv = (name: string, value: number) => ({ kind: 'setLVar', name, value });

  it.each<[AircraftCommand, readonly unknown[]]>([
    [{ type: 'fcu.setSpeed', speed: knots(250) }, [ev('A32NX.FCU_SPD_SET', 250)]],
    [{ type: 'fcu.setMach', mach: mach(0.78) }, [ev('A32NX.FCU_SPD_SET', 78)]],
    [{ type: 'fcu.setSpeedUnit', unit: 'mach' }, [ev('A32NX.FCU_SPD_MACH_TOGGLE_PUSH')]],
    [{ type: 'fcu.setSpeedUnit', unit: 'kt' }, []],
    [{ type: 'fcu.setHeading', heading: degreesMagnetic(90) }, [ev('A32NX.FCU_HDG_SET', 90)]],
    [{ type: 'fcu.setAltitude', altitude: feet(35_000) }, [ev('A32NX.FCU_ALT_SET', 35_000)]],
    [
      { type: 'fcu.setVerticalSpeed', verticalSpeed: feetPerMinute(-1200) },
      [ev('A32NX.FCU_VS_SET', -1200)],
    ],
    [{ type: 'fcu.push', knob: 'altitude' }, [ev('A32NX.FCU_ALT_PUSH')]],
    [{ type: 'fcu.pull', knob: 'verticalSpeed' }, [ev('A32NX.FCU_VS_PULL')]],
    [{ type: 'autoflight.set', button: 'ap1', on: true }, [ev('A32NX.FCU_AP_1_PUSH')]],
    [{ type: 'autoflight.set', button: 'ap2', on: false }, []],
    [{ type: 'autoflight.set', button: 'athr', on: true }, [ev('A32NX.FCU_ATHR_PUSH')]],
    [{ type: 'autoflight.set', button: 'loc', on: true }, [ev('A32NX.FCU_LOC_PUSH')]],
    [{ type: 'autoflight.set', button: 'appr', on: true }, [ev('A32NX.FCU_APPR_PUSH')]],
    [{ type: 'autoflight.set', button: 'exped', on: true }, [ev('A32NX.FCU_EXPED_PUSH')]],
    [
      { type: 'autoflight.set', button: 'fd', on: false },
      [ev('A32NX.FCU_EFIS_L_FD_PUSH'), ev('A32NX.FCU_EFIS_R_FD_PUSH')],
    ],
    [{ type: 'lighting.set', light: 'beacon', position: 'off' }, [ev('BEACON_LIGHTS_SET', 0)]],
    [{ type: 'lighting.set', light: 'wing', position: 'on' }, [ev('WING_LIGHTS_SET', 1)]],
    [{ type: 'lighting.set', light: 'navLogo', position: 'off' }, [lv('A32NX_LIGHTS_NAV_LOGO', 0)]],
    [{ type: 'lighting.set', light: 'navLogo', position: 'on' }, []], // already on (SYS 1)
    [
      { type: 'lighting.set', light: 'runwayTurnoff', position: 'on' },
      [ev('ELECTRICAL_CIRCUIT_TOGGLE', 21), ev('ELECTRICAL_CIRCUIT_TOGGLE', 22)],
    ],
    [{ type: 'lighting.set', light: 'runwayTurnoff', position: 'off' }, []],
    [
      { type: 'lighting.set', light: 'seatBelts', position: 'off' },
      [ev('CABIN_SEATBELTS_ALERT_SWITCH_TOGGLE')],
    ],
    [{ type: 'lighting.set', light: 'seatBelts', position: 'on' }, []],
    [
      { type: 'lighting.set', light: 'landing', position: 'on' },
      [lv('LIGHTING_LANDING_2', 0), lv('LIGHTING_LANDING_3', 0)],
    ],
    [{ type: 'lighting.set', light: 'nose', position: 'takeoff' }, [lv('LIGHTING_LANDING_1', 0)]],
    [{ type: 'lighting.set', light: 'strobe', position: 'on' }, [lv('LIGHTING_STROBE_0', 0)]],
    [{ type: 'lighting.set', light: 'strobe', position: 'taxi' }, []],
    [
      { type: 'lighting.set', light: 'noSmoking', position: 'off' },
      [lv('XMLVAR_SWITCH_OVHD_INTLT_NOSMOKING_Position', 2)],
    ],
    [
      { type: 'lighting.set', light: 'emerExit', position: 'on' },
      [lv('XMLVAR_SWITCH_OVHD_INTLT_EMEREXIT_Position', 0)],
    ],
    [{ type: 'engine.master', engine: 2, on: false }, [ev('FUELSYSTEM_VALVE_CLOSE', 2)]],
    [{ type: 'engine.master', engine: 1, on: true }, [ev('FUELSYSTEM_VALVE_OPEN', 1)]],
    [
      { type: 'engine.mode', mode: 'ignStart' },
      [
        ev('TURBINE_IGNITION_SWITCH_SET1', 2),
        ev('TURBINE_IGNITION_SWITCH_SET2', 2),
        lv('XMLVAR_ENG_MODE_SEL', 2),
      ],
    ],
    [
      { type: 'engine.mode', mode: 'crank' },
      [
        ev('TURBINE_IGNITION_SWITCH_SET1', 0),
        ev('TURBINE_IGNITION_SWITCH_SET2', 0),
        lv('XMLVAR_ENG_MODE_SEL', 0),
      ],
    ],
    [{ type: 'apu.master', on: true }, [lv('A32NX_OVHD_APU_MASTER_SW_PB_IS_ON', 1)]],
    [{ type: 'apu.start' }, [lv('A32NX_OVHD_APU_START_PB_IS_ON', 1)]],
    [{ type: 'apu.bleed', on: false }, [lv('A32NX_OVHD_PNEU_APU_BLEED_PB_IS_ON', 0)]],
    [{ type: 'fire.pushButton', zone: 'eng2', released: true }, [lv('A32NX_FIRE_BUTTON_ENG2', 1)]],
    [
      { type: 'radio.setStandby', radio: 'com1', frequency: kilohertz(121_505) },
      [ev('COM_STBY_RADIO_SET_HZ', 121_505_000)],
    ],
    [
      { type: 'radio.setStandby', radio: 'nav2', frequency: kilohertz(110_300) },
      [ev('NAV2_STBY_SET_HZ', 110_300_000)],
    ],
    [{ type: 'radio.swap', radio: 'com2' }, [ev('COM2_RADIO_SWAP')]],
    [{ type: 'radio.swap', radio: 'nav1' }, [ev('NAV1_RADIO_SWAP')]],
    [{ type: 'transponder.setCode', code: '7000' }, [ev('XPNDR_SET', 0x7000)]],
    [{ type: 'ground.parkingBrake', on: false }, [lv('A32NX_PARK_BRAKE_LEVER_POS', 0)]],
    [{ type: 'door.set', door: 'cargo', open: true }, [ev('TOGGLE_AIRCRAFT_EXIT', 6)]],
    [{ type: 'door.set', door: 'main', open: false }, []],
  ])('%o', (command, expected) => {
    expect(actions(command)).toEqual(expected);
  });

  it('closes an open door with one toggle', () => {
    const open = {
      ...state,
      ground: { ...state.ground, doors: { ...state.ground.doors, catering: 'open' as const } },
    };
    expect(actions({ type: 'door.set', door: 'catering', open: false }, open)).toEqual([
      ev('TOGGLE_AIRCRAFT_EXIT', 4),
    ]);
    expect(actions({ type: 'door.set', door: 'catering', open: true }, open)).toEqual([]);
  });
});

describe('SimConnectTransport flight deck', () => {
  async function start(title = 'FlyByWire A320neo (LEAP)') {
    const connector = new FakeSimConnectConnector();
    const clock = new ManualClock(5_000);
    const transport = new SimConnectTransport({ connector, clock });
    const events: ProviderEvent[] = [];
    transport.onEvent((event) => events.push(event));
    await transport.start();
    connector.session.push('TITLE', [title]);
    return { connector, transport, events, session: connector.session };
  }

  it('reads the profile cockpit variables every frame on change and publishes samples', async () => {
    const { session, events } = await start();
    const subscription = [...session.subscriptions].find(
      (s) => s.variables[0]?.name === A32NX_COCKPIT_FIRST_VARIABLE,
    );
    expect(subscription?.rate).toEqual({ kind: 'framesOnChange', every: 1 });
    session.push(A32NX_COCKPIT_FIRST_VARIABLE, a32nxCockpitValues({ ap1: 1 }));
    session.push(A32NX_COCKPIT_FIRST_VARIABLE, a32nxCockpitValues().slice(2)); // malformed: ignored
    const samples = events.flatMap((e) => (e.type === 'aircraft.cockpitSampled' ? [e.state] : []));
    expect(samples).toHaveLength(1);
    expect(samples[0]).toMatchObject({ sampledAt: 5_000, autoflight: { ap1: true } });
  });

  it('translates commands into SimConnect events and L-var writes', async () => {
    const { session, transport } = await start();
    expect((await transport.execute({ type: 'ground.parkingBrake', on: false })).ok).toBe(false);
    session.push(A32NX_COCKPIT_FIRST_VARIABLE, a32nxCockpitValues());
    expect(await transport.execute({ type: 'ground.parkingBrake', on: false })).toEqual({
      ok: true,
      value: undefined,
    });
    await transport.execute({ type: 'fcu.setAltitude', altitude: feet(12_000) });
    expect(session.actions).toEqual([
      { kind: 'write', name: 'L:A32NX_PARK_BRAKE_LEVER_POS', value: 0 },
      { kind: 'event', name: 'A32NX.FCU_ALT_SET', value: 12_000 },
    ]);
  });

  it('refuses commands without a session or for aircraft without a cockpit mapping', async () => {
    const idle = new SimConnectTransport({
      connector: new FakeSimConnectConnector(),
      clock: new ManualClock(),
    });
    expect(await idle.execute({ type: 'apu.start' })).toMatchObject({
      ok: false,
      error: { kind: 'unreachable' },
    });
    const { transport, session } = await start('Cessna 172');
    expect(genericProfile.cockpit).toBeNull();
    expect(await transport.execute({ type: 'apu.start' })).toMatchObject({
      ok: false,
      error: { kind: 'unsupported' },
    });
    expect(session.actions).toEqual([]);
  });

  it('forgets the cockpit state when the simulator quits', async () => {
    const { session, transport } = await start();
    session.push(A32NX_COCKPIT_FIRST_VARIABLE, a32nxCockpitValues());
    session.quit();
    expect((await transport.execute({ type: 'apu.start' })).ok).toBe(false);
    expect(a32nxProfile.version).toBe(2);
  });
});
