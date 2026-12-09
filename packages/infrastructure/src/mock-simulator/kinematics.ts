import {
  distanceBetween,
  initialBearing,
  type GeoPoint,
  METERS_PER_NAUTICAL_MILE,
  toRadians,
  wrapDegrees,
} from '@remote-cockpit/domain';
import {
  MOCK_FIELD_ELEVATION_FT,
  MOCK_SCENARIO,
  pathLength,
  scenarioStart,
  type ScenarioSegment,
} from './scenario';

/** Plain-number kinematic state; converted to branded domain units at the provider boundary. */
export interface KinematicState {
  readonly lat: number;
  readonly lon: number;
  readonly altitudeFt: number;
  readonly headingDeg: number;
  readonly groundSpeedKt: number;
  readonly verticalSpeedFpm: number;
  readonly onGround: boolean;
  /** Distance travelled along the current segment's path (ground segments). */
  readonly pathM: number;
}

export function initialKinematicState(
  scenario: readonly ScenarioSegment[] = MOCK_SCENARIO,
): KinematicState {
  const start = scenarioStart(scenario);
  return {
    lat: start.position.lat,
    lon: start.position.lon,
    altitudeFt: MOCK_FIELD_ELEVATION_FT,
    headingDeg: start.headingDeg,
    groundSpeedKt: 0,
    verticalSpeedFpm: 0,
    onGround: true,
    pathM: 0,
  };
}

const ACCELERATION_KT_PER_S = 4;
/** Taxi turns are rate-limited so the symbol turns smoothly at path corners. */
const MAX_GROUND_TURN_DEG_PER_S = 20;
const DEG_PER_NM_LAT = 1 / 60;

const lengths = new WeakMap<readonly GeoPoint[], number>();
const cachedLength = (path: readonly GeoPoint[]): number => {
  let length = lengths.get(path);
  if (length === undefined) {
    length = pathLength(path);
    lengths.set(path, length);
  }
  return length;
};

/** Point `distanceM` along a polyline, and the direction of the segment it lies on. */
function alongPath(
  path: readonly GeoPoint[],
  distanceM: number,
): { readonly point: GeoPoint; readonly bearing: number } {
  let remaining = distanceM;
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1];
    const b = path[i];
    if (!a || !b) continue;
    const segment = distanceBetween(a, b);
    if (segment === 0) continue;
    if (remaining <= segment || i === path.length - 1) {
      const f = Math.min(1, remaining / segment);
      return {
        point: { lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f },
        bearing: initialBearing(a, b),
      };
    }
    remaining -= segment;
  }
  const only = path[0] ?? { lat: 0, lon: 0 };
  return { point: only, bearing: 0 };
}

function turnToward(current: number, target: number, maxDeg: number): number {
  const delta = ((target - current + 540) % 360) - 180;
  const turned = current + Math.max(-maxDeg, Math.min(maxDeg, delta));
  return wrapDegrees(turned);
}

/** Advances the state by `dtS` seconds towards the segment targets. */
export function step(state: KinematicState, segment: ScenarioSegment, dtS: number): KinematicState {
  const speedDelta = segment.targetGroundSpeedKt - state.groundSpeedKt;
  const maxDelta = ACCELERATION_KT_PER_S * dtS;
  let groundSpeedKt = state.groundSpeedKt + Math.max(-maxDelta, Math.min(maxDelta, speedDelta));
  const distanceNm = (groundSpeedKt / 3600) * dtS;

  if (segment.path && segment.path.length >= 2) {
    // Ground: ride the path exactly, so the aircraft stays on the real taxiway centrelines.
    const length = cachedLength(segment.path);
    let pathM = state.pathM + distanceNm * METERS_PER_NAUTICAL_MILE;
    if (pathM >= length) {
      pathM = length;
      groundSpeedKt = 0; // arrived: hold position until the next segment
    }
    const { point, bearing } = alongPath(segment.path, pathM);
    return {
      lat: point.lat,
      lon: point.lon,
      altitudeFt: MOCK_FIELD_ELEVATION_FT,
      headingDeg: turnToward(state.headingDeg, bearing, MAX_GROUND_TURN_DEG_PER_S * dtS),
      groundSpeedKt,
      verticalSpeedFpm: 0,
      onGround: true,
      pathM,
    };
  }

  const headingDeg = wrapDegrees(state.headingDeg + segment.turnRateDegPerS * dtS);
  const headingRad = toRadians(headingDeg);
  const lat = state.lat + distanceNm * Math.cos(headingRad) * DEG_PER_NM_LAT;
  const lon =
    state.lon +
    (distanceNm * Math.sin(headingRad) * DEG_PER_NM_LAT) / Math.cos(toRadians(state.lat));

  const verticalSpeedFpm = segment.onGround ? 0 : segment.verticalSpeedFpm;
  const altitudeFt = Math.max(
    MOCK_FIELD_ELEVATION_FT,
    state.altitudeFt + (verticalSpeedFpm / 60) * dtS,
  );
  return {
    lat,
    lon,
    altitudeFt,
    headingDeg,
    groundSpeedKt,
    verticalSpeedFpm,
    onGround: segment.onGround,
    pathM: state.pathM,
  };
}
