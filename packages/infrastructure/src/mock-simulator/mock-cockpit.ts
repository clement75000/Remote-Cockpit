import {
  degreesMagnetic,
  feet,
  feetPerMinute,
  kilohertz,
  knots,
  mach,
  type AircraftCommand,
  type CockpitState,
  type EngineState,
  type PositionState,
  type Timestamp,
} from '@remote-cockpit/domain';
import { assertNever } from '@remote-cockpit/shared';

/** The mock A32NX at the start of its scenario: engines running, taxiing out of the gate. */
export function initialMockCockpit(sampledAt: Timestamp): CockpitState {
  return {
    sampledAt,
    autoflight: {
      speedUnit: 'kt',
      selectedSpeed: null,
      selectedMach: null,
      speedManaged: true,
      selectedHeading: null,
      headingManaged: true,
      selectedAltitude: feet(5000),
      altitudeManaged: true,
      selectedVerticalSpeed: null,
      ap1: false,
      ap2: false,
      autothrust: 'off',
      loc: false,
      appr: false,
      exped: false,
      flightDirector: true,
    },
    lighting: {
      beacon: 'on',
      wing: 'off',
      navLogo: 'on',
      runwayTurnoff: 'on',
      landing: 'retract',
      nose: 'taxi',
      strobe: 'auto',
      seatBelts: 'on',
      noSmoking: 'auto',
      emerExit: 'arm',
    },
    engines: {
      engine1: { master: true, state: 'running' },
      engine2: { master: true, state: 'running' },
      mode: 'norm',
    },
    apu: { master: false, startPushed: false, available: false, bleed: false },
    fire: { eng1: false, eng2: false, apu: false },
    radios: {
      com1: { active: kilohertz(121_805), standby: kilohertz(119_255) },
      com2: { active: kilohertz(121_500), standby: kilohertz(122_800) },
      nav1: { active: kilohertz(108_700), standby: kilohertz(110_300) },
      nav2: { active: kilohertz(115_350), standby: kilohertz(113_850) },
      transponderCode: '1000',
    },
    ground: {
      parkingBrake: false,
      doors: { main: 'closed', catering: 'closed', cargo: 'closed' },
    },
  };
}

const roundTo = (value: number, step: number) => Math.round(value / step) * step;

const engine = (master: boolean, current: EngineState): EngineState => ({
  master,
  state: master ? (current.state === 'running' ? 'running' : 'starting') : 'off',
});

/**
 * How the simulated A32NX reacts to a command: the FCU and switch logic, simplified. Pure, so
 * the Mock stays deterministic. Slow processes (engine and APU spool-up) are finished by the
 * provider's timers.
 */
export function applyMockCommand(
  state: CockpitState,
  command: AircraftCommand,
  flight: PositionState,
): CockpitState {
  const a = state.autoflight;
  const with_ = (patch: Partial<Omit<CockpitState, 'sampledAt'>>): CockpitState => ({
    ...state,
    ...patch,
  });
  const fcu = (patch: Partial<CockpitState['autoflight']>) =>
    with_({ autoflight: { ...a, ...patch } });
  switch (command.type) {
    case 'fcu.setSpeed':
      return fcu({ selectedSpeed: command.speed });
    case 'fcu.setMach':
      return fcu({ selectedMach: command.mach });
    case 'fcu.setSpeedUnit':
      return command.unit === a.speedUnit
        ? state
        : fcu({
            speedUnit: command.unit,
            selectedSpeed: command.unit === 'kt' && !a.speedManaged ? knots(280) : null,
            selectedMach: command.unit === 'mach' && !a.speedManaged ? mach(0.78) : null,
          });
    case 'fcu.setHeading':
      return fcu({ selectedHeading: command.heading });
    case 'fcu.setAltitude':
      return fcu({ selectedAltitude: command.altitude });
    case 'fcu.setVerticalSpeed':
      return fcu({ selectedVerticalSpeed: command.verticalSpeed });
    case 'fcu.push':
      switch (command.knob) {
        case 'speed':
          return fcu({ speedManaged: true, selectedSpeed: null, selectedMach: null });
        case 'heading':
          return fcu({ headingManaged: true, selectedHeading: null });
        case 'altitude':
          return fcu({ altitudeManaged: true });
        case 'verticalSpeed':
          return fcu({ selectedVerticalSpeed: feetPerMinute(0) });
        default:
          return assertNever(command.knob);
      }
    case 'fcu.pull':
      switch (command.knob) {
        case 'speed':
          return fcu({
            speedManaged: false,
            selectedSpeed:
              a.speedUnit === 'kt'
                ? (a.selectedSpeed ?? knots(Math.max(100, Math.round(flight.indicatedAirspeed))))
                : null,
            selectedMach: a.speedUnit === 'mach' ? (a.selectedMach ?? mach(0.78)) : null,
          });
        case 'heading':
          return fcu({
            headingManaged: false,
            selectedHeading: a.selectedHeading ?? degreesMagnetic(Math.round(flight.heading)),
          });
        case 'altitude':
          return fcu({ altitudeManaged: false });
        case 'verticalSpeed':
          return fcu({
            selectedVerticalSpeed:
              a.selectedVerticalSpeed ?? feetPerMinute(roundTo(flight.verticalSpeed, 100)),
          });
        default:
          return assertNever(command.knob);
      }
    case 'autoflight.set':
      switch (command.button) {
        case 'ap1':
          return fcu({ ap1: command.on });
        case 'ap2':
          return fcu({ ap2: command.on });
        case 'athr':
          return fcu({ autothrust: command.on ? (flight.onGround ? 'armed' : 'active') : 'off' });
        case 'loc':
          return fcu({ loc: command.on, appr: command.on ? false : a.appr });
        case 'appr':
          return fcu({ appr: command.on, loc: command.on ? false : a.loc });
        case 'exped':
          return fcu({ exped: command.on });
        case 'fd':
          return fcu({ flightDirector: command.on });
        default:
          return assertNever(command.button);
      }
    case 'lighting.set':
      return with_({ lighting: { ...state.lighting, [command.light]: command.position } });
    case 'engine.master':
      return with_({
        engines:
          command.engine === 1
            ? { ...state.engines, engine1: engine(command.on, state.engines.engine1) }
            : { ...state.engines, engine2: engine(command.on, state.engines.engine2) },
      });
    case 'engine.mode':
      return with_({ engines: { ...state.engines, mode: command.mode } });
    case 'apu.master':
      return with_({
        apu: command.on
          ? { ...state.apu, master: true }
          : { master: false, startPushed: false, available: false, bleed: state.apu.bleed },
      });
    case 'apu.start':
      return state.apu.master ? with_({ apu: { ...state.apu, startPushed: true } }) : state;
    case 'apu.bleed':
      return with_({ apu: { ...state.apu, bleed: command.on } });
    case 'fire.pushButton':
      return with_({ fire: { ...state.fire, [command.zone]: command.released } });
    case 'radio.setStandby':
      return with_({
        radios: {
          ...state.radios,
          [command.radio]: { ...state.radios[command.radio], standby: command.frequency },
        },
      });
    case 'radio.swap': {
      const radio = state.radios[command.radio];
      return with_({
        radios: {
          ...state.radios,
          [command.radio]: { active: radio.standby, standby: radio.active },
        },
      });
    }
    case 'transponder.setCode':
      return with_({ radios: { ...state.radios, transponderCode: command.code } });
    case 'ground.parkingBrake':
      return with_({ ground: { ...state.ground, parkingBrake: command.on } });
    case 'door.set':
      return with_({
        ground: {
          ...state.ground,
          doors: { ...state.ground.doors, [command.door]: 'moving' },
        },
      });
    default:
      return assertNever(command);
  }
}

/** Seeded PRNG (mulberry32): the Mock's command latency is varied but reproducible. */
export function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}
