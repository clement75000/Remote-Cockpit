import { z } from 'zod';

export const aircraftTypeIdSchema = z.enum([
  'GENERIC',
  'FBW_A32NX',
  'FBW_A380X',
  'FENIX_A320',
  'WT_CJ4',
  'PMDG_737',
  'PMDG_777',
]);

export const capabilitySchema = z.enum([
  'fcu',
  'autopilot',
  'lighting',
  'engines',
  'apu',
  'radios',
  'doors',
  'pushback',
  'groundServices',
  'elecSystem',
  'fuelSystem',
  'hydSystem',
  'bleedSystem',
  'pressSystem',
  'mcdu',
  'boarding',
  'flightPlanSync',
  'vnavProfile',
  'brakes',
  'overhead',
  'efis',
  'flightControls',
  'camera',
]);

/** `GET /api/v1/aircraft` and the `aircraft.identity` WS channel. `null` = no aircraft detected. */
export const aircraftIdentityDtoSchema = z
  .object({
    typeId: aircraftTypeIdSchema,
    title: z.string(),
    capabilities: z.array(capabilitySchema),
  })
  .nullable();
export type AircraftIdentityDto = z.infer<typeof aircraftIdentityDtoSchema>;

export const positionDtoSchema = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  /** True altitude MSL (ft): terrain and geometry. */
  altitudeMsl: z.number(),
  /** Barometric altitude with the captain's baro setting (ft): what the PFD shows. */
  indicatedAltitude: z.number(),
  heading: z.number().min(0).lt(360),
  track: z.number().min(0).lt(360),
  groundSpeed: z.number(),
  indicatedAirspeed: z.number(),
  verticalSpeed: z.number(),
  onGround: z.boolean(),
});

/** `GET /api/v1/aircraft/state` and the `aircraft.position` WS channel. `null` = no sample. */
export const aircraftStateDtoSchema = z
  .object({
    /** Epoch milliseconds at which the backend sampled the simulator. */
    sampledAt: z.number().int().nonnegative(),
    position: positionDtoSchema,
  })
  .nullable();
export type AircraftStateDto = z.infer<typeof aircraftStateDtoSchema>;

/** `traffic` WS channel: aircraft around the user (simulator AI/multiplayer, later network). */
export const trafficTargetDtoSchema = z.object({
  id: z.string(),
  callsign: z.string().nullable(),
  aircraftType: z.string().nullable(),
  position: z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) }),
  altitudeFt: z.number(),
  headingTrue: z.number(),
  groundSpeedKt: z.number(),
  verticalSpeedFpm: z.number(),
  onGround: z.boolean(),
  source: z.enum(['simulator', 'network']),
});
export const trafficDtoSchema = z.array(trafficTargetDtoSchema);
export type TrafficTargetDto = z.infer<typeof trafficTargetDtoSchema>;
