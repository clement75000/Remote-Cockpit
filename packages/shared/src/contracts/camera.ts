import { z } from 'zod';

/** Views one card can hold. */
export const MAX_CAMERA_SHORTCUTS = 6;
/** Cards with saved views, per aircraft: generous, there are about forty cards. */
export const MAX_CAMERA_CARDS = 200;

/** A saved camera view: `instrument:3`, `pilot:2`, `mode:drone` (ADR-0021). */
export const cameraTargetKeySchema = z
  .string()
  .regex(
    /^(?:(?:pilot|instrument|quickview|externalQuickview|fixed):\d{1,2}|mode:(?:cockpit|external|drone|fixed|environment|showcase))$/,
  );
/** The heading id of a flight deck card (`ext-lt-strobe-title`, `fcu-page`). */
export const cameraCardIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

const cardViewsSchema = z
  .record(cameraCardIdSchema, z.array(cameraTargetKeySchema).max(MAX_CAMERA_SHORTCUTS))
  .refine((cards) => Object.keys(cards).length <= MAX_CAMERA_CARDS);

/**
 * `GET /api/v1/camera/shortcuts` and the `cameraShortcuts` WS channel: the views saved on each
 * card for the aircraft flown now. `aircraft` = its set (`FBW_A32NX@msfs2024`); `null` = none.
 */
export const cameraShortcutsDtoSchema = z.object({
  aircraft: z.string().nullable(),
  byCard: cardViewsSchema,
});
export type CameraShortcutsDto = z.infer<typeof cameraShortcutsDtoSchema>;

/** `PUT /api/v1/camera/shortcuts/:card`: the card's whole list (empty = none). */
export const setCameraShortcutsRequestSchema = z.object({
  views: z.array(cameraTargetKeySchema).max(MAX_CAMERA_SHORTCUTS),
});

/** The stored file: one set per aircraft and simulator. */
export const cameraShortcutsFileSchema = z.object({
  version: z.literal(1),
  sets: z.record(z.string().min(1).max(128), cardViewsSchema),
});
export type CameraShortcutsFile = z.infer<typeof cameraShortcutsFileSchema>;
