import type { AircraftState, DetectedAircraft, FlightPlanProgress } from '@remote-cockpit/domain';
import type {
  AircraftIdentityDto,
  AircraftStateDto,
  FlightPlanProgressDto,
} from '@remote-cockpit/shared';

/** Domain → wire mappers. Branded units become plain numbers only here, at the edge. */
export function toAircraftIdentityDto(aircraft: DetectedAircraft | null): AircraftIdentityDto {
  if (!aircraft) return null;
  return {
    typeId: aircraft.identity.typeId,
    title: aircraft.identity.title,
    capabilities: [...aircraft.capabilities.capabilities].sort(),
  };
}

export function toAircraftStateDto(state: AircraftState | null): AircraftStateDto {
  if (!state) return null;
  const p = state.position;
  return {
    sampledAt: Math.round(state.sampledAt),
    position: {
      lat: p.position.lat,
      lon: p.position.lon,
      altitudeMsl: p.altitudeMsl,
      indicatedAltitude: p.indicatedAltitude,
      heading: p.heading,
      track: p.track,
      groundSpeed: p.groundSpeed,
      indicatedAirspeed: p.indicatedAirspeed,
      verticalSpeed: p.verticalSpeed,
      onGround: p.onGround,
    },
  };
}

export function toFlightPlanProgressDto(
  planId: string | null,
  progress: FlightPlanProgress | null,
): FlightPlanProgressDto {
  return planId && progress ? { planId, ...progress } : null;
}
