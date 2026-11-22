import type { AircraftTypeId } from './identity';

/**
 * Features an aircraft profile can support. The UI only renders modules whose capability is
 * present (FR-PLT-03).
 */
export type Capability =
  | 'fcu'
  | 'autopilot'
  | 'lighting'
  | 'engines'
  | 'apu'
  | 'radios'
  | 'doors'
  | 'pushback'
  | 'groundServices'
  | 'elecSystem'
  | 'fuelSystem'
  | 'hydSystem'
  | 'bleedSystem'
  | 'pressSystem'
  | 'mcdu'
  | 'boarding'
  | 'flightPlanSync'
  | 'vnavProfile'
  /** Parking brake, autobrake, anti-skid (Phase 7). */
  | 'brakes'
  /** Overhead panel: ADIRS, anti-ice, wipers, oxygen, calls. */
  | 'overhead'
  /** EFIS control panels (baro, LS, ND mode) and display brightness. */
  | 'efis'
  /** Thrust levers, speed brake, flaps and trims. */
  | 'flightControls'
  /** Simulator camera views (cockpit seats, instruments, quickviews, external, drone). */
  | 'camera';

export interface AircraftCapabilities {
  readonly aircraftType: AircraftTypeId;
  readonly capabilities: ReadonlySet<Capability>;
}

export const hasCapability = (aircraft: AircraftCapabilities, capability: Capability): boolean =>
  aircraft.capabilities.has(capability);

export const hasAllCapabilities = (
  aircraft: AircraftCapabilities,
  required: readonly Capability[],
): boolean => required.every((capability) => aircraft.capabilities.has(capability));
