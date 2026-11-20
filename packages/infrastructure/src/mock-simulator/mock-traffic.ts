import {
  destinationPoint,
  initialBearing,
  meters,
  type GeoPoint,
  type TrafficTarget,
} from '@remote-cockpit/domain';
import { LFPG_MOCK_DEPARTURE } from './lfpg-departure';

/**
 * Synthetic traffic around Paris-CDG for the Mock provider (dev, demos, e2e): an arrival on a 3°
 * approach to 27L, an aircraft in a holding pattern east of the field and one taxiing near the
 * mock stand. Deterministic: a pure function of the elapsed time.
 */
const NM = 1852;
const KT_TO_MPS = NM / 3600;
const ELEVATION_FT = 392;

const at = (from: GeoPoint, bearing: number, nm: number): GeoPoint =>
  destinationPoint(from, bearing, meters(nm * NM));

const RUNWAY_27L = LFPG_MOCK_DEPARTURE.runway.takeoff.aligned;
const STAND = LFPG_MOCK_DEPARTURE.stand.position;
const HOLD_CENTRE = at(RUNWAY_27L, 90, 18);

/** Arrival: from 12 NM out on the extended centreline to the threshold, then again. */
function arrival(elapsedS: number): TrafficTarget {
  const speedKt = 150;
  const legS = (12 * NM) / (speedKt * KT_TO_MPS);
  const fraction = (elapsedS % legS) / legS;
  const distanceNm = 12 * (1 - fraction);
  const position = at(RUNWAY_27L, 90, distanceNm);
  return {
    id: 'mock-arrival',
    callsign: 'AFR1234',
    aircraftType: 'A320',
    position,
    altitudeFt: Math.round(ELEVATION_FT + distanceNm * 318), // 3° glide path
    headingTrue: Math.round(initialBearing(position, RUNWAY_27L)),
    groundSpeedKt: speedKt,
    verticalSpeedFpm: -800,
    onGround: false,
    source: 'simulator',
  };
}

/** Holding: a 4 NM circle at 6000 ft, 220 kt, clockwise. */
function holding(elapsedS: number): TrafficTarget {
  const speedKt = 220;
  const radiusNm = 4;
  const periodS = (2 * Math.PI * radiusNm * NM) / (speedKt * KT_TO_MPS);
  const angle = ((elapsedS % periodS) / periodS) * 360;
  return {
    id: 'mock-holding',
    callsign: 'BAW317',
    aircraftType: 'A320',
    position: at(HOLD_CENTRE, angle, radiusNm),
    altitudeFt: 6000,
    headingTrue: (angle + 90) % 360,
    groundSpeedKt: speedKt,
    verticalSpeedFpm: 0,
    onGround: false,
    source: 'simulator',
  };
}

/** Ground: taxiing on a 300 m circle next to the mock stand at 12 kt. */
function taxiing(elapsedS: number): TrafficTarget {
  const speedKt = 12;
  const radiusM = 300;
  const periodS = (2 * Math.PI * radiusM) / (speedKt * KT_TO_MPS);
  const angle = ((elapsedS % periodS) / periodS) * 360;
  const centre = destinationPoint(STAND, 180, meters(500));
  return {
    id: 'mock-taxi',
    callsign: 'F-GKXA',
    aircraftType: 'A319',
    position: destinationPoint(centre, angle, meters(radiusM)),
    altitudeFt: ELEVATION_FT,
    headingTrue: (angle + 90) % 360,
    groundSpeedKt: speedKt,
    verticalSpeedFpm: 0,
    onGround: true,
    source: 'simulator',
  };
}

export function mockTraffic(elapsedS: number): TrafficTarget[] {
  return [arrival(elapsedS), holding(elapsedS), taxiing(elapsedS)];
}
