import type { FlightPhaseDto, SystemsDto } from '@remote-cockpit/shared';

/**
 * The phase the pilot thinks in (docs/architecture/17-pilot-ux-redesign.md §5.1). It refines the
 * server's procedural `FlightPhase` (the single source of truth) with cockpit read-back:
 * preflight splits into COLD & DARK and TURNAROUND, and the start of taxi-out into PUSHBACK.
 */
export const OPERATIONAL_PHASES = [
  'coldDark',
  'turnaround',
  'pushback',
  'taxiOut',
  'takeoff',
  'climb',
  'cruise',
  'descent',
  'approach',
  'landing',
  'taxiIn',
  'parking',
] as const;
export type OperationalPhase = (typeof OPERATIONAL_PHASES)[number];

export const OPERATIONAL_PHASE_LABELS: Readonly<Record<OperationalPhase, string>> = {
  coldDark: 'COLD & DARK',
  turnaround: 'TURNAROUND',
  pushback: 'PUSHBACK',
  taxiOut: 'TAXI OUT',
  takeoff: 'TAKEOFF',
  climb: 'CLIMB',
  cruise: 'CRUISE',
  descent: 'DESCENT',
  approach: 'APPROACH',
  landing: 'LANDING',
  taxiIn: 'TAXI IN',
  parking: 'PARKING',
};

/** The phase timeline (§8.1.2): taxi-out and taxi-in share the TAXI step. */
export const TIMELINE: readonly {
  readonly label: string;
  readonly phases: readonly OperationalPhase[];
}[] = [
  { label: 'COLD', phases: ['coldDark'] },
  { label: 'TURN', phases: ['turnaround'] },
  { label: 'PUSH', phases: ['pushback'] },
  { label: 'TAXI', phases: ['taxiOut'] },
  { label: 'T/O', phases: ['takeoff'] },
  { label: 'CLB', phases: ['climb'] },
  { label: 'CRZ', phases: ['cruise'] },
  { label: 'DES', phases: ['descent'] },
  { label: 'APP', phases: ['approach'] },
  { label: 'LDG', phases: ['landing'] },
  { label: 'PARK', phases: ['taxiIn', 'parking'] },
];

export const timelineIndex = (phase: OperationalPhase): number =>
  TIMELINE.findIndex((step) => step.phases.includes(phase));

type Systems = NonNullable<SystemsDto>;

/** The cockpit read-back the refinement needs: only what tells the sub-phases apart. */
export interface PhaseCues {
  readonly systems: Systems | null;
  readonly groundSpeed: number | null;
}

const hasElectricalPower = (s: Systems): boolean =>
  s.overhead.batteries.bat1 ||
  s.overhead.batteries.bat2 ||
  s.overhead.externalPower.on ||
  s.apu.available;

const enginesRunning = (s: Systems): boolean =>
  s.engines.engine1.state === 'running' && s.engines.engine2.state === 'running';

const enginesStarting = (s: Systems): boolean =>
  s.engines.engine1.state === 'starting' || s.engines.engine2.state === 'starting';

/**
 * Pushback: the tug is attached (read back), else inferred as the aircraft moving with the
 * parking brake off before both engines run (a profile that cannot read the tug says `false`).
 */
function isPushback(s: Systems, groundSpeed: number | null): boolean {
  if (s.ground.pushback) return true;
  const moving = groundSpeed !== null && groundSpeed > 0.5;
  return moving && !s.ground.parkingBrake && (!enginesRunning(s) || enginesStarting(s));
}

/**
 * Derives the operational phase. Without cockpit read-back the plain procedural phase is used:
 * it never guesses a sub-phase it cannot see.
 */
export function operationalPhase(
  phase: FlightPhaseDto | null,
  cues: PhaseCues,
): OperationalPhase | null {
  if (phase === null) return null;
  const { systems } = cues;
  switch (phase) {
    case 'preflight':
      if (!systems) return 'turnaround';
      return hasElectricalPower(systems) ? 'turnaround' : 'coldDark';
    case 'taxiOut':
      return systems && isPushback(systems, cues.groundSpeed) ? 'pushback' : 'taxiOut';
    case 'takeoff':
    case 'climb':
    case 'cruise':
    case 'descent':
    case 'approach':
    case 'landing':
    case 'taxiIn':
      return phase;
    case 'parked':
      return 'parking';
  }
}
