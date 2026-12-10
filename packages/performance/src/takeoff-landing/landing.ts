import { knots, meters, type Kilograms, type Knots, type Meters } from '@remote-cockpit/domain';
import { G, MS_PER_KNOT, factoredHeadwind } from './atmosphere';
import {
  conditionsOf,
  declaredDistances,
  environmentWarnings,
  type Conditions,
  type PerformanceWarning,
  type RunwayEntry,
  type SurfaceWeather,
} from './conditions';
import {
  LANDING_BRAKINGS,
  LANDING_CONFS,
  type LandingBraking,
  type LandingConf,
  type PerformanceDefinition,
} from './definition';
import {
  altitudeRatio,
  groundSpeedOf,
  integrateRun,
  qS,
  runEnvironment,
  stallSpeed,
  trueAirspeedOf,
  type RunEnvironment,
} from './physics';

export interface LandingInputs {
  readonly weight: Kilograms;
  readonly conf: LandingConf;
  readonly braking: LandingBraking;
  readonly reversers: boolean;
  /** The LDA is `length` less any displaced threshold. */
  readonly runway: RunwayEntry;
  readonly weather: SurfaceWeather;
}

export interface LandingDistance {
  readonly conf: LandingConf;
  readonly braking: LandingBraking;
  readonly vls: Knots;
  readonly vapp: Knots;
  /** Actual landing distance from 50 ft over the threshold to a stop. */
  readonly distance: Meters;
  /** From 50 ft over the threshold to touchdown. */
  readonly airDistance: Meters;
  /** In-flight landing distance required: 115 % of the actual distance. */
  readonly required: Meters;
  readonly fits: boolean;
  /** The runway friction cannot give the autobrake's deceleration. */
  readonly brakingLimited: boolean;
}

export interface LandingResult extends Conditions {
  /** The selected configuration and braking. */
  readonly selected: LandingDistance;
  /** Every configuration × braking, CONF 3 first, braking LO → MAX (FR-OPS-05). */
  readonly table: readonly LandingDistance[];
  /** Landing distance available: the length less any displaced threshold. */
  readonly lda: Meters;
  /** LDA left beyond the selected required distance (negative: too short). */
  readonly margin: Meters;
  readonly possible: boolean;
  readonly warnings: readonly PerformanceWarning[];
}

/** In-flight assessment factor on the actual landing distance (EASA, Airbus "operational"). */
export const LANDING_DISTANCE_FACTOR = 1.15;
const VLS_RATIO = 1.23;
/** Reverse thrust is cancelled at 70 kt (idle reverse below). */
const REVERSE_CANCEL_KT = 70;

/** VAPP = VLS + max(5 kt, ⅓ of the reported headwind), at most VLS + 15 kt (A/THR on). */
export const approachCorrection = (headwindKt: number): number =>
  Math.min(15, Math.max(5, headwindKt / 3));

function landingDistance(
  definition: PerformanceDefinition,
  inputs: LandingInputs,
  lda: number,
  environment: RunEnvironment,
  headwindKt: number,
  conf: LandingConf,
  braking: LandingBraking,
): LandingDistance {
  const mass = inputs.weight;
  const weight = mass * G;
  const vls = (VLS_RATIO * stallSpeed(definition, conf, mass)) / MS_PER_KNOT;
  const vapp = vls + approachCorrection(headwindKt);
  const { landing } = definition;
  const touchdown = vapp - landing.touchdownDecrement;
  const gs = (cas: number): number => groundSpeedOf(environment, cas);
  const air = landing.airborneTime * ((gs(vapp) + gs(touchdown)) / 2);
  const delay = landing.brakingDelay * gs(touchdown);

  const drag =
    definition.zeroLiftDrag +
    definition.confs[conf].flapDrag +
    definition.gearDrag +
    definition.spoilerDrag;
  const friction = definition.runwayConditions[inputs.runway.condition].brakingFriction;
  const reverseThrust = inputs.reversers
    ? definition.engines *
      definition.thrust.staticPerEngine *
      altitudeRatio(definition, environment) *
      definition.thrust.reverseFraction
    : 0;
  const reverseCancel = trueAirspeedOf(environment, REVERSE_CANCEL_KT);
  /** The most the runway, the drag and the reversers can stop the aircraft, m/s². */
  const available = (trueAirspeed: number): number =>
    (friction * weight +
      qS(definition, environment.density, trueAirspeed) * drag +
      (trueAirspeed > reverseCancel ? reverseThrust : 0) +
      weight * environment.slope) /
    mass;
  // Autobrake regulates the total deceleration: reversers shorten it only when friction limits.
  const target = braking === 'MAX' ? Number.POSITIVE_INFINITY : landing.autobrake[braking];
  const touchdownTrue = gs(touchdown) + environment.headwind;
  // Limited when it cannot hold the deceleration down to a stop (reversers off, no drag).
  const brakingLimited =
    braking !== 'MAX' && Math.min(available(touchdownTrue), available(0)) < target;
  const roll = integrateRun(
    environment,
    gs(touchdown),
    null,
    (trueAirspeed) => -Math.min(target, available(trueAirspeed)),
  );

  const distance = air + delay + roll.distance;
  const required = distance * LANDING_DISTANCE_FACTOR;
  return {
    conf,
    braking,
    vls: knots(Math.round(vls)),
    vapp: knots(Math.round(vapp)),
    distance: meters(Math.round(Number.isFinite(distance) ? distance : 99_999)),
    airDistance: meters(Math.round(air)),
    required: meters(Math.round(Number.isFinite(required) ? required : 99_999)),
    fits: required <= lda,
    brakingLimited,
  };
}

/**
 * Landing performance (FR-OPS-05): VLS, VAPP and the landing distance for every configuration
 * and braking, from a clean-room point-mass model (ADR-0018). Advisory: simulation use only.
 */
export function computeLanding(
  definition: PerformanceDefinition,
  inputs: LandingInputs,
): LandingResult {
  const conditions = conditionsOf(inputs.runway, inputs.weather);
  const environment = runEnvironment(
    conditions.pressureAltitude,
    inputs.weather.oat,
    factoredHeadwind(conditions.headwind),
    inputs.runway.slopePercent,
  );
  const { lda } = declaredDistances(inputs.runway);
  const table = LANDING_CONFS.flatMap((conf) =>
    LANDING_BRAKINGS.map((braking) =>
      landingDistance(definition, inputs, lda, environment, conditions.headwind, conf, braking),
    ),
  );
  const selected =
    table.find((row) => row.conf === inputs.conf && row.braking === inputs.braking) ??
    landingDistance(
      definition,
      inputs,
      lda,
      environment,
      conditions.headwind,
      inputs.conf,
      inputs.braking,
    );

  const warnings = environmentWarnings(
    definition,
    inputs.runway,
    inputs.weather,
    conditions,
    definition.limits.maxLandingTailwind,
  );
  if (inputs.weight > definition.limits.maxLandingWeight)
    warnings.push({
      kind: 'overweight',
      weight: inputs.weight,
      limit: definition.limits.maxLandingWeight,
    });
  if (selected.brakingLimited)
    warnings.push({ kind: 'autobrakeLimited', braking: selected.braking });
  if (!selected.fits) {
    // The smallest change that fits: the selected flaps with firmer braking, then the other flaps.
    const order = [inputs.conf, ...LANDING_CONFS.filter((conf) => conf !== inputs.conf)];
    const alternative =
      order.flatMap((conf) => table.filter((row) => row.conf === conf)).find((row) => row.fits) ??
      null;
    warnings.push({
      kind: 'landingDistance',
      required: selected.required,
      available: lda,
      alternative: alternative ? { conf: alternative.conf, braking: alternative.braking } : null,
    });
  }
  return {
    ...conditions,
    selected,
    table,
    lda,
    margin: meters(lda - selected.required),
    possible: selected.fits,
    warnings,
  };
}
