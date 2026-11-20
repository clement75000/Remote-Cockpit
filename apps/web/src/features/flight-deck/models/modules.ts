import type { PlannedModule } from '../../../shared/components/WorkspaceOverview';

/** Modules of the Flight Deck workspace and their delivery phase (docs/architecture/15-mvp-and-roadmap.md). */
export const MODULES: readonly PlannedModule[] = [
  {
    name: 'Autopilot / FCU',
    description: 'SPD, HDG/TRK, ALT, V/S-FPA, AP1/AP2, LOC, APPR, EXPED',
    phase: 7,
  },
  {
    name: 'Lighting',
    description: 'Beacon, strobe, landing, taxi, runway turnoff, logo',
    phase: 7,
  },
  { name: 'Engines', description: 'Engine masters, ignition, APU master and start', phase: 7 },
  { name: 'Radio Management', description: 'COM, NAV and audio panel', phase: 7 },
  { name: 'Ground Operations', description: 'Doors, pushback, ground services', phase: 7 },
  { name: 'Aircraft Systems', description: 'ELEC, FUEL, HYD, BLEED, PRESS', phase: 7 },
  { name: 'ECAM Quick Actions', description: 'Frequently used operational shortcuts', phase: 7 },
];
