import { assertNever } from '@remote-cockpit/shared';
import type {
  AircraftCommand,
  AutobrakeMode,
  AutoflightButton,
  CallId,
  EcamButton,
  MasterLight,
  CockpitState,
  EfisSide,
  AirCondZone,
  FcuKnob,
  FireAgentId,
  FuelPumpId,
  GroundServiceId,
  LightId,
  LightPosition,
  OverheadPushbuttonId,
  RadioId,
  WiperId,
  WiperSpeed,
} from '@remote-cockpit/domain';
import {
  PACK_FLOW_POSITIONS,
  PITCH_TRIM_RANGE,
  TCAS_MODES,
  TCAS_TRAFFIC,
  TRANSPONDER_MODES,
  X_BLEED_POSITIONS,
  ZONE_TEMP_RANGE,
} from '@remote-cockpit/domain';
import type { SimAction } from '../aircraft-profile';
import type { SimVarValue } from '../../session';
import { thrustActions } from './a32nx-thrust';
import { loadsheetActions } from './a32nx-loading';
import {
  ADIRS_MODES,
  DISPLAY_POTENTIOMETERS,
  DOOR_EXITS,
  FUEL_CENTRE_VALVES,
  FUEL_CROSSFEED_VALVE,
  FUEL_TANK_PUMPS,
  ND_MODE_POSITIONS,
  ND_RANGE_POSITIONS,
  NAVAID_POSITIONS,
  ND_FILTER_BUTTONS,
  RADAR_MODE_POSITIONS,
  RADAR_SYS_POSITIONS,
  WIPER_CIRCUITS,
  WIPER_POWER,
  EMER_EXIT_POSITIONS,
  FLAPS_HANDLE,
  NAV_LOGO_POSITIONS,
  ENG_MODE_POSITIONS,
  LANDING_POSITIONS,
  NOSE_POSITIONS,
  NO_SMOKING_POSITIONS,
  STROBE_POSITIONS,
  encodeSquawk,
  a32nxRawValue,
  ANN_LT_POSITIONS,
  DOME_LEVELS,
  DOME_POTENTIOMETER,
  LDG_ELEV_KNOB_AUTO,
  LDG_ELEV_KNOB_OFFSET,
  MAN_VS_POSITIONS,
  PANEL_LIGHT_POTENTIOMETERS,
  ZONE_KNOB_MAX,
} from './a32nx-cockpit-state';

const event = (name: string, value = 0): SimAction => ({ kind: 'sendEvent', name, value });
const eventEx = (name: string, ...values: number[]): SimAction => ({
  kind: 'sendEventEx',
  name,
  values,
});
const lvar = (name: string, value: number): SimAction => ({ kind: 'setLVar', name, value });
const flag = (on: boolean) => (on ? 1 : 0);

/** The FBW pushback system (flyPad PUSHBACK page): the tug follows these two factors. */
const TUG_SPEED_FACTOR = 'A32NX_PUSHBACK_SPD_FACTOR';
const TUG_STEER_FACTOR = 'A32NX_PUSHBACK_HDG_FACTOR';
const holdTug: readonly SimAction[] = [lvar(TUG_SPEED_FACTOR, 0), lvar(TUG_STEER_FACTOR, 0)];

/**
 * Calls or releases the tug as the flyPad does: enable the FBW pushback system, hold the tug
 * still, flip the simulator's pushback state (`TOGGLE_PUSHBACK`, 0 = call, 3 = release) and set
 * `PUSHBACK WAIT` so the tug waits for the speed factor instead of pushing on its own.
 */
function tugActions(attached: boolean, current: CockpitState): readonly SimAction[] {
  if (current.ground.pushback === attached) return [];
  const wait: SimAction = {
    kind: 'setSimVar',
    name: 'PUSHBACK WAIT',
    unit: 'bool',
    value: flag(attached),
  };
  if (!attached) return [...holdTug, event('TOGGLE_PUSHBACK', 3), wait];
  return [
    ...(current.ground.tug.systemEnabled ? [] : [lvar('A32NX_PUSHBACK_SYSTEM_ENABLED', 1)]),
    ...holdTug,
    event('TOGGLE_PUSHBACK', 0),
    wait,
  ];
}

/** The events the flyPad sends for each ground service (EFB `A320Services`). */
const GROUND_SERVICE_EVENTS: Readonly<
  Record<GroundServiceId, { readonly name: string; readonly value: number }>
> = {
  jetway: { name: 'TOGGLE_JETWAY', value: 0 },
  gpu: { name: 'REQUEST_POWER_SUPPLY', value: 1 },
  baggage: { name: 'REQUEST_LUGGAGE', value: 1 },
  catering: { name: 'REQUEST_CATERING', value: 1 },
};

const KNOB: Readonly<Record<FcuKnob, string>> = {
  speed: 'SPD',
  heading: 'HDG',
  altitude: 'ALT',
  verticalSpeed: 'VS',
};

/** FCU pushbuttons; the FD button is on each EFIS control panel. */
const BUTTON_EVENTS: Readonly<Record<AutoflightButton, readonly string[]>> = {
  ap1: ['A32NX.FCU_AP_1_PUSH'],
  ap2: ['A32NX.FCU_AP_2_PUSH'],
  athr: ['A32NX.FCU_ATHR_PUSH'],
  loc: ['A32NX.FCU_LOC_PUSH'],
  appr: ['A32NX.FCU_APPR_PUSH'],
  exped: ['A32NX.FCU_EXPED_PUSH'],
  fd: ['A32NX.FCU_EFIS_L_FD_PUSH', 'A32NX.FCU_EFIS_R_FD_PUSH'],
};

const STANDBY_EVENTS: Readonly<Record<RadioId, string>> = {
  com1: 'COM_STBY_RADIO_SET_HZ',
  com2: 'COM2_STBY_RADIO_SET_HZ',
  nav1: 'NAV1_STBY_SET_HZ',
  nav2: 'NAV2_STBY_SET_HZ',
};
const SWAP_EVENTS: Readonly<Record<RadioId, string>> = {
  com1: 'COM_STBY_RADIO_SWAP',
  com2: 'COM2_RADIO_SWAP',
  nav1: 'NAV1_RADIO_SWAP',
  nav2: 'NAV2_RADIO_SWAP',
};

const AUTOBRAKE_EVENTS: Readonly<Record<AutobrakeMode, string>> = {
  off: 'A32NX.AUTOBRAKE_SET_DISARM',
  lo: 'A32NX.AUTOBRAKE_SET_LO',
  med: 'A32NX.AUTOBRAKE_SET_MED',
  max: 'A32NX.AUTOBRAKE_SET_MAX',
};

const CALL_LVARS: Readonly<Record<CallId, string>> = {
  mech: 'PUSH_OVHD_CALLS_MECH',
  all: 'PUSH_OVHD_CALLS_ALL',
  fwd: 'PUSH_OVHD_CALLS_FWD',
  aft: 'PUSH_OVHD_CALLS_AFT',
};
/** ECAM control panel: SD page keys select a page index, the function keys are momentary. */
const ECAM_SD_PAGES: Readonly<Partial<Record<EcamButton, number>>> = {
  eng: 0,
  bleed: 1,
  press: 2,
  elec: 3,
  hyd: 4,
  fuel: 5,
  apu: 6,
  cond: 7,
  door: 8,
  wheel: 9,
  fctl: 10,
  sts: 11,
};
/**
 * The ECAM control panel (FBW `Ecp`) takes its keys only as H-events `A32NX_ECP_<key>_PRESSED` /
 * `_RELEASED`, the ones the cockpit button fires. The old `A32NX_BTN_*` L-vars are no longer read.
 */
const ECAM_KEY_HEVENTS: Readonly<Partial<Record<EcamButton, string>>> = {
  toConfig: 'TO_CONF_TEST',
  emerCanc: 'EMER_CANCEL',
  all: 'ALL',
  clr: 'CLR_1',
  rcl: 'RCL',
};
/**
 * Glareshield MASTER WARN / MASTER CAUT pushbuttons (captain's side): the FWS (FBW PseudoFWC) reads
 * these L-vars while held, puts the light out and silences the aural warning.
 */
const MASTER_PUSH_LVARS: Readonly<Record<MasterLight, string>> = {
  warning: 'PUSH_AUTOPILOT_MASTERAWARN_L',
  caution: 'PUSH_AUTOPILOT_MASTERCAUT_L',
};
/** How long a MASTER WARN / MASTER CAUT pushbutton is held: several FWS cycles. */
export const MASTER_HOLD_MS = 500;
/** How long a CALLS pushbutton is held: long enough for several cockpit samples. */
export const CALL_HOLD_MS = 500;
/** How long MAN V/S CTL is held per press: the outflow valve moves while it is held. */
export const MAN_VS_HOLD_MS = 1_000;
/** How long an ECAM control panel key is held: the FWS starts the T.O CONFIG test on a press. */
export const ECAM_KEY_HOLD_MS = 500;

const ANTI_ICE_LVARS = {
  wing: 'A32NX_BUTTON_OVHD_ANTI_ICE_WING_POSITION',
  eng1: 'A32NX_BUTTON_OVHD_ANTI_ICE_ENG_1_POSITION',
  eng2: 'A32NX_BUTTON_OVHD_ANTI_ICE_ENG_2_POSITION',
} as const;

/** EFIS control panel prefix: L = captain, R = first officer. */
const EFIS: Readonly<Record<EfisSide, 'L' | 'R'>> = { capt: 'L', fo: 'R' };

/** The tank pumps only toggle; the centre tank transfer valves open and close. */
function fuelPump(pump: FuelPumpId, on: boolean, current: CockpitState): readonly SimAction[] {
  switch (pump) {
    case 'c1':
    case 'c2':
      return [
        event(on ? 'FUELSYSTEM_VALVE_OPEN' : 'FUELSYSTEM_VALVE_CLOSE', FUEL_CENTRE_VALVES[pump]),
      ];
    case 'l1':
    case 'l2':
    case 'r1':
    case 'r2':
      return current.overhead.fuelPumps[pump] === on
        ? []
        : [event('FUELSYSTEM_PUMP_TOGGLE', FUEL_TANK_PUMPS[pump])];
    default:
      return assertNever(pump);
  }
}

/** A wiper selector is an electrical circuit (on/off) with a power setting for the speed. */
function wiper(id: WiperId, speed: WiperSpeed, current: CockpitState): readonly SimAction[] {
  const circuit = WIPER_CIRCUITS[id];
  const isOn = current.overhead.wipers[id] !== 'off';
  const toggle = event('ELECTRICAL_CIRCUIT_TOGGLE', circuit);
  if (speed === 'off') return isOn ? [toggle] : [];
  return [
    ...(isOn ? [] : [toggle]),
    eventEx('ELECTRICAL_CIRCUIT_POWER_SETTING_SET', circuit, WIPER_POWER[speed]),
  ];
}

/** `SPOILERS_SET` takes the handle position × 16384. */
const SPOILERS_FULL_SCALE = 16_384;
/** Trim events are sent at about 30 Hz while a trim drives; it stops at the target. */
const TRIM_EVERY_MS = 33;
const TRIM_TIMEOUT_MS = 40_000;
const TRIM_DONE = 0.05;

/**
 * The THS moves towards an `ELEVATOR_TRIM_SET` position (trim wheel × 16383) only in the frame the
 * event arrives, so the event is repeated until it gets there.
 */
function pitchTrim(angle: number): SimAction {
  const { min, max } = PITCH_TRIM_RANGE;
  return {
    kind: 'driveEvent',
    key: 'trim.pitch',
    name: 'ELEVATOR_TRIM_SET',
    value: Math.round(((angle - min) / (max - min)) * 16_383),
    everyMs: TRIM_EVERY_MS,
    timeoutMs: TRIM_TIMEOUT_MS,
    done: (state) => Math.abs(state.flightControls.pitchTrim - angle) < TRIM_DONE,
  };
}

/**
 * The rudder trim switch moves the trim only while held (one frame per event): left or right
 * until the target is reached; RESET drives it back to zero.
 */
function rudderTrim(angle: number, current: CockpitState): SimAction {
  const now = current.flightControls.rudderTrim;
  const drive = { kind: 'driveEvent', key: 'trim.rudder', value: 0 } as const;
  const timing = { everyMs: TRIM_EVERY_MS, timeoutMs: TRIM_TIMEOUT_MS };
  if (Math.abs(angle) < TRIM_DONE)
    return {
      ...drive,
      ...timing,
      name: 'RUDDER_TRIM_RESET',
      done: (state) => Math.abs(state.flightControls.rudderTrim) < TRIM_DONE,
    };
  return angle > now
    ? {
        ...drive,
        ...timing,
        name: 'RUDDER_TRIM_RIGHT',
        done: (state) => state.flightControls.rudderTrim >= angle - TRIM_DONE,
      }
    : {
        ...drive,
        ...timing,
        name: 'RUDDER_TRIM_LEFT',
        done: (state) => state.flightControls.rudderTrim <= angle + TRIM_DONE,
      };
}

function buttonOn(state: CockpitState, button: AutoflightButton): boolean {
  const a = state.autoflight;
  switch (button) {
    case 'ap1':
      return a.ap1;
    case 'ap2':
      return a.ap2;
    case 'athr':
      return a.autothrust !== 'off';
    case 'loc':
      return a.loc;
    case 'appr':
      return a.appr;
    case 'exped':
      return a.exped;
    case 'fd':
      return a.flightDirector;
    default:
      return assertNever(button);
  }
}

function positionIndex(table: readonly LightPosition[], position: LightPosition): number | null {
  const index = table.indexOf(position);
  return index < 0 ? null : index;
}

/** A multi-position switch, written as its position index to one or more L-vars. */
function selector(
  names: readonly string[],
  table: readonly LightPosition[],
  position: LightPosition,
): readonly SimAction[] {
  const index = positionIndex(table, position);
  return index === null ? [] : names.map((name) => lvar(name, index));
}

function lighting(light: LightId, position: LightPosition, current: CockpitState) {
  const on = position === 'on';
  const changes = current.lighting[light] !== position;
  switch (light) {
    case 'beacon':
      return [event('BEACON_LIGHTS_SET', flag(on))];
    case 'wing':
      return [event('WING_LIGHTS_SET', flag(on))];
    case 'navLogo': // the A32NX ignores NAV_/LOGO_LIGHTS_SET: the switch is this L-var
      return selector(['A32NX_LIGHTS_NAV_LOGO'], NAV_LOGO_POSITIONS, position);
    case 'runwayTurnoff': // left and right lights are two circuits that only toggle
      return changes
        ? [event('ELECTRICAL_CIRCUIT_TOGGLE', 21), event('ELECTRICAL_CIRCUIT_TOGGLE', 22)]
        : [];
    case 'seatBelts':
      return changes ? [event('CABIN_SEATBELTS_ALERT_SWITCH_TOGGLE')] : [];
    case 'landing':
      return selector(['LIGHTING_LANDING_2', 'LIGHTING_LANDING_3'], LANDING_POSITIONS, position);
    case 'nose':
      return selector(['LIGHTING_LANDING_1'], NOSE_POSITIONS, position);
    case 'strobe':
      return selector(['LIGHTING_STROBE_0'], STROBE_POSITIONS, position);
    case 'noSmoking':
      return selector(
        ['XMLVAR_SWITCH_OVHD_INTLT_NOSMOKING_Position'],
        NO_SMOKING_POSITIONS,
        position,
      );
    case 'emerExit':
      return selector(
        ['XMLVAR_SWITCH_OVHD_INTLT_EMEREXIT_Position'],
        EMER_EXIT_POSITIONS,
        position,
      );
    case 'iceIndStbyCompass':
      return [lvar('A32NX_STBY_COMPASS_LIGHT_TOGGLE', flag(on))];
    case 'dome': {
      const level = position === 'brt' ? DOME_LEVELS.brt : position === 'dim' ? DOME_LEVELS.dim : 0;
      return [
        event('CABIN_LIGHTS_SET', flag(level > 0)),
        eventEx('LIGHT_POTENTIOMETER_SET', DOME_POTENTIOMETER, level),
      ];
    }
    case 'annunciator':
      return selector(['A32NX_OVHD_INTLT_ANN'], ANN_LT_POSITIONS, position);
    default:
      return assertNever(light);
  }
}

/** LDG ELEV: the knob variable drives the aircraft; the feet variable is what it copies. */
function landingElevation(elevation: number | null): readonly SimAction[] {
  const knob = elevation === null ? LDG_ELEV_KNOB_AUTO : elevation / 1000 + LDG_ELEV_KNOB_OFFSET;
  return [
    lvar('XMLVAR_KNOB_OVHD_CABINPRESS_LDGELEV', knob),
    lvar('A32NX_OVHD_PRESS_LDG_ELEV_KNOB', (knob - LDG_ELEV_KNOB_OFFSET) * 1000),
  ];
}

/**
 * A32NX command translation (ADR-0007). FCU knobs and pushbuttons use the FlyByWire custom
 * events (`A32NX.FCU_*`); overhead switches are L-vars or standard K-events. Pushbuttons that
 * only toggle are pressed only when the aircraft is not already in the requested state.
 */
export function translateA32nxCommand(
  command: AircraftCommand,
  current: CockpitState,
  raw: readonly SimVarValue[],
): readonly SimAction[] {
  switch (command.type) {
    case 'fcu.setSpeed':
      return [event('A32NX.FCU_SPD_SET', command.speed)];
    case 'fcu.setMach': // the A32NX takes Mach × 100
      return [event('A32NX.FCU_SPD_SET', Math.round(command.mach * 100))];
    case 'fcu.setSpeedUnit':
      return current.autoflight.speedUnit === command.unit
        ? []
        : [event('A32NX.FCU_SPD_MACH_TOGGLE_PUSH')];
    case 'fcu.setTrkFpa':
      return current.autoflight.trkFpa === command.on
        ? []
        : [event('A32NX.FCU_TRK_FPA_TOGGLE_PUSH')];
    case 'fcu.setAltitudeIncrement':
      return current.autoflight.altitudeIncrement === command.increment
        ? []
        : [event('A32NX.FCU_ALT_INCREMENT_SET', command.increment)];
    case 'fcu.setHeading':
      return [event('A32NX.FCU_HDG_SET', command.heading)];
    case 'fcu.setAltitude':
      return [event('A32NX.FCU_ALT_SET', command.altitude)];
    case 'fcu.setVerticalSpeed':
      return [event('A32NX.FCU_VS_SET', command.verticalSpeed)];
    case 'fcu.setFlightPathAngle':
      // The same event, which takes whole numbers: degrees × 10 in TRK-FPA mode. The scale is not
      // confirmed in the simulator yet (#159); a wrong one fails the read-back.
      return [event('A32NX.FCU_VS_SET', Math.round(command.flightPathAngle * 10))];
    case 'fcu.push':
      return [event(`A32NX.FCU_${KNOB[command.knob]}_PUSH`)];
    case 'fcu.pull':
      return [event(`A32NX.FCU_${KNOB[command.knob]}_PULL`)];
    case 'autoflight.set':
      return buttonOn(current, command.button) === command.on
        ? []
        : BUTTON_EVENTS[command.button].map((name) => event(name));
    case 'lighting.set':
      return lighting(command.light, command.position, current);
    case 'engine.master':
      return [
        event(command.on ? 'FUELSYSTEM_VALVE_OPEN' : 'FUELSYSTEM_VALVE_CLOSE', command.engine),
      ];
    case 'engine.mode': {
      // The knob follows the sim's ignition switches (TURB ENG IGNITION SWITCH EX1:1/2) and copies
      // them into XMLVAR_ENG_MODE_SEL every frame: writing only the LVAR snaps back to NORM.
      const position = ENG_MODE_POSITIONS.indexOf(command.mode);
      return [
        event('TURBINE_IGNITION_SWITCH_SET1', position),
        event('TURBINE_IGNITION_SWITCH_SET2', position),
        lvar('XMLVAR_ENG_MODE_SEL', position),
      ];
    }
    case 'apu.master':
      return [lvar('A32NX_OVHD_APU_MASTER_SW_PB_IS_ON', flag(command.on))];
    case 'apu.start':
      return [lvar('A32NX_OVHD_APU_START_PB_IS_ON', 1)];
    case 'apu.bleed':
      return [lvar('A32NX_OVHD_PNEU_APU_BLEED_PB_IS_ON', flag(command.on))];
    case 'fire.pushButton':
      return [lvar(`A32NX_FIRE_BUTTON_${command.zone.toUpperCase()}`, flag(command.released))];
    case 'fire.guard':
      return [lvar(`A32NX_FIRE_GUARD_${command.zone.toUpperCase()}`, flag(command.open))];
    case 'fire.agent':
      return [lvar(FIRE_AGENT_LVARS[command.agent], 1)];
    case 'fire.test':
      return [
        {
          kind: 'pressLVar',
          name: `A32NX_FIRE_TEST_${command.zone.toUpperCase()}`,
          holdMs: FIRE_TEST_HOLD_MS,
        },
      ];
    case 'radio.setStandby':
      return [event(STANDBY_EVENTS[command.radio], command.frequency * 1000)];
    case 'radio.swap':
      return [event(SWAP_EVENTS[command.radio])];
    case 'transponder.setCode':
      return [event('XPNDR_SET', encodeSquawk(command.code))];
    case 'transponder.mode':
      return [lvar('A32NX_TRANSPONDER_MODE', TRANSPONDER_MODES.indexOf(command.mode))];
    case 'transponder.system':
      return [lvar('A32NX_TRANSPONDER_SYSTEM', command.system - 1)];
    case 'transponder.altReporting':
      return [lvar('A32NX_SWITCH_ATC_ALT', flag(command.on))];
    case 'transponder.ident':
      return [event('XPNDR_IDENT_ON')];
    case 'tcas.mode':
      return [lvar('A32NX_SWITCH_TCAS_Position', TCAS_MODES.indexOf(command.mode))];
    case 'tcas.traffic':
      return [lvar('A32NX_SWITCH_TCAS_Traffic_Position', TCAS_TRAFFIC.indexOf(command.traffic))];
    case 'press.modeSel':
      return [lvar('A32NX_OVHD_PRESS_MODE_SEL_PB_IS_AUTO', flag(command.auto))];
    case 'press.landingElevation':
      return landingElevation(command.elevation);
    case 'press.manVs':
      return [
        {
          kind: 'pressLVar',
          name: 'A32NX_OVHD_PRESS_MAN_VS_CTL_SWITCH',
          holdMs: MAN_VS_HOLD_MS,
          pressed: MAN_VS_POSITIONS[command.direction],
          released: MAN_VS_POSITIONS.neutral,
        },
      ];
    case 'press.ditching':
      return [lvar('A32NX_OVHD_PRESS_DITCHING_PB_IS_ON', flag(command.on))];
    case 'panelLight.brightness':
      return [
        eventEx(
          'LIGHT_POTENTIOMETER_SET',
          PANEL_LIGHT_POTENTIOMETERS[command.light],
          command.brightness,
        ),
      ];
    case 'ground.parkingBrake':
      return [lvar('A32NX_PARK_BRAKE_LEVER_POS', flag(command.on))];
    case 'door.set': {
      const position = current.ground.doors[command.door];
      const atTarget = command.open ? position !== 'closed' : position === 'closed';
      return atTarget ? [] : [event('TOGGLE_AIRCRAFT_EXIT', DOOR_EXITS[command.door])];
    }
    case 'groundService.toggle': {
      // The flyPad SERVICES buttons: each simulator event calls the vehicle or sends it away. The
      // FBW GPU management connects EXT PWR once the GPU is plugged in (interactive point 8).
      const { name, value } = GROUND_SERVICE_EVENTS[command.service];
      return [event(name, value)];
    }
    case 'pushback.tug':
      return tugActions(command.attached, current);
    case 'pushback.speed':
      return [lvar(TUG_SPEED_FACTOR, command.factor)];
    case 'pushback.steer':
      return [lvar(TUG_STEER_FACTOR, command.factor)];
    case 'brakes.autobrake':
      return current.ground.autobrake === command.mode
        ? []
        : [event(AUTOBRAKE_EVENTS[command.mode])];
    case 'brakes.antiskid':
      return current.ground.antiskid === command.on ? [] : [event('ANTISKID_BRAKES_TOGGLE')];
    case 'fuel.pump':
      return fuelPump(command.pump, command.on, current);
    case 'fuel.crossfeed':
      return [
        event(
          command.on ? 'FUELSYSTEM_VALVE_OPEN' : 'FUELSYSTEM_VALVE_CLOSE',
          FUEL_CROSSFEED_VALVE,
        ),
      ];
    case 'adirs.mode':
      return [
        lvar(
          `A32NX_OVHD_ADIRS_IR_${command.adirs.slice(2)}_MODE_SELECTOR_KNOB`,
          ADIRS_MODES.indexOf(command.mode),
        ),
      ];
    case 'elec.battery':
      return [lvar(`A32NX_OVHD_ELEC_BAT_${command.battery.slice(3)}_PB_IS_AUTO`, flag(command.on))];
    case 'elec.externalPower':
      return [lvar('A32NX_OVHD_ELEC_EXT_PWR_PB_IS_ON', flag(command.on))];
    case 'overhead.pushbutton':
      return overheadPushbutton(command.button, command.on, current.overhead.pushbuttons);
    case 'oxygen.crewSupply': // the variable is the OFF light: 1 = no supply
      return [lvar('PUSH_OVHD_OXYGEN_CREW', flag(!command.on))];
    case 'calls.press':
      return [{ kind: 'pressLVar', name: CALL_LVARS[command.call], holdMs: CALL_HOLD_MS }];
    case 'wiper.set':
      return wiper(command.wiper, command.speed, current);
    case 'antiIce.set':
      return [lvar(ANTI_ICE_LVARS[command.system], flag(command.on))];
    case 'antiIce.probeWindowHeat':
      return [lvar('A32NX_MAN_PITOT_HEAT', flag(command.on))];
    case 'aircond.pack':
      return [lvar(`A32NX_OVHD_COND_PACK_${command.pack.slice(4)}_PB_IS_ON`, flag(command.on))];
    case 'aircond.packFlow':
      return [
        lvar(
          'A32NX_KNOB_OVHD_AIRCOND_PACKFLOW_Position',
          PACK_FLOW_POSITIONS.indexOf(command.flow),
        ),
      ];
    case 'aircond.xBleed':
      return [
        lvar(
          'A32NX_KNOB_OVHD_AIRCOND_XBLEED_Position',
          X_BLEED_POSITIONS.indexOf(command.position),
        ),
      ];
    case 'aircond.zoneTemp':
      return [lvar(ZONE_KNOB_LVARS[command.zone], zoneKnob(command.temperature))];
    case 'efis.setBaro': // hPa × 16, as KOHLSMAN_SET
      return [
        event(`A32NX.FCU_EFIS_${EFIS[command.side]}_BARO_SET`, Math.round(command.pressure * 16)),
      ];
    case 'efis.baroMode':
      if (current.efis[command.side].baroMode === command.mode) return [];
      return [
        event(
          `A32NX.FCU_EFIS_${EFIS[command.side]}_BARO_${command.mode === 'std' ? 'PULL' : 'PUSH'}`,
        ),
      ];
    case 'efis.baroUnit':
      return [
        lvar(`A32NX_FCU_EFIS_${EFIS[command.side]}_BARO_IS_INHG`, flag(command.unit === 'inHg')),
      ];
    case 'efis.ls':
      return current.efis[command.side].ls === command.on
        ? []
        : [event(`A32NX.FCU_EFIS_${EFIS[command.side]}_LS_PUSH`)];
    case 'efis.ndMode':
      return [
        lvar(
          `A32NX_FCU_EFIS_${EFIS[command.side]}_EFIS_MODE`,
          ND_MODE_POSITIONS.indexOf(command.mode),
        ),
      ];
    case 'efis.ndRange':
      return [
        lvar(
          `A32NX_FCU_EFIS_${EFIS[command.side]}_EFIS_RANGE`,
          ND_RANGE_POSITIONS.indexOf(command.range),
        ),
      ];
    case 'efis.navaid':
      return [
        lvar(
          `A32NX_FCU_EFIS_${EFIS[command.side]}_NAVAID_${String(command.navaid)}_MODE`,
          NAVAID_POSITIONS.indexOf(command.mode),
        ),
      ];
    case 'radar.sys':
      return [lvar('XMLVAR_A320_WEATHERRADAR_SYS', RADAR_SYS_POSITIONS.indexOf(command.sys))];
    case 'radar.mode':
      return [lvar('XMLVAR_A320_WEATHERRADAR_MODE', RADAR_MODE_POSITIONS.indexOf(command.mode))];
    case 'radar.gcs':
      return [lvar('A32NX_RADAR_GCS_AUTO', flag(command.auto))];
    case 'radar.multiscan':
      return [lvar('A32NX_RADAR_MULTISCAN_AUTO', flag(command.auto))];
    case 'radar.pws':
      return [lvar('A32NX_SWITCH_RADAR_PWS_POSITION', flag(command.auto))];
    case 'efis.terrOnNd':
      return [lvar(`A32NX_EFIS_TERR_${EFIS[command.side]}_ACTIVE`, flag(command.on))];
    case 'efis.ndFilter': {
      // The FCU keeps one of the four lit: pushing another swaps, pushing the lit one clears.
      const lit = current.efis[command.side].ndFilter;
      if (lit === command.filter) return [];
      const pushed = command.filter === 'none' ? lit : command.filter;
      if (pushed === 'none') return [];
      return [event(`A32NX.FCU_EFIS_${EFIS[command.side]}_${ND_FILTER_BUTTONS[pushed]}_PUSH`)];
    }
    case 'efis.arpt':
      return current.efis[command.side].arpt === command.on
        ? []
        : [event(`A32NX.FCU_EFIS_${EFIS[command.side]}_ARPT_PUSH`)];
    case 'thrust.set':
      return thrustActions(command.angle, current, raw, command.lever);
    case 'speedbrake.set':
      return [event('SPOILERS_SET', Math.round((command.handle / 100) * SPOILERS_FULL_SCALE))];
    case 'speedbrake.arm':
      return [event('SPOILERS_ARM_SET', flag(command.armed))];
    case 'flaps.set':
      return [lvar('A32NX_FLAPS_HANDLE_INDEX', FLAPS_HANDLE.indexOf(command.position))];
    case 'gear.lever':
      return [event(command.down ? 'GEAR_DOWN' : 'GEAR_UP')];
    case 'trim.pitch':
      return [pitchTrim(command.angle)];
    case 'trim.rudder':
      return [rudderTrim(command.angle, current)];
    case 'display.brightness':
      return [
        eventEx(
          'LIGHT_POTENTIOMETER_SET',
          DISPLAY_POTENTIOMETERS[command.display],
          command.brightness,
        ),
      ];
    case 'ecam.press': {
      const page = ECAM_SD_PAGES[command.button];
      if (page !== undefined) return [lvar('A32NX_ECAM_SD_CURRENT_PAGE_INDEX', page)];
      const key = ECAM_KEY_HEVENTS[command.button];
      return key === undefined
        ? []
        : [
            {
              kind: 'pressHEvent',
              pressed: `A32NX_ECP_${key}_PRESSED`,
              released: `A32NX_ECP_${key}_RELEASED`,
              holdMs: ECAM_KEY_HOLD_MS,
            },
          ];
    }
    case 'master.press':
      return [
        { kind: 'pressLVar', name: MASTER_PUSH_LVARS[command.light], holdMs: MASTER_HOLD_MS },
      ];
    case 'loading.loadsheet':
      return loadsheetActions(command, (key) => a32nxRawValue(raw, key));
    case 'camera.setMode':
    case 'camera.selectView':
    case 'camera.reset':
    case 'camera.travel':
    case 'camera.stopTravel':
      return []; // simulator cameras: `withCamera` translates them
    default:
      return assertNever(command);
  }
}

/** LVAR of each overhead pushbutton set directly (1 = normal position). */
const OVERHEAD_PUSHBUTTON_LVARS: Readonly<
  Record<
    Exclude<OverheadPushbuttonId, 'gen1' | 'gen2' | 'apuGen' | 'fuelModeSel' | 'ramAir'>,
    string
  >
> = {
  busTie: 'A32NX_OVHD_ELEC_BUS_TIE_PB_IS_AUTO',
  acEssFeed: 'A32NX_OVHD_ELEC_AC_ESS_FEED_PB_IS_NORMAL',
  commercial: 'A32NX_OVHD_ELEC_COMMERCIAL_PB_IS_ON',
  galyCab: 'A32NX_OVHD_ELEC_GALY_AND_CAB_PB_IS_AUTO',
  hydEng1Pump: 'A32NX_OVHD_HYD_ENG_1_PUMP_PB_IS_AUTO',
  hydEng2Pump: 'A32NX_OVHD_HYD_ENG_2_PUMP_PB_IS_AUTO',
  hydBlueElecPump: 'A32NX_OVHD_HYD_EPUMPB_PB_IS_AUTO',
  hydYellowElecPump: 'A32NX_OVHD_HYD_EPUMPY_PB_IS_AUTO',
  hydPtu: 'A32NX_OVHD_HYD_PTU_PB_IS_AUTO',
  adirsIr1: 'A32NX_OVHD_ADIRS_IR_1_PB_IS_ON',
  adirsAdr1: 'A32NX_OVHD_ADIRS_ADR_1_PB_IS_ON',
  adirsIr2: 'A32NX_OVHD_ADIRS_IR_2_PB_IS_ON',
  adirsAdr2: 'A32NX_OVHD_ADIRS_ADR_2_PB_IS_ON',
  adirsIr3: 'A32NX_OVHD_ADIRS_IR_3_PB_IS_ON',
  adirsAdr3: 'A32NX_OVHD_ADIRS_ADR_3_PB_IS_ON',
  engBleed1: 'A32NX_OVHD_PNEU_ENG_1_BLEED_PB_IS_AUTO',
  engBleed2: 'A32NX_OVHD_PNEU_ENG_2_BLEED_PB_IS_AUTO',
  hotAir: 'A32NX_OVHD_COND_HOT_AIR_PB_IS_ON',
};

/**
 * GEN 1/2 and APU GEN are toggle events in the A32NX (FBW_Airbus_Engine_/APU_Generator_Switch),
 * so they are sent only when the position differs; fuel MODE SEL stores MAN, the others normal.
 */
function overheadPushbutton(
  button: OverheadPushbuttonId,
  on: boolean,
  current: Readonly<Record<OverheadPushbuttonId, boolean>>,
): readonly SimAction[] {
  switch (button) {
    case 'gen1':
      return current.gen1 === on ? [] : [event('TOGGLE_ALTERNATOR1')];
    case 'gen2':
      return current.gen2 === on ? [] : [event('TOGGLE_ALTERNATOR2')];
    case 'apuGen':
      return current.apuGen === on ? [] : [event('APU_GENERATOR_SWITCH_TOGGLE', 1)];
    case 'fuelModeSel':
      return [lvar('A32NX_OVHD_FUEL_MODESEL_MANUAL', flag(!on))];
    case 'ramAir': // normal position = off
      return [lvar('A32NX_AIRCOND_RAMAIR_TOGGLE', flag(!on))];
    case 'busTie':
    case 'acEssFeed':
    case 'commercial':
    case 'galyCab':
    case 'hydEng1Pump':
    case 'hydEng2Pump':
    case 'hydBlueElecPump':
    case 'hydYellowElecPump':
    case 'hydPtu':
    case 'adirsIr1':
    case 'adirsIr2':
    case 'adirsIr3':
    case 'adirsAdr1':
    case 'adirsAdr2':
    case 'adirsAdr3':
    case 'engBleed1':
    case 'engBleed2':
    case 'hotAir':
      return [lvar(OVERHEAD_PUSHBUTTON_LVARS[button], flag(on))];
    default:
      return assertNever(button);
  }
}

/** How long the fire TEST pushbutton is held: the handle and SQUIB/DISCH lights come on. */
export const FIRE_TEST_HOLD_MS = 3_000;

/** Discharge variable of each fire bottle (FBW_Airbus_FIRE_AGENT LEFT_SINGLE_CODE). */
const FIRE_AGENT_LVARS: Readonly<Record<FireAgentId, string>> = {
  eng1Agent1: 'A32NX_FIRE_ENG1_AGENT1_Discharge',
  eng1Agent2: 'A32NX_FIRE_ENG1_AGENT2_Discharge',
  apuAgent: 'A32NX_FIRE_APU_AGENT1_Discharge',
  eng2Agent1: 'A32NX_FIRE_ENG2_AGENT1_Discharge',
  eng2Agent2: 'A32NX_FIRE_ENG2_AGENT2_Discharge',
};

const ZONE_KNOB_LVARS: Readonly<Record<AirCondZone, string>> = {
  cockpit: 'A32NX_OVHD_COND_CKPT_SELECTOR_KNOB',
  fwdCabin: 'A32NX_OVHD_COND_FWD_SELECTOR_KNOB',
  aftCabin: 'A32NX_OVHD_COND_AFT_SELECTOR_KNOB',
};

/** Temperature to the knob's 0-300 travel, on its 5-unit detents. */
function zoneKnob(temperature: number): number {
  const knob = ((temperature - ZONE_TEMP_RANGE.min) / 12) * ZONE_KNOB_MAX;
  return Math.min(ZONE_KNOB_MAX, Math.max(0, Math.round(knob / 5) * 5));
}
