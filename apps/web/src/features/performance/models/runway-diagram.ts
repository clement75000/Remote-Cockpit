import type { LandingResultDto, TakeoffResultDto } from '@remote-cockpit/shared';

/**
 * Geometry of the runway margin diagram (issue #115, ADR-0018 amendment 1): what to draw, in
 * metres along the runway from its start. Pure; the component only scales it to the drawing.
 */

/** Distances at or above this are "not reachable" in the results (99 999 m). */
const UNREACHABLE_M = 99_999;

export interface DiagramArea {
  /** Paved runway, stopway beyond it, clearway beyond it, or the displaced part before the threshold. */
  readonly kind: 'runway' | 'stopway' | 'clearway' | 'displaced';
  readonly from: number;
  readonly to: number;
}

export interface DiagramBar {
  /** TODR, ASDR, TORR (takeoff); LDR, ACTUAL (landing). */
  readonly label: string;
  readonly from: number;
  /** Clamped to the drawing: a distance beyond it ends at its edge. */
  readonly to: number;
  /** The distance itself, `null` when not reachable. */
  readonly required: number | null;
  /** What it is checked against, e.g. TODA. */
  readonly availableLabel: string;
  readonly available: number;
  readonly within: boolean;
}

export interface DiagramMarker {
  /** The aircraft (static: brake release, or on approach), liftoff, threshold or touchdown. */
  readonly kind: 'aircraft' | 'liftoff' | 'threshold' | 'touchdown';
  readonly at: number;
}

export interface RunwayDiagram {
  readonly mode: 'takeoff' | 'landing';
  /** Metres drawn from the runway start to the far end of the drawing. */
  readonly extent: number;
  /** Painted at the runway start, e.g. "27L"; `null` when the entries name no runway. */
  readonly designator: string | null;
  readonly areas: readonly DiagramArea[];
  readonly bars: readonly DiagramBar[];
  readonly markers: readonly DiagramMarker[];
  /** Smallest margin of the result (negative: too short). */
  readonly margin: number;
  /** The bar that sets the margin, drawn with its bracket; `null` when none is reachable. */
  readonly limiting: number | null;
}

/** The runway of "LFPG 27L", "27L" or "RW09"; `null` for an airport alone or hand-typed entries. */
export function runwayDesignator(place: string | null): string | null {
  const last = place?.trim().split(/\s+/).at(-1)?.toUpperCase().replace(/^RW/, '') ?? '';
  const match = /^(\d{1,2})([LCR]?)$/.exec(last);
  return match ? `${(match[1] ?? '').padStart(2, '0')}${match[2] ?? ''}` : null;
}

/** The bar with the least distance left: the one the margin comes from. */
function limitingOf(bars: readonly DiagramBar[]): number | null {
  let best: number | null = null;
  let least = Number.POSITIVE_INFINITY;
  bars.forEach((candidate, index) => {
    // Not reachable: it sets the margin, and no bracket can show it.
    const left =
      candidate.required === null
        ? Number.NEGATIVE_INFINITY
        : candidate.available - candidate.required;
    if (left < least) {
      least = left;
      best = index;
    }
  });
  return best;
}

const reachable = (value: number): number | null => (value >= UNREACHABLE_M ? null : value);

function bar(
  label: string,
  from: number,
  required: number,
  availableLabel: string,
  availableEnd: number,
  extent: number,
): DiagramBar {
  const distance = reachable(required);
  return {
    label,
    from,
    to: Math.min(extent, from + (distance ?? extent)),
    required: distance,
    availableLabel,
    available: availableEnd - from,
    within: distance !== null && from + distance <= availableEnd,
  };
}

/** The drawing extent: every declared end, and required distances up to half again beyond. */
function extentOf(declaredEnds: readonly number[], requiredEnds: readonly number[]): number {
  const declared = Math.max(...declaredEnds);
  const required = Math.max(...requiredEnds.map((end) => Math.min(end, declared * 1.5)));
  return Math.max(declared, required);
}

export function takeoffDiagram(result: TakeoffResultDto, place: string | null): RunwayDiagram {
  const tora = result.inputs.runway.lengthM;
  const { todaM: toda, asdaM: asda } = result;
  const extent = extentOf(
    [tora, toda, asda],
    [reachable(result.todrM) ?? 0, reachable(result.asdrM) ?? 0, reachable(result.torrM) ?? 0],
  );
  const areas: DiagramArea[] = [{ kind: 'runway', from: 0, to: tora }];
  if (asda > tora) areas.push({ kind: 'stopway', from: tora, to: asda });
  if (toda > tora) areas.push({ kind: 'clearway', from: tora, to: toda });
  const markers: DiagramMarker[] = [{ kind: 'aircraft', at: 0 }];
  const liftoff = reachable(result.liftoffM);
  if (liftoff !== null) markers.push({ kind: 'liftoff', at: Math.min(liftoff, extent) });
  const bars = [
    bar('TODR', 0, result.todrM, 'TODA', toda, extent),
    bar('ASDR', 0, result.asdrM, 'ASDA', asda, extent),
    bar('TORR', 0, result.torrM, 'TORA', tora, extent),
  ];
  return {
    mode: 'takeoff',
    extent,
    designator: runwayDesignator(place),
    areas,
    bars,
    markers,
    margin: result.marginM,
    limiting: limitingOf(bars),
  };
}

export function landingDiagram(result: LandingResultDto, place: string | null): RunwayDiagram {
  const length = result.inputs.runway.lengthM;
  const threshold = Math.max(0, length - result.ldaM);
  const { selected } = result;
  const extent = extentOf(
    [length],
    [threshold + (reachable(selected.requiredM) ?? 0), threshold + selected.distanceM],
  );
  const areas: DiagramArea[] = [{ kind: 'runway', from: threshold, to: length }];
  if (threshold > 0) areas.unshift({ kind: 'displaced', from: 0, to: threshold });
  const bars = [
    bar('LDR', threshold, selected.requiredM, 'LDA', length, extent),
    bar('ACTUAL', threshold, selected.distanceM, 'LDA', length, extent),
  ];
  return {
    mode: 'landing',
    extent,
    designator: runwayDesignator(place),
    areas,
    bars,
    limiting: limitingOf(bars),
    markers: [
      // Negative: on the approach, before the runway.
      { kind: 'aircraft', at: -1 },
      { kind: 'threshold', at: threshold },
      { kind: 'touchdown', at: Math.min(extent, threshold + selected.airDistanceM) },
    ],
    margin: result.marginM,
  };
}
