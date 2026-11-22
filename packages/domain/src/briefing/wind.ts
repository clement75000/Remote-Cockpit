/**
 * Wind components on a runway. The runway heading comes from its designator (`27L` → 270°): that
 * is magnetic and rounded to 10°, while the METAR wind is true, so components are approximate
 * (within the local magnetic variation plus 5°). Good for a briefing, not for a limit check to
 * the knot.
 */
export interface RunwayWind {
  readonly runway: string;
  readonly headingDeg: number;
  /** Positive = headwind, negative = tailwind. */
  readonly headwindKt: number;
  /** Crosswind magnitude in steady wind. */
  readonly crosswindKt: number;
  /** Crosswind in the gusts; equals `crosswindKt` without gusts. */
  readonly gustCrosswindKt: number;
  /** Side the wind comes from, `null` when straight along the runway. */
  readonly from: 'left' | 'right' | null;
  /** Variable wind: the full speed is counted as crosswind (worst case). */
  readonly variable: boolean;
}

export interface WindInput {
  readonly directionDeg: number | null;
  readonly speedKt: number;
  readonly gustKt: number | null;
}

const DESIGNATOR = /^(\d{1,2})[LCR]?$/;

/** `27L` → 270, `9` → 90, `36` → 360. `null` when it is not a runway designator. */
export function runwayHeadingDeg(runway: string): number | null {
  const match = DESIGNATOR.exec(runway.trim().toUpperCase());
  if (!match) return null;
  const number = Number(match[1]);
  return number >= 1 && number <= 36 ? number * 10 : null;
}

const toRad = (deg: number): number => (deg * Math.PI) / 180;

export function runwayWind(runway: string, wind: WindInput): RunwayWind | null {
  const headingDeg = runwayHeadingDeg(runway);
  if (headingDeg === null) return null;
  const gust = wind.gustKt ?? wind.speedKt;
  if (wind.directionDeg === null)
    return {
      runway,
      headingDeg,
      headwindKt: 0,
      crosswindKt: wind.speedKt,
      gustCrosswindKt: gust,
      from: null,
      variable: true,
    };
  const angle = toRad(wind.directionDeg - headingDeg);
  const cross = Math.sin(angle);
  const crosswindKt = Math.round(Math.abs(cross * wind.speedKt));
  return {
    runway,
    headingDeg,
    headwindKt: Math.round(Math.cos(angle) * wind.speedKt),
    crosswindKt,
    gustCrosswindKt: Math.round(Math.abs(cross * gust)),
    from: crosswindKt === 0 ? null : cross > 0 ? 'right' : 'left',
    variable: false,
  };
}
