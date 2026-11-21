import { useQuery } from '@tanstack/react-query';
import { autoflightDtoSchema, commandLogDtoSchema, systemsDtoSchema } from '@remote-cockpit/shared';
import type { Capability } from '@remote-cockpit/domain';
import { getJson } from '../../../shared/api/http-client';
import { queryKeys } from '../../../shared/api/query-keys';
import { useAircraftIdentity } from '../../../shared/api/use-telemetry-queries';
import { usePairingStore } from '../../../shared/state/pairing-store';

/**
 * Flight deck read-back and the command log: bootstrapped over REST, then kept current by the
 * WebSocket (`aircraft.autoflight`, `aircraft.systems`, `commands`) through the telemetry bridge.
 */
export function useAutoflight() {
  const paired = usePairingStore((state) => state.token !== null);
  return useQuery({
    queryKey: queryKeys.autoflight(),
    queryFn: ({ signal }) => getJson('/api/v1/aircraft/autoflight', autoflightDtoSchema, signal),
    enabled: paired,
    staleTime: Infinity,
    retry: false,
  });
}

export function useSystems() {
  const paired = usePairingStore((state) => state.token !== null);
  return useQuery({
    queryKey: queryKeys.systems(),
    queryFn: ({ signal }) => getJson('/api/v1/aircraft/systems', systemsDtoSchema, signal),
    enabled: paired,
    staleTime: Infinity,
    retry: false,
  });
}

export function useCommandLog() {
  const paired = usePairingStore((state) => state.token !== null);
  return useQuery({
    queryKey: queryKeys.commandLog(),
    queryFn: ({ signal }) => getJson('/api/v1/commands', commandLogDtoSchema, signal),
    enabled: paired,
    staleTime: Infinity,
    retry: false,
  });
}

/**
 * Capability gating (FR-PLT-03): modules the aircraft cannot do are hidden. Until the aircraft
 * is known every module counts as available, so pages do not flicker while it loads.
 */
export function useCapability(): (capability: Capability) => boolean {
  const capabilities = useAircraftIdentity().data?.capabilities;
  return (capability) => !capabilities || capabilities.includes(capability);
}
