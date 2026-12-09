import { distanceBetween, initialBearing, trackPosition, type GeoPoint } from '../geo';
import type { Ofp } from './ofp';
import { METERS_PER_NAUTICAL_MILE } from '../units';

/**
 * Flight plan (docs/architecture/04-domain-model.md §6.6, FR-NAV-09). Part of the shared kernel:
 * navigation, VNAV (Phase 6) and briefings (Phase 12) all read it.
 *
 * The plan crosses the wire unchanged (server → tablet), so quantities are plain numbers with a
 * unit suffix (`distanceNm`, `altitudeFt`), as for the airport model.
 */
/** `fms`: read live from the aircraft's FMS (ADR-0012); the others are imported. */
export type FlightPlanSource = 'simbrief' | 'planFile' | 'fms';

/** Phase of flight a leg belongs to, as an FMS F-PLN page groups them. */
export type LegSegment =
  | 'sid'
  | 'enroute'
  | 'star'
  | 'approach'
  | 'destination'
  /** Flown only on a go-around: not part of the distance to destination. */
  | 'missedApproach';

export type WaypointKind = 'airport' | 'fix' | 'navaid' | 'latLon';

/** Altitude and speed restrictions at a waypoint (as charted, or from the FMS). */
export type Constraint =
  | { readonly kind: 'altAt'; readonly altitudeFt: number }
  | { readonly kind: 'altAtOrAbove'; readonly altitudeFt: number }
  | { readonly kind: 'altAtOrBelow'; readonly altitudeFt: number }
  | { readonly kind: 'altWindow'; readonly lowerFt: number; readonly upperFt: number }
  | { readonly kind: 'speedAtOrBelow'; readonly speedKt: number }
  | { readonly kind: 'speedAt'; readonly speedKt: number }
  | { readonly kind: 'speedAtOrAbove'; readonly speedKt: number };

export interface FlightPlanWaypoint {
  readonly ident: string;
  readonly name: string | null;
  readonly kind: WaypointKind;
  readonly position: GeoPoint;
}

export interface FlightPlanLeg {
  /** The waypoint this leg flies to; the leg starts at the previous one (or the origin). */
  readonly to: FlightPlanWaypoint;
  /** Airway or procedure the leg is flown on (`UN859`, `LGL5A`); `null` for direct (`DCT`). */
  readonly via: string | null;
  readonly segment: LegSegment;
  readonly courseTrue: number;
  readonly distanceNm: number;
  /** Altitude planned at the waypoint (e.g. from the OFP), not a constraint. */
  readonly plannedAltitudeFt: number | null;
  readonly constraints: readonly Constraint[];
  /** ARINC 424 leg type (`TF`, `CA`, `FM`…) when the source knows it. */
  readonly legType: string | null;
  /** A flight plan discontinuity follows this leg: the route is not continuous after it. */
  readonly discontinuityAfter: boolean;
  /** The constraints were entered by the pilot rather than published. */
  readonly pilotEntered: boolean;
}

export interface FlightPlanAirport {
  readonly icao: string;
  readonly name: string | null;
  readonly position: GeoPoint;
  /** Planned runway (`27L`), when known. */
  readonly runway: string | null;
  /**
   * Threshold of that runway, when its position is known (from the FMS, or looked up in the
   * airport data). The route starts (origin) or ends (destination) there rather than at the
   * airport reference point.
   */
  readonly runwayThreshold: GeoPoint | null;
  readonly elevationFt: number | null;
}

/** As sources provide it: the runway threshold is optional. */
export type FlightPlanAirportInput = Omit<FlightPlanAirport, 'runwayThreshold'> & {
  readonly runwayThreshold?: GeoPoint | null;
};

/** Points of the planned vertical profile (used by VNAV in Phase 6). */
export interface ProfileMarker {
  readonly kind: 'toc' | 'tod';
  readonly position: GeoPoint;
  readonly distanceFromOriginNm: number;
}

/**
 * The load the flight was planned with (SimBrief OFP), in kg: prefills the loadsheet (Phase 10).
 * Passenger mass excludes the baggage, which is loaded in the holds.
 */
export interface PlannedLoad {
  readonly passengers: number;
  readonly passengerMassKg: number;
  readonly baggageMassKg: number;
  /** Cargo besides the passengers' baggage. */
  readonly freightKg: number;
  readonly blockFuelKg: number;
  readonly taxiFuelKg: number;
  readonly tripFuelKg: number;
}

export interface FlightPlan {
  readonly id: string;
  readonly source: FlightPlanSource;
  /** When it was imported (ms since epoch). */
  readonly importedAt: number;
  readonly callsign: string | null;
  readonly origin: FlightPlanAirport;
  readonly destination: FlightPlanAirport;
  readonly alternate: FlightPlanAirport | null;
  readonly cruiseAltitudeFt: number | null;
  /** Route string as filed (`LGL5A LGL UN859 ... DCT`). */
  readonly route: string;
  readonly sid: string | null;
  readonly star: string | null;
  readonly approach: string | null;
  readonly legs: readonly FlightPlanLeg[];
  /** Origin to destination, without the missed approach. */
  readonly totalDistanceNm: number;
  readonly markers: readonly ProfileMarker[];
  /** FMS only: a temporary revision is waiting to be inserted (not shown until it is). */
  readonly pendingRevision: boolean;
  /** `null` when the source has no load figures. */
  readonly plannedLoad: PlannedLoad | null;
  /** OFP figures for the viewer and briefings (SimBrief only); `null` otherwise. */
  readonly ofp: Ofp | null;
}

export interface FlightPlanWaypointInput extends FlightPlanWaypoint {
  readonly via: string | null;
  readonly segment: LegSegment;
  readonly plannedAltitudeFt: number | null;
  readonly constraints?: readonly Constraint[];
  readonly legType?: string | null;
  readonly discontinuityAfter?: boolean;
  readonly pilotEntered?: boolean;
}

export interface FlightPlanInput {
  readonly id: string;
  readonly source: FlightPlanSource;
  readonly importedAt: number;
  readonly callsign: string | null;
  readonly origin: FlightPlanAirportInput;
  readonly destination: FlightPlanAirportInput;
  readonly alternate: FlightPlanAirportInput | null;
  readonly cruiseAltitudeFt: number | null;
  readonly route: string;
  readonly approach: string | null;
  /** Procedure names when the source states them (otherwise taken from the first leg's `via`). */
  readonly sid?: string | null;
  readonly star?: string | null;
  /** En-route waypoints, in order, without the origin; ending at the destination airport. */
  readonly waypoints: readonly FlightPlanWaypointInput[];
  readonly markers?: readonly { readonly kind: 'toc' | 'tod'; readonly position: GeoPoint }[];
  readonly pendingRevision?: boolean;
  readonly plannedLoad?: PlannedLoad | null;
  readonly ofp?: Ofp | null;
}

const round1 = (value: number): number => Math.round(value * 10) / 10;

/** The procedure name of the first leg in `segment`, e.g. the SID `LGL5A`. */
function procedureOf(legs: readonly FlightPlanLeg[], segment: LegSegment): string | null {
  return legs.find((leg) => leg.segment === segment && leg.via !== null)?.via ?? null;
}

/**
 * Builds the plan from a source's waypoints: computes each leg's course and length (great
 * circle from the previous waypoint, the first from the origin), names the SID and STAR, and
 * places the profile markers by distance from the origin. Pure and deterministic.
 */
const airportOf = (input: FlightPlanAirportInput): FlightPlanAirport => ({
  ...input,
  runwayThreshold: input.runwayThreshold ?? null,
});

/** Where the route starts: the departure runway threshold when known, else the airport. */
export const routeStart = (origin: FlightPlanAirportInput): GeoPoint =>
  origin.runwayThreshold ?? origin.position;

export function buildFlightPlan(input: FlightPlanInput): FlightPlan {
  const origin = airportOf(input.origin);
  const legs: FlightPlanLeg[] = [];
  let from = routeStart(origin);
  for (const waypoint of input.waypoints) {
    const distanceNm = distanceBetween(from, waypoint.position) / METERS_PER_NAUTICAL_MILE;
    legs.push({
      to: {
        ident: waypoint.ident,
        name: waypoint.name,
        kind: waypoint.kind,
        position: waypoint.position,
      },
      via: waypoint.via,
      segment: waypoint.segment,
      courseTrue: distanceNm > 0 ? Math.round(initialBearing(from, waypoint.position)) % 360 : 0,
      distanceNm: round1(distanceNm),
      plannedAltitudeFt: waypoint.plannedAltitudeFt,
      constraints: waypoint.constraints ?? [],
      legType: waypoint.legType ?? null,
      discontinuityAfter: waypoint.discontinuityAfter ?? false,
      pilotEntered: waypoint.pilotEntered ?? false,
    });
    from = waypoint.position;
  }
  const totalDistanceNm = round1(
    legs
      .filter((leg) => leg.segment !== 'missedApproach')
      .reduce((total, leg) => total + leg.distanceNm, 0),
  );

  const markers: ProfileMarker[] = (input.markers ?? []).map((marker) => ({
    ...marker,
    distanceFromOriginNm: round1(distanceAlongPlan(routeStart(origin), legs, marker.position)),
  }));

  return {
    id: input.id,
    source: input.source,
    importedAt: input.importedAt,
    callsign: input.callsign,
    origin,
    destination: airportOf(input.destination),
    alternate: input.alternate ? airportOf(input.alternate) : null,
    cruiseAltitudeFt: input.cruiseAltitudeFt,
    route: input.route,
    sid: input.sid !== undefined ? input.sid : procedureOf(legs, 'sid'),
    star: input.star !== undefined ? input.star : procedureOf(legs, 'star'),
    approach: input.approach,
    legs,
    totalDistanceNm,
    markers,
    pendingRevision: input.pendingRevision ?? false,
    plannedLoad: input.plannedLoad ?? null,
    ofp: input.ofp ?? null,
  };
}

/** Distance from the origin along the plan to `point`, projected onto the leg it is closest to. */
function distanceAlongPlan(
  origin: GeoPoint,
  legs: readonly FlightPlanLeg[],
  point: GeoPoint,
): number {
  let best = { offTrack: Infinity, along: 0 };
  let before = 0;
  let from = origin;
  for (const leg of legs) {
    const { crossTrack, alongTrack } = trackPosition(from, leg.to.position, point);
    const alongNm = Math.max(0, Math.min(leg.distanceNm, alongTrack / METERS_PER_NAUTICAL_MILE));
    const offTrack = Math.abs(crossTrack) / METERS_PER_NAUTICAL_MILE;
    const outside = alongTrack < 0 || alongTrack / METERS_PER_NAUTICAL_MILE > leg.distanceNm;
    const score = offTrack + (outside ? 1_000 : 0);
    if (score < best.offTrack) best = { offTrack: score, along: before + alongNm };
    before += leg.distanceNm;
    from = leg.to.position;
  }
  return best.along;
}

/** Start of leg `index`: the previous waypoint, or the origin for the first leg. */
export function legStart(plan: Pick<FlightPlan, 'origin' | 'legs'>, index: number): GeoPoint {
  return index <= 0
    ? routeStart(plan.origin)
    : (plan.legs[index - 1]?.to.position ?? routeStart(plan.origin));
}
