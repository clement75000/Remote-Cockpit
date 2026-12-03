import { massFromKg } from '../../../shared/format/units';
import type { MassUnit } from '../../../shared/state/preferences-store';
import type {
  CgEnvelope,
  LoadCondition,
  Loadsheet,
  WeightBalanceDefinition,
} from '@remote-cockpit/performance';

/** Default size of the envelope chart (before it is measured) and its plot margins, in px. */
export const ENVELOPE_CHART = {
  width: 640,
  height: 420,
  left: 64,
  right: 16,
  top: 16,
  bottom: 44,
} as const;

export interface ChartPoint {
  readonly condition: LoadCondition;
  readonly label: 'ZFW' | 'TOW' | 'LW';
  readonly x: number;
  readonly y: number;
  /** Baseline of the point's label: moved down when it would print over another label. */
  readonly labelY: number;
  readonly outside: boolean;
}

/** Room given to the chart, in CSS px. */
export interface ChartSize {
  readonly width: number;
  readonly height: number;
}

/** Smallest drawing size: below it the chart scales down rather than squeezing its plot. */
const MIN_SIZE = { width: 260, height: 180 } as const;

export interface EnvelopeChartGeometry {
  /** Drawing size, the SVG's viewBox: the measured plot area, so 1 unit is 1 CSS px. */
  readonly width: number;
  readonly height: number;
  /** SVG path per envelope, closed. */
  readonly envelopes: Readonly<Record<LoadCondition, string>>;
  readonly xTicks: readonly { readonly x: number; readonly label: string }[];
  readonly yTicks: readonly { readonly y: number; readonly label: string }[];
  readonly points: readonly ChartPoint[];
  /** The aircraft's own gross weight and CG, when it reports them. */
  readonly aircraft: { readonly x: number; readonly y: number } | null;
}

const LABELS: Readonly<Record<LoadCondition, ChartPoint['label']>> = {
  zeroFuel: 'ZFW',
  takeoff: 'TOW',
  landing: 'LW',
};

/** Label line height and the width a label covers, in viewBox units. */
const LABEL_LINE = 18;
const LABEL_WIDTH = 48;

/**
 * Stacks labels that would overlap (ZFW, TOW and LW share a point when there is no fuel), top to
 * bottom in the order the points sit, then lifts any stack that would run into the axis labels,
 * so each label stays readable.
 */
function placeLabels(points: readonly Omit<ChartPoint, 'labelY'>[], maxY: number): ChartPoint[] {
  const near = (a: { x: number }, b: { x: number }) => Math.abs(a.x - b.x) < LABEL_WIDTH;
  const placed: ChartPoint[] = [];
  for (const point of [...points].sort((a, b) => a.y - b.y)) {
    let labelY = point.y + 5;
    for (const other of placed)
      if (near(other, point) && labelY - other.labelY < LABEL_LINE)
        labelY = other.labelY + LABEL_LINE;
    placed.push({ ...point, labelY });
  }
  // From the bottom up: none below the plot, none overlapping the one under it.
  const lifted: ChartPoint[] = [];
  for (const point of [...placed].sort((a, b) => b.labelY - a.labelY)) {
    let labelY = Math.min(point.labelY, maxY);
    for (const other of lifted)
      if (near(other, point) && other.labelY - labelY < LABEL_LINE)
        labelY = Math.min(labelY, other.labelY - LABEL_LINE);
    lifted.push({ ...point, labelY });
  }
  return points.map(
    (p) => lifted.find((q) => q.condition === p.condition) ?? { ...p, labelY: p.y + 5 },
  );
}

function bounds(definition: WeightBalanceDefinition) {
  const all = Object.values(definition.envelopes).flat();
  const cgs = all.map((p) => p.cg);
  const weights = all.map((p) => p.weight);
  const step = 5_000;
  return {
    minCg: Math.floor(Math.min(...cgs) / 5) * 5 - 2,
    maxCg: Math.ceil(Math.max(...cgs) / 5) * 5 + 2,
    minWeight: Math.floor((Math.min(...weights) - 1) / step) * step,
    maxWeight: Math.ceil((Math.max(...weights) + 1) / step) * step,
  };
}

/** Pure geometry of the CG envelope chart (W-5): %MAC across, weight up. */
export function envelopeChart(
  definition: WeightBalanceDefinition,
  sheet: Loadsheet,
  aircraft: { readonly weight: number; readonly cg: number } | null,
  /** Unit of the weight axis labels (gridlines stay at round kg values). */
  unit: MassUnit = 'kg',
  /** The room the chart is drawn in, in px; the default size until it is measured. */
  size: ChartSize = ENVELOPE_CHART,
): EnvelopeChartGeometry {
  const c = {
    ...ENVELOPE_CHART,
    width: Math.max(MIN_SIZE.width, Math.round(size.width)),
    height: Math.max(MIN_SIZE.height, Math.round(size.height)),
  };
  const b = bounds(definition);
  const plotW = c.width - c.left - c.right;
  const plotH = c.height - c.top - c.bottom;
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const x = (cg: number) =>
    c.left + ((clamp(cg, b.minCg, b.maxCg) - b.minCg) / (b.maxCg - b.minCg)) * plotW;
  const y = (weight: number) =>
    c.top +
    plotH -
    ((clamp(weight, b.minWeight, b.maxWeight) - b.minWeight) / (b.maxWeight - b.minWeight)) * plotH;
  const path = (envelope: CgEnvelope) =>
    `${envelope.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.cg).toFixed(1)},${y(p.weight).toFixed(1)}`).join(' ')} Z`;

  const xTicks = [];
  for (let cg = Math.ceil(b.minCg / 5) * 5; cg <= b.maxCg; cg += 5)
    xTicks.push({ x: x(cg), label: String(cg) });
  const yTicks = [];
  for (let w = b.minWeight; w <= b.maxWeight; w += 5_000)
    yTicks.push({ y: y(w), label: String(Math.round(massFromKg(w, unit) / 1_000)) });

  const points = placeLabels(
    (['zeroFuel', 'takeoff', 'landing'] as const).map((condition) => ({
      condition,
      label: LABELS[condition],
      x: x(sheet[condition].cg),
      y: y(sheet[condition].weight),
      outside: sheet.violations.some(
        (v) => v.kind === 'cgOutOfLimits' && v.condition === condition,
      ),
    })),
    c.height - c.bottom - 6,
  );
  return {
    width: c.width,
    height: c.height,
    envelopes: {
      zeroFuel: path(definition.envelopes.zeroFuel),
      takeoff: path(definition.envelopes.takeoff),
      landing: path(definition.envelopes.landing),
    },
    xTicks,
    yTicks,
    points,
    aircraft: aircraft ? { x: x(aircraft.cg), y: y(aircraft.weight) } : null,
  };
}
