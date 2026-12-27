import { assertNever } from '@remote-cockpit/shared';
import type { Knots } from '../units';
import type { CockpitState, Kilohertz, RadioId } from './cockpit-state';
import {
  LANDING_ELEVATION_RANGE,
  ZONE_TEMP_RANGE,
  fireAgentZone,
  LIGHT_POSITIONS,
  PITCH_TRIM_RANGE,
  RUDDER_TRIM_LIMIT,
  THRUST_DETENTS,
} from './cockpit-state';
import type { AircraftCommand, AutoflightButton } from './commands';
import { MAX_CAMERA_VIEW_INDEX } from './camera';
import {
  CAMERA_TRAVEL_PLAN_BY_ID,
  TRAVEL_HOLD_MAX_SEC,
  TRAVEL_HOLD_MIN_SEC,
  isSequenceView,
  travelPlanMismatch,
  travelViewsMissing,
} from './camera-travel';
import { validTugFactor } from './pushback';

/** Why a command was refused before reaching the aircraft. */
export type RejectionCode =
  | 'FCU_SPD_OUT_OF_RANGE'
  | 'FCU_MACH_OUT_OF_RANGE'
  | 'FCU_HDG_OUT_OF_RANGE'
  | 'FCU_ALT_OUT_OF_RANGE'
  | 'FCU_VS_OUT_OF_RANGE'
  | 'FCU_FPA_OUT_OF_RANGE'
  | 'VERTICAL_MODE_MISMATCH'
  | 'SPEED_MODE_MISMATCH'
  | 'INVALID_LIGHT_POSITION'
  | 'INVALID_FREQUENCY'
  | 'INVALID_SQUAWK'
  | 'APU_MASTER_OFF'
  | 'NOT_STOPPED_ON_GROUND'
  | 'NOT_AVAILABLE_ON_GROUND'
  | 'NO_ENGINE_RUNNING'
  | 'DOOR_MOVING'
  | 'PUSHBACK_ATTACHED'
  | 'NOT_ON_GROUND'
  | 'TUG_NOT_ATTACHED'
  | 'TUG_FACTOR_OUT_OF_RANGE'
  | 'BARO_OUT_OF_RANGE'
  | 'BARO_STD'
  | 'BRIGHTNESS_OUT_OF_RANGE'
  | 'LDG_ELEV_OUT_OF_RANGE'
  | 'ZONE_TEMP_OUT_OF_RANGE'
  | 'EXT_PWR_NOT_AVAILABLE'
  | 'FIRE_GUARD_CLOSED'
  | 'FIRE_PUSHBUTTON_NOT_RELEASED'
  | 'TLA_OUT_OF_RANGE'
  | 'SPEEDBRAKE_OUT_OF_RANGE'
  | 'TRIM_OUT_OF_RANGE'
  | 'REVERSE_IN_FLIGHT'
  | 'REVERSE_BOTH_LEVERS'
  | 'LOAD_OUT_OF_RANGE'
  | 'CAMERA_VIEW_OUT_OF_RANGE'
  | 'TRAVEL_HOLD_OUT_OF_RANGE'
  | 'UNKNOWN_TRAVEL_PLAN'
  | 'TRAVEL_PLAN_NOT_NOW'
  | 'NO_TRAVEL_RUNNING'
  | 'CAMERA_NOT_AVAILABLE'
  | 'GUARD_CONFIRMATION_REQUIRED'
  | 'NOT_CONNECTED'
  | 'NO_AIRCRAFT'
  | 'NO_AIRCRAFT_STATE'
  | 'UNSUPPORTED_BY_AIRCRAFT';

export interface CommandRejection {
  readonly code: RejectionCode;
  /** One sentence for the pilot. */
  readonly detail: string;
}

/** What the aircraft is doing, for rules that depend on it. */
export interface OperationalContext {
  readonly onGround: boolean;
  readonly groundSpeed: Knots;
  readonly cockpit: CockpitState;
}

const reject = (code: RejectionCode, detail: string): CommandRejection => ({ code, detail });

const isStep = (value: number, step: number): boolean =>
  Math.abs(value / step - Math.round(value / step)) < 1e-9;

/** COM: 118.000-136.990 MHz on 8.33 kHz channels; NAV: 108.00-117.95 MHz in 50 kHz steps. */
export function isValidFrequency(radio: RadioId, frequency: Kilohertz): boolean {
  if (!Number.isInteger(frequency)) return false;
  if (radio === 'com1' || radio === 'com2') {
    // 8.33 kHz channel names step by 5 kHz, except the x.x20/x45/x70/x95 names, which do not exist.
    return (
      frequency >= 118_000 && frequency <= 136_990 && frequency % 5 === 0 && frequency % 25 < 20
    );
  }
  return frequency >= 108_000 && frequency <= 117_950 && frequency % 50 === 0;
}

export const isValidSquawk = (code: string): boolean => /^[0-7]{4}$/.test(code);

/** Emergency transponder codes: unlawful interference, radio failure, general emergency. */
/** The A320 baro reference range: 745-1100 hPa (22.00-32.48 inHg). */
export const BARO_MIN_HPA = 745;
export const BARO_MAX_HPA = 1100;

export const EMERGENCY_SQUAWKS: readonly string[] = ['7500', '7600', '7700'];

/** Value invariants (docs/architecture/04-domain-model.md §6.5). `null` = the command is valid. */
export function validateCommand(command: AircraftCommand): CommandRejection | null {
  switch (command.type) {
    case 'fcu.setSpeed':
      return Number.isInteger(command.speed) && command.speed >= 100 && command.speed <= 399
        ? null
        : reject('FCU_SPD_OUT_OF_RANGE', 'FCU speed must be a whole number from 100 to 399 kt.');
    case 'fcu.setMach':
      return isStep(command.mach, 0.01) && command.mach >= 0.1 && command.mach <= 0.99
        ? null
        : reject('FCU_MACH_OUT_OF_RANGE', 'FCU Mach must be from 0.10 to 0.99 in 0.01 steps.');
    case 'fcu.setHeading':
      return Number.isInteger(command.heading)
        ? null
        : reject('FCU_HDG_OUT_OF_RANGE', 'FCU heading must be a whole number of degrees.');
    case 'fcu.setAltitude':
      return isStep(command.altitude, 100) && command.altitude >= 100 && command.altitude <= 49_000
        ? null
        : reject(
            'FCU_ALT_OUT_OF_RANGE',
            'FCU altitude must be between 100 and 49000 ft in 100 ft steps.',
          );
    case 'fcu.setVerticalSpeed':
      return isStep(command.verticalSpeed, 100) && Math.abs(command.verticalSpeed) <= 6_000
        ? null
        : reject(
            'FCU_VS_OUT_OF_RANGE',
            'FCU vertical speed must be between -6000 and +6000 ft/min in 100 ft/min steps.',
          );
    case 'fcu.setFlightPathAngle':
      return isStep(command.flightPathAngle, 0.1) && Math.abs(command.flightPathAngle) <= 9.9
        ? null
        : reject(
            'FCU_FPA_OUT_OF_RANGE',
            'FCU flight path angle must be between -9.9 and +9.9 degrees in 0.1 degree steps.',
          );
    case 'lighting.set':
      return LIGHT_POSITIONS[command.light].includes(command.position)
        ? null
        : reject('INVALID_LIGHT_POSITION', 'This switch has no such position.');
    case 'radio.setStandby':
      return isValidFrequency(command.radio, command.frequency)
        ? null
        : reject(
            'INVALID_FREQUENCY',
            command.radio.startsWith('com')
              ? 'COM frequencies are 118.000 to 136.990 MHz (8.33 kHz channels).'
              : 'NAV frequencies are 108.00 to 117.95 MHz in 50 kHz steps.',
          );
    case 'transponder.setCode':
      return isValidSquawk(command.code)
        ? null
        : reject('INVALID_SQUAWK', 'A squawk code is four digits from 0 to 7.');
    case 'efis.setBaro':
      return command.pressure >= BARO_MIN_HPA && command.pressure <= BARO_MAX_HPA
        ? null
        : reject(
            'BARO_OUT_OF_RANGE',
            'The baro reference must be from 745 to 1100 hPa (22.00 to 32.48 inHg).',
          );
    case 'thrust.set':
      if (command.lever !== undefined && command.angle < THRUST_DETENTS.idle)
        return reject('REVERSE_BOTH_LEVERS', 'Reverse is selected on both thrust levers together.');
      return command.angle >= THRUST_DETENTS.maxRev && command.angle <= THRUST_DETENTS.toga
        ? null
        : reject(
            'TLA_OUT_OF_RANGE',
            'Thrust lever angle must be from -20° (MAX REV) to 45° (TOGA).',
          );
    case 'speedbrake.set':
      return command.handle >= 0 && command.handle <= 100
        ? null
        : reject(
            'SPEEDBRAKE_OUT_OF_RANGE',
            'The speed brake handle goes from 0 (RET) to 100 % (FULL).',
          );
    case 'trim.pitch':
      return command.angle >= PITCH_TRIM_RANGE.min && command.angle <= PITCH_TRIM_RANGE.max
        ? null
        : reject('TRIM_OUT_OF_RANGE', 'Pitch trim goes from 4° DN to 13.5° UP.');
    case 'trim.rudder':
      return Math.abs(command.angle) <= RUDDER_TRIM_LIMIT
        ? null
        : reject('TRIM_OUT_OF_RANGE', 'Rudder trim goes up to 20° each side.');
    case 'display.brightness':
    case 'panelLight.brightness':
      return Number.isInteger(command.brightness) &&
        command.brightness >= 0 &&
        command.brightness <= 100
        ? null
        : reject('BRIGHTNESS_OUT_OF_RANGE', 'Brightness is a whole number from 0 to 100 %.');
    case 'aircond.zoneTemp':
      return command.temperature >= ZONE_TEMP_RANGE.min &&
        command.temperature <= ZONE_TEMP_RANGE.max
        ? null
        : reject(
            'ZONE_TEMP_OUT_OF_RANGE',
            'Zone temperatures go from 18 °C (COLD) to 30 °C (HOT).',
          );
    case 'press.landingElevation': {
      const { elevation } = command;
      const { min, max, step } = LANDING_ELEVATION_RANGE;
      return elevation === null || (elevation >= min && elevation <= max && isStep(elevation, step))
        ? null
        : reject(
            'LDG_ELEV_OUT_OF_RANGE',
            'Landing elevation is AUTO, or -2000 to 14000 ft in 100 ft steps.',
          );
    }
    case 'camera.selectView':
      return Number.isInteger(command.index) &&
        command.index >= 0 &&
        command.index <= MAX_CAMERA_VIEW_INDEX
        ? null
        : reject('CAMERA_VIEW_OUT_OF_RANGE', 'A camera view is a whole number from 0.');
    case 'camera.travel':
      if (!Object.hasOwn(CAMERA_TRAVEL_PLAN_BY_ID, command.plan))
        return reject('UNKNOWN_TRAVEL_PLAN', 'There is no such travelling plan.');
      return command.holdSec === undefined ||
        (command.holdSec >= TRAVEL_HOLD_MIN_SEC && command.holdSec <= TRAVEL_HOLD_MAX_SEC)
        ? null
        : reject(
            'TRAVEL_HOLD_OUT_OF_RANGE',
            `A shot holds ${String(TRAVEL_HOLD_MIN_SEC)} to ${String(TRAVEL_HOLD_MAX_SEC)} s.`,
          );
    case 'camera.setMode':
    case 'camera.reset':
    case 'camera.stopTravel':
    case 'ecam.press':
    case 'master.press':
    case 'groundService.toggle':
    case 'pushback.tug':
      return null;
    case 'pushback.speed':
    case 'pushback.steer':
      return validTugFactor(command.factor)
        ? null
        : reject('TUG_FACTOR_OUT_OF_RANGE', 'Tug speed and steering go from -1 to 1.');
    case 'loading.loadsheet':
      return validLoadsheet(command)
        ? null
        : reject(
            'LOAD_OUT_OF_RANGE',
            'A loadsheet needs whole passenger counts and non-negative masses within the aircraft range.',
          );
    case 'fcu.setSpeedUnit':
    case 'fcu.setTrkFpa':
    case 'fcu.setAltitudeIncrement':
    case 'fcu.push':
    case 'fcu.pull':
    case 'autoflight.set':
    case 'engine.master':
    case 'engine.mode':
    case 'apu.master':
    case 'apu.start':
    case 'apu.bleed':
    case 'fire.guard':
    case 'fire.agent':
    case 'fire.test':
    case 'fire.pushButton':
    case 'radio.swap':
    case 'ground.parkingBrake':
    case 'door.set':
    case 'brakes.autobrake':
    case 'brakes.antiskid':
    case 'fuel.pump':
    case 'fuel.crossfeed':
    case 'adirs.mode':
    case 'elec.battery':
    case 'elec.externalPower':
    case 'overhead.pushbutton':
    case 'oxygen.crewSupply':
    case 'calls.press':
    case 'wiper.set':
    case 'antiIce.set':
    case 'antiIce.probeWindowHeat':
    case 'aircond.pack':
    case 'aircond.packFlow':
    case 'aircond.xBleed':
    case 'speedbrake.arm':
    case 'flaps.set':
    case 'gear.lever':
    case 'efis.baroMode':
    case 'efis.baroUnit':
    case 'efis.ls':
    case 'efis.ndMode':
    case 'efis.ndRange':
    case 'efis.navaid':
    case 'efis.ndFilter':
    case 'efis.arpt':
    case 'efis.terrOnNd':
    case 'radar.sys':
    case 'radar.mode':
    case 'radar.gcs':
    case 'radar.multiscan':
    case 'radar.pws':
    case 'transponder.mode':
    case 'transponder.system':
    case 'transponder.altReporting':
    case 'transponder.ident':
    case 'tcas.mode':
    case 'tcas.traffic':
    case 'press.modeSel':
    case 'press.manVs':
    case 'press.ditching':
      return null;
    default:
      return assertNever(command);
  }
}

/** Generous bounds: the aircraft's own capacities are checked by the loadsheet (ADR-0017). */
const LOADSHEET_BOUNDS = {
  stations: 12,
  passengersPerZone: 1_000,
  personMassKg: 300,
  holdKg: 50_000,
  fuelKg: 400_000,
} as const;

function validLoadsheet(command: Extract<AircraftCommand, { type: 'loading.loadsheet' }>): boolean {
  const within = (value: number, max: number) =>
    Number.isFinite(value) && value >= 0 && value <= max;
  const b = LOADSHEET_BOUNDS;
  return (
    command.passengers.length > 0 &&
    command.passengers.length <= b.stations &&
    command.cargo.length <= b.stations &&
    command.passengers.every((n) => Number.isInteger(n) && within(n, b.passengersPerZone)) &&
    command.cargo.every((kg) => within(kg, b.holdKg)) &&
    within(command.passengerMass, b.personMassKg) &&
    within(command.baggageMass, b.personMassKg) &&
    within(command.fuel, b.fuelKg)
  );
}

/** Ground speed below which the aircraft counts as stopped for doors (docs §6.5). */
export const STOPPED_BELOW_KT = 1;

/**
 * FCU pushbuttons the A32NX ignores on the ground: the autopilot engages only after take-off, and
 * LOC/APPR/EXPED do not arm before it. Sending them would only time out as NOT CONFIRMED. A/THR is
 * not listed: on the ground it only needs an engine running (checked separately).
 */
const INHIBITED_ON_GROUND: Readonly<Partial<Record<AutoflightButton, string>>> = {
  ap1: 'AP1',
  ap2: 'AP2',
  loc: 'LOC',
  appr: 'APPR',
  exped: 'EXPED',
};

/** Rules that depend on what the aircraft is doing. These cannot be overridden by a guard. */
export function operationalRejection(
  command: AircraftCommand,
  context: OperationalContext,
): CommandRejection | null {
  const { cockpit } = context;
  switch (command.type) {
    case 'fcu.setSpeed':
      return cockpit.autoflight.speedUnit === 'kt'
        ? null
        : reject('SPEED_MODE_MISMATCH', 'The speed window shows Mach: switch it to knots first.');
    case 'fcu.setMach':
      return cockpit.autoflight.speedUnit === 'mach'
        ? null
        : reject('SPEED_MODE_MISMATCH', 'The speed window shows knots: switch it to Mach first.');
    case 'fcu.setVerticalSpeed':
      return cockpit.autoflight.trkFpa
        ? reject(
            'VERTICAL_MODE_MISMATCH',
            'The FCU is in TRK-FPA mode: select an angle, or switch it to HDG-V/S first.',
          )
        : null;
    case 'fcu.setFlightPathAngle':
      return cockpit.autoflight.trkFpa
        ? null
        : reject(
            'VERTICAL_MODE_MISMATCH',
            'The FCU is in HDG-V/S mode: select a vertical speed, or switch it to TRK-FPA first.',
          );
    case 'apu.start':
      return cockpit.apu.master
        ? null
        : reject('APU_MASTER_OFF', 'Switch the APU MASTER on before starting the APU.');
    case 'door.set':
      if (!context.onGround || context.groundSpeed >= STOPPED_BELOW_KT)
        return reject(
          'NOT_STOPPED_ON_GROUND',
          'Doors can only be operated when stopped on the ground.',
        );
      return cockpit.ground.doors[command.door] === 'moving'
        ? reject('DOOR_MOVING', 'The door is moving: wait until it is fully open or closed.')
        : null;
    case 'groundService.toggle':
      if (!context.onGround || context.groundSpeed >= STOPPED_BELOW_KT)
        return reject(
          'NOT_STOPPED_ON_GROUND',
          'Ground services come only when the aircraft is stopped on the ground.',
        );
      return cockpit.ground.pushback
        ? reject('PUSHBACK_ATTACHED', 'The pushback tug is attached: ground services are gone.')
        : null;
    case 'pushback.tug':
      if (!context.onGround)
        return reject('NOT_ON_GROUND', 'A pushback tug only works on the ground.');
      return command.attached && context.groundSpeed >= STOPPED_BELOW_KT
        ? reject('NOT_STOPPED_ON_GROUND', 'Stop the aircraft before calling the pushback tug.')
        : null;
    case 'pushback.speed':
    case 'pushback.steer':
      if (!context.onGround)
        return reject('NOT_ON_GROUND', 'A pushback tug only works on the ground.');
      return cockpit.ground.tug.status === 'attached'
        ? null
        : reject('TUG_NOT_ATTACHED', 'Call the pushback tug and wait until it is attached.');
    case 'autoflight.set': {
      if (!command.on || !context.onGround) return null;
      const name = INHIBITED_ON_GROUND[command.button];
      if (name !== undefined)
        return reject('NOT_AVAILABLE_ON_GROUND', `${name} cannot be engaged on the ground.`);
      const { engine1, engine2 } = cockpit.engines;
      return command.button === 'athr' && engine1.state !== 'running' && engine2.state !== 'running'
        ? reject('NO_ENGINE_RUNNING', 'A/THR needs at least one engine running.')
        : null;
    }
    case 'camera.selectView': {
      const camera = cockpit.camera;
      if (!camera)
        return reject(
          'CAMERA_NOT_AVAILABLE',
          'No aircraft in the simulator: load a flight before using the cameras.',
        );
      const count = camera.viewCounts[command.view];
      return command.index <= count
        ? null
        : reject('CAMERA_VIEW_OUT_OF_RANGE', 'This aircraft has no such camera view.');
    }
    case 'ecam.press':
    case 'master.press':
      return null;
    case 'camera.setMode':
    case 'camera.reset':
      return cockpit.camera
        ? null
        : reject(
            'CAMERA_NOT_AVAILABLE',
            'No aircraft in the simulator: load a flight before using the cameras.',
          );
    case 'camera.travel': {
      if (!cockpit.camera)
        return reject(
          'CAMERA_NOT_AVAILABLE',
          'No aircraft in the simulator: load a flight before using the cameras.',
        );
      const plan = CAMERA_TRAVEL_PLAN_BY_ID[command.plan];
      const mismatch =
        travelPlanMismatch(plan, context) ?? travelViewsMissing(plan, cockpit.camera);
      return mismatch ? reject('TRAVEL_PLAN_NOT_NOW', mismatch) : null;
    }
    case 'camera.stopTravel':
      // A move shows as the 6DOF camera ('other'), a view sequence as one of its views; anything
      // else has nothing to stop.
      return cockpit.camera?.mode === 'other' || isSequenceView(cockpit.camera?.view ?? null)
        ? null
        : reject('NO_TRAVEL_RUNNING', 'No travelling plan is playing.');
    case 'loading.loadsheet':
      return context.onGround && context.groundSpeed < STOPPED_BELOW_KT
        ? null
        : reject(
            'NOT_STOPPED_ON_GROUND',
            'Boarding and refuelling are only possible when stopped on the ground.',
          );
    case 'efis.setBaro':
      return cockpit.efis[command.side].baroMode === 'std'
        ? reject('BARO_STD', 'The altimeter is on STD: push the baro knob (QNH) first.')
        : null;
    case 'gear.lever':
      return !command.down && context.onGround
        ? reject('NOT_AVAILABLE_ON_GROUND', 'The landing gear cannot be raised on the ground.')
        : null;
    case 'thrust.set':
      return command.angle < THRUST_DETENTS.idle && !context.onGround
        ? reject('REVERSE_IN_FLIGHT', 'Reverse thrust is only available on the ground.')
        : null;
    case 'elec.externalPower':
      return command.on && !cockpit.overhead.externalPower.available
        ? reject('EXT_PWR_NOT_AVAILABLE', 'No ground power unit is connected (no AVAIL light).')
        : null;
    case 'fire.pushButton':
      return command.released && !cockpit.firePanel.guards[command.zone]
        ? reject('FIRE_GUARD_CLOSED', 'Lift the guard over the FIRE pushbutton first.')
        : null;
    case 'fire.agent':
      return cockpit.fire[fireAgentZone(command.agent)]
        ? null
        : reject(
            'FIRE_PUSHBUTTON_NOT_RELEASED',
            'Release the FIRE pushbutton first: it arms the squibs (SQUIB light).',
          );
    case 'fcu.setSpeedUnit':
    case 'fcu.setTrkFpa':
    case 'fcu.setAltitudeIncrement':
    case 'fcu.setHeading':
    case 'fcu.setAltitude':
    case 'fcu.push':
    case 'fcu.pull':
    case 'lighting.set':
    case 'engine.master':
    case 'engine.mode':
    case 'apu.master':
    case 'apu.bleed':
    case 'fire.guard':
    case 'fire.test':
    case 'radio.setStandby':
    case 'radio.swap':
    case 'transponder.setCode':
    case 'ground.parkingBrake':
    case 'speedbrake.set':
    case 'speedbrake.arm':
    case 'flaps.set':
    case 'trim.pitch':
    case 'trim.rudder':
    case 'brakes.autobrake':
    case 'brakes.antiskid':
    case 'fuel.pump':
    case 'fuel.crossfeed':
    case 'adirs.mode':
    case 'elec.battery':
    case 'oxygen.crewSupply':
    case 'calls.press':
    case 'wiper.set':
    case 'antiIce.set':
    case 'antiIce.probeWindowHeat':
    case 'aircond.pack':
    case 'aircond.packFlow':
    case 'aircond.xBleed':
    case 'aircond.zoneTemp':
    case 'efis.baroMode':
    case 'efis.baroUnit':
    case 'efis.ls':
    case 'efis.ndMode':
    case 'efis.ndRange':
    case 'efis.navaid':
    case 'efis.ndFilter':
    case 'efis.arpt':
    case 'efis.terrOnNd':
    case 'radar.sys':
    case 'radar.mode':
    case 'radar.gcs':
    case 'radar.multiscan':
    case 'radar.pws':
    case 'display.brightness':
    case 'transponder.mode':
    case 'transponder.system':
    case 'transponder.altReporting':
    case 'transponder.ident':
    case 'tcas.mode':
    case 'tcas.traffic':
    case 'press.modeSel':
    case 'press.manVs':
    case 'press.ditching':
    case 'press.landingElevation':
    case 'panelLight.brightness':
    case 'overhead.pushbutton':
      return null;
    default:
      return assertNever(command);
  }
}

export type GuardSeverity = 'caution' | 'warning';

/** A command that needs a deliberate second action from the pilot (a lifted guard). */
export interface CommandGuard {
  readonly severity: GuardSeverity;
  /** Upper-case, flight-deck style. */
  readonly title: string;
  readonly detail: string;
}

/** Parking brake above this ground speed needs a confirmation. */
export const PARKING_BRAKE_GUARD_ABOVE_KT = 5;

/**
 * Guarded actions (FR-FD-05, docs/architecture/09-design-system.md `GuardedAction`): commands
 * the server refuses unless the client confirms them (`guardConfirmed`). The UI asks first, with
 * the same rule. `null` = not guarded in this context.
 */
export function commandGuard(
  command: AircraftCommand,
  context: Pick<OperationalContext, 'onGround' | 'groundSpeed'>,
): CommandGuard | null {
  switch (command.type) {
    case 'engine.master': {
      const engine = `ENG ${String(command.engine)}`;
      if (command.on)
        return {
          severity: 'caution',
          title: `${engine} MASTER ON`,
          detail: `Opens the fuel supply to engine ${String(command.engine)}; with the mode selector at IGN/START it starts.`,
        };
      return context.onGround
        ? {
            severity: 'caution',
            title: `${engine} MASTER OFF`,
            detail: `Shuts down engine ${String(command.engine)}.`,
          }
        : {
            severity: 'warning',
            title: `${engine} MASTER OFF IN FLIGHT`,
            detail: `Shuts down engine ${String(command.engine)} in flight. Only for an ECAM or QRH procedure.`,
          };
    }
    case 'fire.guard':
    case 'fire.test':
      return null;
    case 'fire.agent':
      return {
        severity: 'warning',
        // Each engine has two bottles: the confirmation names the one that goes.
        title:
          command.agent === 'apuAgent'
            ? 'APU AGENT DISCH'
            : `ENG ${command.agent.slice(3, 4)} AGENT ${command.agent.slice(-1)} DISCH`,
        detail: 'Discharges the fire bottle. It cannot be undone.',
      };
    case 'fire.pushButton':
      return command.released
        ? {
            severity: 'warning',
            title: `${command.zone === 'apu' ? 'APU' : `ENG ${command.zone.slice(3)}`} FIRE PUSH`,
            detail:
              command.zone === 'apu'
                ? 'Shuts down the APU and isolates its fuel, bleed and electrical supply.'
                : `Isolates engine ${command.zone.slice(3)}: fuel, hydraulics, bleed and electrical supply.`,
          }
        : null;
    case 'apu.master':
      return command.on
        ? null
        : {
            severity: 'caution',
            title: 'APU MASTER OFF',
            detail: 'Shuts down the APU. Bleed air and electrical power from the APU are lost.',
          };
    case 'door.set':
      return {
        severity: 'caution',
        title: `${command.door.toUpperCase()} DOOR ${command.open ? 'OPEN' : 'CLOSE'}`,
        detail: 'Make sure the area around the door is clear.',
      };
    case 'ground.parkingBrake':
      return command.on && context.groundSpeed > PARKING_BRAKE_GUARD_ABOVE_KT
        ? {
            severity: 'warning',
            title: 'PARKING BRAKE WHILE MOVING',
            detail: `Ground speed is ${String(Math.round(context.groundSpeed))} kt. Setting the parking brake now brakes hard and can damage the tyres.`,
          }
        : null;
    case 'transponder.setCode':
      return EMERGENCY_SQUAWKS.includes(command.code)
        ? {
            severity: 'warning',
            title: `SQUAWK ${command.code}`,
            detail: 'This is an emergency code: ATC will treat the flight as an emergency.',
          }
        : null;
    case 'adirs.mode': {
      if (context.onGround || command.mode === 'nav') return null;
      const ir = `IR ${command.adirs.slice(2)}`;
      return command.mode === 'off'
        ? {
            severity: 'warning',
            title: `${ir} OFF IN FLIGHT`,
            detail: `ADIRU ${command.adirs.slice(2)} is lost and cannot be realigned in flight. Only for an ECAM or QRH procedure.`,
          }
        : {
            severity: 'caution',
            title: `${ir} ATT IN FLIGHT`,
            detail:
              'Attitude and heading only: no navigation. The heading must then be entered in the MCDU.',
          };
    }
    case 'loading.loadsheet': {
      const passengers = command.passengers.reduce((total, n) => total + n, 0);
      const cargo = command.cargo.reduce((total, kg) => total + kg, 0);
      return {
        severity: 'caution',
        title: 'SEND LOADSHEET',
        detail: `Boards ${String(passengers)} passengers and ${String(Math.round(cargo))} kg in the holds, and refuels to ${String(Math.round(command.fuel))} kg. What the aircraft was loading is replaced.`,
      };
    }
    case 'overhead.pushbutton':
      // RAM AIR sits under a guard on the overhead: it is lifted before either press.
      return command.button === 'ramAir'
        ? {
            severity: 'caution',
            title: command.on ? 'RAM AIR OFF' : 'RAM AIR ON',
            detail: command.on
              ? 'Closes the ram air inlet.'
              : 'Opens the ram air inlet. Only with both packs off, for smoke removal or a dual pack failure.',
          }
        : null;
    case 'elec.battery':
      return command.on || context.onGround
        ? null
        : {
            severity: 'warning',
            title: `${command.battery.toUpperCase().replace('BAT', 'BAT ')} OFF IN FLIGHT`,
            detail:
              'Disconnects the battery from the DC BAT bus. Only for an ECAM or QRH procedure.',
          };
    case 'fcu.setSpeed':
    case 'fcu.setMach':
    case 'fcu.setSpeedUnit':
    case 'fcu.setTrkFpa':
    case 'fcu.setAltitudeIncrement':
    case 'fcu.setHeading':
    case 'fcu.setAltitude':
    case 'fcu.setVerticalSpeed':
    case 'fcu.setFlightPathAngle':
    case 'fcu.push':
    case 'fcu.pull':
    case 'autoflight.set':
    case 'lighting.set':
    case 'engine.mode':
    case 'apu.start':
    case 'apu.bleed':
    case 'radio.setStandby':
    case 'radio.swap':
    case 'thrust.set':
    case 'speedbrake.set':
    case 'speedbrake.arm':
    case 'flaps.set':
    case 'gear.lever':
    case 'trim.pitch':
    case 'trim.rudder':
    case 'brakes.autobrake':
    case 'brakes.antiskid':
    case 'fuel.pump':
    case 'fuel.crossfeed':
    case 'elec.externalPower':
    case 'oxygen.crewSupply':
    case 'calls.press':
    case 'wiper.set':
    case 'antiIce.set':
    case 'antiIce.probeWindowHeat':
    case 'aircond.pack':
    case 'aircond.packFlow':
    case 'aircond.xBleed':
    case 'aircond.zoneTemp':
    case 'efis.setBaro':
    case 'efis.baroMode':
    case 'efis.baroUnit':
    case 'efis.ls':
    case 'efis.ndMode':
    case 'efis.ndRange':
    case 'efis.navaid':
    case 'efis.ndFilter':
    case 'efis.arpt':
    case 'efis.terrOnNd':
    case 'radar.sys':
    case 'radar.mode':
    case 'radar.gcs':
    case 'radar.multiscan':
    case 'radar.pws':
    case 'display.brightness':
    case 'transponder.mode':
    case 'transponder.system':
    case 'transponder.altReporting':
    case 'transponder.ident':
    case 'tcas.mode':
    case 'tcas.traffic':
    case 'press.modeSel':
    case 'press.manVs':
    case 'press.ditching':
    case 'press.landingElevation':
    case 'camera.setMode':
    case 'camera.selectView':
    case 'camera.reset':
    case 'camera.travel':
    case 'camera.stopTravel':
    case 'ecam.press':
    case 'master.press':
    case 'panelLight.brightness':
    case 'groundService.toggle':
    case 'pushback.tug':
    case 'pushback.speed':
    case 'pushback.steer':
      return null;
    default:
      return assertNever(command);
  }
}
