import { useQuery } from '@tanstack/react-query';
import { aircraftLoadDtoSchema } from '@remote-cockpit/shared';
import { getJson } from '../../../shared/api/http-client';
import { queryKeys } from '../../../shared/api/query-keys';
import { usePairingStore } from '../../../shared/state/pairing-store';

/** What the aircraft carries: bootstrapped over REST, then pushed on `aircraft.load` (1 Hz). */
export function useAircraftLoad() {
  const paired = usePairingStore((state) => state.token !== null);
  return useQuery({
    queryKey: queryKeys.aircraftLoad(),
    queryFn: ({ signal }) => getJson('/api/v1/aircraft/load', aircraftLoadDtoSchema, signal),
    enabled: paired,
    staleTime: Infinity,
    retry: false,
  });
}
