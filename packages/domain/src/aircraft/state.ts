import type { GeoPoint } from '../geo';
import type { DegreesTrue, Feet, FeetPerMinute, Knots, Timestamp } from '../units';
import type { AircraftCapabilities } from './capabilities';
import type { AircraftIdentity } from './identity';

export interface PositionState {
  readonly position: GeoPoint;
  /**
   * True altitude above mean sea level (geometric). Use it for terrain, geometry and logic that
   * must not move with the baro setting; it differs from the altimeter outside ISA conditions.
   */
  readonly altitudeMsl: Feet;
  /**
   * Barometric altitude with the captain's baro setting (QNH, or STD = pressure altitude): what
   * the PFD shows. Use it for pilot readouts and anything compared with FCU, charts or ATC.
   */
  readonly indicatedAltitude: Feet;
  readonly heading: DegreesTrue;
  readonly track: DegreesTrue;
  readonly groundSpeed: Knots;
  readonly indicatedAirspeed: Knots;
  readonly verticalSpeed: FeetPerMinute;
  readonly onGround: boolean;
}

/**
 * Read model of the aircraft as sampled from the simulator. It starts with identity and position;
 * autoflight, lighting, engines etc. are added by the phases that need them (docs §6.3).
 */
export interface AircraftState {
  readonly identity: AircraftIdentity;
  readonly sampledAt: Timestamp;
  readonly position: PositionState;
}

/** An aircraft recognised by the provider: who it is and what the platform can do with it. */
export interface DetectedAircraft {
  readonly identity: AircraftIdentity;
  readonly capabilities: AircraftCapabilities;
}

/** Age threshold after which displayed values must be marked stale (NFR-04). */
export const STALE_AFTER_MS = 2_000;

export const isStale = (state: Pick<AircraftState, 'sampledAt'>, now: Timestamp): boolean =>
  now - state.sampledAt > STALE_AFTER_MS;
