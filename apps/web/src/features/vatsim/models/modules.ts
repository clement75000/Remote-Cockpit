import type { PlannedModule } from '../../../shared/components/WorkspaceOverview';

/** Modules of the Online Flying workspace and their delivery phase (docs/architecture/15-mvp-and-roadmap.md). */
export const MODULES: readonly PlannedModule[] = [
  { name: 'Controllers', description: 'Online ATC by facility with frequencies', phase: 9 },
  { name: 'ATIS', description: 'ATIS code and text for relevant airports', phase: 9 },
  { name: 'Traffic', description: 'Nearby network aircraft on the map', phase: 9 },
  { name: 'ATC Assistant', description: 'Taxi, runway, SID/STAR clearance awareness', phase: 9 },
];
