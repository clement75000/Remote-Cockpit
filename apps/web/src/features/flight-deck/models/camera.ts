import {
  CAMERA_MODES,
  CAMERA_TRAVEL_PLAN_BY_ID,
  CAMERA_VIEW_TYPES,
  travelPlanDurationSec,
  withHold,
  type AircraftCommand,
  type CameraTravelPlan,
  type CameraMode,
  type CameraViewType,
  type SelectableCameraMode,
} from '@remote-cockpit/domain';
import type { SwitchOption } from '@remote-cockpit/ui';
import type { CommandLogDto, SystemsDto } from '@remote-cockpit/shared';

export type CameraDto = NonNullable<NonNullable<SystemsDto>['camera']>;

export const CAMERA_MODE_LABELS: Readonly<Record<SelectableCameraMode, string>> = {
  cockpit: 'COCKPIT',
  external: 'EXTERNAL',
  drone: 'DRONE',
  fixed: 'FIXED',
  environment: 'ENVIRONMENT',
  showcase: 'SHOWCASE',
};

export const CAMERA_MODE_OPTIONS: readonly SwitchOption<SelectableCameraMode>[] = CAMERA_MODES.map(
  (mode) => ({ value: mode, label: CAMERA_MODE_LABELS[mode] }),
);

export const isSelectableMode = (mode: CameraMode): mode is SelectableCameraMode =>
  mode !== 'other';

/**
 * Something a card shortcut or a page button switches to: a view, or a whole mode (drone,
 * showcase…) that has no numbered views.
 */
export type CameraTarget =
  | { readonly kind: 'view'; readonly view: CameraViewType; readonly index: number }
  | { readonly kind: 'mode'; readonly mode: SelectableCameraMode };

/** A stable string for a target: `instrument:3`, `mode:drone`. */
export const targetKey = (target: CameraTarget): string =>
  target.kind === 'view' ? `${target.view}:${String(target.index)}` : `mode:${target.mode}`;

export function parseTargetKey(key: string): CameraTarget | null {
  const [head, tail] = key.split(':');
  if (head === undefined || tail === undefined) return null;
  if (head === 'mode') {
    const mode = CAMERA_MODES.find((candidate) => candidate === tail);
    return mode ? { kind: 'mode', mode } : null;
  }
  const view = CAMERA_VIEW_TYPES.find((candidate) => candidate === head);
  const index = Number(tail);
  return view && Number.isInteger(index) && index >= 0 && index <= 99
    ? { kind: 'view', view, index }
    : null;
}

export const targetCommand = (target: CameraTarget): AircraftCommand =>
  target.kind === 'view'
    ? { type: 'camera.selectView', view: target.view, index: target.index }
    : { type: 'camera.setMode', mode: target.mode };

/** What the simulator shows now, as a target; `null` in menus, replay and such. */
export function currentTarget(camera: CameraDto | null): CameraTarget | null {
  if (!camera) return null;
  if (camera.view) return { kind: 'view', view: camera.view.type, index: camera.view.index };
  return isSelectableMode(camera.mode) ? { kind: 'mode', mode: camera.mode } : null;
}

export const isShowing = (camera: CameraDto | null, target: CameraTarget): boolean => {
  const current = currentTarget(camera);
  return current !== null && targetKey(current) === targetKey(target);
};

/** The default pilot views (MSFS numbers them 1, 2, 4, 5); others are named by number. */
const PILOT_VIEW_NAMES: Readonly<Record<number, string>> = {
  1: 'CLOSE',
  2: 'PILOT',
  4: 'LANDING',
  5: 'COPILOT',
};

const VIEW_PREFIX: Readonly<Record<CameraViewType, string>> = {
  pilot: 'SEAT',
  instrument: 'INSTR',
  quickview: 'QUICK',
  externalQuickview: 'EXT',
  fixed: 'CAM',
};

export function targetLabel(target: CameraTarget): string {
  if (target.kind === 'mode') return CAMERA_MODE_LABELS[target.mode];
  if (target.view === 'pilot')
    return PILOT_VIEW_NAMES[target.index] ?? `SEAT ${String(target.index)}`;
  // Instruments and quickviews count from 0 in the simulator, from 1 for the pilot.
  return `${VIEW_PREFIX[target.view]} ${String(target.index + 1)}`;
}

/**
 * What the simulator shows, in words: `COCKPIT › PILOT`, `DRONE`. A camera that is neither a
 * mode nor a numbered view (the 6DOF camera of a travelling plan) is `CUSTOM CAMERA`.
 */
export function showingLabel(camera: CameraDto): string {
  const target = currentTarget(camera);
  if (!target) return 'CUSTOM CAMERA';
  if (target.kind === 'mode') return CAMERA_MODE_LABELS[target.mode];
  const mode = isSelectableMode(camera.mode) ? `${CAMERA_MODE_LABELS[camera.mode]} › ` : '';
  return `${mode}${targetLabel(target)}`;
}

/** The reason every item of a group shares, so it is said once for the group; else `null`. */
export function sharedReason(reasons: readonly (string | null)[]): string | null {
  const [first] = reasons;
  return first !== undefined && first !== null && reasons.every((reason) => reason === first)
    ? first
    : null;
}

/** The views of one type this aircraft has, in the simulator's numbering. */
export function viewIndices(type: CameraViewType, count: number): readonly number[] {
  if (type === 'pilot') {
    // `MAX` is the highest index here (5 for the four defaults), and 3 is not a view.
    const all = Array.from({ length: count }, (_, i) => i + 1);
    return count === 5 ? all.filter((index) => index !== 3) : all;
  }
  return Array.from({ length: count }, (_, i) => i);
}

export function viewOptions(
  type: CameraViewType,
  camera: CameraDto,
): readonly SwitchOption<string>[] {
  return viewIndices(type, camera.viewCounts[type]).map((index) => {
    const target: CameraTarget = { kind: 'view', view: type, index };
    return { value: targetKey(target), label: targetLabel(target) };
  });
}

/** Adds a target to a card's list (once, at most `MAX_SHORTCUTS`). */
export const MAX_SHORTCUTS = 6;
export function addShortcut(list: readonly string[], target: CameraTarget): readonly string[] {
  const key = targetKey(target);
  return list.includes(key) || list.length >= MAX_SHORTCUTS ? list : [...list, key];
}

export interface TargetGroup {
  readonly title: string;
  readonly targets: readonly CameraTarget[];
}

const GROUP_TITLES: Readonly<Record<CameraViewType, string>> = {
  pilot: 'Cockpit seats',
  instrument: 'Instruments',
  quickview: 'Quickviews',
  externalQuickview: 'External views',
  fixed: 'Aircraft cameras',
};

/** Every view and mode the aircraft offers, by family, for picking one by name. */
export function targetGroups(camera: CameraDto): readonly TargetGroup[] {
  const views = CAMERA_VIEW_TYPES.map((type) => ({
    title: GROUP_TITLES[type],
    targets: viewIndices(type, camera.viewCounts[type]).map((index): CameraTarget => ({
      kind: 'view',
      view: type,
      index,
    })),
  }));
  const modes: TargetGroup = {
    title: 'Modes',
    targets: CAMERA_MODES.map((mode): CameraTarget => ({ kind: 'mode', mode })),
  };
  return [...views, modes].filter((group) => group.targets.length > 0);
}

/** The travelling plan playing now, read from the command log (ADR-0024). */
export interface RunningTravel {
  readonly plan: CameraTravelPlan;
  /** Seconds left, rounded up; 0 once the plan should be over. */
  readonly remainingSec: number;
}

/**
 * The newest `camera.travel` / `camera.stopTravel` decides: a confirmed travel plays while the
 * camera still shows the 6DOF state (`other`), for the plan's length from its confirmation.
 */
export function runningTravel(
  log: CommandLogDto | undefined,
  camera: CameraDto,
  now: number,
): RunningTravel | null {
  if (!log) return null;
  const last = log.recent.find((c) => c.target === 'camera.travel');
  if (last?.command.type !== 'camera.travel' || last.status !== 'confirmed') return null;
  const plan = withHold(CAMERA_TRAVEL_PLAN_BY_ID[last.command.plan], last.command.holdSec);
  // A move shows the 6DOF camera ('other'); a view sequence one of its own views.
  const showing = plan.views
    ? plan.views.some(
        ({ view }) => camera.view?.type === view.type && camera.view.index === view.index,
      )
    : camera.mode === 'other';
  if (!showing) return null;
  const started = last.settledAt ?? last.submittedAt;
  const remainingMs = started + travelPlanDurationSec(plan) * 1000 - now;
  // A sequence often ends on the view it started from: past its length, it is over.
  if (plan.views && remainingMs <= 0) return null;
  return { plan, remainingSec: Math.max(0, Math.ceil(remainingMs / 1000)) };
}
