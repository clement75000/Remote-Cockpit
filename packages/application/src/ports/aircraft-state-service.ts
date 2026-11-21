import type {
  AircraftLoad,
  AircraftState,
  CockpitState,
  DetectedAircraft,
} from '@remote-cockpit/domain';

/**
 * Latest known aircraft state and capabilities, independent of the provider that produced them.
 * Implemented in Phase 1 on top of `ISimulatorProvider` events.
 */
export interface IAircraftStateService {
  /** Latest sample, or `null` before the first sample or after disconnect. */
  current(): AircraftState | null;
  /** Identity and capabilities of the detected aircraft, or `null` when none is detected. */
  detectedAircraft(): DetectedAircraft | null;
  /** Latest flight deck controls read-back, or `null` (no aircraft, or no cockpit mapping). */
  cockpit(): CockpitState | null;
  /** What the aircraft carries, or `null` (no aircraft, or one that does not report it). */
  load(): AircraftLoad | null;
}
