/**
 * The pushback tug. The simulator (FBW A32NX) drives it with two dimensionless factors in
 * [-1, 1], set with sliders as on the flyPad: a speed factor (negative = push back, positive =
 * pull forward, 0 = stopped) and a steering factor (negative = left, positive = right).
 */

/** NONE: no tug; IN TRANSIT: called or released, driving up or away; ATTACHED: ready to push. */
export type TugStatus = 'none' | 'inTransit' | 'attached';

export interface TugState {
  readonly status: TugStatus;
  /** The aircraft's pushback system is enabled (FBW flyPad toggle). */
  readonly systemEnabled: boolean;
  /** Commanded tug speed factor, -1 (full back) … 1 (full forward). */
  readonly speedFactor: number;
  /** Commanded tug steering factor, -1 (full left) … 1 (full right). */
  readonly steerFactor: number;
}

export const NO_TUG: TugState = {
  status: 'none',
  systemEnabled: false,
  speedFactor: 0,
  steerFactor: 0,
};

/** Both tug factors span -1 … 1. */
export const TUG_FACTOR_LIMIT = 1;

/** A read factor this close to the commanded one confirms it (L-vars read back as floats). */
export const TUG_FACTOR_TOLERANCE = 0.005;

export const validTugFactor = (factor: number): boolean =>
  Number.isFinite(factor) && Math.abs(factor) <= TUG_FACTOR_LIMIT;
