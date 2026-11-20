import type { QueryClient } from '@tanstack/react-query';
import {
  aircraftIdentityDtoSchema,
  aircraftStateDtoSchema,
  simulatorConnectionDtoSchema,
  type Channel,
  type ServerMessage,
} from '@remote-cockpit/shared';
import type { z } from 'zod';
import { queryKeys } from '../api/query-keys';

/** Channels this client consumes in Phase 1. */
export const TELEMETRY_CHANNELS: readonly Channel[] = [
  'simulator.connection',
  'aircraft.identity',
  'aircraft.position',
];

interface Route {
  readonly key: readonly unknown[];
  readonly schema: z.ZodType;
}

const ROUTES: Readonly<Partial<Record<Channel, Route>>> = {
  'simulator.connection': {
    key: queryKeys.simulatorConnection(),
    schema: simulatorConnectionDtoSchema,
  },
  'aircraft.identity': { key: queryKeys.aircraftIdentity(), schema: aircraftIdentityDtoSchema },
  'aircraft.position': { key: queryKeys.aircraftState(), schema: aircraftStateDtoSchema },
};

/**
 * WS → React Query bridge (docs/architecture/12-state-management.md §16.2): snapshots and events
 * replace the cached value of the matching query, which stays the single source of truth.
 * Payloads are validated; an invalid payload is ignored rather than corrupting the cache.
 * Returns whether the message updated the cache.
 */
export function applyServerMessage(queryClient: QueryClient, message: ServerMessage): boolean {
  if (message.kind !== 'snapshot' && message.kind !== 'event') return false;
  const route = ROUTES[message.channel];
  if (!route) return false;
  const parsed = route.schema.safeParse(message.payload);
  if (!parsed.success) return false;
  queryClient.setQueryData(route.key, parsed.data);
  return true;
}
