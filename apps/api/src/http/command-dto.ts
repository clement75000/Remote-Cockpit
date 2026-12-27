import type { CommandLatencyStats, CommandService } from '@remote-cockpit/application';
import {
  degreesMagnetic,
  celsius,
  feet,
  feetPerMinute,
  flightPathAngle,
  hectopascals,
  kilograms,
  kilohertz,
  knots,
  leverAngle,
  mach,
  percent,
  trimAngle,
  type AircraftCommand,
  type CockpitState,
  type CommandExecution,
} from '@remote-cockpit/domain';
import {
  assertNever,
  type AircraftCommandDto,
  type AutoflightDto,
  type CommandExecutionDto,
  type CommandLogDto,
  type SystemsDto,
} from '@remote-cockpit/shared';

/**
 * Wire → domain: the parsed DTO gets its unit brands. Ranges are checked afterwards by the domain
 * rules, so that the pilot gets the rule's own explanation.
 */
export function toAircraftCommand(dto: AircraftCommandDto): AircraftCommand {
  switch (dto.type) {
    case 'fcu.setSpeed':
      return { type: dto.type, speed: knots(dto.speed) };
    case 'fcu.setMach':
      return { type: dto.type, mach: mach(dto.mach) };
    case 'fcu.setHeading':
      return { type: dto.type, heading: degreesMagnetic(dto.heading) };
    case 'fcu.setAltitude':
      return { type: dto.type, altitude: feet(dto.altitude) };
    case 'fcu.setVerticalSpeed':
      return { type: dto.type, verticalSpeed: feetPerMinute(dto.verticalSpeed) };
    case 'fcu.setFlightPathAngle':
      return { type: dto.type, flightPathAngle: flightPathAngle(dto.flightPathAngle) };
    case 'radio.setStandby':
      return { type: dto.type, radio: dto.radio, frequency: kilohertz(dto.frequency) };
    case 'efis.setBaro':
      return { type: dto.type, side: dto.side, pressure: hectopascals(dto.pressure) };
    case 'display.brightness':
      return { type: dto.type, display: dto.display, brightness: percent(dto.brightness) };
    case 'panelLight.brightness':
      return { type: dto.type, light: dto.light, brightness: percent(dto.brightness) };
    case 'aircond.zoneTemp':
      return { type: dto.type, zone: dto.zone, temperature: celsius(dto.temperature) };
    case 'press.landingElevation':
      return {
        type: dto.type,
        elevation: dto.elevation === null ? null : feet(dto.elevation),
      };
    case 'thrust.set':
      return {
        type: dto.type,
        angle: leverAngle(dto.angle),
        ...(dto.lever === undefined ? {} : { lever: dto.lever }),
      };
    case 'speedbrake.set':
      return { type: dto.type, handle: percent(dto.handle) };
    case 'trim.pitch':
    case 'trim.rudder':
      return { type: dto.type, angle: trimAngle(dto.angle) };
    case 'loading.loadsheet':
      return {
        type: dto.type,
        passengers: dto.passengers,
        passengerMass: kilograms(dto.passengerMass),
        baggageMass: kilograms(dto.baggageMass),
        cargo: dto.cargo.map(kilograms),
        fuel: kilograms(dto.fuel),
      };
    case 'fcu.setSpeedUnit':
    case 'fcu.setTrkFpa':
    case 'fcu.setAltitudeIncrement':
    case 'fcu.push':
    case 'fcu.pull':
    case 'autoflight.set':
    case 'lighting.set':
    case 'engine.master':
    case 'engine.mode':
    case 'apu.master':
    case 'apu.start':
    case 'apu.bleed':
    case 'fire.pushButton':
    case 'fire.guard':
    case 'fire.agent':
    case 'fire.test':
    case 'radio.swap':
    case 'transponder.setCode':
    case 'ground.parkingBrake':
    case 'door.set':
    case 'groundService.toggle':
    case 'pushback.tug':
    case 'pushback.speed':
    case 'pushback.steer':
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
    case 'speedbrake.arm':
    case 'flaps.set':
    case 'gear.lever':
    case 'transponder.mode':
    case 'transponder.system':
    case 'transponder.altReporting':
    case 'transponder.ident':
    case 'tcas.mode':
    case 'tcas.traffic':
    case 'press.modeSel':
    case 'press.manVs':
    case 'press.ditching':
    case 'camera.setMode':
    case 'camera.selectView':
    case 'camera.reset':
    case 'camera.stopTravel':
    case 'ecam.press':
    case 'master.press':
      return dto; // no physical quantities
    case 'camera.travel':
      return {
        type: dto.type,
        plan: dto.plan,
        ...(dto.holdSec === undefined ? {} : { holdSec: dto.holdSec }),
      };
    default:
      return assertNever(dto);
  }
}

/** Domain → wire. Branded numbers are plain numbers on the wire, so the command is its own DTO. */
const toCommandDto = (command: AircraftCommand): AircraftCommandDto => command;

export function toCommandExecutionDto(execution: CommandExecution): CommandExecutionDto {
  return {
    id: execution.id,
    command: toCommandDto(execution.command),
    target: execution.target,
    status: execution.status,
    guardConfirmed: execution.guardConfirmed,
    submittedAt: execution.submittedAt,
    settledAt: execution.settledAt,
    roundTripMs: execution.roundTrip,
    outcome: execution.outcome,
  };
}

const NO_LATENCY: CommandLatencyStats = { samples: 0, p50: null, p95: null, max: null };

/** The command log; empty when no simulator provider is configured. */
export function toCommandLogDto(
  commands: Pick<CommandService, 'recent' | 'latency'> | null,
): CommandLogDto {
  const latency = commands?.latency() ?? NO_LATENCY;
  return {
    recent: (commands?.recent() ?? []).map(toCommandExecutionDto),
    latency: {
      samples: latency.samples,
      p50Ms: latency.p50,
      p95Ms: latency.p95,
      maxMs: latency.max,
    },
  };
}

export function toAutoflightDto(state: CockpitState | null): AutoflightDto {
  return state ? { sampledAt: Math.round(state.sampledAt), ...state.autoflight } : null;
}

export function toSystemsDto(state: CockpitState | null): SystemsDto {
  if (!state) return null;
  const {
    lighting,
    engines,
    apu,
    fire,
    firePanel,
    radios,
    ground,
    overhead,
    efis,
    radar,
    displays,
    panelLights,
    ecamLights,
    toConfigNormal,
    cabinReady,
    masterLights,
    flightControls,
    loading,
    simQnh,
    camera,
  } = state;
  return {
    sampledAt: Math.round(state.sampledAt),
    lighting,
    engines,
    apu,
    fire,
    firePanel,
    radios,
    ground,
    overhead,
    efis,
    radar,
    displays,
    panelLights,
    ecamLights,
    toConfigNormal,
    cabinReady,
    masterLights,
    flightControls,
    loading: loading && {
      ...loading,
      targetPassengers: [...loading.targetPassengers],
      targetCargo: [...loading.targetCargo],
    },
    simQnh,
    camera,
  };
}
