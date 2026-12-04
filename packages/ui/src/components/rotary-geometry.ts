/**
 * Pure geometry of a rotary selector: where each detent sits on the arc, which detent a drag
 * angle snaps to, and where a tap on the knob steps to. Angles are degrees clockwise from 12 o'clock.
 */

/** Detent angles, evenly spread over `sweep` degrees centred on 12 o'clock. */
export function detentAngles(count: number, sweep = 120): readonly number[] {
  if (count <= 1) return [0];
  const step = sweep / (count - 1);
  return Array.from({ length: count }, (_, index) => -sweep / 2 + index * step);
}

/**
 * Whether the dial's top band is free: no printed legend within 45° of straight up (a zone
 * temperature knob prints only COLD and HOT, its graduations unprinted). A label can then sit in
 * that band, close over its knob, instead of above an empty strip.
 */
export function topBandFree(angles: readonly number[], labels: readonly string[]): boolean {
  return angles.every((angle, index) => Math.abs(angle) >= 45 || (labels[index] ?? '') === '');
}

/** Angle of the point (dx, dy) from the knob centre, screen y down; 0 = straight up. */
export function pointerAngle(dx: number, dy: number): number {
  return (Math.atan2(dx, -dy) * 180) / Math.PI;
}

/** Index of the detent nearest to `angle`. */
export function nearestDetent(angles: readonly number[], angle: number): number {
  let best = 0;
  angles.forEach((detent, index) => {
    if (Math.abs(detent - angle) < Math.abs((angles[best] ?? 0) - angle)) best = index;
  });
  return best;
}

/**
 * Where a tap on the knob turns it: one detent clockwise, then back. With `protectFirst` the
 * first detent (OFF) is never reached by tapping the knob, only by its own legend.
 */
export function stepDetent(current: number | null, count: number, protectFirst: boolean): number {
  const floor = protectFirst && count > 2 ? 1 : 0;
  if (current === null || current < floor) return floor;
  return current + 1 < count ? current + 1 : floor;
}

/** Point on a circle of `radius` around (cx, cy) at `angle`. */
export function polar(cx: number, cy: number, radius: number, angle: number) {
  const rad = (angle * Math.PI) / 180;
  return { x: cx + radius * Math.sin(rad), y: cy - radius * Math.cos(rad) };
}
