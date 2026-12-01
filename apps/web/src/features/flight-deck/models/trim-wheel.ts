import { PITCH_TRIM_RANGE, trimAngle, type TrimAngle } from '@remote-cockpit/domain';

/**
 * The pitch trim wheels beside the thrust quadrant, as seen from above: the wheel's rim turns
 * under the finger and the trim scale printed beside it runs with it. Pulling the wheel back
 * (dragging down) trims nose up, as on the aircraft.
 */

/** Drawing units of scale (and of rim travel) per degree of trim. */
export const TRIM_UNITS_PER_DEGREE = 40;

/** One arrow key on the wheel, in degrees: finer than the trim keys, as a wheel turns. */
export const WHEEL_STEP = 0.1;
/** One Page Up / Page Down on the wheel. */
export const WHEEL_PAGE = 1;

const tenth = (value: number) => Math.round(value * 10) / 10;

/** The trim, clamped to the wheel's travel and to the tenth the scale reads. */
export const clampTrim = (degrees: number): TrimAngle =>
  trimAngle(tenth(Math.min(PITCH_TRIM_RANGE.max, Math.max(PITCH_TRIM_RANGE.min, degrees))));

/** The trim after the wheel was dragged `dy` drawing units (down = nose up). */
export const trimAfterDrag = (start: number, dy: number): TrimAngle =>
  clampTrim(start + dy / TRIM_UNITS_PER_DEGREE);

export interface WheelStripe {
  /** From the wheel's centre, drawing units (positive = down). */
  readonly offset: number;
  /** 1 face-on at the centre, towards 0 as the stripe turns away over the rim. */
  readonly facing: number;
}

/**
 * The white grip stripes on the wheel's rim that face the pilot, for a wheel of `radius` drawing
 * units with `count` stripes round it. The rim moves as fast as the scale beside it.
 */
export function wheelStripes(trim: number, radius: number, count = 10): readonly WheelStripe[] {
  const turn = (trim * TRIM_UNITS_PER_DEGREE) / radius;
  return Array.from({ length: count }, (_, i) => (i / count) * 2 * Math.PI + turn)
    .map((phase) => ({ offset: radius * Math.sin(phase), facing: Math.cos(phase) }))
    .filter(({ facing }) => facing > 0.05);
}

export interface TrimMark {
  readonly degrees: number;
  /** From the scale's index, drawing units (positive = down). */
  readonly offset: number;
  /** Whole degrees carry a number and their sense ("2" over "UP"); half degrees a short tick. */
  readonly major: boolean;
  readonly sense: 'UP' | 'DN' | null;
}

/**
 * The scale marks within `reach` drawing units of the index, every half degree over the trim's
 * travel: higher (nose up) values above, the scale running down as the aircraft trims nose up.
 */
export function trimScaleMarks(trim: number, reach: number): readonly TrimMark[] {
  const marks: TrimMark[] = [];
  for (let half = PITCH_TRIM_RANGE.min * 2; half <= PITCH_TRIM_RANGE.max * 2; half += 1) {
    const degrees = half / 2;
    const offset = (trim - degrees) * TRIM_UNITS_PER_DEGREE;
    if (Math.abs(offset) > reach) continue;
    marks.push({
      degrees,
      offset,
      major: Number.isInteger(degrees),
      sense: degrees > 0 ? 'UP' : degrees < 0 ? 'DN' : null,
    });
  }
  return marks;
}
