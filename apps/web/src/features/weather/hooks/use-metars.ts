import { useQuery } from '@tanstack/react-query';
import { metarResponseSchema } from '@remote-cockpit/shared';
import { getJson } from '../../../shared/api/http-client';
import { queryKeys } from '../../../shared/api/query-keys';

/** The server caches reports for 5 minutes; asking more often brings nothing new. */
const METAR_REFRESH_MS = 5 * 60_000;

/** Live METARs for a set of stations, refreshed every 5 minutes. */
export function useMetars(stations: readonly string[]) {
  const sorted = [...stations].sort();
  return useQuery({
    queryKey: queryKeys.metars(sorted),
    queryFn: ({ signal }) =>
      getJson(`/api/v1/weather/metar?ids=${sorted.join(',')}`, metarResponseSchema, signal),
    enabled: sorted.length > 0,
    refetchInterval: METAR_REFRESH_MS,
    staleTime: METAR_REFRESH_MS,
    retry: false,
  });
}
