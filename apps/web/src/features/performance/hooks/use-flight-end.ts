import { useQuery } from '@tanstack/react-query';
import { airportResponseSchema } from '@remote-cockpit/shared';
import { getJson } from '../../../shared/api/http-client';
import { queryKeys } from '../../../shared/api/query-keys';
import { usePairingStore } from '../../../shared/state/pairing-store';
import { useFlightPlan } from '../../navigation';
import { useMetars } from '../../weather';
import { useAircraftLoad, usePlannedWeights } from '../../weight-balance';
import type { FlightEnd } from '../models/prefill';

/**
 * The departure or the arrival as the flight knows it, for the FROM FLIGHT prefill: the planned
 * airport and runway, its layout (shared cache with the airport diagram), its METAR and the
 * weight. `null` without an active flight plan.
 */
export function useFlightEnd(end: 'departure' | 'arrival'): FlightEnd | null {
  const paired = usePairingStore((state) => state.token !== null);
  const plan = useFlightPlan().data ?? null;
  const airport = plan ? (end === 'departure' ? plan.origin : plan.destination) : null;
  const icao = airport?.icao ?? null;
  const layout = useQuery({
    queryKey: queryKeys.airport(icao),
    queryFn: ({ signal }) =>
      getJson(`/api/v1/airports/${encodeURIComponent(icao ?? '')}`, airportResponseSchema, signal),
    enabled: paired && icao !== null,
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
  const metars = useMetars(icao ? [icao] : []);
  const planned = usePlannedWeights();
  const load = useAircraftLoad().data ?? null;
  if (!airport || !icao) return null;

  const report = metars.data?.reports.find((entry) => entry.station === icao);
  const weight =
    end === 'departure'
      ? planned
        ? { kg: planned.takeoffKg, source: 'W&B loadsheet TOW' }
        : load
          ? { kg: load.grossWeight, source: 'aircraft gross weight' }
          : null
      : planned
        ? { kg: planned.landingKg, source: 'W&B loadsheet LW' }
        : null;
  return {
    icao,
    runway: airport.runway,
    elevationFt: airport.elevationFt,
    airport: layout.data?.airport ?? null,
    metar: report?.metar ?? null,
    weightKg: weight?.kg ?? null,
    weightSource: weight?.source ?? null,
  };
}
