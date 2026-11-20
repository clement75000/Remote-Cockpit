import { useQuery } from '@tanstack/react-query';
import { healthResponseSchema } from '@remote-cockpit/shared';
import { getJson } from './http-client';
import { queryKeys } from './query-keys';

const HEALTH_POLL_MS = 5_000;

/** Backend health. Polled until the WS connection channel replaces it in Phase 1. */
export function useHealth() {
  return useQuery({
    queryKey: queryKeys.health(),
    queryFn: ({ signal }) => getJson('/api/v1/health', healthResponseSchema, signal),
    refetchInterval: HEALTH_POLL_MS,
    retry: false,
  });
}
