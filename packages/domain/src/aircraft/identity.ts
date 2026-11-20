/**
 * Aircraft types the platform knows about. Adding a type here is the first step of adding an
 * aircraft profile (docs/architecture/13-simulator-integration.md §17.3).
 *
 * `GENERIC` is any aircraft without a dedicated profile: position and basic flight data are still
 * shown (moving map, status strip), but no aircraft-specific modules.
 */
export type AircraftTypeId =
  'GENERIC' | 'FBW_A32NX' | 'FBW_A380X' | 'FENIX_A320' | 'WT_CJ4' | 'PMDG_737' | 'PMDG_777';

export interface AircraftIdentity {
  readonly typeId: AircraftTypeId;
  /** Simulator-reported title, e.g. "FlyByWire A320neo (LEAP)". Display only. */
  readonly title: string;
}
