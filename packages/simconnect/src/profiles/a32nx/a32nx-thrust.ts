import { THRUST_DETENTS, type CockpitState, type ThrustDetent } from '@remote-cockpit/domain';
import type { SimAction } from '../aircraft-profile';
import type { SimVarValue } from '../../session';
import { a32nxRawValue, type A32nxVariableKey } from './a32nx-cockpit-state';

type Range = readonly [low: number, high: number];

/**
 * How the FlyByWire throttle mapping turns an axis value (-1…1) into a lever angle (flyPad ›
 * Settings › Throttle, `ThrottleAxisMapping.cpp`): one axis range per detent, linear between.
 */
export interface ThrottleCalibration {
  readonly reverseOnAxis: boolean;
  readonly togaOnAxis: boolean;
  readonly detents: Readonly<Record<ThrustDetent, Range>>;
}

/** FlyByWire's default calibration (`ThrottleAxisMapping.h`), used until the aircraft has one. */
export const DEFAULT_THROTTLE_CALIBRATION: ThrottleCalibration = {
  reverseOnAxis: true,
  togaOnAxis: true,
  detents: {
    maxRev: [-1, -0.95],
    revIdle: [-0.85, -0.75],
    idle: [-0.55, -0.45],
    climb: [-0.05, 0.05],
    flexMct: [0.45, 0.55],
    toga: [0.95, 1],
  },
};

type Pair = readonly [A32nxVariableKey, A32nxVariableKey];

interface CalibrationKeys {
  readonly reverseOnAxis: A32nxVariableKey;
  readonly togaOnAxis: A32nxVariableKey;
  readonly detents: Readonly<Record<ThrustDetent, Pair>>;
}

const CALIBRATION_KEYS: Readonly<Record<1 | 2, CalibrationKeys>> = {
  1: {
    reverseOnAxis: 'thr1RevOnAxis',
    togaOnAxis: 'thr1TogaOnAxis',
    detents: {
      maxRev: ['thr1RevLo', 'thr1RevHi'],
      revIdle: ['thr1RevIdleLo', 'thr1RevIdleHi'],
      idle: ['thr1IdleLo', 'thr1IdleHi'],
      climb: ['thr1ClbLo', 'thr1ClbHi'],
      flexMct: ['thr1FlxLo', 'thr1FlxHi'],
      toga: ['thr1TogaLo', 'thr1TogaHi'],
    },
  },
  2: {
    reverseOnAxis: 'thr2RevOnAxis',
    togaOnAxis: 'thr2TogaOnAxis',
    detents: {
      maxRev: ['thr2RevLo', 'thr2RevHi'],
      revIdle: ['thr2RevIdleLo', 'thr2RevIdleHi'],
      idle: ['thr2IdleLo', 'thr2IdleHi'],
      climb: ['thr2ClbLo', 'thr2ClbHi'],
      flexMct: ['thr2FlxLo', 'thr2FlxHi'],
      toga: ['thr2TogaLo', 'thr2TogaHi'],
    },
  },
};

const DETENT_ORDER: readonly ThrustDetent[] = [
  'maxRev',
  'revIdle',
  'idle',
  'climb',
  'flexMct',
  'toga',
];

const mapDetents = (range: (detent: ThrustDetent) => Range): Record<ThrustDetent, Range> => ({
  maxRev: range('maxRev'),
  revIdle: range('revIdle'),
  idle: range('idle'),
  climb: range('climb'),
  flexMct: range('flexMct'),
  toga: range('toga'),
});

/** Lever 1 or 2's calibration from a raw sample; the default when it is missing or not loaded. */
export function throttleCalibration(
  raw: readonly SimVarValue[],
  lever: 1 | 2,
): ThrottleCalibration {
  const keys = CALIBRATION_KEYS[lever];
  const read = (key: A32nxVariableKey) => a32nxRawValue(raw, key);
  const detents = mapDetents((detent) => {
    const [low, high] = keys.detents[detent];
    return [read(low), read(high)];
  });
  const values = DETENT_ORDER.flatMap((detent) => detents[detent]);
  // An unloaded mapping reads as zeros: detents must be finite and increasing from idle up.
  const valid =
    values.every(Number.isFinite) &&
    detents.idle[1] < detents.climb[0] &&
    detents.climb[1] < detents.flexMct[0];
  if (!valid) return DEFAULT_THROTTLE_CALIBRATION;
  return {
    reverseOnAxis: read(keys.reverseOnAxis) > 0.5,
    togaOnAxis: read(keys.togaOnAxis) > 0.5,
    detents,
  };
}

/**
 * The axis value (-1…1) that puts a lever at `angle`: the middle of a detent's range for a detent
 * angle, else linear between the neighbouring detents, as the aircraft interpolates.
 */
export function axisForAngle(calibration: ThrottleCalibration, angle: number): number {
  const used = DETENT_ORDER.filter(
    (detent) =>
      (calibration.reverseOnAxis || THRUST_DETENTS[detent] >= THRUST_DETENTS.idle) &&
      (calibration.togaOnAxis || detent !== 'toga'),
  );
  const points = used.flatMap((detent) =>
    calibration.detents[detent].map((axis) => [axis, THRUST_DETENTS[detent]] as const),
  );
  const exact = used.find((detent) => Math.abs(THRUST_DETENTS[detent] - angle) < 0.01);
  if (exact) {
    const [low, high] = calibration.detents[exact];
    return (low + high) / 2;
  }
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return 0;
  if (angle <= first[1]) return first[0];
  if (angle >= last[1]) return last[0];
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    if (a && b && a[1] < angle && angle < b[1])
      return a[0] + ((angle - a[1]) / (b[1] - a[1])) * (b[0] - a[0]);
  }
  return last[0];
}

/** Axis value for an angle in reverse when reverse is a toggle key: TLA = -10 × (value + 1). */
const toggledReverseAxis = (angle: number): number => -angle / 10 - 1;

const AXIS_FULL_SCALE = 16_384;
const axisEvent = (lever: 1 | 2, value: number): SimAction => ({
  kind: 'sendEvent',
  name: `THROTTLE${String(lever)}_AXIS_SET_EX1`,
  value: Math.round(Math.max(-1, Math.min(1, value)) * AXIS_FULL_SCALE),
});

/**
 * One thrust lever, or both, to `angle` (TLA). Each lever gets the axis value its own calibration needs.
 * Without reverse on the axis, the reverse toggle is pressed when crossing idle; without TO/GA
 * on the axis, TO/GA is `THROTTLEn_FULL`.
 */
export function thrustActions(
  angle: number,
  current: CockpitState,
  raw: readonly SimVarValue[],
  only?: 1 | 2,
): readonly SimAction[] {
  const reverse = angle < THRUST_DETENTS.idle;
  const levers = [1, 2] as const;
  const calibrations = levers.map((lever) => throttleCalibration(raw, lever));
  const actions: SimAction[] = [];
  if (!calibrations[0]?.reverseOnAxis) {
    const inReverse = current.flightControls.thrustLevers.lever1 < THRUST_DETENTS.idle;
    if (reverse !== inReverse)
      actions.push({ kind: 'sendEvent', name: 'THROTTLE_REVERSE_THRUST_TOGGLE', value: 0 });
  }
  for (const lever of levers) {
    if (only !== undefined && lever !== only) continue;
    const calibration = calibrations[lever - 1] ?? DEFAULT_THROTTLE_CALIBRATION;
    if (angle >= THRUST_DETENTS.toga && !calibration.togaOnAxis) {
      actions.push({ kind: 'sendEvent', name: `THROTTLE${String(lever)}_FULL`, value: 0 });
    } else if (reverse && !calibration.reverseOnAxis) {
      actions.push(axisEvent(lever, toggledReverseAxis(angle)));
    } else {
      actions.push(axisEvent(lever, axisForAngle(calibration, angle)));
    }
  }
  return actions;
}
