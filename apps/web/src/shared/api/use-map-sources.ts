import { useQuery } from '@tanstack/react-query';
import { mapSourcesResponseSchema, type MapSourcesResponse } from '@remote-cockpit/shared';
import { getJson } from './http-client';
import { queryKeys } from './query-keys';

/** What the server offers to draw maps with. Static for its lifetime. */
function useMapOffer<T>(select: (offer: MapSourcesResponse) => T) {
  return useQuery({
    queryKey: queryKeys.mapSources(),
    queryFn: ({ signal }) => getJson('/api/v1/map/sources', mapSourcesResponseSchema, signal),
    select,
    staleTime: Infinity,
    retry: false,
  });
}

const sourcesOf = (offer: MapSourcesResponse) => offer.sources;
const terrainOf = (offer: MapSourcesResponse) => offer.terrain;

/** Base-map tile sources configured on the server (ADR-0006). */
export const useMapSources = () => useMapOffer(sourcesOf);

/** Elevation tiles for the 3D view (ADR-0025); `null` when the server offers none. */
export const useMapTerrain = () => useMapOffer(terrainOf);
