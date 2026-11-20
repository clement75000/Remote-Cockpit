import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { FlightPlan } from '@remote-cockpit/domain';
import {
  flightPlanResponseSchema,
  type FlightPlanProgressDto,
  type PlanFileImportRequest,
  type SimBriefImportRequest,
} from '@remote-cockpit/shared';
import { deleteResource, getJson, postJson } from '../../../shared/api/http-client';
import { queryKeys } from '../../../shared/api/query-keys';
import { usePairingStore } from '../../../shared/state/pairing-store';

/**
 * The active flight plan (FR-NAV-09). Bootstrapped over REST; afterwards the WebSocket keeps it
 * and its sequencing current on every device (`flightPlan`, `flightPlan.progress` channels).
 */
export function useFlightPlan() {
  const paired = usePairingStore((state) => state.token !== null);
  return useQuery({
    queryKey: queryKeys.flightPlan(),
    queryFn: async ({ signal }): Promise<FlightPlan | null> =>
      (await getJson('/api/v1/flight-plan', flightPlanResponseSchema, signal)).plan,
    enabled: paired,
    staleTime: Infinity,
    retry: false,
  });
}

/** State of the live FMS link (polled; it changes rarely and is not pushed). */
export function useFmsLink() {
  const paired = usePairingStore((state) => state.token !== null);
  return useQuery({
    queryKey: queryKeys.fmsLink(),
    queryFn: async ({ signal }) =>
      (await getJson('/api/v1/flight-plan', flightPlanResponseSchema, signal)).fms ?? null,
    enabled: paired,
    refetchInterval: 5_000,
    retry: false,
  });
}

/** Server-side sequencing of the active plan, pushed at 1 Hz. Never fetched: WS only. */
export function useFlightPlanProgress(): FlightPlanProgressDto {
  const { data } = useQuery({
    queryKey: queryKeys.flightPlanProgress(),
    queryFn: (): FlightPlanProgressDto => null,
    staleTime: Infinity,
  });
  return data ?? null;
}

/** "PILOT123" → username; digits only → numeric SimBrief pilot ID. */
export const simBriefRequest = (pilot: string): SimBriefImportRequest =>
  /^\d+$/.test(pilot.trim()) ? { userId: pilot.trim() } : { username: pilot.trim() };

export function useFlightPlanImports() {
  const queryClient = useQueryClient();
  const activate = (plan: FlightPlan | null) => {
    queryClient.setQueryData(queryKeys.flightPlan(), plan);
    queryClient.setQueryData(queryKeys.flightPlanProgress(), null);
  };
  const simBrief = useMutation({
    mutationFn: async (pilot: string) =>
      (
        await postJson(
          '/api/v1/flight-plan/simbrief',
          simBriefRequest(pilot),
          flightPlanResponseSchema,
        )
      ).plan,
    onSuccess: activate,
  });
  const planFile = useMutation({
    mutationFn: async (request: PlanFileImportRequest) =>
      (await postJson('/api/v1/flight-plan/plan-file', request, flightPlanResponseSchema)).plan,
    onSuccess: activate,
  });
  const clear = useMutation({
    mutationFn: async () => {
      await deleteResource('/api/v1/flight-plan');
      return null;
    },
    onSuccess: activate,
  });
  return { simBrief, planFile, clear };
}
