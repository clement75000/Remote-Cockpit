import { massFromKg } from '../../../shared/format/units';
import type { MassUnit } from '../../../shared/state/preferences-store';
import type {
  CgEnvelope,
  LoadCondition,
  Loadsheet,
  WeightBalanceDefinition,
} from '@remote-cockpit/performance';

/** SVG viewBox of the envelope chart and its plot margins. */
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
  readonly outside: boolean;
}

export interface EnvelopeChartGeometry {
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
): EnvelopeChartGeometry {
  const c = ENVELOPE_CHART;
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

  const points = (['zeroFuel', 'takeoff', 'landing'] as const).map((condition): ChartPoint => ({
    condition,
    label: LABELS[condition],
    x: x(sheet[condition].cg),
    y: y(sheet[condition].weight),
    outside: sheet.violations.some((v) => v.kind === 'cgOutOfLimits' && v.condition === condition),
  }));
  return {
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
