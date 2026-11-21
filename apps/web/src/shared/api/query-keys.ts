/** Single factory for React Query keys (docs/architecture/12-state-management.md §16.2). */
export const queryKeys = {
  health: () => ['health'] as const,
  simulatorConnection: () => ['simulator', 'connection'] as const,
  aircraftIdentity: () => ['aircraft', 'identity'] as const,
  aircraftState: () => ['aircraft', 'state'] as const,
  mapSources: () => ['map', 'sources'] as const,
  flightPlan: () => ['flightPlan', 'active'] as const,
  flightPlanProgress: () => ['flightPlan', 'progress'] as const,
  fmsLink: () => ['flightPlan', 'fmsLink'] as const,
  verticalProfile: () => ['vnav', 'profile'] as const,
  vnavStatus: () => ['vnav', 'status'] as const,
  traffic: () => ['traffic'] as const,
  autoflight: () => ['aircraft', 'autoflight'] as const,
  systems: () => ['aircraft', 'systems'] as const,
  commandLog: () => ['commands', 'log'] as const,
  /** Mutation key of command submissions: their variables are the pending overlay (§16.3). */
  submitCommand: () => ['commands', 'submit'] as const,
  checklists: () => ['checklists', 'definitions'] as const,
  checklistSession: () => ['checklists', 'session'] as const,
  /** Mutation key of checklist updates (optimistic, §16.3). */
  updateChecklist: () => ['checklists', 'update'] as const,
  airport: (icao: string | null) => ['airports', 'layout', icao] as const,
  /** Keyed by a ~5 km grid cell, so taxiing does not trigger a request per position update. */
  nearestAirport: (cell: string | null) => ['airports', 'nearest', cell] as const,
} as const;
