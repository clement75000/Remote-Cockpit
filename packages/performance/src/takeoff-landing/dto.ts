import {
  celsius,
  degreesTrue,
  feet,
  hectopascals,
  kilograms,
  knots,
  meters,
  type AircraftTypeId,
} from '@remote-cockpit/domain';
import {
  SIMULATION_ONLY_LABEL,
  landingRequestSchema,
  takeoffRequestSchema,
  type LandingRequest,
  type LandingResultDto,
  type PerformanceRunway,
  type PerformanceWeather,
  type TakeoffRequest,
  type TakeoffResultDto,
} from '@remote-cockpit/shared';
import {
  describeWarning,
  type Conditions,
  type PerformanceWarning,
  type RunwayEntry,
  type SurfaceWeather,
} from './conditions';
import { computeLanding, type LandingDistance } from './landing';
import { performanceDefinitionFor } from './registry';
import { computeTakeoff } from './takeoff';

/**
 * Contract adapters: the same request and result shapes for the API and for the web client,
 * which computes locally (ADR-0018). Requests are parsed with the shared schemas first.
 */

const runwayOf = (runway: PerformanceRunway): RunwayEntry => ({
  length: meters(runway.lengthM),
  headingTrue: degreesTrue(runway.headingTrue),
  elevation: feet(runway.elevationFt),
  slopePercent: runway.slopePercent,
  condition: runway.condition,
  clearway: meters(runway.clearwayM),
  stopway: meters(runway.stopwayM),
  displacedThreshold: meters(runway.displacedThresholdM),
});

const weatherOf = (weather: PerformanceWeather): SurfaceWeather => ({
  windDirectionTrue: degreesTrue(weather.windDirectionTrue),
  windSpeed: knots(weather.windSpeedKt),
  oat: celsius(weather.oatC),
  qnh: hectopascals(weather.qnhHpa),
});

const conditionsDto = (conditions: Conditions) => ({
  pressureAltitudeFt: Math.round(conditions.pressureAltitude),
  isaDeviationC: Math.round(conditions.isaDeviation),
  headwindKt: Math.round(conditions.headwind),
  crosswindKt: Math.round(conditions.crosswind),
});

const warningsDto = (warnings: readonly PerformanceWarning[]) =>
  warnings.map((warning) => ({ kind: warning.kind, message: describeWarning(warning) }));

/** Takeoff performance of a request, or `null` when the aircraft type has no data. */
export function computeTakeoffDto(
  request: TakeoffRequest,
  aircraftType: AircraftTypeId,
): TakeoffResultDto | null {
  const definition = performanceDefinitionFor(aircraftType);
  if (!definition) return null;
  const inputs = takeoffRequestSchema.parse(request);
  const result = computeTakeoff(definition, {
    weight: kilograms(inputs.weightKg),
    conf: inputs.conf,
    runway: runwayOf(inputs.runway),
    weather: weatherOf(inputs.weather),
    antiIce: inputs.antiIce,
    packs: inputs.packs,
  });
  return {
    aircraftType,
    label: SIMULATION_ONLY_LABEL,
    inputs: { ...inputs, aircraftType },
    thrust: result.thrust,
    flexC: result.flex === 'TOGA' ? null : result.flex,
    v1Kt: result.v1,
    vrKt: result.vr,
    v2Kt: result.v2,
    todrM: result.todr,
    asdrM: result.asdr,
    torrM: result.torr,
    liftoffM: result.liftoff,
    todaM: Math.round(result.declared.toda),
    asdaM: Math.round(result.declared.asda),
    marginM: result.margin,
    thrustReduction: result.thrustReduction,
    secondSegmentGradient: result.secondSegmentGradient,
    limitWeightKg: result.limitWeight,
    possible: result.possible,
    ...conditionsDto(result),
    warnings: warningsDto(result.warnings),
  };
}

const distanceDto = (row: LandingDistance) => ({
  conf: row.conf,
  braking: row.braking,
  vlsKt: row.vls,
  vappKt: row.vapp,
  distanceM: row.distance,
  airDistanceM: row.airDistance,
  requiredM: row.required,
  fits: row.fits,
  brakingLimited: row.brakingLimited,
});

/** Landing performance of a request, or `null` when the aircraft type has no data. */
export function computeLandingDto(
  request: LandingRequest,
  aircraftType: AircraftTypeId,
): LandingResultDto | null {
  const definition = performanceDefinitionFor(aircraftType);
  if (!definition) return null;
  const inputs = landingRequestSchema.parse(request);
  const result = computeLanding(definition, {
    weight: kilograms(inputs.weightKg),
    conf: inputs.conf,
    braking: inputs.braking,
    reversers: inputs.reversers,
    runway: runwayOf(inputs.runway),
    weather: weatherOf(inputs.weather),
  });
  return {
    aircraftType,
    label: SIMULATION_ONLY_LABEL,
    inputs: { ...inputs, aircraftType },
    selected: distanceDto(result.selected),
    table: result.table.map(distanceDto),
    ldaM: Math.round(result.lda),
    marginM: Math.round(result.margin),
    possible: result.possible,
    ...conditionsDto(result),
    warnings: warningsDto(result.warnings),
  };
}
