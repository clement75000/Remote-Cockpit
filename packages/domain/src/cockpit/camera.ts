/**
 * Simulator cameras (MSFS `CAMERA STATE`, `CAMERA VIEW TYPE AND INDEX`). They belong to the
 * simulator, not to the aircraft, but they ride with the flight deck state so camera commands
 * get the same read-back as any other command (ADR-0007).
 */

/** The camera modes a pilot can pick; `other` = anything else (menus, replay, world map…). */
export type CameraMode =
  'cockpit' | 'external' | 'drone' | 'fixed' | 'environment' | 'showcase' | 'other';
export type SelectableCameraMode = Exclude<CameraMode, 'other'>;
export const CAMERA_MODES: readonly SelectableCameraMode[] = [
  'cockpit',
  'external',
  'drone',
  'fixed',
  'environment',
  'showcase',
];

/**
 * The view families inside a mode: `pilot` (seats), `instrument` (panel close-ups) and
 * `quickview` (front/side/rear) in the cockpit; `externalQuickview` around the aircraft.
 */
export type CameraViewType = 'pilot' | 'instrument' | 'quickview' | 'externalQuickview';
export const CAMERA_VIEW_TYPES: readonly CameraViewType[] = [
  'pilot',
  'instrument',
  'quickview',
  'externalQuickview',
];

/** The mode a view type lives in. */
export const cameraViewMode = (type: CameraViewType): SelectableCameraMode =>
  type === 'externalQuickview' ? 'external' : 'cockpit';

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
