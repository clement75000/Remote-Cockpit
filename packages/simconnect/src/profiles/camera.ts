import { assertNever } from '@remote-cockpit/shared';
import {
  CAMERA_MODES,
  CAMERA_VIEW_TYPES,
  cameraViewMode,
  type AircraftCommand,
  type CameraMode,
  type CameraState,
  type CameraView,
  type CameraViewType,
  type SelectableCameraMode,
  type Vec3,
} from '@remote-cockpit/domain';
import type { SimVarDefinition, SimVarValue } from '../session';
import type { CockpitMapping, SimAction } from './aircraft-profile';

/**
 * Simulator cameras, the same in every aircraft (MSFS SDK, Camera Variables). Read with the
 * flight deck so camera commands get read-back, and composed into any profile's mapping.
 */
const number = (name: string): SimVarDefinition => ({ name, unit: 'number', type: 'float64' });

const STATE = 'CAMERA STATE';
const VIEW_TYPE = 'CAMERA VIEW TYPE AND INDEX:0';
const VIEW_INDEX = 'CAMERA VIEW TYPE AND INDEX:1';
const REQUEST_ACTION = 'CAMERA REQUEST ACTION';
/** `CAMERA REQUEST ACTION`: 1 = reset the active camera. */
const RESET_ACTIVE_CAMERA = 1;

/** `CAMERA STATE` values. */
export const CAMERA_STATE_VALUES = {
  cockpit: 2,
  external: 3,
  drone: 4,
  fixed: 5,
  environment: 6,
  showcase: 9,
} as const satisfies Readonly<Record<SelectableCameraMode, number>>;

/** `CAMERA VIEW TYPE AND INDEX:0` values (0 = none; 5 = the aircraft's fixed cameras, found live). */
export const CAMERA_VIEW_TYPE_VALUES = {
  pilot: 1,
  instrument: 2,
  quickview: 3,
  externalQuickview: 4,
  fixed: 5,
} as const satisfies Readonly<Record<CameraViewType, number>>;

export const CAMERA_SIMVARS: readonly SimVarDefinition[] = [
  number(STATE),
  number(VIEW_TYPE),
  number(VIEW_INDEX),
  ...CAMERA_VIEW_TYPES.map((type) =>
    number(`CAMERA VIEW TYPE AND INDEX MAX:${String(CAMERA_VIEW_TYPE_VALUES[type])}`),
  ),
];

/**
 * `CAMERA STATE` values with no aircraft in the world: loading (11), world map (12), hangar and
 * menus (13–15, 21), plus anything below cockpit (0–1). The cameras then read as not available,
 * so the pilot cannot drive them from the app and camera commands are rejected (ADR-0007).
 */
const NO_AIRCRAFT_STATES: ReadonlySet<number> = new Set([0, 1, 11, 12, 13, 14, 15, 21]);

/** Whether a `CAMERA STATE` value means an aircraft is loaded in the world (not menus/map). */
export const isAircraftCameraState = (value: number): boolean =>
  Number.isFinite(value) && !NO_AIRCRAFT_STATES.has(Math.round(value));

const modeOf = (value: number): CameraMode =>
  CAMERA_MODES.find((mode) => CAMERA_STATE_VALUES[mode] === Math.round(value)) ?? 'other';
const viewTypeOf = (value: number | undefined): CameraViewType | null =>
  value === undefined
    ? null
    : (CAMERA_VIEW_TYPES.find((type) => CAMERA_VIEW_TYPE_VALUES[type] === Math.round(value)) ??
      null);

const count = (value: number | undefined): number =>
  value !== undefined && Number.isFinite(value) && value > 0 ? Math.round(value) : 0;

/**
 * Raw camera values (in `CAMERA_SIMVARS` order) → domain state; `null` if malformed or when no
 * aircraft is loaded (main menu, world map, hangar).
 */
export function toCameraState(values: readonly SimVarValue[]): CameraState | null {
  const numbers = values.map((value) => (typeof value === 'number' ? value : Number.NaN));
  const [state, viewType, viewIndex, ...maxima] = numbers;
  if (state === undefined || !isAircraftCameraState(state)) return null;
  const mode = modeOf(state);
  const type = viewTypeOf(viewType);
  const index = viewIndex !== undefined && Number.isFinite(viewIndex) ? Math.round(viewIndex) : 0;
  return {
    mode,
    view:
      type !== null && mode === cameraViewMode(type) ? { type, index: Math.max(0, index) } : null,
    // In `CAMERA_SIMVARS` order: pilot, instrument, quickview, external quickview, fixed.
    viewCounts: {
      pilot: count(maxima[0]),
      instrument: count(maxima[1]),
      quickview: count(maxima[2]),
      externalQuickview: count(maxima[3]),
      fixed: count(maxima[4]),
    },
  };
}

type CameraCommand = Extract<AircraftCommand, { type: `camera.${string}` }>;

const isCameraCommand = (command: AircraftCommand): command is CameraCommand =>
  command.type.startsWith('camera.');

const write = (name: string, value: number): SimAction => ({
  kind: 'setSimVar',
  name,
  unit: 'number',
  value,
});

/**
 * The pilot's eye in the aircraft frame (x right, y up, z forward, metres from the reference
 * point), used only when the simulator does not give `EYEPOINT POSITION` (the transport reads it
 * on every frame of a plan, ADR-0024). An old guess for the A32NX, which is really at
 * (-0.53, 1.33, 13.33).
 */
export const DEFAULT_CAMERA_EYEPOINT: Vec3 = [0, 2.5, 15];

export interface CameraOptions {
  /** The pilot's eye in the aircraft frame, for travelling plans. */
  readonly eyepoint?: Vec3;
}

/** The view a camera write names (the `setSimVars` of `camera.selectView`), or `null`. */
export function viewOfCameraWrite(
  variables: readonly { readonly name: string; readonly value: number }[],
): CameraView | null {
  const type = viewTypeOf(variables.find((v) => v.name === VIEW_TYPE)?.value);
  const index = variables.find((v) => v.name === VIEW_INDEX)?.value;
  return type !== null && index !== undefined && Number.isFinite(index)
    ? { type, index: Math.round(index) }
    : null;
}

export function translateCameraCommand(
  command: CameraCommand,
  current: CameraState | null,
  options: CameraOptions = {},
): readonly SimAction[] {
  switch (command.type) {
    case 'camera.setMode':
      return [write(STATE, CAMERA_STATE_VALUES[command.mode])];
    case 'camera.selectView': {
      const mode = cameraViewMode(command.view);
      // Type and index in one write: the type alone, with the old index, can name a view that
      // does not exist (INSTR 4 → PILOT would pass through seat 3) and the sim drops it.
      const view: SimAction = {
        kind: 'setSimVars',
        variables: [
          { name: VIEW_TYPE, unit: 'number', value: CAMERA_VIEW_TYPE_VALUES[command.view] },
          { name: VIEW_INDEX, unit: 'number', value: command.index },
        ],
      };
      return current?.mode === mode ? [view] : [write(STATE, CAMERA_STATE_VALUES[mode]), view];
    }
    case 'camera.reset':
      return [write(REQUEST_ACTION, RESET_ACTIVE_CAMERA)];
    case 'camera.travel':
      return [
        {
          kind: 'cameraTravel',
          plan: command.plan,
          eyepoint: options.eyepoint ?? DEFAULT_CAMERA_EYEPOINT,
          restore: current,
          ...(command.holdSec === undefined ? {} : { holdSec: command.holdSec }),
        },
      ];
    case 'camera.stopTravel':
      return [{ kind: 'cameraTravelStop' }];
    default:
      return assertNever(command);
  }
}

/**
 * Adds the simulator cameras to an aircraft's flight deck mapping: the camera variables are read
 * after the aircraft's, and camera commands never reach the aircraft translation.
 */
export function withCamera(mapping: CockpitMapping, options: CameraOptions = {}): CockpitMapping {
  const own = mapping.variables.length;
  return {
    variables: [...mapping.variables, ...CAMERA_SIMVARS],
    toCockpitState: (values, sampledAt) => {
      const state = mapping.toCockpitState(values.slice(0, own), sampledAt);
      return state && { ...state, camera: toCameraState(values.slice(own)) };
    },
    translate: (command, current, raw) =>
      isCameraCommand(command)
        ? translateCameraCommand(command, current.camera, options)
        : mapping.translate(command, current, raw.slice(0, own)),
  };
}
