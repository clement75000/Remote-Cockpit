import { splitSteps, type FcuWindowView } from './fcu';

/**
 * Turning an FCU knob with a finger (docs/architecture/17 §8.2.1, rotary gesture): a vertical
 * drag on the window turns its knob, up clockwise (increase), down anticlockwise. Horizontal
 * travel is ignored, so a swipe never turns a knob by accident. One detent is a coarse step
 * (±10 kt, ±10°, ±1000 ft, ±500 ft/min, ±0.5° of flight path angle); the keys stay for the fine
 * steps. A fast spin counts several detents per pixel, as the knob's own acceleration does, so
 * FL350 is one flick from 5000 ft, not thirty taps.
 */

/** Finger travel for one detent, px. */
export const TURN_PX_PER_DETENT = 12;
/** From this finger speed up, a move counts `FAST_TURN_GAIN` times its travel. */
export const FAST_TURN_PX_PER_MS = 0.6;
export const FAST_TURN_GAIN = 4;

/** The travel so far after one more move `dy` px down (screen axis) taking `dtMs`. */
export function accumulateTurn(travel: number, dy: number, dtMs: number): number {
  const move = -dy;
  const speed = Math.abs(move) / Math.max(dtMs, 1);
  return travel + move * (speed >= FAST_TURN_PX_PER_MS ? FAST_TURN_GAIN : 1);
}

/** Whole detents in a travel, towards zero: half a detent turns nothing. */
export const turnDetents = (travel: number): number => Math.trunc(travel / TURN_PX_PER_DETENT);

/** The window's value change for one detent of its knob: its coarse step. */
export function detentStep(view: Pick<FcuWindowView, 'steps'>): number {
  const up = splitSteps(view.steps).coarse.find((step) => step.delta > 0);
  return up?.delta ?? 0;
}

/** What a turn in progress adds, as the window counts it: "+12000", "−30", "+0.05", "−1.5". */
export function turnText(view: Pick<FcuWindowView, 'steps'>, detents: number): string {
  const step = detentStep(view);
  const change = detents * step;
  const digits = Number.isInteger(step) ? 0 : Number.isInteger(step * 10) ? 1 : 2;
  const text = Math.abs(change).toFixed(digits);
  return `${change < 0 ? '−' : '+'}${text}`;
}
