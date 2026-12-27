import { useMemo } from 'react';
import { feet } from '@remote-cockpit/domain';
import { useAircraftState } from '../../../shared/api/use-telemetry-queries';
import type { MapSample } from '../models/ownship-frame';

/** The aircraft as a map shows it; `null` until its position is known. */
export function useOwnshipSample(): MapSample | null {
  const { data, dataUpdatedAt: receivedAt } = useAircraftState();
  const p = data?.position;
  return useMemo(
    () =>
      p
        ? {
            position: { lat: p.lat, lon: p.lon },
            heading: p.heading,
            track: p.track,
            groundSpeed: p.groundSpeed,
            onGround: p.onGround,
            altitudeFt: feet(p.indicatedAltitude),
            receivedAt,
          }
        : null,
    [p, receivedAt],
  );
}
