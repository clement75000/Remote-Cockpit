import { autoflightDtoSchema, commandLogDtoSchema, systemsDtoSchema } from '@remote-cockpit/shared';
import type { Capability } from '@remote-cockpit/domain';
import { queryKeys } from '../../../shared/api/query-keys';
import { useAircraftIdentity } from '../../../shared/api/use-telemetry-queries';
import { useLiveQuery } from '../../../shared/api/use-server-query';

/**
 * Flight deck read-back and the command log: bootstrapped over REST, then kept current by the
 * WebSocket (`aircraft.autoflight`, `aircraft.systems`, `commands`) through the telemetry bridge.
 */
export const useAutoflight = () =>
  useLiveQuery(queryKeys.autoflight(), '/api/v1/aircraft/autoflight', autoflightDtoSchema);

export const useSystems = () =>
  useLiveQuery(queryKeys.systems(), '/api/v1/aircraft/systems', systemsDtoSchema);

export const useCommandLog = () =>
  useLiveQuery(queryKeys.commandLog(), '/api/v1/commands', commandLogDtoSchema);

/**
 * Capability gating (FR-PLT-03): modules the aircraft cannot do are hidden. Until the aircraft
 * is known every module counts as available, so pages do not flicker while it loads.
 */
export function useCapability(): (capability: Capability) => boolean {
  const capabilities = useAircraftIdentity().data?.capabilities;
  return (capability) => !capabilities || capabilities.includes(capability);
}
