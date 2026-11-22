import {
  PITCH_TRIM_RANGE,
  RUDDER_TRIM_LIMIT,
  THRUST_DETENTS,
  leverAngle,
  percent,
  trimAngle,
  type FlapsPosition,
  type GearLegId,
  type GearLegPosition,
  type LeverAngle,
  type Percent,
  type ThrustDetent,
  type TrimAngle,
} from '@remote-cockpit/domain';
import { assertNever } from '@remote-cockpit/shared';
import type { SwitchOption } from '@remote-cockpit/ui';

/** The A320 thrust lever detents, from full reverse to full forward, as on the quadrant. */
export const THRUST_OPTIONS: readonly SwitchOption<ThrustDetent>[] = [
  { value: 'maxRev', label: 'MAX REV' },
  { value: 'revIdle', label: 'REV IDLE' },
  { value: 'idle', label: 'IDLE' },
  { value: 'climb', label: 'CL' },
  { value: 'flexMct', label: 'FLX/MCT' },
  { value: 'toga', label: 'TOGA' },
];

/** The detent a lever sits in, or `null` between detents. */
export function detentAt(angle: number): ThrustDetent | null {
  return (
    THRUST_OPTIONS.find(({ value }) => Math.abs(THRUST_DETENTS[value] - angle) < 0.5)?.value ?? null
  );
}

/** One nudge of the levers between detents, in degrees of TLA. */
export const THRUST_STEP = 2.5;

/**
 * The lever angle after a nudge. A nudge never crosses idle: reverse is selected on purpose, with
 * its own detents, as the real levers need the reverse latches lifted.
 */
export function nudgedAngle(current: number, delta: number): LeverAngle {
  const reverse = current < THRUST_DETENTS.idle;
  const min = reverse ? THRUST_DETENTS.maxRev : THRUST_DETENTS.idle;
  const max = reverse ? THRUST_DETENTS.revIdle : THRUST_DETENTS.toga;
  const stepped = Math.round((current + delta) / THRUST_STEP) * THRUST_STEP;
  return leverAngle(Math.min(max, Math.max(min, stepped)));
}

/** "CL", "FLX/MCT", or the angle between detents: "12.5°". */
export function formatLever(angle: number): string {
  const detent = detentAt(angle);
  const option = THRUST_OPTIONS.find(({ value }) => value === detent);
  return option ? option.label : `${(Math.round(angle * 10) / 10).toFixed(1)}°`;
}

/**
 * The lever as a share of its travel, as the sim's throttle axis counts it: 0 % at IDLE, 100 % at
 * TOGA; in reverse, negative down to -100 % at MAX REV. One throttle-increase key press moves it
 * by about one percent.
 */
export function leverPercent(angle: number): number {
  const span = angle < THRUST_DETENTS.idle ? THRUST_DETENTS.idle - THRUST_DETENTS.maxRev : TOP_SPAN;
  return Math.round(((angle - THRUST_DETENTS.idle) / span) * 100);
}
const TOP_SPAN = THRUST_DETENTS.toga - THRUST_DETENTS.idle;

/** "56%", or "REV 40%" below idle. */
export function formatLeverPercent(angle: number): string {
  const value = leverPercent(angle);
  return value < 0 ? `REV ${String(-value)}%` : `${String(value)}%`;
}

const SPEEDBRAKE_STEPS = ['0', '25', '50', '75', '100'] as const;
export type SpeedbrakeStep = (typeof SPEEDBRAKE_STEPS)[number];

/** Speed brake handle marks. */
export const SPEEDBRAKE_OPTIONS: readonly SwitchOption<SpeedbrakeStep>[] = [
  { value: '0', label: 'RET' },
  { value: '25', label: '1/4' },
  { value: '50', label: '1/2' },
  { value: '75', label: '3/4' },
  { value: '100', label: 'FULL' },
];

/** The mark the handle sits on, or `null` between marks. */
export const speedbrakeStep = (handlePercent: number): SpeedbrakeStep | null =>
  SPEEDBRAKE_STEPS.find((step) => Math.abs(Number(step) - handlePercent) < 3) ?? null;

export const speedbrakeHandle = (step: SpeedbrakeStep): Percent => percent(Number(step));

export const ARM_OPTIONS: readonly SwitchOption<'disarmed' | 'armed'>[] = [
  { value: 'disarmed', label: 'DISARM' },
  { value: 'armed', label: 'ARM' },
];

export const FLAPS_OPTIONS: readonly SwitchOption<FlapsPosition>[] = [
  { value: '0', label: '0' },
  { value: '1', label: '1' },
  { value: '2', label: '2' },
  { value: '3', label: '3' },
  { value: 'full', label: 'FULL' },
];

export type GearLever = 'up' | 'down';

export const GEAR_OPTIONS: readonly SwitchOption<GearLever>[] = [
  { value: 'up', label: 'UP' },
  { value: 'down', label: 'DOWN' },
];

export const GEAR_LEG_LABELS: Readonly<Record<GearLegId, string>> = {
  nose: 'NOSE',
  left: 'LEFT',
  right: 'RIGHT',
};

/**
 * One leg as the LDG GEAR indicator shows it: green when down and locked, amber UNLK while in
 * transit (as the bottom bar), neutral "UP" when up and locked. The text always says it, not the colour only.
 */
export function gearLegLight(position: GearLegPosition): {
  readonly tone: 'normal' | 'caution' | 'neutral';
  readonly label: string;
} {
  switch (position) {
    case 'down':
      return { tone: 'normal', label: 'DOWN' };
    case 'transit':
      return { tone: 'caution', label: 'UNLK' };
    case 'up':
      return { tone: 'neutral', label: 'UP' };
    default:
      return assertNever(position);
  }
}

/** One push of a trim key on the tablet, in degrees. */
export const TRIM_STEP = 0.5;

const tenth = (value: number) => Math.round(value * 10) / 10;

/** Pitch trim as on the trim wheel scale: "1.2 UP", "0.5 DN", "0.0". */
export function formatPitchTrim(degrees: number): string {
  const value = tenth(degrees);
  if (value === 0) return '0.0';
  return `${Math.abs(value).toFixed(1)} ${value > 0 ? 'UP' : 'DN'}`;
}

/** Rudder trim as on the RUD TRIM display: "L 2.3", "R 0.5", "0.0". */
export function formatRudderTrim(degrees: number): string {
  const value = tenth(degrees);
  if (value === 0) return '0.0';
  return `${value < 0 ? 'L' : 'R'} ${Math.abs(value).toFixed(1)}`;
}

export const pitchTrimAfter = (current: number, delta: number): TrimAngle =>
  trimAngle(Math.min(PITCH_TRIM_RANGE.max, Math.max(PITCH_TRIM_RANGE.min, tenth(current + delta))));

export const rudderTrimAfter = (current: number, delta: number): TrimAngle =>
  trimAngle(Math.min(RUDDER_TRIM_LIMIT, Math.max(-RUDDER_TRIM_LIMIT, tenth(current + delta))));

export type PitchTrimInput =
  | { readonly ok: true; readonly angle: TrimAngle }
  | { readonly ok: false; readonly message: string };

/**
 * A takeoff trim as the MCDU gives it: "1.2UP", "UP1.2", "0.5 DN", or signed degrees ("-0.5").
 * Without UP or DN a positive value is nose up.
 */
export function parsePitchTrim(text: string): PitchTrimInput {
  const compact = text.trim().toUpperCase().replace(',', '.').replace(/\s+/g, '');
  const match = /^(UP|DN)?(-?\d{1,2}(?:\.\d)?)(UP|DN)?$/.exec(compact);
  const [, before, number = '', after] = match ?? [];
  if (!match || (before && after)) return { ok: false, message: 'Type a trim, e.g. 1.2 UP.' };
  const sign = (before ?? after) === 'DN' ? -1 : 1;
  const angle = sign * Number(number);
  return angle >= PITCH_TRIM_RANGE.min && angle <= PITCH_TRIM_RANGE.max
    ? { ok: true, angle: trimAngle(angle) }
    : { ok: false, message: 'Pitch trim goes from 4.0 DN to 13.5 UP.' };
}

// ── Thrust quadrant geometry ──────────────────────────────────────────────────

const TOP = THRUST_DETENTS.toga;
const BOTTOM = THRUST_DETENTS.maxRev;

/** Where a lever angle sits on the quadrant track: 0 at TOGA (top), 1 at MAX REV (bottom). */
export const leverFraction = (angle: number): number => (TOP - angle) / (TOP - BOTTOM);

/** The lever angle at a point of the track (0 = top … 1 = bottom). */
export const angleAtFraction = (fraction: number): number =>
  TOP - Math.min(1, Math.max(0, fraction)) * (TOP - BOTTOM);

/** A dragged lever drops into a detent within this many degrees, as into the real gates. */
export const DETENT_CATCH = 2;

/**
 * Where a dragged lever lands: in a detent when near one, else on the nearest half degree.
 * Between IDLE and REV IDLE there is no position (the reverse latch): it goes to the nearer one.
 */
export function snapLever(angle: number): LeverAngle {
  const near = THRUST_OPTIONS.find(
    ({ value }) => Math.abs(THRUST_DETENTS[value] - angle) <= DETENT_CATCH,
  );
  if (near) return leverAngle(THRUST_DETENTS[near.value]);
  if (angle > THRUST_DETENTS.revIdle && angle < THRUST_DETENTS.idle)
    return leverAngle(
      angle > (THRUST_DETENTS.revIdle + THRUST_DETENTS.idle) / 2
        ? THRUST_DETENTS.idle
        : THRUST_DETENTS.revIdle,
    );
  return leverAngle(Math.round(angle * 2) / 2);
}

/** The next detent above (+1) or below (-1) a lever angle; the lever stays at the end stops. */
export function nextDetent(angle: number, direction: 1 | -1): LeverAngle {
  const angles = THRUST_OPTIONS.map(({ value }) => THRUST_DETENTS[value]);
  const next =
    direction > 0
      ? angles.find((detent) => detent > angle + 0.25)
      : [...angles].reverse().find((detent) => detent < angle - 0.25);
  return leverAngle(next ?? angle);
}
