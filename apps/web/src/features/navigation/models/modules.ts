import type { PlannedModule } from '../../../shared/components/WorkspaceOverview';

/** Modules of the Navigation workspace and their delivery phase (docs/architecture/15-mvp-and-roadmap.md). */
export const MODULES: readonly PlannedModule[] = [
  { name: 'Moving Map', description: 'Aircraft position, track, ground speed, route', phase: 2 },
  {
    name: 'Airport Maps',
    description: 'Runways, taxiways, stands, hotspots, holding points',
    phase: 3,
  },
  {
    name: 'Taxi Assistant',
    description: 'Clearance parsing, route highlight, deviation alerts',
    phase: 4,
  },
  { name: 'Flight Plan', description: 'Legs, SID, STAR, approach, constraints', phase: 5 },
  { name: 'VNAV', description: 'Vertical profile, TOC/TOD/BOD, descent advisor', phase: 6 },
];
