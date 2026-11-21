import { useQuery } from '@tanstack/react-query';
import type { GeoPoint } from '@remote-cockpit/domain';
import {
  networkCoverageDtoSchema,
  networkMemberDtoSchema,
  networkStationsDtoSchema,
  networkStatusDtoSchema,
  networkTrafficDtoSchema,
  vatsimCidSchema,
} from '@remote-cockpit/shared';
import { getJson } from './http-client';
import { queryKeys } from './query-keys';
import { usePairingStore } from '../state/pairing-store';
import { usePreferencesStore } from '../state/preferences-store';
import { cellCentre, positionCell } from './position-cell';

/**
 * Online network data (docs/architecture/12-state-management.md): the server polls VATSIM for
 * every client; the `network` channel pushes the feed status and invalidates these queries, so
 * none of them polls on its own (`staleTime: Infinity`).
 */
const NETWORK_QUERY = { staleTime: Infinity, retry: false } as const;

export function useNetworkStatus() {
  const paired = usePairingStore((state) => state.token !== null);
  return useQuery({
    queryKey: queryKeys.networkStatus(),
    queryFn: ({ signal }) => getJson('/api/v1/network', networkStatusDtoSchema, signal),
    enabled: paired,
    ...NETWORK_QUERY,
  });
}

const near = (position: GeoPoint) => `${position.lat.toFixed(4)},${position.lon.toFixed(4)}`;

/** Online ATC, nearest first around `position` (keyed by a ~10 km cell). */
export function useNetworkStations(position: GeoPoint | null) {
  const centre = position ? cellCentre(position) : null;
  const cell = centre ? positionCell(centre) : null;
  return useQuery({
    queryKey: queryKeys.networkStations(cell),
    queryFn: ({ signal }) =>
      getJson(
        `/api/v1/network/controllers${centre ? `?near=${near(centre)}` : ''}`,
        networkStationsDtoSchema,
        signal,
      ),
    ...NETWORK_QUERY,
  });
}

export function useNetworkCoverage(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.networkCoverage(),
    queryFn: ({ signal }) => getJson('/api/v1/network/coverage', networkCoverageDtoSchema, signal),
    enabled,
    ...NETWORK_QUERY,
  });
}

/** Network pilots within `radiusNm` of a position. */
export function useNetworkTraffic(position: GeoPoint | null, radiusNm = 80, enabled = true) {
  const centre = position ? cellCentre(position) : null;
  const cell = centre ? positionCell(centre) : null;
  return useQuery({
    queryKey: queryKeys.networkTraffic(cell),
    queryFn: ({ signal }) =>
      getJson(
        `/api/v1/network/traffic?near=${centre ? near(centre) : ''}&radiusNm=${String(radiusNm)}`,
        networkTrafficDtoSchema,
        signal,
      ),
    enabled: enabled && centre !== null,
    ...NETWORK_QUERY,
  });
}

/** The pilot's CID from the preferences, `null` while none (or an invalid one) is set. */
export function useVatsimCid(): number | null {
  const stored = usePreferencesStore((state) => state.vatsimCid);
  const parsed = vatsimCidSchema.safeParse(stored);
  return stored !== '' && parsed.success ? parsed.data : null;
}

/** What the network shows of the pilot's own CID. */
export function useOwnNetworkSession() {
  const cid = useVatsimCid();
  const paired = usePairingStore((state) => state.token !== null);
  return useQuery({
    queryKey: queryKeys.networkMember(cid),
    queryFn: ({ signal }) =>
      getJson(`/api/v1/network/members/${String(cid)}`, networkMemberDtoSchema, signal),
    enabled: paired && cid !== null,
    ...NETWORK_QUERY,
  });
}
