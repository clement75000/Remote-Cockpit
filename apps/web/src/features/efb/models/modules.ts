import type { PlannedModule } from '../../../shared/components/WorkspaceOverview';

/** Modules of the Operations workspace and their delivery phase (docs/architecture/15-mvp-and-roadmap.md). */
export const MODULES: readonly PlannedModule[] = [
  { name: 'Checklists', description: 'Normal checklists from cold & dark to securing', phase: 8 },
  {
    name: 'Weight & Balance',
    description: 'Loadsheet, CG envelope, MTOW/MLW validation',
    phase: 10,
  },
  { name: 'Performance', description: 'FLEX, V1/VR/V2, takeoff and landing distances', phase: 11 },
  { name: 'Weather', description: 'METAR, TAF, winds aloft', phase: 12 },
  { name: 'Flight Briefing', description: 'OFP, departure and arrival briefings', phase: 12 },
];
