import { z } from 'zod';
import {
  doorIdSchema,
  engineModeSchema,
  fireZoneSchema,
  lightIdSchema,
  lightPositionSchema,
  radioIdSchema,
  speedUnitSchema,
} from './cockpit';

const fcuKnobSchema = z.enum(['speed', 'heading', 'altitude', 'verticalSpeed']);
const autoflightButtonSchema = z.enum(['ap1', 'ap2', 'athr', 'loc', 'appr', 'exped', 'fd']);
/** zod 4 numbers are finite: NaN and ±Infinity are refused. */
const finite = z.number();

/**
 * The closed `AircraftCommand` union on the wire (ADR-0007). Structure only: value ranges are
 * domain invariants, checked by the server, which answers `422` with the rule's code.
 * Quantities: kt, Mach, °M, ft, ft/min, kHz.
 */
export const aircraftCommandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('fcu.setSpeed'), speed: finite }),
  z.object({ type: z.literal('fcu.setMach'), mach: finite }),
  z.object({ type: z.literal('fcu.setSpeedUnit'), unit: speedUnitSchema }),
  z.object({ type: z.literal('fcu.setHeading'), heading: finite.min(0).lt(360) }),
  z.object({ type: z.literal('fcu.setAltitude'), altitude: finite }),
  z.object({ type: z.literal('fcu.setVerticalSpeed'), verticalSpeed: finite }),
  z.object({ type: z.literal('fcu.push'), knob: fcuKnobSchema }),
  z.object({ type: z.literal('fcu.pull'), knob: fcuKnobSchema }),
  z.object({ type: z.literal('autoflight.set'), button: autoflightButtonSchema, on: z.boolean() }),
  z.object({
    type: z.literal('lighting.set'),
    light: lightIdSchema,
    position: lightPositionSchema,
  }),
  z.object({
    type: z.literal('engine.master'),
    engine: z.union([z.literal(1), z.literal(2)]),
    on: z.boolean(),
  }),
  z.object({ type: z.literal('engine.mode'), mode: engineModeSchema }),
  z.object({ type: z.literal('apu.master'), on: z.boolean() }),
  z.object({ type: z.literal('apu.start') }),
  z.object({ type: z.literal('apu.bleed'), on: z.boolean() }),
  z.object({ type: z.literal('fire.pushButton'), zone: fireZoneSchema, released: z.boolean() }),
  z.object({ type: z.literal('radio.setStandby'), radio: radioIdSchema, frequency: finite }),
  z.object({ type: z.literal('radio.swap'), radio: radioIdSchema }),
  z.object({ type: z.literal('transponder.setCode'), code: z.string().max(8) }),
  z.object({ type: z.literal('ground.parkingBrake'), on: z.boolean() }),
  z.object({ type: z.literal('door.set'), door: doorIdSchema, open: z.boolean() }),
]);
export type AircraftCommandDto = z.infer<typeof aircraftCommandSchema>;

/** `POST /api/v1/commands`. */
export const submitCommandRequestSchema = z.object({
  command: aircraftCommandSchema,
  /** The pilot confirmed a guarded command. */
  guardConfirmed: z.boolean().optional(),
});
export type SubmitCommandRequest = z.infer<typeof submitCommandRequestSchema>;

/** `202` answer to `POST /api/v1/commands`; the outcome follows on the `commands` channel. */
export const submitCommandResponseSchema = z.object({
  commandId: z.string(),
  status: z.literal('pending'),
});

export const commandStatusSchema = z.enum(['pending', 'confirmed', 'failed', 'rejected']);
export type CommandStatusDto = z.infer<typeof commandStatusSchema>;

/** `GET /api/v1/commands/:id`, and the items of the command log. */
export const commandExecutionDtoSchema = z.object({
  id: z.string(),
  command: aircraftCommandSchema,
  /** The control the command acts on, e.g. `fcu.altitude`. */
  target: z.string(),
  status: commandStatusSchema,
  guardConfirmed: z.boolean(),
  submittedAt: z.number(),
  settledAt: z.number().nullable(),
  roundTripMs: z.number().nullable(),
  outcome: z.object({ code: z.string(), detail: z.string() }).nullable(),
});
export type CommandExecutionDto = z.infer<typeof commandExecutionDtoSchema>;

/** Submit → read-back round trips of recently confirmed commands. */
export const commandLatencyDtoSchema = z.object({
  samples: z.number().int().nonnegative(),
  p50Ms: z.number().nullable(),
  p95Ms: z.number().nullable(),
  maxMs: z.number().nullable(),
});

/** `commands` WS channel and `GET /api/v1/commands`: recent executions, newest first. */
export const commandLogDtoSchema = z.object({
  recent: z.array(commandExecutionDtoSchema),
  latency: commandLatencyDtoSchema,
});
export type CommandLogDto = z.infer<typeof commandLogDtoSchema>;
