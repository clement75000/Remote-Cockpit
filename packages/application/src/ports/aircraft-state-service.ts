import type { AircraftCapabilities, AircraftState } from '@remote-cockpit/domain';

/**
 * Latest known aircraft state and capabilities, independent of the provider that produced them.
 * Implemented in Phase 1 on top of `ISimulatorProvider` events.
 */
export interface IAircraftStateService {
  /** Latest sample, or `null` before the first sample or after disconnect. */
  current(): AircraftState | null;
  /** Capabilities of the detected aircraft, or `null` when no supported aircraft is loaded. */
  capabilities(): AircraftCapabilities | null;
}
