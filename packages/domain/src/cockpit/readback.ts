import { assertNever } from '@remote-cockpit/shared';
import type { CockpitState } from './cockpit-state';
import type { AircraftCommand, AutoflightButton } from './commands';

/** True once the aircraft shows the state a command asked for. */
export type ReadbackPredicate = (state: CockpitState) => boolean;

const MACH_TOLERANCE = 0.005;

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

/**
 * Why an aircraft commonly ignores a command, added to a read-back timeout so the pilot knows what
 * to check. `null` when there is no typical cause beyond the command not reaching the aircraft.
 */
export function readbackHint(command: AircraftCommand): string | null {
  switch (command.type) {
    case 'fcu.setAltitude':
      return 'With the FCU ALT increment at 1000, the aircraft rounds to the nearest 1000 ft.';
    case 'fcu.push':
      switch (command.knob) {
        case 'speed':
          return 'Managed speed needs a flight plan and performance data (V2) in the MCDU.';
        case 'heading':
          return 'NAV needs an active flight plan in the MCDU.';
        case 'altitude':
          return 'Managed altitude needs an active flight plan in the MCDU.';
        case 'verticalSpeed':
          return null;
        default:
          return assertNever(command.knob);
      }
    case 'fcu.setSpeed':
    case 'fcu.setMach':
    case 'fcu.setSpeedUnit':
    case 'fcu.setHeading':
    case 'fcu.setVerticalSpeed':
    case 'fcu.pull':
    case 'autoflight.set':
    case 'lighting.set':
    case 'engine.master':
    case 'engine.mode':
    case 'apu.master':
    case 'apu.start':
    case 'apu.bleed':
    case 'fire.pushButton':
    case 'radio.setStandby':
    case 'radio.swap':
    case 'transponder.setCode':
    case 'ground.parkingBrake':
    case 'door.set':
      return null;
    default:
      return assertNever(command);
  }
}

/**
 * The expected read-back of a command (ADR-0007): what the aircraft must show for the command to
 * count as confirmed. It is aircraft-agnostic, because it reads the domain `CockpitState`; each
 * aircraft profile only maps its variables into that state. `baseline` is the state when the
 * command was sent, for commands whose effect is relative (swap, a door that starts moving).
 */
export function expectedReadback(
  command: AircraftCommand,
  baseline: CockpitState,
): ReadbackPredicate {
  switch (command.type) {
    case 'fcu.setSpeed':
      return ({ autoflight: a }) => a.speedUnit === 'kt' && a.selectedSpeed === command.speed;
    case 'fcu.setMach':
      return ({ autoflight: a }) =>
        a.speedUnit === 'mach' &&
        a.selectedMach !== null &&
        Math.abs(a.selectedMach - command.mach) < MACH_TOLERANCE;
    case 'fcu.setSpeedUnit':
      return ({ autoflight: a }) => a.speedUnit === command.unit;
    case 'fcu.setHeading':
      return ({ autoflight: a }) => a.selectedHeading === command.heading;
    case 'fcu.setAltitude':
      return ({ autoflight: a }) => a.selectedAltitude === command.altitude;
    case 'fcu.setVerticalSpeed':
      return ({ autoflight: a }) => a.selectedVerticalSpeed === command.verticalSpeed;
    case 'fcu.push':
      switch (command.knob) {
        case 'speed':
          return ({ autoflight: a }) => a.speedManaged;
        case 'heading':
          return ({ autoflight: a }) => a.headingManaged;
        case 'altitude':
          return ({ autoflight: a }) => a.altitudeManaged;
        case 'verticalSpeed':
          // Pushing the V/S knob levels off: V/S 0.
          return ({ autoflight: a }) => a.selectedVerticalSpeed === 0;
        default:
          return assertNever(command.knob);
      }
    case 'fcu.pull':
      switch (command.knob) {
        case 'speed':
          return ({ autoflight: a }) => !a.speedManaged;
        case 'heading':
          return ({ autoflight: a }) => !a.headingManaged && a.selectedHeading !== null;
        case 'altitude':
          return ({ autoflight: a }) => !a.altitudeManaged;
        case 'verticalSpeed':
          return ({ autoflight: a }) => a.selectedVerticalSpeed !== null;
        default:
          return assertNever(command.knob);
      }
    case 'autoflight.set':
      return (state) => buttonOn(state, command.button) === command.on;
    case 'lighting.set':
      return (state) => state.lighting[command.light] === command.position;
    case 'engine.master':
      return (state) =>
        (command.engine === 1 ? state.engines.engine1 : state.engines.engine2).master ===
        command.on;
    case 'engine.mode':
      return (state) => state.engines.mode === command.mode;
    case 'apu.master':
      return (state) => state.apu.master === command.on;
    case 'apu.start':
      return (state) => state.apu.startPushed || state.apu.available;
    case 'apu.bleed':
      return (state) => state.apu.bleed === command.on;
    case 'fire.pushButton':
      return (state) => state.fire[command.zone] === command.released;
    case 'radio.setStandby':
      return (state) => state.radios[command.radio].standby === command.frequency;
    case 'radio.swap': {
      const before = baseline.radios[command.radio];
      return (state) =>
        state.radios[command.radio].active === before.standby &&
        state.radios[command.radio].standby === before.active;
    }
    case 'transponder.setCode':
      return (state) => state.radios.transponderCode === command.code;
    case 'ground.parkingBrake':
      return (state) => state.ground.parkingBrake === command.on;
    case 'door.set':
      // Doors take seconds to travel: the read-back is the door leaving its end position.
      return (state) => state.ground.doors[command.door] !== (command.open ? 'closed' : 'open');
    default:
      return assertNever(command);
  }
}
