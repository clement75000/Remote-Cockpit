import type { QueryClient } from '@tanstack/react-query';
import {
  aircraftIdentityDtoSchema,
  aircraftLoadDtoSchema,
  aircraftStateDtoSchema,
  autoflightDtoSchema,
  cameraShortcutsDtoSchema,
  checklistSessionDtoSchema,
  commandLogDtoSchema,
  systemsDtoSchema,
  flightPlanDtoSchema,
  flightPlanProgressDtoSchema,
  networkStatusDtoSchema,
  simulatorConnectionDtoSchema,
  trafficDtoSchema,
  verticalProfileDtoSchema,
  vnavStatusDtoSchema,
  type Channel,
  type ServerMessage,
} from '@remote-cockpit/shared';
import type { z } from 'zod';
import { queryKeys } from '../api/query-keys';

/**
 * Event-driven channels: they change rarely and cost nothing to keep, so every client
 * subscribes to them for as long as it is connected.
 */
export const ALWAYS_ON_CHANNELS: readonly Channel[] = [
  'simulator.connection',
  'aircraft.identity',
  'flightPlan',
  'vnav',
  'commands',
  'checklist',
  'network',
  'cameraShortcuts',
];

/**
 * Sampled channels (several messages a second): subscribed only while something on screen
 * observes their query (`trackChannelDemand`), so the server builds and sends nothing nobody sees.
 */
export const ON_DEMAND_CHANNELS: readonly Channel[] = [
  'aircraft.position',
  'flightPlan.progress',
  'vnav.status',
  'traffic',
  'aircraft.autoflight',
  'aircraft.systems',
  'aircraft.load',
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
  // The active plan and its sequencing are shared by every device: the server pushes both.
  flightPlan: { key: queryKeys.flightPlan(), schema: flightPlanDtoSchema.nullable() },
  'flightPlan.progress': {
    key: queryKeys.flightPlanProgress(),
    schema: flightPlanProgressDtoSchema,
  },
  traffic: { key: queryKeys.traffic(), schema: trafficDtoSchema },
  // VNAV (advisory) is computed on the server for every device: profile and status are pushed.
  vnav: { key: queryKeys.verticalProfile(), schema: verticalProfileDtoSchema.nullable() },
  'vnav.status': { key: queryKeys.vnavStatus(), schema: vnavStatusDtoSchema },
  // Flight Deck read-back and the command lifecycle (Phase 7).
  'aircraft.autoflight': { key: queryKeys.autoflight(), schema: autoflightDtoSchema },
  'aircraft.systems': { key: queryKeys.systems(), schema: systemsDtoSchema },
  // What the aircraft carries: passengers, holds, fuel, weights and its CG (Phase 10).
  'aircraft.load': { key: queryKeys.aircraftLoad(), schema: aircraftLoadDtoSchema },
  commands: { key: queryKeys.commandLog(), schema: commandLogDtoSchema },
  // Checklist progress is the server's, shared by every device (Phase 8).
  checklist: { key: queryKeys.checklistSession(), schema: checklistSessionDtoSchema },
  // Online network (Phase 9): the feed status; the data itself is refetched over REST.
  network: { key: queryKeys.networkStatus(), schema: networkStatusDtoSchema },
  // Card camera views of the aircraft flown now, shared by every device (ADR-0021).
  cameraShortcuts: { key: queryKeys.cameraShortcuts(), schema: cameraShortcutsDtoSchema },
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
  // A new network picture: the network data on screen is refetched (active queries only).
  if (message.channel === 'network')
    void queryClient.invalidateQueries({ queryKey: queryKeys.networkData() });
  return true;
}

/** The query a channel writes into, or `null` for a channel without one. */
export function channelQueryKey(channel: Channel): readonly unknown[] | null {
  return ROUTES[channel]?.key ?? null;
}
