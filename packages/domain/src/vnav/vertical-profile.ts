import { err, ok, type Result } from '@remote-cockpit/shared';
import { destinationPoint, initialBearing, toRadians, type GeoPoint } from '../geo';
import {
  legStart,
  type Constraint,
  type FlightPlan,
  type FlightPlanLeg,
  type FlightPlanSource,
} from '../flight-plan';
import {
  feet,
  nauticalMiles,
  nauticalMilesToMeters,
  type Feet,
  type NauticalMiles,
} from '../units';
import { A320_VNAV_PERFORMANCE, feetPerNm, type VnavPerformance } from './performance';

/**
 * Vertical profile calculator (FR-NAV-10, ADR-0013): the climb and descent path the aircraft is
 * predicted to fly along the plan, with top of climb (TOC), top of descent (TOD) and bottom of
 * descent (BOD, where the final approach starts). Pure and deterministic.
 *
 * The profile is a function of the distance flown from the origin, along the plan's legs (the
 * same distance the sequencer uses). It is built on a 0.1 NM grid:
 * - **climb**, forward from the departure runway: climb gradient per altitude band, a level
 *   acceleration segment at the speed limit altitude, levelling off below "at or below" climb
 *   constraints until the waypoint is passed;
 * - **descent**, backward from the destination threshold: 3° final approach up to the approach
 *   fix altitude (BOD), a level intermediate approach, then the idle descent per band with a
 *   deceleration at the speed limit altitude, clamped by "at or below" constraints (an earlier
 *   descent, then level until the idle path is met), and raised by "at or above" constraints;
 * - the flown profile is the lower of the two, capped at the cruise altitude.
 * Results are **advisory** (`source: 'computed'`); the aircraft FMS stays the authority.
 */
export type AltitudeConstraint = Extract<
  Constraint,
  { readonly kind: 'altAt' | 'altAtOrAbove' | 'altAtOrBelow' | 'altWindow' }
>;

export interface ProfilePoint {
  readonly distanceFromOriginNm: NauticalMiles;
  readonly altitudeFt: Feet;
}

export type VerticalMarkerKind = 'toc' | 'tod' | 'bod';

export interface VerticalMarker {
  readonly kind: VerticalMarkerKind;
  readonly distanceFromOriginNm: NauticalMiles;
  readonly altitudeFt: Feet;
  readonly position: GeoPoint;
}

export interface ConstraintPrediction {
  readonly legIndex: number;
  readonly ident: string;
  readonly phase: 'climb' | 'descent';
  readonly constraint: AltitudeConstraint;
  readonly distanceFromOriginNm: NauticalMiles;
  readonly predictedAltitudeFt: Feet;
  /** The predicted path meets the constraint (within 100 ft). */
  readonly met: boolean;
}

/** The TOC/TOD the plan's source computed (the FMS, or SimBrief), to compare against. */
export interface ProfileReference {
  readonly source: FlightPlanSource;
  readonly tocDistanceFromOriginNm: NauticalMiles | null;
  readonly todDistanceFromOriginNm: NauticalMiles | null;
  /** Computed minus reference TOD: positive when the computed TOD is later. */
  readonly todDeltaNm: NauticalMiles | null;
  readonly todWithinTolerance: boolean | null;
}

export interface VerticalProfile {
  readonly planId: string;
  readonly source: 'computed';
  readonly cruiseAltitudeFt: Feet;
  /** `false` on a route too short to reach the cruise altitude: TOC and TOD coincide. */
  readonly cruiseReached: boolean;
  readonly totalDistanceNm: NauticalMiles;
  /** Break points of the path (linear in between), from the origin to the destination. */
  readonly points: readonly ProfilePoint[];
  readonly toc: VerticalMarker;
  readonly tod: VerticalMarker;
  readonly bod: VerticalMarker;
  readonly constraints: readonly ConstraintPrediction[];
  readonly reference: ProfileReference | null;
}

export type VerticalProfileError =
  { readonly kind: 'noRoute' } | { readonly kind: 'noCruiseAltitude' };

/** Phase 6 exit criterion: the computed TOD within ±2 NM of the FMS TOD. */
export const TOD_TOLERANCE_NM = nauticalMiles(2);

const STEP_NM = 0.1;
const FEET_PER_NM = 6_076.12;
/** Approach fixes further than this from the threshold are not the final approach fix. */
const MAX_FINAL_APPROACH_NM = 15;
const CONSTRAINT_TOLERANCE_FT = 100;
/** Steepest geometric descent after an "at or above" constraint, ~4.7° (speedbrakes). */
const MAX_GEOMETRIC_FT_PER_NM = 500;

const round1 = (value: number): number => Math.round(value * 10) / 10;

export const isAltitudeConstraint = (c: Constraint): c is AltitudeConstraint =>
  c.kind === 'altAt' ||
  c.kind === 'altAtOrAbove' ||
  c.kind === 'altAtOrBelow' ||
  c.kind === 'altWindow';

/** Highest altitude allowed at the waypoint, if any. */
export function upperLimitFt(c: AltitudeConstraint): number | null {
  switch (c.kind) {
    case 'altAt':
    case 'altAtOrBelow':
      return c.altitudeFt;
    case 'altWindow':
      return c.upperFt;
    case 'altAtOrAbove':
      return null;
  }
}

/** Lowest altitude allowed at the waypoint, if any. */
export function lowerLimitFt(c: AltitudeConstraint): number | null {
  switch (c.kind) {
    case 'altAt':
    case 'altAtOrAbove':
      return c.altitudeFt;
    case 'altWindow':
      return c.lowerFt;
    case 'altAtOrBelow':
      return null;
  }
}

interface RouteLeg {
  readonly index: number;
  readonly leg: FlightPlanLeg;
  /** Distance from the origin to the leg's waypoint. */
  readonly endNm: number;
}

/** Legs up to the destination (the missed approach is not part of the profile). */
function routeLegs(plan: FlightPlan): RouteLeg[] {
  const legs: RouteLeg[] = [];
  let total = 0;
  plan.legs.forEach((leg, index) => {
    if (leg.segment === 'missedApproach') return;
    total += leg.distanceNm;
    legs.push({ index, leg, endNm: total });
  });
  return legs;
}

/** Point at `distanceNm` along the plan from the origin (clamped to the route). */
export function positionAlongPlan(plan: FlightPlan, distanceNm: number): GeoPoint {
  let before = 0;
  const legs = routeLegs(plan);
  for (const { index, leg, endNm } of legs) {
    if (distanceNm <= endNm || index === legs.at(-1)?.index) {
      const from = legStart(plan, index);
      const along = Math.max(0, Math.min(leg.distanceNm, distanceNm - before));
      if (leg.distanceNm <= 0 || along >= leg.distanceNm) return leg.to.position;
      return destinationPoint(
        from,
        initialBearing(from, leg.to.position),
        nauticalMilesToMeters(nauticalMiles(along)),
      );
    }
    before = endNm;
  }
  return legStart(plan, 0);
}

interface Grid {
  readonly d: readonly number[];
  /** Grid index nearest to a distance. */
  index(distanceNm: number): number;
}

function makeGrid(totalNm: number): Grid {
  const n = Math.max(1, Math.ceil(totalNm / STEP_NM - 1e-9));
  const d = Array.from({ length: n + 1 }, (_, k) => Math.min(k * STEP_NM, totalNm));
  return {
    d,
    index: (distanceNm) => Math.max(0, Math.min(n, Math.round(distanceNm / STEP_NM))),
  };
}

interface PlacedConstraint {
  readonly route: RouteLeg;
  readonly constraint: AltitudeConstraint;
  readonly phase: 'climb' | 'descent';
  readonly k: number;
}

function placeConstraints(
  legs: readonly RouteLeg[],
  totalNm: number,
  grid: Grid,
): PlacedConstraint[] {
  const placed: PlacedConstraint[] = [];
  for (const route of legs) {
    const { segment } = route.leg;
    const phase =
      segment === 'sid' || (segment === 'enroute' && route.endNm < totalNm / 2)
        ? 'climb'
        : 'descent';
    for (const constraint of route.leg.constraints)
      if (isAltitudeConstraint(constraint))
        placed.push({ route, constraint, phase, k: grid.index(route.endNm) });
  }
  return placed;
}

function climbPath(
  grid: Grid,
  originFt: number,
  cruiseFt: number,
  constraints: readonly PlacedConstraint[],
  perf: VnavPerformance,
): number[] {
  const n = grid.d.length - 1;
  // Ceiling at each point: the lowest "at or below" climb constraint not yet passed.
  const ceiling = new Array<number>(n + 1).fill(cruiseFt);
  for (const c of constraints) {
    const upper = c.phase === 'climb' ? upperLimitFt(c.constraint) : null;
    if (upper !== null)
      for (let k = 0; k <= c.k; k += 1) ceiling[k] = Math.min(ceiling[k] ?? cruiseFt, upper);
  }
  const path = [originFt];
  let alt = originFt;
  let accelerationLeft: number = perf.climbAccelerationNm;
  for (let k = 1; k <= n; k += 1) {
    const ds = (grid.d[k] ?? 0) - (grid.d[k - 1] ?? 0);
    const limit = perf.speedLimitAltitudeFt;
    let next: number;
    if (alt >= limit && accelerationLeft > 0) {
      accelerationLeft -= ds;
      next = alt;
    } else {
      next = alt + feetPerNm(perf.climb, alt) * ds;
      if (alt < limit && next > limit && accelerationLeft > 0) next = limit;
    }
    alt = Math.max(alt, Math.min(next, ceiling[k] ?? cruiseFt, cruiseFt));
    path.push(alt);
  }
  return path;
}

interface DescentPath {
  readonly path: number[];
  readonly bodNm: number;
}

function descentPath(
  grid: Grid,
  thresholdFt: number,
  approachFixFt: number,
  cruiseFt: number,
  constraints: readonly PlacedConstraint[],
  perf: VnavPerformance,
): DescentPath {
  const n = grid.d.length - 1;
  const upperAt = new Array<number>(n + 1).fill(Infinity);
  const lowerAt = new Array<number>(n + 1).fill(-Infinity);
  for (const c of constraints) {
    if (c.phase !== 'descent') continue;
    const upper = upperLimitFt(c.constraint);
    const lower = lowerLimitFt(c.constraint);
    if (upper !== null) upperAt[c.k] = Math.min(upperAt[c.k] ?? Infinity, upper);
    if (lower !== null) lowerAt[c.k] = Math.max(lowerAt[c.k] ?? -Infinity, lower);
  }

  // Backward from the threshold: final approach, level intermediate approach, idle descent.
  const glide = Math.tan(toRadians(perf.finalApproachAngleDeg)) * FEET_PER_NM;
  const path = new Array<number>(n + 1).fill(cruiseFt);
  let stage: 'final' | 'level' | 'idle' = 'final';
  let alt = thresholdFt;
  let levelLeft: number = perf.approachLevelNm;
  let decelerationLeft: number = perf.descentDecelerationNm;
  let bodNm = grid.d[n] ?? 0;
  path[n] = alt;
  for (let k = n - 1; k >= 0; k -= 1) {
    const ds = (grid.d[k + 1] ?? 0) - (grid.d[k] ?? 0);
    if (stage === 'final') {
      alt += glide * ds;
      if (alt >= approachFixFt) {
        alt = approachFixFt;
        stage = 'level';
        bodNm = grid.d[k] ?? 0;
      }
    } else if (stage === 'level') {
      levelLeft -= ds;
      if (levelLeft <= 0) stage = 'idle';
    } else {
      const limit = perf.speedLimitAltitudeFt;
      if (alt >= limit && decelerationLeft > 0) decelerationLeft -= ds;
      else {
        const next = alt + feetPerNm(perf.descent, alt) * ds;
        alt = alt < limit && next > limit && decelerationLeft > 0 ? limit : next;
      }
    }
    alt = Math.min(alt, cruiseFt, upperAt[k] ?? Infinity);
    path[k] = alt;
  }
  // Flown forward the path never climbs: after a constraint forced an early descent, level
  // flight until the idle path is met.
  for (let k = 1; k <= n; k += 1) path[k] = Math.min(path[k] ?? 0, path[k - 1] ?? 0);
  // "At or above": stay at or above it until the waypoint, then descend geometrically.
  let floor = -Infinity;
  for (let k = n; k >= 0; k -= 1) {
    floor = Math.max(floor, (lowerAt[k] ?? -Infinity) - CONSTRAINT_TOLERANCE_FT);
    path[k] = Math.max(path[k] ?? 0, Math.min(floor, cruiseFt));
  }
  floor = -Infinity;
  for (let k = 0; k <= n; k += 1) {
    const ds = k > 0 ? (grid.d[k] ?? 0) - (grid.d[k - 1] ?? 0) : 0;
    floor = Math.max(
      floor - MAX_GEOMETRIC_FT_PER_NM * ds,
      (lowerAt[k] ?? -Infinity) - CONSTRAINT_TOLERANCE_FT,
    );
    path[k] = Math.max(path[k] ?? 0, Math.min(floor, cruiseFt));
  }
  return { path, bodNm };
}

/** Break points only: drops grid points where the gradient does not change. */
function simplify(grid: Grid, path: readonly number[]): ProfilePoint[] {
  const point = (k: number): ProfilePoint => ({
    distanceFromOriginNm: nauticalMiles(round1(grid.d[k] ?? 0)),
    altitudeFt: feet(Math.round(path[k] ?? 0)),
  });
  const n = path.length - 1;
  const points = [point(0)];
  const slope = (a: number, b: number): number => {
    const ds = (grid.d[b] ?? 0) - (grid.d[a] ?? 0);
    return ds > 0 ? ((path[b] ?? 0) - (path[a] ?? 0)) / ds : 0;
  };
  for (let k = 1; k < n; k += 1)
    if (Math.abs(slope(k, k + 1) - slope(k - 1, k)) > 1) points.push(point(k));
  points.push(point(n));
  return points;
}

function interpolate(grid: Grid, path: readonly number[], distanceNm: number): number {
  const k = Math.floor(distanceNm / STEP_NM);
  const a = path[Math.max(0, Math.min(path.length - 1, k))] ?? 0;
  const b = path[Math.max(0, Math.min(path.length - 1, k + 1))] ?? a;
  const d0 = grid.d[Math.max(0, Math.min(path.length - 1, k))] ?? 0;
  const frac = Math.max(0, Math.min(1, (distanceNm - d0) / STEP_NM));
  return a + (b - a) * frac;
}

/** Altitude of the profile at a distance from the origin (linear between break points). */
export function altitudeOnProfile(
  profile: Pick<VerticalProfile, 'points'>,
  distanceFromOriginNm: number,
): Feet {
  const { points } = profile;
  const first = points[0];
  if (!first) return feet(0);
  if (distanceFromOriginNm <= first.distanceFromOriginNm) return first.altitudeFt;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    if (!a || !b || distanceFromOriginNm > b.distanceFromOriginNm) continue;
    const span = b.distanceFromOriginNm - a.distanceFromOriginNm;
    const frac = span > 0 ? (distanceFromOriginNm - a.distanceFromOriginNm) / span : 1;
    return feet(a.altitudeFt + (b.altitudeFt - a.altitudeFt) * frac);
  }
  return points.at(-1)?.altitudeFt ?? first.altitudeFt;
}

function referenceOf(plan: FlightPlan, todNm: number): ProfileReference | null {
  const toc = plan.markers.find((m) => m.kind === 'toc');
  const tod = plan.markers.find((m) => m.kind === 'tod');
  if (!toc && !tod) return null;
  const delta = tod ? round1(todNm - tod.distanceFromOriginNm) : null;
  return {
    source: plan.source,
    tocDistanceFromOriginNm: toc ? nauticalMiles(toc.distanceFromOriginNm) : null,
    todDistanceFromOriginNm: tod ? nauticalMiles(tod.distanceFromOriginNm) : null,
    todDeltaNm: delta === null ? null : nauticalMiles(delta),
    todWithinTolerance: delta === null ? null : Math.abs(delta) <= TOD_TOLERANCE_NM,
  };
}

/** Cruise altitude: as planned, else the highest planned altitude of the route. */
function cruiseOf(plan: FlightPlan): number | null {
  if (plan.cruiseAltitudeFt !== null && plan.cruiseAltitudeFt > 0) return plan.cruiseAltitudeFt;
  const planned = plan.legs.flatMap((l) =>
    l.plannedAltitudeFt === null ? [] : [l.plannedAltitudeFt],
  );
  return planned.length > 0 ? Math.max(...planned) : null;
}

/**
 * Runway elevation and threshold crossing altitude. The FMS gives no airport elevation, but
 * its runway leg carries an "at" constraint at the threshold crossing altitude.
 */
function destinationAltitudes(
  plan: FlightPlan,
  legs: readonly RouteLeg[],
  perf: VnavPerformance,
): { elevationFt: number; thresholdFt: number } {
  const known = plan.destination.elevationFt;
  if (known !== null)
    return { elevationFt: known, thresholdFt: known + perf.thresholdCrossingHeightFt };
  const runway = legs.at(-1)?.leg.constraints.find((c) => c.kind === 'altAt');
  const thresholdFt = runway?.kind === 'altAt' ? runway.altitudeFt : perf.thresholdCrossingHeightFt;
  return { elevationFt: thresholdFt - perf.thresholdCrossingHeightFt, thresholdFt };
}

/** Altitude where the final approach starts: the final approach fix, else a 3,000 ft gate. */
function approachFixAltitude(
  placed: readonly PlacedConstraint[],
  totalNm: number,
  thresholdFt: number,
  elevationFt: number,
  perf: VnavPerformance,
): number {
  const candidates = placed.flatMap((c) => {
    const toGo = totalNm - c.route.endNm;
    const lower = lowerLimitFt(c.constraint);
    return c.route.leg.segment === 'approach' &&
      lower !== null &&
      lower > thresholdFt &&
      toGo > 0.5 &&
      toGo <= MAX_FINAL_APPROACH_NM
      ? [lower]
      : [];
  });
  return candidates.length > 0 ? Math.max(...candidates) : elevationFt + perf.finalApproachHeightFt;
}

export function computeVerticalProfile(
  plan: FlightPlan,
  perf: VnavPerformance = A320_VNAV_PERFORMANCE,
): Result<VerticalProfile, VerticalProfileError> {
  const legs = routeLegs(plan);
  const totalNm = legs.at(-1)?.endNm ?? 0;
  if (totalNm < 1) return err({ kind: 'noRoute' });
  const cruiseFt = cruiseOf(plan);
  if (cruiseFt === null) return err({ kind: 'noCruiseAltitude' });

  const grid = makeGrid(totalNm);
  const placed = placeConstraints(legs, totalNm, grid);
  const originFt = plan.origin.elevationFt ?? 0;
  const { elevationFt, thresholdFt } = destinationAltitudes(plan, legs, perf);
  const approachFixFt = Math.min(
    cruiseFt,
    approachFixAltitude(placed, totalNm, thresholdFt, elevationFt, perf),
  );

  const climb = climbPath(grid, originFt, cruiseFt, placed, perf);
  const descent = descentPath(grid, thresholdFt, approachFixFt, cruiseFt, placed, perf);
  const path = climb.map((c, k) => Math.min(c, descent.path[k] ?? c));

  const top = Math.max(...path);
  const cruiseReached = top >= cruiseFt - 1;
  const level = cruiseReached ? cruiseFt - 1 : top;
  const tocK = path.findIndex((alt) => alt >= level);
  const todK = path.length - 1 - [...path].reverse().findIndex((alt) => alt >= level);

  const marker = (kind: VerticalMarkerKind, distanceNm: number): VerticalMarker => ({
    kind,
    distanceFromOriginNm: nauticalMiles(round1(distanceNm)),
    altitudeFt: feet(Math.round(interpolate(grid, path, distanceNm))),
    position: positionAlongPlan(plan, distanceNm),
  });
  const todNm = grid.d[todK] ?? 0;
  const bodNm = Math.max(todNm, descent.bodNm);

  return ok({
    planId: plan.id,
    source: 'computed',
    cruiseAltitudeFt: feet(cruiseFt),
    cruiseReached,
    totalDistanceNm: nauticalMiles(round1(totalNm)),
    points: simplify(grid, path),
    toc: marker('toc', grid.d[tocK] ?? 0),
    tod: marker('tod', todNm),
    bod: marker('bod', bodNm),
    constraints: placed.map((c) => {
      const predicted = interpolate(grid, path, c.route.endNm);
      const upper = upperLimitFt(c.constraint) ?? Infinity;
      const lower = lowerLimitFt(c.constraint) ?? -Infinity;
      return {
        legIndex: c.route.index,
        ident: c.route.leg.to.ident,
        phase: c.phase,
        constraint: c.constraint,
        distanceFromOriginNm: nauticalMiles(round1(c.route.endNm)),
        predictedAltitudeFt: feet(Math.round(predicted)),
        met:
          predicted <= upper + CONSTRAINT_TOLERANCE_FT &&
          predicted >= lower - CONSTRAINT_TOLERANCE_FT,
      };
    }),
    reference: referenceOf(plan, todNm),
  });
}
