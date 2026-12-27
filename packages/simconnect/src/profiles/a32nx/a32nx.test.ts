import { describe, expect, it } from 'vitest';
import type { ProviderEvent } from '@remote-cockpit/application';
import { ManualClock, ManualScheduler } from '@remote-cockpit/application/testing';
import {
  degreesMagnetic,
  feet,
  feetPerMinute,
  flightPathAngle,
  hectopascals,
  kilohertz,
  knots,
  leverAngle,
  mach,
  percent,
  trimAngle,
  timestamp,
  type AircraftCommand,
  type CockpitState,
  volts,
  celsius,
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
import {
  CALL_HOLD_MS,
  ECAM_KEY_HOLD_MS,
  MASTER_HOLD_MS,
  translateA32nxCommand,
} from './a32nx-commands';

const at = timestamp(1_000);
const parked = (): CockpitState => {
  const state = toA32nxCockpitState(a32nxCockpitValues(), at);
  if (!state) throw new Error('sample must parse');
  return state;
};

describe('A32NX FCU modes and pushback read-back', () => {
  it('reads TRK-FPA, the ALT increment and a pushing tug', () => {
    const state = toA32nxCockpitState(
      a32nxCockpitValues({ trkFpa: 1, altIncrement1000: 0, pushback: 0 }),
      at,
    );
    expect(state?.autoflight).toMatchObject({ trkFpa: true, altitudeIncrement: 100 });
    expect(state?.ground.pushback).toBe(true);
  });

  it('reads the V/S window as an angle in TRK-FPA mode, a vertical speed otherwise (#159)', () => {
    const read = (values: Parameters<typeof a32nxCockpitValues>[0]) =>
      toA32nxCockpitState(a32nxCockpitValues({ vsDashes: 0, ...values }), at)?.autoflight;
    expect(read({ trkFpa: 1, vsSelected: 0, fpaSelected: -3.0000001 })).toMatchObject({
      selectedVerticalSpeed: null,
      selectedFlightPathAngle: -3,
    });
    expect(read({ trkFpa: 0, vsSelected: -1500, fpaSelected: 0 })).toMatchObject({
      selectedVerticalSpeed: -1500,
      selectedFlightPathAngle: null,
    });
    expect(read({ trkFpa: 1, vsDashes: 1, fpaSelected: 2 })?.selectedFlightPathAngle).toBeNull();
  });

  it('reads the tug driving up, attached, then driving away', () => {
    const tug = (values: Parameters<typeof a32nxCockpitValues>[0]) =>
      toA32nxCockpitState(a32nxCockpitValues(values), at)?.ground.tug;
    expect(tug({})).toEqual({
      status: 'none',
      systemEnabled: false,
      speedFactor: 0,
      steerFactor: 0,
    });
    expect(tug({ pushback: 0, pushbackSystem: 1 })?.status).toBe('none');
    expect(tug({ pushback: 0, pushbackAttached: 1 })?.status).toBe('inTransit');
    expect(
      tug({
        pushback: 0,
        pushbackAttached: 1,
        nwStrgDisc: 1,
        tugSpeedFactor: -0.4,
        tugSteerFactor: 0.2,
      }),
    ).toMatchObject({ status: 'attached', speedFactor: -0.4, steerFactor: 0.2 });
    expect(tug({ pushback: 3, nwStrgDisc: 1 })?.status).toBe('inTransit');
  });
});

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
      navLogo: 'sys1',
      runwayTurnoff: 'off',
      landing: 'retract',
      nose: 'off',
      strobe: 'auto',
      seatBelts: 'on',
      noSmoking: 'auto',
      emerExit: 'arm',
      iceIndStbyCompass: 'off',
      dome: 'dim',
      annunciator: 'brt',
    });
    expect(state.engines).toEqual({
      engine1: { master: true, state: 'running', n1: percent(19.5) },
      engine2: { master: true, state: 'running', n1: percent(19.5) },
      mode: 'norm',
    });
    expect(state.radios.com1).toEqual({ active: 121_800, standby: 118_150 });
    expect(state.radios.transponderCode).toBe('2000');
    expect(state.radios.atc).toEqual({ system: 1, mode: 'auto', altReporting: true, ident: false });
    expect(state.radios.tcas).toEqual({ mode: 'taRa', traffic: 'all' });
    expect(state.panelLights.floodMainPanel).toBe(50);
    expect(state.ecamLights.eng).toBe(true);
    expect(state.ecamLights.bleed).toBe(false);
    expect(state.ecamLights.all).toBe(false);
    expect(state.toConfigNormal).toBe(true);
    expect(state.cabinReady).toBe(true);
    expect(state.masterLights).toEqual({ warning: false, caution: true });
    expect(state.ground).toEqual({
      parkingBrake: true,
      doors: { main: 'closed', catering: 'closed', cargo: 'closed' },
      autobrake: 'off',
      antiskid: true,
      pushback: false,
      tug: { status: 'none', systemEnabled: false, speedFactor: 0, steerFactor: 0 },
    });
    expect(state.overhead).toEqual({
      fuelPumps: { l1: true, l2: true, c1: true, c2: true, r1: true, r2: true },
      fuelCrossfeed: false,
      adirs: { ir1: 'nav', ir2: 'nav', ir3: 'nav' },
      batteries: { bat1: true, bat2: true },
      batteryVoltage: { bat1: volts(28), bat2: volts(27.6) },
      pushbuttons: {
        gen1: true,
        gen2: true,
        apuGen: true,
        busTie: true,
        acEssFeed: true,
        commercial: true,
        galyCab: true,
        hydEng1Pump: true,
        hydEng2Pump: true,
        hydBlueElecPump: true,
        hydYellowElecPump: true,
        hydPtu: true,
        fuelModeSel: true,
        adirsIr1: true,
        adirsIr2: true,
        adirsIr3: true,
        adirsAdr1: true,
        adirsAdr2: true,
        adirsAdr3: true,
        engBleed1: true,
        engBleed2: true,
        hotAir: true,
        ramAir: true,
      },
      lights: {
        batteries: { bat1: { upper: false, lower: false }, bat2: { upper: false, lower: false } },
        fuelPumps: {
          l1: { upper: false, lower: false },
          l2: { upper: false, lower: false },
          c1: { upper: false, lower: false },
          c2: { upper: false, lower: false },
          r1: { upper: false, lower: false },
          r2: { upper: false, lower: false },
        },
        crossfeed: { upper: false, lower: false },
        externalPower: { upper: false, lower: false },
        packs: { pack1: { upper: false, lower: false }, pack2: { upper: false, lower: false } },
        antiIce: {
          wing: { upper: false, lower: false },
          eng1: { upper: false, lower: false },
          eng2: { upper: false, lower: false },
        },
        probeWindowHeat: { upper: false, lower: false },
        crewOxygen: { upper: false, lower: false },
        pressModeSel: { upper: false, lower: false },
        ditching: { upper: false, lower: false },
        pushbuttons: {
          gen1: { upper: false, lower: false },
          gen2: { upper: false, lower: false },
          apuGen: { upper: false, lower: false },
          busTie: { upper: false, lower: false },
          acEssFeed: { upper: false, lower: false },
          commercial: { upper: false, lower: false },
          galyCab: { upper: false, lower: false },
          hydEng1Pump: { upper: false, lower: false },
          hydEng2Pump: { upper: false, lower: false },
          hydBlueElecPump: { upper: false, lower: false },
          hydYellowElecPump: { upper: false, lower: false },
          hydPtu: { upper: false, lower: false },
          fuelModeSel: { upper: false, lower: false },
          adirsIr1: { upper: false, lower: false },
          adirsIr2: { upper: false, lower: false },
          adirsIr3: { upper: false, lower: false },
          adirsAdr1: { upper: false, lower: false },
          adirsAdr2: { upper: false, lower: false },
          adirsAdr3: { upper: false, lower: false },
          engBleed1: { upper: false, lower: false },
          engBleed2: { upper: false, lower: false },
          hotAir: { upper: false, lower: false },
          ramAir: { upper: false, lower: false },
          idg1: { upper: false, lower: false },
          idg2: { upper: false, lower: false },
          adirsOnBat: { upper: false, lower: false },
          apuBleed: { upper: false, lower: false },
        },
      },
      externalPower: { available: false, on: false },
      crewOxygen: true,
      calls: { mech: false, all: false, fwd: false, aft: false },
      wipers: { left: 'off', right: 'off' },
      antiIce: { wing: false, eng1: false, eng2: false },
      probeWindowHeat: false,
      packs: { pack1: true, pack2: true },
      airCond: {
        packFlow: 'norm',
        xBleed: 'auto',
        zoneTemps: { cockpit: celsius(24), fwdCabin: celsius(24), aftCabin: celsius(24) },
      },
      cabinPressure: { modeSelAuto: true, landingElevation: null, manVs: null, ditching: false },
    });
    expect(state.efis.capt).toEqual({
      baroMode: 'qnh',
      baroUnit: 'hPa',
      baro: 1013,
      ls: false,
      ndMode: 'arc',
      ndRange: 40,
      navaids: ['off', 'off'],
      ndFilter: 'none',
      arpt: false,
      terrOnNd: false,
    });
    expect(state.displays.ecamLower).toBe(100);
  });

  it('reads overhead selectors, wipers, inHg and STD baro windows', () => {
    const state = toA32nxCockpitState(
      a32nxCockpitValues({
        autobrake: 3,
        adirs2: 2,
        adirs3: 0,
        crewOxygenOff: 1,
        callFwd: 1,
        wiperLeftOn: 1,
        wiperLeftPower: 75,
        wiperRightOn: 1,
        wiperRightPower: 100,
        efisLInHg: 1,
        efisLBaroValueMode: 2,
        efisLBaroValue: 29.92,
        efisRBaroMode: 0,
        efisRBaroValueMode: 0,
        efisRLs: 1,
        efisRNdMode: 4,
        brtFoNd: 42.6,
      }),
      at,
    );
    expect(state?.ground.autobrake).toBe('max');
    expect(state?.overhead.adirs).toEqual({ ir1: 'nav', ir2: 'att', ir3: 'off' });
    expect(state?.overhead.crewOxygen).toBe(false);
    expect(state?.overhead.calls.fwd).toBe(true);
    expect(state?.overhead.wipers).toEqual({ left: 'slow', right: 'fast' });
    expect(state?.efis.capt.baroUnit).toBe('inHg');
    expect(state?.efis.capt.baro).toBeCloseTo(1013.2, 1);
    expect(state?.efis.fo).toEqual({
      baroMode: 'std',
      baroUnit: 'hPa',
      baro: null,
      ls: true,
      ndMode: 'plan',
      ndRange: 40,
      navaids: ['off', 'off'],
      ndFilter: 'none',
      arpt: false,
      terrOnNd: false,
    });
    expect(state?.displays.foNd).toBe(43);
    expect(toA32nxCockpitState(a32nxCockpitValues({ efisLNdMode: 7 }), at)).toBeNull();
    expect(toA32nxCockpitState(a32nxCockpitValues({ adirs1: 5 }), at)).toBeNull();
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

  it('reads NAV & LOGO system 1 or 2', () => {
    expect(toA32nxCockpitState(a32nxCockpitValues({ nav: 2 }), at)?.lighting.navLogo).toBe('sys2');
    expect(toA32nxCockpitState(a32nxCockpitValues({ nav: 1 }), at)?.lighting.navLogo).toBe('sys1');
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
    translateA32nxCommand(command, current, a32nxCockpitValues());
  const ev = (name: string, value = 0) => ({ kind: 'sendEvent', name, value });
  const lv = (name: string, value: number) => ({ kind: 'setLVar', name, value });

  it.each<[AircraftCommand, readonly unknown[]]>([
    [{ type: 'fcu.setSpeed', speed: knots(250) }, [ev('A32NX.FCU_SPD_SET', 250)]],
    [{ type: 'fcu.setMach', mach: mach(0.78) }, [ev('A32NX.FCU_SPD_SET', 78)]],
    [{ type: 'fcu.setSpeedUnit', unit: 'mach' }, [ev('A32NX.FCU_SPD_MACH_TOGGLE_PUSH')]],
    [{ type: 'fcu.setSpeedUnit', unit: 'kt' }, []],
    [
      { type: 'aircond.xBleed', position: 'open' },
      [lv('A32NX_KNOB_OVHD_AIRCOND_XBLEED_Position', 2)],
    ],
    [
      { type: 'aircond.zoneTemp', zone: 'fwdCabin', temperature: celsius(25) },
      [lv('A32NX_OVHD_COND_FWD_SELECTOR_KNOB', 175)],
    ],
    // GEN and APU GEN are toggles: sent only when the position differs (parked: all on).
    [{ type: 'overhead.pushbutton', button: 'gen1', on: false }, [ev('TOGGLE_ALTERNATOR1')]],
    [{ type: 'overhead.pushbutton', button: 'gen2', on: true }, []],
    [
      { type: 'overhead.pushbutton', button: 'apuGen', on: false },
      [ev('APU_GENERATOR_SWITCH_TOGGLE', 1)],
    ],
    [
      { type: 'overhead.pushbutton', button: 'fuelModeSel', on: false },
      [lv('A32NX_OVHD_FUEL_MODESEL_MANUAL', 1)],
    ],
    [
      { type: 'overhead.pushbutton', button: 'hydPtu', on: false },
      [lv('A32NX_OVHD_HYD_PTU_PB_IS_AUTO', 0)],
    ],
    [{ type: 'fcu.setTrkFpa', on: true }, [ev('A32NX.FCU_TRK_FPA_TOGGLE_PUSH')]],
    [{ type: 'fcu.setTrkFpa', on: false }, []],
    [
      { type: 'fcu.setAltitudeIncrement', increment: 100 },
      [ev('A32NX.FCU_ALT_INCREMENT_SET', 100)],
    ],
    [{ type: 'fcu.setAltitudeIncrement', increment: 1000 }, []],
    [{ type: 'fcu.setHeading', heading: degreesMagnetic(90) }, [ev('A32NX.FCU_HDG_SET', 90)]],
    [{ type: 'fcu.setAltitude', altitude: feet(35_000) }, [ev('A32NX.FCU_ALT_SET', 35_000)]],
    [
      { type: 'fcu.setVerticalSpeed', verticalSpeed: feetPerMinute(-1200) },
      [ev('A32NX.FCU_VS_SET', -1200)],
    ],
    // The event takes whole numbers: tenths of a degree in TRK-FPA mode (to confirm in the simulator).
    [
      { type: 'fcu.setFlightPathAngle', flightPathAngle: flightPathAngle(-2.9) },
      [ev('A32NX.FCU_VS_SET', -29)],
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
    [
      { type: 'lighting.set', light: 'navLogo', position: 'sys2' },
      [lv('A32NX_LIGHTS_NAV_LOGO', 2)],
    ],
    [
      { type: 'lighting.set', light: 'navLogo', position: 'sys1' },
      [lv('A32NX_LIGHTS_NAV_LOGO', 1)],
    ],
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
    [{ type: 'groundService.toggle', service: 'jetway' }, [ev('TOGGLE_JETWAY')]],
    [
      { type: 'pushback.tug', attached: true },
      [
        lv('A32NX_PUSHBACK_SYSTEM_ENABLED', 1),
        lv('A32NX_PUSHBACK_SPD_FACTOR', 0),
        lv('A32NX_PUSHBACK_HDG_FACTOR', 0),
        ev('TOGGLE_PUSHBACK', 0),
        { kind: 'setSimVar', name: 'PUSHBACK WAIT', unit: 'bool', value: 1 },
      ],
    ],
    [{ type: 'pushback.tug', attached: false }, []],
    [{ type: 'pushback.speed', factor: -0.35 }, [lv('A32NX_PUSHBACK_SPD_FACTOR', -0.35)]],
    [{ type: 'pushback.steer', factor: 0.2 }, [lv('A32NX_PUSHBACK_HDG_FACTOR', 0.2)]],
    [{ type: 'groundService.toggle', service: 'gpu' }, [ev('REQUEST_POWER_SUPPLY', 1)]],
    [{ type: 'groundService.toggle', service: 'baggage' }, [ev('REQUEST_LUGGAGE', 1)]],
    [{ type: 'groundService.toggle', service: 'catering' }, [ev('REQUEST_CATERING', 1)]],
  ])('%o', (command, expected) => {
    expect(actions(command)).toEqual(expected);
  });

  const evx = (name: string, ...values: number[]) => ({ kind: 'sendEventEx', name, values });
  const press = (name: string) => ({ kind: 'pressLVar', name, holdMs: CALL_HOLD_MS });
  const ecp = (key: string) => ({
    kind: 'pressHEvent',
    pressed: `A32NX_ECP_${key}_PRESSED`,
    released: `A32NX_ECP_${key}_RELEASED`,
    holdMs: ECAM_KEY_HOLD_MS,
  });

  it.each<[AircraftCommand, readonly unknown[]]>([
    [{ type: 'brakes.autobrake', mode: 'med' }, [ev('A32NX.AUTOBRAKE_SET_MED')]],
    [{ type: 'brakes.autobrake', mode: 'off' }, []],
    [{ type: 'brakes.antiskid', on: false }, [ev('ANTISKID_BRAKES_TOGGLE')]],
    [{ type: 'brakes.antiskid', on: true }, []],
    [{ type: 'fuel.pump', pump: 'l2', on: false }, [ev('FUELSYSTEM_PUMP_TOGGLE', 5)]],
    [{ type: 'fuel.pump', pump: 'r1', on: true }, []],
    [{ type: 'fuel.pump', pump: 'c2', on: false }, [ev('FUELSYSTEM_VALVE_CLOSE', 10)]],
    [{ type: 'fuel.pump', pump: 'c1', on: true }, [ev('FUELSYSTEM_VALVE_OPEN', 9)]],
    [
      { type: 'adirs.mode', adirs: 'ir3', mode: 'att' },
      [lv('A32NX_OVHD_ADIRS_IR_3_MODE_SELECTOR_KNOB', 2)],
    ],
    [
      { type: 'elec.battery', battery: 'bat2', on: false },
      [lv('A32NX_OVHD_ELEC_BAT_2_PB_IS_AUTO', 0)],
    ],
    [{ type: 'elec.externalPower', on: true }, [lv('A32NX_OVHD_ELEC_EXT_PWR_PB_IS_ON', 1)]],
    [{ type: 'oxygen.crewSupply', on: false }, [lv('PUSH_OVHD_OXYGEN_CREW', 1)]],
    [{ type: 'oxygen.crewSupply', on: true }, [lv('PUSH_OVHD_OXYGEN_CREW', 0)]],
    [{ type: 'calls.press', call: 'mech' }, [press('PUSH_OVHD_CALLS_MECH')]],
    [
      { type: 'master.press', light: 'warning' },
      [{ kind: 'pressLVar', name: 'PUSH_AUTOPILOT_MASTERAWARN_L', holdMs: MASTER_HOLD_MS }],
    ],
    [
      { type: 'master.press', light: 'caution' },
      [{ kind: 'pressLVar', name: 'PUSH_AUTOPILOT_MASTERCAUT_L', holdMs: MASTER_HOLD_MS }],
    ],
    [{ type: 'ecam.press', button: 'clr' }, [ecp('CLR_1')]],
    [{ type: 'ecam.press', button: 'toConfig' }, [ecp('TO_CONF_TEST')]],
    [{ type: 'ecam.press', button: 'emerCanc' }, [ecp('EMER_CANCEL')]],
    [{ type: 'ecam.press', button: 'eng' }, [lv('A32NX_ECAM_SD_CURRENT_PAGE_INDEX', 0)]],
    [{ type: 'ecam.press', button: 'sts' }, [lv('A32NX_ECAM_SD_CURRENT_PAGE_INDEX', 11)]],
    [
      { type: 'wiper.set', wiper: 'left', speed: 'slow' },
      [ev('ELECTRICAL_CIRCUIT_TOGGLE', 77), evx('ELECTRICAL_CIRCUIT_POWER_SETTING_SET', 77, 75)],
    ],
    [{ type: 'wiper.set', wiper: 'right', speed: 'off' }, []],
    [
      { type: 'antiIce.set', system: 'eng2', on: true },
      [lv('A32NX_BUTTON_OVHD_ANTI_ICE_ENG_2_POSITION', 1)],
    ],
    [{ type: 'antiIce.probeWindowHeat', on: true }, [lv('A32NX_MAN_PITOT_HEAT', 1)]],
    [
      { type: 'aircond.pack', pack: 'pack2', on: false },
      [lv('A32NX_OVHD_COND_PACK_2_PB_IS_ON', 0)],
    ],
    [
      { type: 'efis.setBaro', side: 'fo', pressure: hectopascals(1018) },
      [ev('A32NX.FCU_EFIS_R_BARO_SET', 1018 * 16)],
    ],
    [{ type: 'efis.baroMode', side: 'capt', mode: 'std' }, [ev('A32NX.FCU_EFIS_L_BARO_PULL')]],
    [{ type: 'efis.baroMode', side: 'capt', mode: 'qnh' }, []],
    [
      { type: 'efis.baroUnit', side: 'capt', unit: 'inHg' },
      [lv('A32NX_FCU_EFIS_L_BARO_IS_INHG', 1)],
    ],
    [{ type: 'efis.ls', side: 'capt', on: true }, [ev('A32NX.FCU_EFIS_L_LS_PUSH')]],
    [{ type: 'efis.ls', side: 'fo', on: false }, []],
    [{ type: 'efis.ndMode', side: 'fo', mode: 'roseNav' }, [lv('A32NX_FCU_EFIS_R_EFIS_MODE', 2)]],
    [{ type: 'efis.ndRange', side: 'capt', range: 320 }, [lv('A32NX_FCU_EFIS_L_EFIS_RANGE', 5)]],
    [
      { type: 'efis.navaid', side: 'fo', navaid: 2, mode: 'adf' },
      [lv('A32NX_FCU_EFIS_R_NAVAID_2_MODE', 1)],
    ],
    [{ type: 'efis.ndFilter', side: 'capt', filter: 'wpt' }, [ev('A32NX.FCU_EFIS_L_WPT_PUSH')]],
    [{ type: 'efis.arpt', side: 'fo', on: true }, [ev('A32NX.FCU_EFIS_R_ARPT_PUSH')]],
    [{ type: 'efis.terrOnNd', side: 'fo', on: true }, [lv('A32NX_EFIS_TERR_R_ACTIVE', 1)]],
    [{ type: 'radar.mode', mode: 'map' }, [lv('XMLVAR_A320_WEATHERRADAR_MODE', 3)]],
    [{ type: 'radar.sys', sys: 'sys2' }, [lv('XMLVAR_A320_WEATHERRADAR_SYS', 2)]],
    [{ type: 'radar.pws', auto: false }, [lv('A32NX_SWITCH_RADAR_PWS_POSITION', 0)]],
    [{ type: 'radar.multiscan', auto: false }, [lv('A32NX_RADAR_MULTISCAN_AUTO', 0)]],
    [{ type: 'efis.ndFilter', side: 'fo', filter: 'none' }, []],
    [
      { type: 'display.brightness', display: 'ecamUpper', brightness: percent(60) },
      [evx('LIGHT_POTENTIOMETER_SET', 92, 60)],
    ],
  ])('translates overhead, EFIS and brake command %j', (command, expected) => {
    expect(actions(command)).toEqual(expected);
  });

  it('pushes the baro knob back to QNH from STD and changes a running wiper speed only', () => {
    const std = {
      ...state,
      efis: { ...state.efis, capt: { ...state.efis.capt, baroMode: 'std' as const } },
    };
    expect(actions({ type: 'efis.baroMode', side: 'capt', mode: 'qnh' }, std)).toEqual([
      ev('A32NX.FCU_EFIS_L_BARO_PUSH'),
    ]);
    const wiping = {
      ...state,
      overhead: { ...state.overhead, wipers: { left: 'slow' as const, right: 'off' as const } },
    };
    expect(actions({ type: 'wiper.set', wiper: 'left', speed: 'fast' }, wiping)).toEqual([
      evx('ELECTRICAL_CIRCUIT_POWER_SETTING_SET', 77, 100),
    ]);
    expect(actions({ type: 'wiper.set', wiper: 'left', speed: 'off' }, wiping)).toEqual([
      ev('ELECTRICAL_CIRCUIT_TOGGLE', 77),
    ]);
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
    return { connector, transport, events, clock, session: connector.session };
  }

  it('re-publishes an unchanged flight deck on position samples so it never looks stale', async () => {
    const { session, events, clock } = await start();
    const position = [49.0097, 2.5479, 392, 268.4, 268.4, 0.2, 0, 0, 1, 392];
    session.push(A32NX_COCKPIT_FIRST_VARIABLE, a32nxCockpitValues({ ap1: 1 }));
    const times = () =>
      events.flatMap((e) => (e.type === 'aircraft.cockpitSampled' ? [e.state.sampledAt] : []));
    clock.advance(200);
    session.push('PLANE LATITUDE', position); // fresh enough: nothing re-sent
    expect(times()).toEqual([5_000]);
    clock.advance(1_000);
    session.push('PLANE LATITUDE', position);
    expect(times()).toEqual([5_000, 6_200]);
  });

  it('reads the profile cockpit variables every 2nd frame on change and publishes samples', async () => {
    const { session, events } = await start();
    const subscription = [...session.subscriptions].find(
      (s) => s.variables[0]?.name === A32NX_COCKPIT_FIRST_VARIABLE,
    );
    expect(subscription?.rate).toEqual({ kind: 'framesOnChange', every: 2 });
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
    expect(a32nxProfile.version).toBe(7);
  });

  it('sends multi-parameter events and holds momentary pushbuttons', async () => {
    const connector = new FakeSimConnectConnector();
    const clock = new ManualClock(5_000);
    const scheduler = new ManualScheduler(clock);
    const transport = new SimConnectTransport({ connector, clock, scheduler });
    await transport.start();
    const { session } = connector;
    session.push('TITLE', ['FlyByWire A320neo (LEAP)']);
    session.push(A32NX_COCKPIT_FIRST_VARIABLE, a32nxCockpitValues());
    await transport.execute({
      type: 'display.brightness',
      display: 'captNd',
      brightness: percent(30),
    });
    await transport.execute({ type: 'calls.press', call: 'all' });
    expect(session.actions).toEqual([
      { kind: 'eventEx', name: 'LIGHT_POTENTIOMETER_SET', values: [89, 30] },
      { kind: 'write', name: 'L:PUSH_OVHD_CALLS_ALL', value: 1 },
    ]);
    scheduler.advance(CALL_HOLD_MS);
    expect(session.actions.at(-1)).toEqual({
      kind: 'write',
      name: 'L:PUSH_OVHD_CALLS_ALL',
      value: 0,
    });
    await transport.execute({ type: 'ecam.press', button: 'toConfig' });
    expect(session.actions.at(-1)).toEqual({
      kind: 'code',
      code: '(>H:A32NX_ECP_TO_CONF_TEST_PRESSED)',
    });
    scheduler.advance(ECAM_KEY_HOLD_MS);
    expect(session.actions.at(-1)).toEqual({
      kind: 'code',
      code: '(>H:A32NX_ECP_TO_CONF_TEST_RELEASED)',
    });
  });
});

describe('A32NX flight controls', () => {
  const state = parked();
  const raw = a32nxCockpitValues();
  const actions = (command: AircraftCommand, current = state, values = raw) =>
    translateA32nxCommand(command, current, values);
  const thrust = (angle: number): AircraftCommand => ({
    type: 'thrust.set',
    angle: leverAngle(angle),
  });
  const axis = (lever: 1 | 2, value: number) => ({
    kind: 'sendEvent',
    name: `THROTTLE${String(lever)}_AXIS_SET_EX1`,
    value,
  });

  it('lights MASTER WARN and CAUT on ANN LT TEST with DC 2 powered', () => {
    const lights = (annLt: number, dc2Powered: number) =>
      toA32nxCockpitState(a32nxCockpitValues({ annLt, dc2Powered, masterCaution: 0 }), at)
        ?.masterLights;
    expect(lights(0, 1)).toEqual({ warning: true, caution: true });
    expect(lights(0, 0)).toEqual({ warning: false, caution: false });
    expect(lights(1, 1)).toEqual({ warning: false, caution: false });
  });

  it('reads lever angles, speed brake, flaps, trims and landing gear', () => {
    const read = toA32nxCockpitState(
      a32nxCockpitValues({
        tla1: 25,
        tla2: 24.8,
        speedbrakeHandle: 0.5,
        spoilersArmed: 1,
        flapsHandle: 4,
        flapsSurface: 62,
        trimWheel: 100,
        rudderTrim: -0.1,
        gearHandle: 0,
        gearNose: 0,
        gearLeft: 40,
        gearRight: 99.5,
      }),
      at,
    );
    expect(read?.flightControls).toEqual({
      thrustLevers: { lever1: 25, lever2: 24.8 },
      speedbrake: { handle: 50, groundSpoilersArmed: true },
      flaps: 'full',
      flapsSurface: 62,
      pitchTrim: 13.5,
      rudderTrim: -2,
      landingGear: {
        leverDown: false,
        legs: { nose: 'up', left: 'transit', right: 'down' },
        extension: { nose: 0, left: 40, right: 99.5 },
      },
    });
    expect(parked().flightControls.pitchTrim).toBeCloseTo(0, 2);
    expect(toA32nxCockpitState(a32nxCockpitValues({ flapsHandle: 6 }), at)).toBeNull();
  });

  it('puts both levers in the middle of each calibrated detent', () => {
    expect(actions(thrust(25))).toEqual([axis(1, 0), axis(2, 0)]);
    expect(actions(thrust(45))).toEqual([axis(1, 15_974), axis(2, 15_974)]);
    expect(actions(thrust(-20))).toEqual([axis(1, -15_974), axis(2, -15_974)]);
    expect(actions(thrust(0))).toEqual([axis(1, -8192), axis(2, -8192)]);
    expect(actions({ type: 'thrust.set', angle: leverAngle(25), lever: 2 })).toEqual([axis(2, 0)]);
    // Between IDLE (-0.45) and CL (-0.05): linear, as the aircraft interpolates.
    expect(actions(thrust(12.5))).toEqual([axis(1, -4096), axis(2, -4096)]);
  });

  it('follows each lever calibration, and toggles reverse when it is not on the axis', () => {
    const custom = a32nxCockpitValues({
      thr2ClbLo: 0.1,
      thr2ClbHi: 0.2,
      thr1RevOnAxis: 0,
      thr2RevOnAxis: 0,
      thr1TogaOnAxis: 0,
      thr2TogaOnAxis: 0,
    });
    expect(actions(thrust(25), state, custom)).toEqual([axis(1, 0), axis(2, 2458)]);
    const toggle = { kind: 'sendEvent', name: 'THROTTLE_REVERSE_THRUST_TOGGLE', value: 0 };
    // Reverse as a toggle: TLA = -10 × (value + 1), so MAX REV is the full axis.
    expect(actions(thrust(-20), state, custom)).toEqual([toggle, axis(1, 16_384), axis(2, 16_384)]);
    const reversing = {
      ...state,
      flightControls: {
        ...state.flightControls,
        thrustLevers: { lever1: leverAngle(-6), lever2: leverAngle(-6) },
      },
    };
    expect(actions(thrust(-20), reversing, custom)).toEqual([axis(1, 16_384), axis(2, 16_384)]);
    expect(actions(thrust(0), reversing, custom)[0]).toEqual(toggle);
    expect(actions(thrust(45), state, custom)).toEqual([
      { kind: 'sendEvent', name: 'THROTTLE1_FULL', value: 0 },
      { kind: 'sendEvent', name: 'THROTTLE2_FULL', value: 0 },
    ]);
    // An unloaded mapping (zeros) falls back to FlyByWire's default calibration.
    const unloaded = a32nxCockpitValues({ thr1IdleHi: 0, thr1ClbLo: 0 });
    expect(actions(thrust(25), state, unloaded)).toEqual([axis(1, 0), axis(2, 0)]);
  });

  it('sets the speed brake, ground spoilers and flaps', () => {
    expect(actions({ type: 'speedbrake.set', handle: percent(50) })).toEqual([
      { kind: 'sendEvent', name: 'SPOILERS_SET', value: 8192 },
    ]);
    expect(actions({ type: 'speedbrake.arm', armed: true })).toEqual([
      { kind: 'sendEvent', name: 'SPOILERS_ARM_SET', value: 1 },
    ]);
    expect(actions({ type: 'flaps.set', position: '3' })).toEqual([
      { kind: 'setLVar', name: 'A32NX_FLAPS_HANDLE_INDEX', value: 3 },
    ]);
    expect(actions({ type: 'gear.lever', down: false })).toEqual([
      { kind: 'sendEvent', name: 'GEAR_UP', value: 0 },
    ]);
    expect(actions({ type: 'gear.lever', down: true })).toEqual([
      { kind: 'sendEvent', name: 'GEAR_DOWN', value: 0 },
    ]);
  });

  it('drives the trims until they reach the target', () => {
    const [pitch] = actions({ type: 'trim.pitch', angle: trimAngle(13.5) });
    expect(pitch).toMatchObject({ kind: 'driveEvent', name: 'ELEVATOR_TRIM_SET', value: 16_383 });
    const [right] = actions({ type: 'trim.rudder', angle: trimAngle(2) });
    expect(right).toMatchObject({
      kind: 'driveEvent',
      key: 'trim.rudder',
      name: 'RUDDER_TRIM_RIGHT',
    });
    const [left] = actions({ type: 'trim.rudder', angle: trimAngle(-2) });
    expect(left).toMatchObject({ name: 'RUDDER_TRIM_LEFT' });
    const [reset] = actions({ type: 'trim.rudder', angle: trimAngle(0) });
    expect(reset).toMatchObject({ name: 'RUDDER_TRIM_RESET' });
    const trimmed = (rudder: number) => ({
      ...state,
      flightControls: { ...state.flightControls, rudderTrim: trimAngle(rudder) },
    });
    if (right?.kind !== 'driveEvent' || left?.kind !== 'driveEvent' || reset?.kind !== 'driveEvent')
      throw new Error('drives expected');
    expect(right.done(trimmed(1))).toBe(false);
    expect(right.done(trimmed(1.96))).toBe(true);
    expect(left.done(trimmed(-2.5))).toBe(true);
    expect(reset.done(trimmed(0.01))).toBe(true);
  });

  it('repeats a drive in the transport until the aircraft shows the target', async () => {
    const connector = new FakeSimConnectConnector();
    const clock = new ManualClock(5_000);
    const scheduler = new ManualScheduler(clock);
    const transport = new SimConnectTransport({ connector, clock, scheduler });
    await transport.start();
    const { session } = connector;
    session.push('TITLE', ['FlyByWire A320neo (LEAP)']);
    session.push(A32NX_COCKPIT_FIRST_VARIABLE, a32nxCockpitValues());
    await transport.execute({ type: 'trim.rudder', angle: trimAngle(1) });
    scheduler.advance(99);
    const sent = () => session.actions.filter((a) => a.kind === 'event').length;
    expect(sent()).toBe(4);
    session.push(A32NX_COCKPIT_FIRST_VARIABLE, a32nxCockpitValues({ rudderTrim: 0.05 }));
    scheduler.advance(500);
    expect(sent()).toBe(4);
    expect(session.actions[0]).toEqual({ kind: 'event', name: 'RUDDER_TRIM_RIGHT', value: 0 });
  });
});

describe('A32NX ATC, TCAS, CABIN PRESS and panel lighting', () => {
  const state = parked();
  const actions = (command: AircraftCommand) =>
    translateA32nxCommand(command, state, a32nxCockpitValues());
  const lv = (name: string, value: number) => ({ kind: 'setLVar', name, value });

  it.each<[AircraftCommand, readonly unknown[]]>([
    [{ type: 'transponder.mode', mode: 'on' }, [lv('A32NX_TRANSPONDER_MODE', 2)]],
    [{ type: 'transponder.system', system: 2 }, [lv('A32NX_TRANSPONDER_SYSTEM', 1)]],
    [{ type: 'transponder.altReporting', on: false }, [lv('A32NX_SWITCH_ATC_ALT', 0)]],
    [{ type: 'transponder.ident' }, [{ kind: 'sendEvent', name: 'XPNDR_IDENT_ON', value: 0 }]],
    [{ type: 'tcas.mode', mode: 'taRa' }, [lv('A32NX_SWITCH_TCAS_Position', 2)]],
    [{ type: 'tcas.traffic', traffic: 'blw' }, [lv('A32NX_SWITCH_TCAS_Traffic_Position', 3)]],
    [{ type: 'press.modeSel', auto: false }, [lv('A32NX_OVHD_PRESS_MODE_SEL_PB_IS_AUTO', 0)]],
    [{ type: 'press.ditching', on: true }, [lv('A32NX_OVHD_PRESS_DITCHING_PB_IS_ON', 1)]],
    [
      { type: 'press.landingElevation', elevation: null },
      [lv('XMLVAR_KNOB_OVHD_CABINPRESS_LDGELEV', 0), lv('A32NX_OVHD_PRESS_LDG_ELEV_KNOB', -4000)],
    ],
    [
      { type: 'press.landingElevation', elevation: feet(1500) },
      [lv('XMLVAR_KNOB_OVHD_CABINPRESS_LDGELEV', 5.5), lv('A32NX_OVHD_PRESS_LDG_ELEV_KNOB', 1500)],
    ],
    [
      { type: 'press.manVs', direction: 'dn' },
      [
        {
          kind: 'pressLVar',
          name: 'A32NX_OVHD_PRESS_MAN_VS_CTL_SWITCH',
          holdMs: 1_000,
          pressed: 2,
          released: 1,
        },
      ],
    ],
    [
      { type: 'panelLight.brightness', light: 'floodMainPanel', brightness: percent(60) },
      [{ kind: 'sendEventEx', name: 'LIGHT_POTENTIOMETER_SET', values: [83, 60] }],
    ],
    [
      { type: 'lighting.set', light: 'annunciator', position: 'test' },
      [lv('A32NX_OVHD_INTLT_ANN', 0)],
    ],
    [
      { type: 'lighting.set', light: 'iceIndStbyCompass', position: 'on' },
      [lv('A32NX_STBY_COMPASS_LIGHT_TOGGLE', 1)],
    ],
    [
      { type: 'lighting.set', light: 'dome', position: 'brt' },
      [
        { kind: 'sendEvent', name: 'CABIN_LIGHTS_SET', value: 1 },
        { kind: 'sendEventEx', name: 'LIGHT_POTENTIOMETER_SET', values: [7, 100] },
      ],
    ],
    [
      { type: 'lighting.set', light: 'dome', position: 'off' },
      [
        { kind: 'sendEvent', name: 'CABIN_LIGHTS_SET', value: 0 },
        { kind: 'sendEventEx', name: 'LIGHT_POTENTIOMETER_SET', values: [7, 0] },
      ],
    ],
  ])('%o', (command, expected) => {
    expect(actions(command)).toEqual(expected);
  });

  it('reads the LDG ELEV knob, MAN V/S CTL and dome positions', () => {
    const keys = A32NX_COCKPIT_SIMVARS.map(({ name }) => name);
    const values = [...a32nxCockpitValues()];
    const set = (name: string, value: number) => {
      values[keys.indexOf(name)] = value;
    };
    set('L:XMLVAR_KNOB_OVHD_CABINPRESS_LDGELEV', 5.5);
    set('L:A32NX_OVHD_PRESS_MAN_VS_CTL_SWITCH', 0);
    set('LIGHT POTENTIOMETER:7', 100);
    set('L:A32NX_TRANSPONDER_SYSTEM', 1);
    const read = toA32nxCockpitState(values, at);
    expect(read?.overhead.cabinPressure.landingElevation).toBe(1500);
    expect(read?.overhead.cabinPressure.manVs).toBe('up');
    expect(read?.lighting.dome).toBe('brt');
    expect(read?.radios.atc.system).toBe(2);
  });
});

describe('A32NX fuel crossfeed', () => {
  it('opens and closes valve 3, and reads its switch', () => {
    const state = parked();
    const send = (on: boolean) =>
      translateA32nxCommand({ type: 'fuel.crossfeed', on }, state, a32nxCockpitValues());
    expect(send(true)).toEqual([{ kind: 'sendEvent', name: 'FUELSYSTEM_VALVE_OPEN', value: 3 }]);
    expect(send(false)).toEqual([{ kind: 'sendEvent', name: 'FUELSYSTEM_VALVE_CLOSE', value: 3 }]);
    expect(state.overhead.fuelCrossfeed).toBe(false);
    const values = [...a32nxCockpitValues()];
    values[A32NX_COCKPIT_SIMVARS.findIndex(({ name }) => name === 'FUELSYSTEM VALVE SWITCH:3')] = 1;
    expect(toA32nxCockpitState(values, at)?.overhead.fuelCrossfeed).toBe(true);
  });
});

describe('A32NX EFIS ARPT read-back', () => {
  it('reads ARPT from its light or from the airports flag of the EFIS option', () => {
    const efis = (overrides: Parameters<typeof a32nxCockpitValues>[0]) =>
      toA32nxCockpitState(a32nxCockpitValues(overrides), at)?.efis.capt.arpt;
    expect(efis({})).toBe(false);
    expect(efis({ efisLArpt: 1 })).toBe(true);
    expect(efis({ efisLOption: 16 + 4 })).toBe(true);
    expect(efis({ efisLOption: 4 })).toBe(false);
  });
});

describe('A32NX cockpit change thresholds', () => {
  const epsilonOf = (name: string) =>
    A32NX_COCKPIT_SIMVARS.find((variable) => variable.name === name)?.epsilon;

  it('ignores frame-to-frame drift of engines, fuel and batteries', () => {
    expect(epsilonOf('L:A32NX_ENGINE_N1:1')).toBeGreaterThan(0);
    expect(epsilonOf('L:A32NX_ENGINE_N1:2')).toBeGreaterThan(0);
    expect(epsilonOf('FUELSYSTEM TANK WEIGHT:1')).toBeGreaterThan(0);
    expect(epsilonOf('FUELSYSTEM LINE FUEL PRESSURE:7')).toBeGreaterThan(0);
    expect(epsilonOf('L:A32NX_ELEC_BAT_1_POTENTIAL')).toBeGreaterThan(0);
  });

  it('keeps every pilot-moved control exact, so read-back sees each step', () => {
    for (const name of [
      'L:A32NX_HYD_TRIM_WHEEL_PERCENT',
      'RUDDER TRIM PCT',
      'L:A32NX_AUTOTHRUST_TLA:1',
      'L:A32NX_FLAPS_HANDLE_INDEX',
      'L:LIGHTING_STROBE_0',
    ])
      expect(epsilonOf(name)).toBeUndefined();
  });
});

describe('A32NX pushback tug release', () => {
  it('holds the tug, releases it and ends its wait, only when it is there', () => {
    const state = toA32nxCockpitState(
      a32nxCockpitValues({ pushback: 0, pushbackAttached: 1, nwStrgDisc: 1, pushbackSystem: 1 }),
      at,
    );
    if (!state) throw new Error('sample must parse');
    expect(
      translateA32nxCommand({ type: 'pushback.tug', attached: false }, state, a32nxCockpitValues()),
    ).toEqual([
      { kind: 'setLVar', name: 'A32NX_PUSHBACK_SPD_FACTOR', value: 0 },
      { kind: 'setLVar', name: 'A32NX_PUSHBACK_HDG_FACTOR', value: 0 },
      { kind: 'sendEvent', name: 'TOGGLE_PUSHBACK', value: 3 },
      { kind: 'setSimVar', name: 'PUSHBACK WAIT', unit: 'bool', value: 0 },
    ]);
    expect(
      translateA32nxCommand({ type: 'pushback.tug', attached: true }, state, a32nxCockpitValues()),
    ).toEqual([]);
  });
});
