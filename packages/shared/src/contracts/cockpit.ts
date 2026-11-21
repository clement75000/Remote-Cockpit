import { z } from 'zod';

/** Wire vocabulary of the flight deck (mirrors `@remote-cockpit/domain` cockpit types). */
export const speedUnitSchema = z.enum(['kt', 'mach']);
export const lightIdSchema = z.enum([
  'beacon',
  'wing',
  'navLogo',
  'runwayTurnoff',
  'landing',
  'nose',
  'strobe',
  'seatBelts',
  'noSmoking',
  'emerExit',
]);
export const lightPositionSchema = z.enum([
  'off',
  'on',
  'auto',
  'retract',
  'taxi',
  'takeoff',
  'arm',
]);
export const engineModeSchema = z.enum(['crank', 'norm', 'ignStart']);
export const fireZoneSchema = z.enum(['eng1', 'eng2', 'apu']);
export const radioIdSchema = z.enum(['com1', 'com2', 'nav1', 'nav2']);
export const doorIdSchema = z.enum(['main', 'catering', 'cargo']);

/** `aircraft.autoflight` WS channel and `GET /api/v1/aircraft/autoflight`. `null` = no data. */
export const autoflightDtoSchema = z
  .object({
    sampledAt: z.number().int().nonnegative(),
    speedUnit: speedUnitSchema,
    selectedSpeed: z.number().nullable(),
    selectedMach: z.number().nullable(),
    speedManaged: z.boolean(),
    selectedHeading: z.number().nullable(),
    headingManaged: z.boolean(),
    selectedAltitude: z.number(),
    altitudeManaged: z.boolean(),
    selectedVerticalSpeed: z.number().nullable(),
    ap1: z.boolean(),
    ap2: z.boolean(),
    autothrust: z.enum(['off', 'armed', 'active']),
    loc: z.boolean(),
    appr: z.boolean(),
    exped: z.boolean(),
    flightDirector: z.boolean(),
  })
  .nullable();
export type AutoflightDto = z.infer<typeof autoflightDtoSchema>;

const engineDtoSchema = z.object({
  master: z.boolean(),
  state: z.enum(['off', 'starting', 'running', 'shuttingDown']),
});
const radioDtoSchema = z.object({ active: z.number(), standby: z.number() });
const doorPositionSchema = z.enum(['closed', 'moving', 'open']);

/** `aircraft.systems` WS channel and `GET /api/v1/aircraft/systems`. `null` = no data. */
export const systemsDtoSchema = z
  .object({
    sampledAt: z.number().int().nonnegative(),
    lighting: z.record(lightIdSchema, lightPositionSchema),
    engines: z.object({
      engine1: engineDtoSchema,
      engine2: engineDtoSchema,
      mode: engineModeSchema,
    }),
    apu: z.object({
      master: z.boolean(),
      startPushed: z.boolean(),
      available: z.boolean(),
      bleed: z.boolean(),
    }),
    fire: z.record(fireZoneSchema, z.boolean()),
    radios: z.object({
      /** Frequencies in kHz. */
      com1: radioDtoSchema,
      com2: radioDtoSchema,
      nav1: radioDtoSchema,
      nav2: radioDtoSchema,
      transponderCode: z.string(),
    }),
    ground: z.object({
      parkingBrake: z.boolean(),
      doors: z.record(doorIdSchema, doorPositionSchema),
    }),
  })
  .nullable();
export type SystemsDto = z.infer<typeof systemsDtoSchema>;
