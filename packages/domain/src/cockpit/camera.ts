import { CAMERA_MODES, type CAMERA_VIEW_TYPES } from '@remote-cockpit/shared';

/**
 * Simulator cameras (MSFS `CAMERA STATE`, `CAMERA VIEW TYPE AND INDEX`). They belong to the
 * simulator, not to the aircraft, but they ride with the flight deck state so camera commands
 * get the same read-back as any other command (ADR-0007).
 */

/** The camera modes a pilot can pick; `other` = anything else (menus, replay, world map…). */
export type SelectableCameraMode = (typeof CAMERA_MODES)[number];
export type CameraMode = SelectableCameraMode | 'other';
export type CameraViewType = (typeof CAMERA_VIEW_TYPES)[number];
export { CAMERA_MODES, CAMERA_VIEW_TYPES } from '@remote-cockpit/shared';

/** Whether a camera mode is one the pilot can pick (not `other`). */
export const isSelectableCameraMode = (mode: CameraMode): mode is SelectableCameraMode =>
  (CAMERA_MODES as readonly string[]).includes(mode);

/** The mode a view type lives in. */
export const cameraViewMode = (type: CameraViewType): SelectableCameraMode =>
  type === 'externalQuickview' ? 'external' : type === 'fixed' ? 'fixed' : 'cockpit';

export interface CameraView {
  readonly type: CameraViewType;
  /** Option index within the type, as the simulator numbers it (from 0). */
  readonly index: number;
}

export interface CameraState {
  readonly mode: CameraMode;
  /** The view shown, or `null` outside the cockpit and external quickviews. */
  readonly view: CameraView | null;
  /** Highest option index of each view type in this aircraft (`… MAX`), 0 = none. */
  readonly viewCounts: Readonly<Record<CameraViewType, number>>;
}

/** The largest view index a command may ask for: generous, the simulator caps it anyway. */
export const MAX_CAMERA_VIEW_INDEX = 99;

export const sameCameraView = (a: CameraView | null, b: CameraView | null): boolean =>
  a !== null && b !== null && a.type === b.type && a.index === b.index;
