/** Single factory for React Query keys (docs/architecture/12-state-management.md §16.2). */
export const queryKeys = {
  health: () => ['health'] as const,
  simulatorConnection: () => ['simulator', 'connection'] as const,
  aircraftIdentity: () => ['aircraft', 'identity'] as const,
  aircraftState: () => ['aircraft', 'state'] as const,
  mapSources: () => ['map', 'sources'] as const,
} as const;
