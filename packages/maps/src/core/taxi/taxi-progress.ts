import { initialBearing, type GeoPoint } from '@remote-cockpit/domain';
import type { Airport } from '../airport/airport';
import { locateOnAirport } from '../airport/locate';
import { projectOnPolyline, projectionAt } from '../airport/planar';
import { headingDifference } from '../airport/runway';
import { normalizeTaxiwayName } from './taxi-instruction';
import { runwayCleared, type TaxiRoute } from './taxi-route';

/**
 * Taxi progress and alerts (FR-NAV-06/07/08): where the aircraft is along the cleared route and
 * what needs the pilot's attention. Pure and cheap, so the tablet runs it on every position
 * update. Advisory only: it never replaces the pilot's lookout or ATC.
 */
export type TaxiAlertSeverity = 'warning' | 'caution' | 'advisory';

export type TaxiAlert =
  /** Moved past the clearance limit: possible runway incursion. */
  | { readonly kind: 'limitPassed'; readonly severity: 'warning'; readonly limit: string }
  | {
      readonly kind: 'onRunway';
      readonly severity: 'warning' | 'caution';
      readonly runway: string;
      readonly cleared: boolean;
    }
  | {
      readonly kind: 'runwayAhead';
      readonly severity: 'warning' | 'caution';
      readonly runway: string;
      readonly distanceM: number;
      readonly cleared: boolean;
    }
  | { readonly kind: 'offRoute'; readonly severity: 'caution'; readonly crossTrackM: number }
  | { readonly kind: 'wrongTaxiway'; readonly severity: 'caution'; readonly taxiway: string }
  | {
      readonly kind: 'limitAhead';
      readonly severity: 'caution';
      readonly limit: string;
      readonly distanceM: number;
    }
  | { readonly kind: 'limitReached'; readonly severity: 'advisory'; readonly limit: string };

export interface TaxiProgress {
  readonly alongM: number;
  readonly remainingM: number;
  readonly crossTrackM: number;
  readonly onRoute: boolean;
  /** Taxiway (leg) the aircraft is on along the route, and the next one. */
  readonly currentLeg: string | null;
  readonly nextLeg: string | null;
  /** Most severe first. */
  readonly alerts: readonly TaxiAlert[];
}

/** Beyond this distance from the route line the aircraft is off route (half a taxiway + margin). */
export const OFF_ROUTE_M = 15;
/** FR-NAV-08: warn when the clearance limit or a runway is this close. */
export const ALERT_DISTANCE_M = 100;
/** Within this distance of the limit the aircraft has reached it. */
export const LIMIT_REACHED_M = 10;
/** Moving this far past the limit is a possible incursion. */
export const LIMIT_PASSED_M = 5;
/** A runway is "ahead" when it lies within this angle either side of the heading. */
const RUNWAY_AHEAD_CONE_DEG = 45;

const SEVERITY_ORDER: Readonly<Record<TaxiAlertSeverity, number>> = {
  warning: 0,
  caution: 1,
  advisory: 2,
};

export function trackTaxiProgress(
  route: TaxiRoute,
  airport: Pick<Airport, 'runways' | 'taxiways' | 'stands' | 'areas'>,
  position: GeoPoint,
  headingTrue: number,
): TaxiProgress {
  const projection = projectionAt(position);
  const here = projection.toPlane(position);
  const line = route.path.map(projection.toPlane);
  const hit = projectOnPolyline(here, line);
  const alongM = hit ? hit.along : 0;
  const crossTrackM = hit ? hit.distance : Infinity;

  // How far beyond the end of the route, measured along its final direction.
  const end = line.at(-1);
  const beforeEnd = line.at(-2);
  let pastEndM = 0;
  if (hit && end && beforeEnd && hit.along >= hit.length - 0.01) {
    const dx = end.x - beforeEnd.x;
    const dy = end.y - beforeEnd.y;
    const length = Math.hypot(dx, dy) || 1;
    pastEndM = ((here.x - end.x) * dx + (here.y - end.y) * dy) / length;
  }
  const remainingM = Math.max(0, route.lengthM - alongM);

  let travelled = 0;
  let currentLeg: string | null = null;
  let nextLeg: string | null = null;
  for (let i = 0; i < route.legs.length; i += 1) {
    const leg = route.legs[i];
    if (!leg) continue;
    travelled += leg.lengthM;
    if (alongM <= travelled || i === route.legs.length - 1) {
      currentLeg = leg.name;
      nextLeg = route.legs.slice(i + 1).find((l) => l.name !== null)?.name ?? null;
      break;
    }
  }

  const alerts: TaxiAlert[] = [];
  const onRoute = crossTrackM <= OFF_ROUTE_M && pastEndM <= LIMIT_PASSED_M;
  const limit = route.limit.label;
  // Past the end, the distance to the route is mostly along its extension: what matters is how
  // far the aircraft is to the side of that extension.
  const lateralPastEndM = Math.sqrt(Math.max(0, crossTrackM ** 2 - pastEndM ** 2));
  if (pastEndM > LIMIT_PASSED_M && lateralPastEndM <= OFF_ROUTE_M * 2)
    alerts.push({ kind: 'limitPassed', severity: 'warning', limit });
  else if (remainingM <= LIMIT_REACHED_M && crossTrackM <= OFF_ROUTE_M)
    alerts.push({ kind: 'limitReached', severity: 'advisory', limit });
  else if (remainingM <= ALERT_DISTANCE_M && onRoute)
    alerts.push({
      kind: 'limitAhead',
      severity: 'caution',
      limit,
      distanceM: Math.round(remainingM),
    });

  if (crossTrackM > OFF_ROUTE_M && pastEndM <= LIMIT_PASSED_M)
    alerts.push({ kind: 'offRoute', severity: 'caution', crossTrackM: Math.round(crossTrackM) });

  const cleared = (runway: string) =>
    runwayCleared(runway, airport.runways, route.instruction.crossings);
  const location = locateOnAirport(airport, position, headingTrue);
  if (location.kind === 'runway') {
    const ok = cleared(location.runway);
    alerts.push({
      kind: 'onRunway',
      severity: ok ? 'caution' : 'warning',
      runway: location.runway,
      cleared: ok,
    });
  } else {
    if (location.kind === 'taxiway' && location.taxiway !== null && crossTrackM > OFF_ROUTE_M / 2) {
      const name = normalizeTaxiwayName(location.taxiway);
      const onRouteNames = new Set(
        route.legs.flatMap((l) => (l.name === null ? [] : [normalizeTaxiwayName(l.name)])),
      );
      if (!onRouteNames.has(name))
        alerts.push({ kind: 'wrongTaxiway', severity: 'caution', taxiway: location.taxiway });
    }
    // Runway crossings on the route, and any runway the aircraft is heading straight at.
    const reported = new Set<string>();
    for (const crossing of route.runwayCrossings) {
      const distanceM = crossing.alongM - alongM;
      if (distanceM <= 0 || distanceM > ALERT_DISTANCE_M || reported.has(crossing.runway)) continue;
      reported.add(crossing.runway);
      alerts.push({
        kind: 'runwayAhead',
        severity: crossing.cleared ? 'caution' : 'warning',
        runway: crossing.runway,
        distanceM: Math.round(distanceM),
        cleared: crossing.cleared,
      });
    }
    for (const runway of airport.runways) {
      if (reported.has(runway.name)) continue;
      const centreline = runway.centerline.map(projection.toPlane);
      const nearest = projectOnPolyline(here, centreline);
      if (!nearest) continue;
      const edgeDistance = nearest.distance - runway.widthM / 2;
      if (edgeDistance <= 0 || edgeDistance > ALERT_DISTANCE_M) continue;
      const a = runway.centerline[0];
      const b = runway.centerline.at(-1);
      if (!a || !b) continue;
      // Closest centreline point, back in WGS84, to get its bearing from the aircraft.
      const t = nearest.along / (nearest.length || 1);
      const target = { lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t };
      if (headingDifference(initialBearing(position, target), headingTrue) > RUNWAY_AHEAD_CONE_DEG)
        continue;
      const ok = cleared(runway.name);
      alerts.push({
        kind: 'runwayAhead',
        severity: ok ? 'caution' : 'warning',
        runway: runway.name,
        distanceM: Math.round(edgeDistance),
        cleared: ok,
      });
    }
  }

  alerts.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
  return {
    alongM: Math.round(alongM),
    remainingM: Math.round(remainingM),
    crossTrackM: Number.isFinite(crossTrackM) ? Math.round(crossTrackM * 10) / 10 : crossTrackM,
    onRoute,
    currentLeg,
    nextLeg,
    alerts,
  };
}
