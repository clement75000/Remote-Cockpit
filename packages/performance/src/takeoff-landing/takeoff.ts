import {
  celsius,
  kilograms,
  knots,
  meters,
  type Celsius,
  type Kilograms,
  type Knots,
  type Meters,
} from '@remote-cockpit/domain';
import { G, MS_PER_KNOT, factoredHeadwind, isaTemperature } from './atmosphere';
import {
  conditionsOf,
  declaredDistances,
  environmentWarnings,
  type DeclaredDistances,
  type Conditions,
  type PerformanceWarning,
  type RunwayEntry,
  type SurfaceWeather,
} from './conditions';
import type { AntiIce, PerformanceDefinition, TakeoffConf } from './definition';
import {
  engineThrust,
  groundSpeedOf,
  inducedDrag,
  integrateRun,
  qS,
  runEnvironment,
  stallSpeed,
  temperatureRatio,
  trueAirspeedOf,
  type RunEnvironment,
  type RunSegment,
  type ThrustSetting,
} from './physics';

export interface TakeoffInputs {
  readonly weight: Kilograms;
  readonly conf: TakeoffConf;
  readonly runway: RunwayEntry;
  readonly weather: SurfaceWeather;
  readonly antiIce: AntiIce;
  readonly packs: boolean;
}

export interface TakeoffResult extends Conditions {
  readonly thrust: 'FLEX' | 'TOGA';
  readonly flex: Celsius | 'TOGA';
  /** Calibrated airspeeds. */
  readonly v1: Knots;
  readonly vr: Knots;
  readonly v2: Knots;
  /** Takeoff distance required: the longer of one engine out and 115 % of all engines. */
  readonly todr: Meters;
  /** Accelerate-stop distance required. */
  readonly asdr: Meters;
  /** Takeoff run required (CS-25.113(c)): checked against the TORA. */
  readonly torr: Meters;
  /** All engines, unfactored: brake release to liftoff. */
  readonly liftoff: Meters;
  /** The declared distances the result was checked against (ADR-0018 amendment 1). */
  readonly declared: DeclaredDistances;
  /** Smallest of TODA − TODR, ASDA − ASDR and TORA − TORR (negative: too short). */
  readonly margin: Meters;
  /** Thrust reduction of the FLEX temperature from TOGA (0 at TOGA). */
  readonly thrustReduction: number;
  /** One engine out, second segment, at V2. */
  readonly secondSegmentGradient: number;
  /**
   * When the takeoff is not possible: the heaviest weight the runway and the climb allow at TOGA
   * (not capped by MTOW). `null` when it is possible.
   */
  readonly limitWeight: Kilograms | null;
  /** The takeoff meets the runway and climb requirements. */
  readonly possible: boolean;
  readonly warnings: readonly PerformanceWarning[];
}

/** Takeoff calculation in plain numbers: speeds kt CAS, distances m. */
interface Evaluation {
  readonly v1: number;
  readonly vr: number;
  readonly v2: number;
  readonly todr: number;
  readonly asdr: number;
  readonly torr: number;
  readonly liftoff: number;
  readonly gradient: number;
  readonly feasible: boolean;
}

interface Case {
  readonly definition: PerformanceDefinition;
  readonly inputs: TakeoffInputs;
  readonly environment: RunEnvironment;
  readonly declared: DeclaredDistances;
}

const STOP_ALLOWANCE_S = 2;
/** All engines, the aircraft passes 35 ft at about V2 + 10 kt. */
const ALL_ENGINES_SCREEN_SPEED_KT = 10;
const V1_ITERATIONS = 14;

/** V-speeds (kt CAS) of a weight, before V1 is chosen. */
function speedsOf(c: Case, mass: number): { vmcg: number; vr: number; v2: number } {
  const { speeds } = c.definition;
  const altitudeCorrection = (speeds.vmcPerThousandFeet * c.environment.pressureAltitudeFt) / 1000;
  const vmcg = speeds.vmcg - altitudeCorrection;
  const vmca = speeds.vmca - altitudeCorrection;
  const vs1g = stallSpeed(c.definition, c.inputs.conf, mass) / MS_PER_KNOT;
  const vr = Math.max(Math.max(1.13 * vs1g, 1.1 * vmca) - speeds.rotationIncrement, 1.05 * vmca);
  return { vmcg, vr, v2: vr + speeds.rotationIncrement };
}

function accelerationOf(c: Case, mass: number, setting: ThrustSetting, enginesOperating: number) {
  const { definition, environment } = c;
  const aero = definition.confs[c.inputs.conf];
  const engineOut = enginesOperating < definition.engines ? definition.engineOutDrag : 0;
  const drag =
    definition.zeroLiftDrag +
    aero.flapDrag +
    definition.gearDrag +
    inducedDrag(definition, aero.groundLift) +
    engineOut;
  const friction = definition.runwayConditions[c.inputs.runway.condition].rollingFriction;
  const weight = mass * G;
  return (trueAirspeed: number): number => {
    const q = qS(definition, environment.density, trueAirspeed);
    const lift = Math.abs(q) * aero.groundLift;
    const thrust = enginesOperating * engineThrust(definition, environment, setting, trueAirspeed);
    return (
      (thrust - q * drag - friction * Math.max(0, weight - lift) - weight * environment.slope) /
      mass
    );
  };
}

function decelerationOf(c: Case, mass: number) {
  const { definition, environment } = c;
  const aero = definition.confs[c.inputs.conf];
  const drag =
    definition.zeroLiftDrag + aero.flapDrag + definition.gearDrag + definition.spoilerDrag;
  const braking = definition.runwayConditions[c.inputs.runway.condition].brakingFriction;
  const weight = mass * G;
  // Ground spoilers dump the lift: the full weight is on the wheels.
  return (trueAirspeed: number): number =>
    -(
      braking * weight +
      qS(definition, environment.density, trueAirspeed) * drag +
      weight * environment.slope
    ) / mass;
}

/** One engine out, gear up, at V2: (thrust − drag) / weight (CS-25.121(b)). */
function secondSegment(c: Case, mass: number, setting: ThrustSetting, v2: number): number {
  const { definition, environment } = c;
  const trueAirspeed = trueAirspeedOf(environment, v2);
  const q = qS(definition, environment.density, trueAirspeed);
  const weight = mass * G;
  const lift = weight / q;
  const drag =
    q *
    (definition.zeroLiftDrag +
      definition.confs[c.inputs.conf].flapDrag +
      inducedDrag(definition, lift) +
      definition.engineOutDrag);
  const thrust =
    (definition.engines - 1) * engineThrust(definition, environment, setting, trueAirspeed);
  return (thrust - drag) / weight;
}

/** Takeoff distances and balanced V1 of one weight at one thrust rating. */
function evaluate(c: Case, mass: number, setting: ThrustSetting): Evaluation {
  const { definition, environment, inputs } = c;
  const { vmcg, vr, v2 } = speedsOf(c, mass);
  const allEngines = accelerationOf(c, mass, setting, definition.engines);
  const oneEngineOut = accelerationOf(c, mass, setting, definition.engines - 1);
  const stop = decelerationOf(c, mass);
  const tas = (cas: number): number => trueAirspeedOf(environment, cas);
  const gs = (cas: number): number => groundSpeedOf(environment, cas);
  // Wet or contaminated runways: one engine out, the screen height is 15 ft (CS-25.113(b)).
  const screen = inputs.runway.condition === 6 ? 1 : 15 / 35;
  const { takeoff } = definition;

  // Every V1 iteration asks for the same run twice (continued and stopped): compute it once.
  const runs = new Map<number, RunSegment>();
  const toV1 = (v1: number): RunSegment => {
    const known = runs.get(v1);
    if (known) return known;
    const run = integrateRun(environment, 0, tas(v1), allEngines);
    runs.set(v1, run);
    return run;
  };
  const meanAirborneSpeed = (gs(vr) + gs(v2)) / 2;
  const continuedRun = (v1: number) => {
    const first = toV1(v1);
    const second = integrateRun(environment, first.groundSpeed, tas(vr), oneEngineOut);
    const liftoff = first.distance + second.distance + takeoff.rotationTime * meanAirborneSpeed;
    const climb = takeoff.airborneTimeOneEngineOut * screen * meanAirborneSpeed;
    // Takeoff run: to midway between liftoff and 35 ft dry, to the 15 ft point wet (CS-25.113(c)).
    return { distance: liftoff + climb, run: liftoff + (screen === 1 ? climb / 2 : climb) };
  };
  const continued = (v1: number): number => continuedRun(v1).distance;
  const stopped = (v1: number): number => {
    const first = toV1(v1);
    const braking = integrateRun(environment, first.groundSpeed, null, stop);
    return first.distance + STOP_ALLOWANCE_S * first.groundSpeed + braking.distance;
  };

  // Balanced V1: the continued and stopped distances are equal, within VMCG…VR.
  const low = Math.min(vmcg, vr);
  let v1: number;
  if (continued(low) <= stopped(low)) v1 = low;
  else if (continued(vr) >= stopped(vr)) v1 = vr;
  else {
    let lo = low;
    let hi = vr;
    for (let i = 0; i < V1_ITERATIONS; i++) {
      const mid = (lo + hi) / 2;
      if (continued(mid) > stopped(mid)) lo = mid;
      else hi = mid;
    }
    v1 = (lo + hi) / 2;
  }

  const allEnginesRun = integrateRun(environment, 0, tas(vr), allEngines);
  const allEnginesSpeed = (gs(vr) + gs(v2 + ALL_ENGINES_SCREEN_SPEED_KT)) / 2;
  const allEnginesLiftoff = allEnginesRun.distance + takeoff.rotationTime * allEnginesSpeed;
  const allEnginesClimb = takeoff.airborneTimeAllEngines * allEnginesSpeed;
  const engineOut = continuedRun(v1);
  const todr = Math.max(engineOut.distance, 1.15 * (allEnginesLiftoff + allEnginesClimb));
  const torr = Math.max(engineOut.run, 1.15 * (allEnginesLiftoff + allEnginesClimb / 2));
  const asdr = stopped(v1);
  const gradient = secondSegment(c, mass, setting, v2);
  const { tora, toda, asda } = c.declared;
  return {
    v1,
    vr,
    v2,
    todr,
    asdr,
    torr,
    liftoff: allEnginesLiftoff,
    gradient,
    feasible:
      todr <= toda &&
      asdr <= asda &&
      torr <= tora &&
      gradient >= definition.limits.minSecondSegmentGradient,
  };
}

const MIN_WEIGHT = 30_000;
const MAX_WEIGHT = 120_000;
const WEIGHT_RESOLUTION = 100;

/** Heaviest feasible weight at a thrust setting (bisection, 100 kg). */
function limitWeight(c: Case, setting: ThrustSetting): number {
  let lo = MIN_WEIGHT;
  let hi = MAX_WEIGHT;
  if (!evaluate(c, lo, setting).feasible) return lo;
  if (evaluate(c, hi, setting).feasible) return hi;
  while (hi - lo > WEIGHT_RESOLUTION) {
    const mid = (lo + hi) / 2;
    if (evaluate(c, mid, setting).feasible) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Highest FLEX temperature (whole °C) meeting every requirement, or `null`: TOGA. */
function flexTemperature(c: Case, toga: ThrustSetting): number | null {
  const { definition, environment, inputs } = c;
  const isa = isaTemperature(environment.pressureAltitudeFt);
  const flatRated = isa + definition.thrust.flatRatedIsaDeviation;
  const reference = temperatureRatio(
    definition,
    environment.pressureAltitudeFt,
    inputs.weather.oat,
  );
  const reductionAt = (temperature: number): number =>
    1 - temperatureRatio(definition, environment.pressureAltitudeFt, temperature) / reference;
  const setting = (temperature: number): ThrustSetting => ({
    ...toga,
    ratingTemperatureC: temperature,
  });
  const ok = (temperature: number): boolean =>
    reductionAt(temperature) <= definition.limits.maxFlexReduction + 1e-9 &&
    evaluate(c, inputs.weight, setting(temperature)).feasible;

  let lo = Math.floor(Math.max(inputs.weather.oat, flatRated)) + 1;
  let hi = Math.floor(isa + definition.thrust.maxFlexIsaDeviation);
  if (lo > hi || !ok(lo)) return null;
  while (hi > lo) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ok(mid)) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** The tightest of TODR/TODA, ASDR/ASDA and TORR/TORA: the takeoff margin. */
function limitingDistance(result: Evaluation, declared: DeclaredDistances) {
  const pairs = [
    { distance: 'TODR', required: result.todr, available: declared.toda },
    { distance: 'ASDR', required: result.asdr, available: declared.asda },
    { distance: 'TORR', required: result.torr, available: declared.tora },
  ] as const;
  return pairs
    .map((pair) => ({ ...pair, margin: pair.available - pair.required }))
    .reduce((tightest, pair) => (pair.margin < tightest.margin ? pair : tightest));
}

/**
 * Takeoff performance (FR-OPS-04): FLEX or TOGA, V1/VR/V2 and the distances, from a clean-room
 * point-mass model (ADR-0018). Advisory: simulation use only.
 */
export function computeTakeoff(
  definition: PerformanceDefinition,
  inputs: TakeoffInputs,
): TakeoffResult {
  const conditions = conditionsOf(inputs.runway, inputs.weather);
  const environment = runEnvironment(
    conditions.pressureAltitude,
    inputs.weather.oat,
    factoredHeadwind(conditions.headwind),
    inputs.runway.slopePercent,
  );
  const declared = declaredDistances(inputs.runway);
  const c: Case = { definition, inputs, environment, declared };
  const toga: ThrustSetting = {
    ratingTemperatureC: inputs.weather.oat,
    antiIce: inputs.antiIce,
    packs: inputs.packs,
  };
  const warnings = environmentWarnings(
    definition,
    inputs.runway,
    inputs.weather,
    conditions,
    definition.limits.maxTakeoffTailwind,
  );
  if (inputs.weight > definition.limits.maxTakeoffWeight)
    warnings.push({
      kind: 'overweight',
      weight: inputs.weight,
      limit: definition.limits.maxTakeoffWeight,
    });

  const flexAllowed = definition.runwayConditions[inputs.runway.condition].flexAllowed;
  const flex = flexAllowed ? flexTemperature(c, toga) : null;
  if (!flexAllowed) warnings.push({ kind: 'flexNotAllowed', condition: inputs.runway.condition });
  const setting: ThrustSetting = flex === null ? toga : { ...toga, ratingTemperatureC: flex };
  const result = evaluate(c, inputs.weight, setting);
  const heaviest = result.feasible ? null : limitWeight(c, toga);

  const finite = (value: number): number => (Number.isFinite(value) ? value : 99_999);
  const limiting = limitingDistance(result, declared);
  if (heaviest !== null) {
    if (limiting.margin < 0)
      warnings.push({
        kind: 'runwayTooShort',
        distance: limiting.distance,
        required: meters(Math.round(finite(limiting.required))),
        available: meters(limiting.available),
        limitWeight: kilograms(heaviest),
      });
    if (result.gradient < definition.limits.minSecondSegmentGradient)
      warnings.push({
        kind: 'climbLimited',
        gradient: result.gradient,
        required: definition.limits.minSecondSegmentGradient,
      });
  }

  // Whole knots, in order: V1 ≤ VR ≤ V2.
  const vr = Math.round(result.vr);
  const v1 = Math.min(Math.round(result.v1), vr);
  const v2 = Math.max(Math.round(result.v2), vr);
  const reference = temperatureRatio(
    definition,
    environment.pressureAltitudeFt,
    inputs.weather.oat,
  );
  return {
    ...conditions,
    thrust: flex === null ? 'TOGA' : 'FLEX',
    flex: flex === null ? 'TOGA' : celsius(flex),
    v1: knots(v1),
    vr: knots(vr),
    v2: knots(v2),
    todr: meters(Math.round(finite(result.todr))),
    asdr: meters(Math.round(finite(result.asdr))),
    torr: meters(Math.round(finite(result.torr))),
    liftoff: meters(Math.round(finite(result.liftoff))),
    declared,
    margin: meters(Math.round(Math.max(-99_999, limiting.margin))),
    thrustReduction:
      flex === null
        ? 0
        : 1 - temperatureRatio(definition, environment.pressureAltitudeFt, flex) / reference,
    secondSegmentGradient: result.gradient,
    limitWeight: heaviest === null ? null : kilograms(heaviest),
    possible: result.feasible,
    warnings,
  };
}
