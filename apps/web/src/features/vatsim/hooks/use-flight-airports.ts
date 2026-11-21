import { useMemo } from 'react';
import type { GeoPoint } from '@remote-cockpit/domain';
import { useAircraftState } from '../../../shared/api/use-telemetry-queries';
import { useFlightPlan } from '../../navigation';
import { relevantAirports, sessionSummary, type RelevantAirport } from '../models/network-view';
import { useOwnNetworkSession } from '../../../shared/api/use-network-queries';

/** The airports of this flight: the app's active plan, completed by the plan filed on VATSIM. */
export function useFlightAirports(): readonly RelevantAirport[] {
  const plan = useFlightPlan().data ?? null;
  const member = useOwnNetworkSession().data ?? null;
  const filed = member ? sessionSummary(member).flightPlan : null;
  return useMemo(
    () =>
      relevantAirports(
        plan
          ? {
              departure: plan.origin.icao,
              arrival: plan.destination.icao,
              alternate: plan.alternate?.icao ?? null,
            }
          : null,
        filed,
      ),
    [plan, filed],
  );
}

/** Where the pilot is: the simulated aircraft, else the network connection of their CID. */
export function useOwnPosition(): GeoPoint | null {
  const aircraft = useAircraftState().data?.position ?? null;
  const pilot = useOwnNetworkSession().data?.pilot ?? null;
  return useMemo(
    () => (aircraft ? { lat: aircraft.lat, lon: aircraft.lon } : (pilot?.position ?? null)),
    [aircraft, pilot],
  );
}
