import type { GeoPoint } from '@remote-cockpit/domain';
import type { Airport } from './airport';
import { pointInPolygon, projectOnPolyline, projectionAt } from './planar';
import { headingDifference } from './runway';

/**
 * Where the aircraft is on the airport (FR-NAV-03/04). The centreline offset doubles as the
 * geo-referencing check of the Phase 3 exit criterion: with the aircraft lined up on a centreline
 * in the simulator, the offset is the combined error of the scenery and the airport data.
 */
export type AirportLocation =
  | {
      readonly kind: 'runway';
      readonly runway: string;
      /** Runway direction the aircraft is aligned with (`26R`), when its heading is known. */
      readonly facing: string | null;
      readonly offsetM: number;
      /** Distance to the threshold behind the aircraft (or `ends[0]` without heading). */
      readonly fromThresholdM: number;
    }
  | { readonly kind: 'stand'; readonly stand: string | null; readonly distanceM: number }
  | {
      readonly kind: 'taxiway';
      readonly taxiway: string | null;
      readonly taxiwayKind: 'taxiway' | 'taxilane';
      readonly offsetM: number;
    }
  | { readonly kind: 'apron'; readonly apron: string | null }
  | { readonly kind: 'none' };

/** Within this distance of a stand position the aircraft is "on stand". */
export const ON_STAND_RADIUS_M = 15;
/** Margin beyond a taxiway's half-width still counted as "on" it (wingspan, data error). */
export const TAXIWAY_MARGIN_M = 10;

const roundOffset = (value: number): number => Math.round(value * 10) / 10;

export function locateOnAirport(
  airport: Pick<Airport, 'runways' | 'taxiways' | 'stands' | 'areas'>,
  position: GeoPoint,
  headingTrue: number | null = null,
): AirportLocation {
  const projection = projectionAt(position);
  const here = projection.toPlane(position);

  for (const runway of airport.runways) {
    const hit = projectOnPolyline(here, runway.centerline.map(projection.toPlane));
    const withinLength = hit !== null && hit.along > 0 && hit.along < hit.length;
    if (!hit || !withinLength || hit.distance > runway.widthM / 2) continue;
    const [start, end] = runway.ends;
    const facingEnd =
      headingTrue === null
        ? null
        : headingDifference(headingTrue, start.headingTrue) <= 90
          ? start
          : end;
    return {
      kind: 'runway',
      runway: runway.name,
      facing: facingEnd?.designator ?? null,
      offsetM: roundOffset(hit.distance),
      fromThresholdM: Math.round(facingEnd === end ? hit.length - hit.along : hit.along),
    };
  }

  let nearestStand: { name: string | null; distance: number } | null = null;
  for (const stand of airport.stands) {
    const p = projection.toPlane(stand.position);
    const distance = Math.hypot(p.x - here.x, p.y - here.y);
    if (distance <= ON_STAND_RADIUS_M && (!nearestStand || distance < nearestStand.distance))
      nearestStand = { name: stand.name, distance };
  }
  if (nearestStand)
    return {
      kind: 'stand',
      stand: nearestStand.name,
      distanceM: roundOffset(nearestStand.distance),
    };

  let nearestTaxiway: AirportLocation | null = null;
  let nearestDistance = Infinity;
  for (const taxiway of airport.taxiways) {
    const hit = projectOnPolyline(here, taxiway.centerline.map(projection.toPlane));
    if (!hit || hit.distance > taxiway.widthM / 2 + TAXIWAY_MARGIN_M) continue;
    // Prefer named taxiways over unnamed lead-ins at intersections (equal distance ± 1 m).
    const score = hit.distance - (taxiway.name === null ? 0 : 1);
    if (score >= nearestDistance) continue;
    nearestDistance = score;
    nearestTaxiway = {
      kind: 'taxiway',
      taxiway: taxiway.name,
      taxiwayKind: taxiway.kind,
      offsetM: roundOffset(hit.distance),
    };
  }
  if (nearestTaxiway) return nearestTaxiway;

  for (const area of airport.areas) {
    if (area.kind === 'apron' && pointInPolygon(here, area.outline.map(projection.toPlane)))
      return { kind: 'apron', apron: area.name };
  }
  return { kind: 'none' };
}
