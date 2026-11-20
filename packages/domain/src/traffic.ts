import type { GeoPoint } from './geo';

/**
 * Other aircraft around the user (AI and multiplayer traffic from the simulator now; online
 * network traffic in Phase 9). Plain unit-suffixed numbers: it crosses the wire unchanged.
 */
export interface TrafficTarget {
  /** Stable while the aircraft exists (simulator object id, network callsign…). */
  readonly id: string;
  /** Callsign (`AFR1234`) or registration; `null` when unknown. */
  readonly callsign: string | null;
  /** Aircraft type or model (`A320`), when known. */
  readonly aircraftType: string | null;
  readonly position: GeoPoint;
  readonly altitudeFt: number;
  readonly headingTrue: number;
  readonly groundSpeedKt: number;
  readonly verticalSpeedFpm: number;
  readonly onGround: boolean;
  readonly source: 'simulator' | 'network';
}

/** Vertical trend shown next to a target, as on a TCAS display (≥ 500 ft/min). */
export const TRAFFIC_TREND_FPM = 500;

/**
 * TCAS-style relative altitude: hundreds of feet with a sign (`+05`, `-12`, `00`) and an arrow
 * when the target climbs or descends at 500 ft/min or more.
 */
export function relativeAltitudeLabel(target: TrafficTarget, ownAltitudeFt: number): string {
  const hundreds = Math.round((target.altitudeFt - ownAltitudeFt) / 100);
  const magnitude = String(Math.min(99, Math.abs(hundreds))).padStart(2, '0');
  const sign = hundreds > 0 ? '+' : hundreds < 0 ? '-' : '';
  const trend =
    target.verticalSpeedFpm >= TRAFFIC_TREND_FPM
      ? '↑'
      : target.verticalSpeedFpm <= -TRAFFIC_TREND_FPM
        ? '↓'
        : '';
  return `${sign}${magnitude}${trend}`;
}
