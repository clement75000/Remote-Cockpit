import type { AircraftCapabilities, AircraftTypeId } from '@remote-cockpit/domain';

/**
 * Aircraft-specific knowledge for one aircraft type (docs/architecture/13-simulator-integration.md
 * §17.3). Profiles are pure data and pure functions: no I/O, unit-tested without a simulator.
 *
 * Phase 1 profiles only identify the aircraft and declare capabilities; variable mappings and
 * command translation are added in Phase 7 together with the command model.
 */
export interface AircraftProfile {
  readonly typeId: AircraftTypeId;
  /** Profile revision, bumped whenever variable mappings change (risk R2). */
  readonly version: number;
  /** Aircraft releases this profile was verified against. Informational. */
  readonly verifiedWith: string;
  /** Matches the simulator's `TITLE` simvar. */
  readonly matches: (title: string) => boolean;
  readonly capabilities: AircraftCapabilities;
}
