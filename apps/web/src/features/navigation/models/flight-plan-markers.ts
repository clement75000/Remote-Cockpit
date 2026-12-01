import type { FlightPlan, ProfileMarker } from '@remote-cockpit/domain';

/** A T/C or T/D pseudo-waypoint placed in the legs list, as on the MCDU F-PLN page. */
export interface PlacedMarker {
  readonly kind: ProfileMarker['kind'];
  /** `(T/C)`, `(T/D)`: the MCDU writes pseudo-waypoints in brackets. */
  readonly ident: string;
  /** Distance from the previous waypoint (or the origin) to the marker. */
  readonly distanceFromPreviousNm: number;
}

const MARKER_IDENT = { toc: '(T/C)', tod: '(T/D)' } as const;

/**
 * The plan's profile markers grouped by the leg they lie on: the marker rows go just before the
 * row of that leg's waypoint. Markers past the end of the route stay on the last leg; missed
 * approach legs never get one.
 */
export function markersByLeg(plan: FlightPlan): ReadonlyMap<number, readonly PlacedMarker[]> {
  const ends: { index: number; startNm: number; endNm: number }[] = [];
  let along = 0;
  plan.legs.forEach((leg, index) => {
    if (leg.segment === 'missedApproach') return;
    ends.push({ index, startNm: along, endNm: along + leg.distanceNm });
    along += leg.distanceNm;
  });
  const byLeg = new Map<number, PlacedMarker[]>();
  const sorted = [...plan.markers].sort((a, b) => a.distanceFromOriginNm - b.distanceFromOriginNm);
  for (const marker of sorted) {
    const leg =
      ends.find((end) => marker.distanceFromOriginNm < end.endNm) ?? ends[ends.length - 1];
    if (!leg) continue;
    const placed: PlacedMarker = {
      kind: marker.kind,
      ident: MARKER_IDENT[marker.kind],
      distanceFromPreviousNm: Math.max(0, marker.distanceFromOriginNm - leg.startNm),
    };
    byLeg.set(leg.index, [...(byLeg.get(leg.index) ?? []), placed]);
  }
  return byLeg;
}

/**
 * Scroll offset that brings the active row to the top of a scrolling legs table, with the row
 * before it (the FROM waypoint, as on the MCDU) still visible under the sticky header.
 */
export function activeRowScrollTop(geometry: {
  readonly scrollTop: number;
  readonly boxTop: number;
  readonly rowTop: number;
  readonly headerHeight: number;
  readonly previousRowHeight: number;
}): number {
  const { scrollTop, boxTop, rowTop, headerHeight, previousRowHeight } = geometry;
  return Math.max(0, scrollTop + rowTop - boxTop - headerHeight - previousRowHeight);
}

/** One row of a leg in the DIST column: a pseudo-waypoint, or the leg's own waypoint (last). */
export interface LegPointDistance {
  /** `27`, or `12.3` when measured live from the aircraft. */
  readonly label: string;
  /** Already behind the aircraft (a T/C or T/D passed on the active leg). */
  readonly passed: boolean;
}

/**
 * DIST column of a leg cut by T/C or T/D, as on the MCDU: each row gives the distance from the
 * row above it, so the waypoint after a T/D shows what remains from the T/D. On the active leg
 * (`distanceToNextNm` known) the first point still ahead is measured from the aircraft, and the
 * points already passed keep their planned distance. The last entry is the waypoint's.
 */
export function legPointDistances(
  legDistanceNm: number,
  markers: readonly PlacedMarker[],
  distanceToNextNm: number | null,
): readonly LegPointDistance[] {
  const points = [...markers.map((m) => m.distanceFromPreviousNm), legDistanceNm];
  const aircraftNm = distanceToNextNm === null ? null : legDistanceNm - distanceToNextNm;
  let previous = 0;
  let measuredLive = false;
  return points.map((alongNm) => {
    const planned = Math.max(0, alongNm - previous);
    previous = alongNm;
    if (aircraftNm === null) return { label: planned.toFixed(0), passed: false };
    if (alongNm <= aircraftNm) return { label: planned.toFixed(0), passed: true };
    if (measuredLive) return { label: planned.toFixed(0), passed: false };
    measuredLive = true;
    return { label: Math.max(0, alongNm - aircraftNm).toFixed(1), passed: false };
  });
}
