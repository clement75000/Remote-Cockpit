import type { PositionState } from './state';

/**
 * Coarse flight regime derived from a single position sample. It needs no history, so it is
 * always consistent with what the pilot sees. The procedural `FlightPhase` (preflight, taxi-out,
 * ... taxi-in, docs §6.3) needs history and arrives with checklists in Phase 8.
 */
export type FlightRegime = 'parked' | 'taxi' | 'groundRoll' | 'climb' | 'level' | 'descent';

/** Below this ground speed the aircraft is considered stationary. */
export const PARKED_MAX_GROUND_SPEED_KT = 1;
/** Taxi speeds are well below 40 kt; above it the aircraft is on a takeoff or landing roll. */
export const TAXI_MAX_GROUND_SPEED_KT = 40;
/** Vertical speed band (fpm) treated as level flight, absorbing turbulence and small corrections. */
export const LEVEL_VERTICAL_SPEED_FPM = 500;

export function classifyFlightRegime(
  position: Pick<PositionState, 'onGround' | 'groundSpeed' | 'verticalSpeed'>,
): FlightRegime {
  if (position.onGround) {
    if (position.groundSpeed < PARKED_MAX_GROUND_SPEED_KT) return 'parked';
    return position.groundSpeed < TAXI_MAX_GROUND_SPEED_KT ? 'taxi' : 'groundRoll';
  }
  if (position.verticalSpeed > LEVEL_VERTICAL_SPEED_FPM) return 'climb';
  if (position.verticalSpeed < -LEVEL_VERTICAL_SPEED_FPM) return 'descent';
  return 'level';
}
