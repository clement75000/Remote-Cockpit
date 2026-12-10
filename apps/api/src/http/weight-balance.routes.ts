import type { FastifyPluginAsync } from 'fastify';
import type { IAircraftStateService } from '@remote-cockpit/application';
import { kilograms, zeroFuelWeight, type AircraftLoad } from '@remote-cockpit/domain';
import {
  buildLoadPlan,
  computeLoadsheet,
  describeViolation,
  weightBalanceDefinitionFor,
} from '@remote-cockpit/performance';
import {
  loadsheetRequestSchema,
  type AircraftLoadDto,
  type LoadsheetDto,
  type LoadsheetRequest,
} from '@remote-cockpit/shared';
import { computeForAircraft, parseOr400 } from './problem';

export interface WeightBalanceRoutesOptions {
  readonly aircraftState: IAircraftStateService;
}

export function toAircraftLoadDto(load: AircraftLoad | null): AircraftLoadDto {
  if (!load) return null;
  return {
    sampledAt: Math.round(load.sampledAt),
    passengers: [...load.passengers],
    passengerMass: load.passengerMass,
    cargo: [...load.cargo],
    fuel: load.fuel,
    grossWeight: load.grossWeight,
    zeroFuelWeight: zeroFuelWeight(load),
    zeroFuelCg: load.zeroFuelCg,
    grossWeightCg: load.grossWeightCg,
  };
}

type AircraftType = NonNullable<LoadsheetRequest['aircraftType']>;

/** The loadsheet of the pilot's entries, computed with the W&B core (FR-OPS-01/02). */
export function computeLoadsheetDto(
  request: LoadsheetRequest,
  aircraftType: AircraftType,
): LoadsheetDto | null {
  const definition = weightBalanceDefinitionFor(aircraftType);
  if (!definition) return null;
  const plan = buildLoadPlan(definition, {
    passengers: request.passengers,
    passengerMass: kilograms(request.passengerMass),
    baggageMass: kilograms(request.baggageMass),
    freight: {
      forward: kilograms(request.freight.forward),
      aft: kilograms(request.freight.aft),
    },
    blockFuel: kilograms(request.blockFuel),
    taxiFuel: kilograms(request.taxiFuel),
    tripFuel: kilograms(request.tripFuel),
  });
  const sheet = computeLoadsheet(definition, plan);
  return {
    aircraftType,
    plan: { passengers: [...plan.passengers], cargo: [...plan.cargo] },
    passengers: sheet.passengers,
    payload: sheet.payload,
    zeroFuel: sheet.zeroFuel,
    ramp: sheet.ramp,
    takeoff: sheet.takeoff,
    landing: sheet.landing,
    takeoffFuel: sheet.takeoffFuel,
    landingFuel: sheet.landingFuel,
    underload: sheet.underload,
    limitedBy: sheet.limitedBy,
    violations: sheet.violations.map((violation) => ({
      kind: violation.kind,
      message: describeViolation(violation),
    })),
  };
}

/**
 * Weight & balance (Phase 10, ADR-0017): what the aircraft carries (bootstrap of the
 * `aircraft.load` channel) and the loadsheet computation. The web client computes the same
 * loadsheet locally with the pure W&B package; this endpoint serves other clients and checks.
 */
export const weightBalanceRoutes: FastifyPluginAsync<WeightBalanceRoutesOptions> = (
  server,
  options,
) => {
  server.get('/aircraft/load', (): AircraftLoadDto =>
    toAircraftLoadDto(options.aircraftState.load()),
  );
  server.post('/weight-balance/compute', (request, reply) => {
    const body = parseOr400(reply, loadsheetRequestSchema, request.body, {
      title: 'Invalid loadsheet',
      detail:
        'Give passengers, passenger and baggage masses, forward and aft freight, and block, taxi and trip fuel, in kg.',
    });
    if (!body) return reply;
    return computeForAircraft(
      reply,
      options.aircraftState,
      body.aircraftType,
      (type) => computeLoadsheetDto(body, type),
      'loadsheet',
      {
        code: 'NO_WEIGHT_BALANCE_DATA',
        title: 'No weight and balance data',
        detail: (type) => `There is no weight and balance data for ${type}.`,
      },
    );
  });
  return Promise.resolve();
};
