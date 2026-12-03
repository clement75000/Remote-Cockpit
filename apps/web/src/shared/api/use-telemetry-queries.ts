import { useQuery } from '@tanstack/react-query';
import {
  aircraftIdentityDtoSchema,
  aircraftStateDtoSchema,
  healthResponseSchema,
} from '@remote-cockpit/shared';
import { getJson } from './http-client';
import { queryKeys } from './query-keys';
import { usePairingStore } from '../state/pairing-store';

/**
 * Server state that the WebSocket keeps current (docs §16.2). Each query bootstraps over REST;
 * afterwards the telemetry bridge writes WS snapshots/events into the same cache entries, so
 * `staleTime: Infinity` prevents redundant refetches while the socket is up.
 */

/** Simulator link status. Also polled slowly, so it stays truthful if the WS is down. */
export function useSimulatorConnection() {
  return useQuery({
    queryKey: queryKeys.simulatorConnection(),
    queryFn: async ({ signal }) =>
      (await getJson('/api/v1/health', healthResponseSchema, signal)).simulator,
    refetchInterval: 10_000,
    retry: false,
  });
}

/** The whole `/health` answer: versions and uptime (Settings › About). */
export function useHealth() {
  return useQuery({
    queryKey: queryKeys.health(),
    queryFn: ({ signal }) => getJson('/api/v1/health', healthResponseSchema, signal),
    staleTime: 60_000,
    retry: false,
  });
}

export function useAircraftIdentity() {
  const paired = usePairingStore((state) => state.token !== null);
  return useQuery({
    queryKey: queryKeys.aircraftIdentity(),
    queryFn: ({ signal }) => getJson('/api/v1/aircraft', aircraftIdentityDtoSchema, signal),
    enabled: paired,
    staleTime: Infinity,
    retry: false,
  });
}

export function useAircraftState() {
  const paired = usePairingStore((state) => state.token !== null);
  return useQuery({
    queryKey: queryKeys.aircraftState(),
    queryFn: ({ signal }) => getJson('/api/v1/aircraft/state', aircraftStateDtoSchema, signal),
    enabled: paired,
    staleTime: Infinity,
    retry: false,
  });
}
