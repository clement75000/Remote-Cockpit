import { z } from 'zod';

/**
 * Checklist contract (Phase 8, ADR-0015): `GET /api/v1/checklists` (the definitions),
 * `/api/v1/checklists/session` (progress of the current flight) and the WS channel `checklist`.
 * Mirrors `@remote-cockpit/checklist`; the API tests check the served values against it.
 */
export const flightPhaseSchema = z.enum([
  'preflight',
  'taxiOut',
  'takeoff',
  'climb',
  'cruise',
  'descent',
  'approach',
  'landing',
  'taxiIn',
  'parked',
]);
export type FlightPhaseDto = z.infer<typeof flightPhaseSchema>;

export const itemStatusSchema = z.enum(['pending', 'checked', 'sensedComplete', 'skipped']);
export type ItemStatusDto = z.infer<typeof itemStatusSchema>;

const id = z.string().min(1).max(64);

export const checklistDefinitionDtoSchema = z.object({
  id,
  title: z.string(),
  phase: flightPhaseSchema,
  items: z.array(
    z.object({
      id,
      challenge: z.string(),
      response: z.string(),
      /** The item can tick itself from the aircraft state. */
      sensed: z.boolean(),
    }),
  ),
});
export type ChecklistDefinitionDto = z.infer<typeof checklistDefinitionDtoSchema>;

/** `GET /api/v1/checklists`: the aircraft's normal checklists in reading order. */
export const checklistSetDtoSchema = z.object({
  id: z.string(),
  title: z.string(),
  checklists: z.array(checklistDefinitionDtoSchema),
});
export type ChecklistSetDto = z.infer<typeof checklistSetDtoSchema>;

/** Stored progress of one flight (also the persisted form). Absent items are pending. */
export const checklistSessionStateSchema = z.object({
  flightId: z.string().min(1),
  startedAt: z.number().nonnegative(),
  progress: z.record(id, z.record(id, itemStatusSchema)),
});

/** `GET /api/v1/checklists/session`, every session change, and the `checklist` channel. */
export const checklistSessionDtoSchema = checklistSessionStateSchema.extend({
  /** The flight phase the due checklist was chosen in; `null` = unknown (no aircraft). */
  phase: flightPhaseSchema.nullable(),
  /** The checklist due now; `null` = none left. */
  due: id.nullable(),
});
export type ChecklistSessionDto = z.infer<typeof checklistSessionDtoSchema>;

/** `PUT /api/v1/checklists/session/:checklistId/items/:itemId`. */
export const setChecklistItemRequestSchema = z.object({
  status: z.enum(['pending', 'checked', 'skipped']),
});
export type SetChecklistItemRequest = z.infer<typeof setChecklistItemRequestSchema>;
