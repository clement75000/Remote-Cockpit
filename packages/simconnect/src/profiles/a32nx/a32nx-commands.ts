import { assertNever } from '@remote-cockpit/shared';
import type {
  AircraftCommand,
  AutoflightButton,
  CockpitState,
  FcuKnob,
  LightId,
  LightPosition,
  RadioId,
} from '@remote-cockpit/domain';
import type { SimAction } from '../aircraft-profile';
import {
  DOOR_EXITS,
  EMER_EXIT_POSITIONS,
  ENG_MODE_POSITIONS,
  LANDING_POSITIONS,
  NOSE_POSITIONS,
  NO_SMOKING_POSITIONS,
  STROBE_POSITIONS,
  encodeSquawk,
} from './a32nx-cockpit-state';

const event = (name: string, value = 0): SimAction => ({ kind: 'sendEvent', name, value });
const lvar = (name: string, value: number): SimAction => ({ kind: 'setLVar', name, value });
const flag = (on: boolean) => (on ? 1 : 0);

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
    case 'navLogo':
      // The A32NX ignores NAV_/LOGO_LIGHTS_SET: the switch is an L-var (0 off, 1 SYS 1, 2 SYS 2).
      // ON selects system 1; a switch already on stays on whichever system it is.
      return changes ? [lvar('A32NX_LIGHTS_NAV_LOGO', flag(on))] : [];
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
    default:
      return assertNever(light);
  }
}

/**
 * A32NX command translation (ADR-0007). FCU knobs and pushbuttons use the FlyByWire custom
 * events (`A32NX.FCU_*`); overhead switches are L-vars or standard K-events. Pushbuttons that
 * only toggle are pressed only when the aircraft is not already in the requested state.
 */
export function translateA32nxCommand(
  command: AircraftCommand,
  current: CockpitState,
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
    case 'fcu.setHeading':
      return [event('A32NX.FCU_HDG_SET', command.heading)];
    case 'fcu.setAltitude':
      return [event('A32NX.FCU_ALT_SET', command.altitude)];
    case 'fcu.setVerticalSpeed':
      return [event('A32NX.FCU_VS_SET', command.verticalSpeed)];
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
    case 'radio.setStandby':
      return [event(STANDBY_EVENTS[command.radio], command.frequency * 1000)];
    case 'radio.swap':
      return [event(SWAP_EVENTS[command.radio])];
    case 'transponder.setCode':
      return [event('XPNDR_SET', encodeSquawk(command.code))];
    case 'ground.parkingBrake':
      return [lvar('A32NX_PARK_BRAKE_LEVER_POS', flag(command.on))];
    case 'door.set': {
      const position = current.ground.doors[command.door];
      const atTarget = command.open ? position !== 'closed' : position === 'closed';
      return atTarget ? [] : [event('TOGGLE_AIRCRAFT_EXIT', DOOR_EXITS[command.door])];
    }
    default:
      return assertNever(command);
  }
}
