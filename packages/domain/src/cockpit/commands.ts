import { assertNever } from '@remote-cockpit/shared';
import type { Capability } from '../aircraft/capabilities';
import type { DegreesMagnetic, Feet, FeetPerMinute, Knots } from '../units';
import type {
  DoorId,
  EngineModeSelector,
  EngineNumber,
  FireZone,
  Kilohertz,
  LightId,
  LightPosition,
  Mach,
  RadioId,
  SpeedUnit,
} from './cockpit-state';

export type FcuKnob = 'speed' | 'heading' | 'altitude' | 'verticalSpeed';
export type AutoflightButton = 'ap1' | 'ap2' | 'athr' | 'loc' | 'appr' | 'exped' | 'fd';

/**
 * Everything a client may ask the aircraft to do: a closed union of intents (ADR-0007). Each
 * command states the *desired* state, never a toggle, so its read-back is unambiguous and
 * sending it twice is harmless. Aircraft profiles translate commands into simulator actions.
 */
export type AircraftCommand =
  | { readonly type: 'fcu.setSpeed'; readonly speed: Knots }
  | { readonly type: 'fcu.setMach'; readonly mach: Mach }
  | { readonly type: 'fcu.setSpeedUnit'; readonly unit: SpeedUnit }
  | { readonly type: 'fcu.setHeading'; readonly heading: DegreesMagnetic }
  | { readonly type: 'fcu.setAltitude'; readonly altitude: Feet }
  | { readonly type: 'fcu.setVerticalSpeed'; readonly verticalSpeed: FeetPerMinute }
  /** Push = managed (or level off, for V/S). */
  | { readonly type: 'fcu.push'; readonly knob: FcuKnob }
  /** Pull = selected. */
  | { readonly type: 'fcu.pull'; readonly knob: FcuKnob }
  | { readonly type: 'autoflight.set'; readonly button: AutoflightButton; readonly on: boolean }
  | { readonly type: 'lighting.set'; readonly light: LightId; readonly position: LightPosition }
  | { readonly type: 'engine.master'; readonly engine: EngineNumber; readonly on: boolean }
  | { readonly type: 'engine.mode'; readonly mode: EngineModeSelector }
  | { readonly type: 'apu.master'; readonly on: boolean }
  | { readonly type: 'apu.start' }
  | { readonly type: 'apu.bleed'; readonly on: boolean }
  | { readonly type: 'fire.pushButton'; readonly zone: FireZone; readonly released: boolean }
  | { readonly type: 'radio.setStandby'; readonly radio: RadioId; readonly frequency: Kilohertz }
  | { readonly type: 'radio.swap'; readonly radio: RadioId }
  | { readonly type: 'transponder.setCode'; readonly code: string }
  | { readonly type: 'ground.parkingBrake'; readonly on: boolean }
  | { readonly type: 'door.set'; readonly door: DoorId; readonly open: boolean };

export type AircraftCommandType = AircraftCommand['type'];

/**
 * The control a command acts on. A newer command on the same target supersedes a pending one,
 * and the UI shows each control's lifecycle by target.
 */
export function commandTarget(command: AircraftCommand): string {
  switch (command.type) {
    case 'fcu.setSpeed':
    case 'fcu.setMach':
      return 'fcu.speed';
    case 'fcu.setSpeedUnit':
      return 'fcu.speedUnit';
    case 'fcu.setHeading':
      return 'fcu.heading';
    case 'fcu.setAltitude':
      return 'fcu.altitude';
    case 'fcu.setVerticalSpeed':
      return 'fcu.verticalSpeed';
    case 'fcu.push':
    case 'fcu.pull':
      return `fcu.${command.knob}.mode`;
    case 'autoflight.set':
      return `autoflight.${command.button}`;
    case 'lighting.set':
      return `lighting.${command.light}`;
    case 'engine.master':
      return `engine${String(command.engine)}.master`;
    case 'engine.mode':
      return 'engine.mode';
    case 'apu.master':
      return 'apu.master';
    case 'apu.start':
      return 'apu.start';
    case 'apu.bleed':
      return 'apu.bleed';
    case 'fire.pushButton':
      return `fire.${command.zone}`;
    case 'radio.setStandby':
      return `radio.${command.radio}.standby`;
    case 'radio.swap':
      return `radio.${command.radio}.swap`;
    case 'transponder.setCode':
      return 'transponder.code';
    case 'ground.parkingBrake':
      return 'ground.parkingBrake';
    case 'door.set':
      return `door.${command.door}`;
    default:
      return assertNever(command);
  }
}

/** The aircraft capability a command needs (FR-PLT-03): without it the command is rejected. */
export function requiredCapability(command: AircraftCommand): Capability {
  switch (command.type) {
    case 'fcu.setSpeed':
    case 'fcu.setMach':
    case 'fcu.setSpeedUnit':
    case 'fcu.setHeading':
    case 'fcu.setAltitude':
    case 'fcu.setVerticalSpeed':
    case 'fcu.push':
    case 'fcu.pull':
      return 'fcu';
    case 'autoflight.set':
      return 'autopilot';
    case 'lighting.set':
      return 'lighting';
    case 'engine.master':
    case 'engine.mode':
      return 'engines';
    case 'apu.master':
    case 'apu.start':
    case 'apu.bleed':
      return 'apu';
    case 'fire.pushButton':
      return command.zone === 'apu' ? 'apu' : 'engines';
    case 'radio.setStandby':
    case 'radio.swap':
    case 'transponder.setCode':
      return 'radios';
    case 'ground.parkingBrake':
      return 'brakes';
    case 'door.set':
      return 'doors';
    default:
      return assertNever(command);
  }
}
