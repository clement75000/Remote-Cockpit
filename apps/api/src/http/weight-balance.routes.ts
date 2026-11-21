import type { FastifyPluginAsync } from 'fastify';
import type { IAircraftStateService, PairingService } from '@remote-cockpit/application';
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
import { requireDevice } from './auth';
import { sendProblem } from './problem';

export interface WeightBalanceRoutesOptions {
  readonly aircraftState: IAircraftStateService;
  readonly pairing: PairingService;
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
  server.addHook('onRequest', requireDevice(options.pairing));
  server.get('/aircraft/load', (): AircraftLoadDto =>
    toAircraftLoadDto(options.aircraftState.load()),
  );
  server.post('/weight-balance/compute', (request, reply) => {
    const body = loadsheetRequestSchema.safeParse(request.body);
    if (!body.success)
      return sendProblem(
        reply,
        400,
        'INVALID_REQUEST',
        'Invalid loadsheet',
        'Give passengers, passenger and baggage masses, forward and aft freight, and block, taxi and trip fuel, in kg.',
      );
    const aircraftType: AircraftType | undefined =
      body.data.aircraftType ?? options.aircraftState.detectedAircraft()?.identity.typeId;
    if (aircraftType === undefined)
      return sendProblem(
        reply,
        409,
        'NO_AIRCRAFT',
        'No aircraft',
        'No aircraft is detected: name the aircraft type of the loadsheet.',
      );
    const sheet = computeLoadsheetDto(body.data, aircraftType);
    return (
      sheet ??
      sendProblem(
        reply,
        404,
        'NO_WEIGHT_BALANCE_DATA',
        'No weight and balance data',
        `There is no weight and balance data for ${aircraftType}.`,
      )
    );
  });
  return Promise.resolve();
};
