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
  /** What the aircraft carries (Phase 10), pushed at 1 Hz. */
  aircraftLoad: () => ['aircraft', 'load'] as const,
  commandLog: () => ['commands', 'log'] as const,
  /** Mutation key of command submissions: their variables are the pending overlay (§16.3). */
  submitCommand: () => ['commands', 'submit'] as const,
  checklists: () => ['checklists', 'definitions'] as const,
  checklistSession: () => ['checklists', 'session'] as const,
  cameraShortcuts: () => ['camera', 'shortcuts'] as const,
  saveCameraShortcuts: () => ['camera', 'shortcuts', 'save'] as const,
  /** Mutation key of checklist updates (optimistic, §16.3). */
  updateChecklist: () => ['checklists', 'update'] as const,
  /** Online network (Phase 9): the feed status is pushed; the data is refetched when it changes. */
  networkStatus: () => ['network', 'status'] as const,
  /** Prefix of every network data query: invalidated on each `network` event. */
  networkData: () => ['network', 'data'] as const,
  networkStations: (cell: string | null) => ['network', 'data', 'stations', cell] as const,
  networkCoverage: () => ['network', 'data', 'coverage'] as const,
  networkTraffic: (cell: string | null) => ['network', 'data', 'traffic', cell] as const,
  networkMember: (cid: number | null) => ['network', 'data', 'member', cid] as const,
  /** Live METARs, keyed by the sorted station list. */
  metars: (stations: readonly string[]) => ['weather', 'metar', ...stations] as const,
  airport: (icao: string | null) => ['airports', 'layout', icao] as const,
  /** Keyed by a ~5 km grid cell, so taxiing does not trigger a request per position update. */
  nearestAirport: (cell: string | null) => ['airports', 'nearest', cell] as const,
  /** The problem recording on the server (ADR-0023), shared by every device. */
  recording: () => ['diagnostics', 'recording'] as const,
  reports: () => ['diagnostics', 'reports'] as const,
} as const;
