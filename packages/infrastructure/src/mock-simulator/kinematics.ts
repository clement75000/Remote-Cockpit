import { LFPG_START, type ScenarioSegment } from './scenario';

/** Plain-number kinematic state; converted to branded domain units at the provider boundary. */
export interface KinematicState {
  readonly lat: number;
  readonly lon: number;
  readonly altitudeFt: number;
  readonly headingDeg: number;
  readonly groundSpeedKt: number;
  readonly verticalSpeedFpm: number;
  readonly onGround: boolean;
}

export const initialKinematicState = (): KinematicState => ({
  lat: LFPG_START.lat,
  lon: LFPG_START.lon,
  altitudeFt: LFPG_START.altitudeFt,
  headingDeg: LFPG_START.headingDeg,
  groundSpeedKt: 0,
  verticalSpeedFpm: 0,
  onGround: true,
});

const ACCELERATION_KT_PER_S = 4;
const DEG_PER_NM_LAT = 1 / 60;

/** Advances the state by `dtS` seconds towards the segment targets (flat-earth, small steps). */
export function step(state: KinematicState, segment: ScenarioSegment, dtS: number): KinematicState {
  const speedDelta = segment.targetGroundSpeedKt - state.groundSpeedKt;
  const maxDelta = ACCELERATION_KT_PER_S * dtS;
  const groundSpeedKt = state.groundSpeedKt + Math.max(-maxDelta, Math.min(maxDelta, speedDelta));
  const headingDeg = (((state.headingDeg + segment.turnRateDegPerS * dtS) % 360) + 360) % 360;

  const distanceNm = (groundSpeedKt / 3600) * dtS;
  const headingRad = (headingDeg * Math.PI) / 180;
  const lat = state.lat + distanceNm * Math.cos(headingRad) * DEG_PER_NM_LAT;
  const lon =
    state.lon +
    (distanceNm * Math.sin(headingRad) * DEG_PER_NM_LAT) / Math.cos((state.lat * Math.PI) / 180);

  const verticalSpeedFpm = segment.onGround ? 0 : segment.verticalSpeedFpm;
  const altitudeFt = Math.max(
    LFPG_START.altitudeFt,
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
  };
}
