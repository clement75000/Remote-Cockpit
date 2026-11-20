/**
 * Aircraft types the platform knows about. Adding a type here is the first step of adding an
 * aircraft profile (docs/architecture/13-simulator-integration.md §17.3).
 */
export type AircraftTypeId =
  'FBW_A32NX' | 'FBW_A380X' | 'FENIX_A320' | 'WT_CJ4' | 'PMDG_737' | 'PMDG_777';

export interface AircraftIdentity {
  readonly typeId: AircraftTypeId;
  /** Simulator-reported title, e.g. "FlyByWire A320neo (LEAP)". Display only. */
  readonly title: string;
}
