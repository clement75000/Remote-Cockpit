import type { VerticalProfileDto, VnavStatusDto } from '@remote-cockpit/shared';

/**
 * Geometry of the vertical profile view (W-4): distance to go on the x axis (destination on the
 * right), altitude on the y axis. Pure, in SVG user units; the component only draws it.
 *
 * The view follows the flight: the whole route before departure, the climb in the climb, then
 * from just behind the aircraft (or the TOD) to the destination, where descent decisions are made.
 */
export const CHART = {
  width: 1000,
  height: 360,
  left: 64,
  right: 24,
  top: 24,
  bottom: 40,
} as const;

type Status = NonNullable<VnavStatusDto>;

export interface ChartWindow {
  readonly fromNm: number;
  readonly toNm: number;
  readonly maxFt: number;
}

export interface ChartPoint {
  readonly x: number;
  readonly y: number;
}

export interface ChartGeometry {
  readonly window: ChartWindow;
  readonly path: string;
  readonly markers: readonly (ChartPoint & {
    readonly kind: 'toc' | 'tod' | 'bod';
    readonly label: string;
  })[];
  readonly constraints: readonly (ChartPoint & {
    readonly ident: string;
    readonly above: boolean;
    readonly below: boolean;
    readonly met: boolean;
  })[];
  /** The FMS (or SimBrief) T/D, for comparison. */
  readonly referenceTod: ChartPoint | null;
  readonly aircraft: ChartPoint | null;
  readonly xTicks: readonly { readonly x: number; readonly label: string }[];
  readonly yTicks: readonly { readonly y: number; readonly label: string }[];
}

const MARGIN_BEHIND_NM = 30;
const CLIMB_AHEAD_NM = 40;

export function chartWindow(profile: VerticalProfileDto, status: VnavStatusDto): ChartWindow {
  const total = profile.totalDistanceNm;
  const maxFt = Math.max(profile.cruiseAltitudeFt, status?.profileAltitudeFt ?? 0) * 1.1;
  const phase: Status['phase'] | null = status?.phase ?? null;
  if (phase === null || phase === 'preflight' || phase === 'landed')
    return { fromNm: 0, toNm: total, maxFt };
  if (phase === 'climb')
    return {
      fromNm: 0,
      toNm: Math.min(total, profile.toc.distanceFromOriginNm + CLIMB_AHEAD_NM),
      maxFt,
    };
  const anchor = Math.min(status?.distanceFromOriginNm ?? 0, profile.tod.distanceFromOriginNm);
  return { fromNm: Math.max(0, anchor - MARGIN_BEHIND_NM), toNm: total, maxFt };
}

const plotWidth = CHART.width - CHART.left - CHART.right;
const plotHeight = CHART.height - CHART.top - CHART.bottom;

function scale(window: ChartWindow) {
  const span = Math.max(1, window.toNm - window.fromNm);
  return {
    x: (nm: number) => CHART.left + ((nm - window.fromNm) / span) * plotWidth,
    y: (ft: number) => CHART.top + plotHeight - (Math.max(0, ft) / window.maxFt) * plotHeight,
    inside: (nm: number) => nm >= window.fromNm - 1e-6 && nm <= window.toNm + 1e-6,
  };
}

/** Altitude of the profile at a distance from the origin (linear between break points). */
export function profileAltitudeAt(points: VerticalProfileDto['points'], nm: number): number {
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    if (!a || !b || nm > b.distanceFromOriginNm) continue;
    const span = b.distanceFromOriginNm - a.distanceFromOriginNm;
    const frac = span > 0 ? (nm - a.distanceFromOriginNm) / span : 1;
    return a.altitudeFt + (b.altitudeFt - a.altitudeFt) * Math.max(0, frac);
  }
  return points.at(-1)?.altitudeFt ?? 0;
}

/** A tick step giving about five labels. */
function tickStep(span: number, steps: readonly number[]): number {
  return steps.find((step) => span / step <= 6) ?? steps.at(-1) ?? 1;
}

const MARKER_LABEL = { toc: 'T/C', tod: 'T/D', bod: 'BOD' } as const;

export function profileChart(profile: VerticalProfileDto, status: VnavStatusDto): ChartGeometry {
  const window = chartWindow(profile, status);
  const s = scale(window);
  const inner = profile.points.filter(
    (p) => p.distanceFromOriginNm > window.fromNm && p.distanceFromOriginNm < window.toNm,
  );
  const vertices = [
    { nm: window.fromNm, ft: profileAltitudeAt(profile.points, window.fromNm) },
    ...inner.map((p) => ({ nm: p.distanceFromOriginNm, ft: p.altitudeFt })),
    { nm: window.toNm, ft: profileAltitudeAt(profile.points, window.toNm) },
  ];
  const path = vertices
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${s.x(v.nm).toFixed(1)},${s.y(v.ft).toFixed(1)}`)
    .join(' ');

  const markers = [profile.toc, profile.tod, profile.bod]
    .filter((m) => s.inside(m.distanceFromOriginNm))
    .map((m) => ({
      kind: m.kind,
      label: MARKER_LABEL[m.kind],
      x: s.x(m.distanceFromOriginNm),
      y: s.y(m.altitudeFt),
    }));

  const constraints = profile.constraints
    .filter((c) => s.inside(c.distanceFromOriginNm))
    .map((c) => {
      const kind = c.constraint.kind;
      return {
        ident: c.ident,
        x: s.x(c.distanceFromOriginNm),
        y: s.y(c.predictedAltitudeFt),
        above: kind !== 'altAtOrBelow',
        below: kind !== 'altAtOrAbove',
        met: c.met,
      };
    });

  const refNm = profile.reference?.todDistanceFromOriginNm ?? null;
  const referenceTod =
    refNm !== null && s.inside(refNm) ? { x: s.x(refNm), y: s.y(profile.cruiseAltitudeFt) } : null;

  const aircraft =
    status && s.inside(status.distanceFromOriginNm)
      ? {
          x: s.x(status.distanceFromOriginNm),
          y: s.y(status.profileAltitudeFt + status.verticalDeviationFt),
        }
      : null;

  const total = profile.totalDistanceNm;
  const xStep = tickStep(window.toNm - window.fromNm, [10, 20, 50, 100, 200, 500]);
  const xTicks: { x: number; label: string }[] = [];
  for (let toGo = 0; total - toGo >= window.fromNm - 1e-6; toGo += xStep)
    if (total - toGo <= window.toNm + 1e-6)
      xTicks.push({ x: s.x(total - toGo), label: String(toGo) });
  const yStep = tickStep(window.maxFt, [5_000, 10_000, 20_000]);
  const yTicks: { y: number; label: string }[] = [];
  for (let ft = 0; ft <= window.maxFt; ft += yStep)
    yTicks.push({ y: s.y(ft), label: ft === 0 ? '0' : `FL${String(ft / 100).padStart(3, '0')}` });

  return { window, path, markers, constraints, referenceTod, aircraft, xTicks, yTicks };
}
