import {
  degreesTrue,
  feet,
  feetPerMinute,
  knots,
  timestamp,
  type AircraftCapabilities,
  type AircraftState,
  type DetectedAircraft,
  type PositionState,
} from '@remote-cockpit/domain';

/** A parked A32NX at LFPG stand area. Override any field for a specific test. */
export function sampleAircraftState(
  overrides: { readonly sampledAt?: number; readonly position?: Partial<PositionState> } = {},
): AircraftState {
  return {
    identity: { typeId: 'FBW_A32NX', title: 'FlyByWire A320neo (LEAP)' },
    sampledAt: timestamp(overrides.sampledAt ?? 0),
    position: {
      position: { lat: 49.0097, lon: 2.5479 },
      altitudeMsl: feet(392),
      indicatedAltitude: feet(392),
      heading: degreesTrue(270),
      track: degreesTrue(270),
      groundSpeed: knots(0),
      indicatedAirspeed: knots(0),
      verticalSpeed: feetPerMinute(0),
      onGround: true,
      ...overrides.position,
    },
  };
}

export const sampleA32nxCapabilities = (): AircraftCapabilities => ({
  aircraftType: 'FBW_A32NX',
  capabilities: new Set(['fcu', 'autopilot', 'lighting', 'mcdu']),
});

export const sampleDetectedA32nx = (): DetectedAircraft => ({
  identity: { typeId: 'FBW_A32NX', title: 'FlyByWire A320neo (LEAP)' },
  capabilities: sampleA32nxCapabilities(),
});
