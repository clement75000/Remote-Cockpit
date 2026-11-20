import { useQuery } from '@tanstack/react-query';
import { mapSourcesResponseSchema } from '@remote-cockpit/shared';
import { getJson } from './http-client';
import { queryKeys } from './query-keys';

/** Base-map tile sources configured on the server (ADR-0006). Static for a server's lifetime. */
export function useMapSources() {
  return useQuery({
    queryKey: queryKeys.mapSources(),
    queryFn: async ({ signal }) =>
      (await getJson('/api/v1/map/sources', mapSourcesResponseSchema, signal)).sources,
    staleTime: Infinity,
    retry: false,
  });
}
