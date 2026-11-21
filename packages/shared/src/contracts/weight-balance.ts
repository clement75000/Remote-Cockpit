import { z } from 'zod';
import { aircraftTypeIdSchema } from './aircraft';

/** zod 4 numbers are finite. Masses in kg, CGs in % MAC. */
const kg = z.number();
const mass = z.number().nonnegative();

/**
 * `aircraft.load` WS channel and `GET /api/v1/aircraft/load` (Phase 10): what the aircraft
 * carries, stations in the W&B order. `null` = no aircraft, or one that does not report it.
 */
export const aircraftLoadDtoSchema = z
  .object({
    sampledAt: z.number().int().nonnegative(),
    passengers: z.array(z.number().int().nonnegative()),
    passengerMass: kg,
    cargo: z.array(kg),
    fuel: kg,
    grossWeight: kg,
    zeroFuelWeight: kg,
    /** The aircraft's own computation; `null` when it publishes none. */
    zeroFuelCg: z.number().nullable(),
    grossWeightCg: z.number().nullable(),
  })
  .nullable();
export type AircraftLoadDto = z.infer<typeof aircraftLoadDtoSchema>;

/** `POST /api/v1/weight-balance/compute`: the pilot's loadsheet entries (W-5). */
export const loadsheetRequestSchema = z.object({
  /** Defaults to the detected aircraft. */
  aircraftType: aircraftTypeIdSchema.optional(),
  passengers: z.number().int().nonnegative().max(1_000),
  passengerMass: mass.max(300),
  baggageMass: mass.max(300),
  freight: z.object({ forward: mass.max(50_000), aft: mass.max(50_000) }),
  blockFuel: mass.max(400_000),
  taxiFuel: mass.max(400_000),
  tripFuel: mass.max(400_000),
});
export type LoadsheetRequest = z.infer<typeof loadsheetRequestSchema>;

const weightCgSchema = z.object({ weight: kg, cg: z.number() });

export const loadsheetDtoSchema = z.object({
  aircraftType: aircraftTypeIdSchema,
  /** The plan the entries make, station by station. */
  plan: z.object({ passengers: z.array(z.number().int()), cargo: z.array(kg) }),
  passengers: z.number().int(),
  payload: kg,
  zeroFuel: weightCgSchema,
  ramp: weightCgSchema,
  takeoff: weightCgSchema,
  landing: weightCgSchema,
  takeoffFuel: kg,
  landingFuel: kg,
  underload: kg,
  limitedBy: z.enum(['zeroFuel', 'takeoff', 'landing']),
  violations: z.array(z.object({ kind: z.string(), message: z.string() })),
});
export type LoadsheetDto = z.infer<typeof loadsheetDtoSchema>;
