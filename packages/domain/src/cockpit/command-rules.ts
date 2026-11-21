import { assertNever } from '@remote-cockpit/shared';
import type { Knots } from '../units';
import type { CockpitState, Kilohertz, RadioId } from './cockpit-state';
import { LIGHT_POSITIONS } from './cockpit-state';
import type { AircraftCommand, AutoflightButton } from './commands';

/** Why a command was refused before reaching the aircraft. */
export type RejectionCode =
  | 'FCU_SPD_OUT_OF_RANGE'
  | 'FCU_MACH_OUT_OF_RANGE'
  | 'FCU_HDG_OUT_OF_RANGE'
  | 'FCU_ALT_OUT_OF_RANGE'
  | 'FCU_VS_OUT_OF_RANGE'
  | 'SPEED_MODE_MISMATCH'
  | 'INVALID_LIGHT_POSITION'
  | 'INVALID_FREQUENCY'
  | 'INVALID_SQUAWK'
  | 'APU_MASTER_OFF'
  | 'NOT_STOPPED_ON_GROUND'
  | 'NOT_AVAILABLE_ON_GROUND'
  | 'NO_ENGINE_RUNNING'
  | 'DOOR_MOVING'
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
    case 'fcu.setSpeedUnit':
    case 'fcu.push':
    case 'fcu.pull':
    case 'autoflight.set':
    case 'engine.master':
    case 'engine.mode':
    case 'apu.master':
    case 'apu.start':
    case 'apu.bleed':
    case 'fire.pushButton':
    case 'radio.swap':
    case 'ground.parkingBrake':
    case 'door.set':
      return null;
    default:
      return assertNever(command);
  }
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
    case 'fcu.setSpeedUnit':
    case 'fcu.setHeading':
    case 'fcu.setAltitude':
    case 'fcu.setVerticalSpeed':
    case 'fcu.push':
    case 'fcu.pull':
    case 'lighting.set':
    case 'engine.master':
    case 'engine.mode':
    case 'apu.master':
    case 'apu.bleed':
    case 'fire.pushButton':
    case 'radio.setStandby':
    case 'radio.swap':
    case 'transponder.setCode':
    case 'ground.parkingBrake':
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
    case 'fcu.setSpeed':
    case 'fcu.setMach':
    case 'fcu.setSpeedUnit':
    case 'fcu.setHeading':
    case 'fcu.setAltitude':
    case 'fcu.setVerticalSpeed':
    case 'fcu.push':
    case 'fcu.pull':
    case 'autoflight.set':
    case 'lighting.set':
    case 'engine.mode':
    case 'apu.start':
    case 'apu.bleed':
    case 'radio.setStandby':
    case 'radio.swap':
      return null;
    default:
      return assertNever(command);
  }
}
