import { kilograms, type Kilograms, type PercentMac, type Timestamp } from '../units';

/**
 * What the aircraft carries right now, as it reports it (Phase 10, ADR-0017). Sampled once per
 * second, on change. Stations are in the order of the aircraft type's W&B definition
 * (`packages/performance`): cabin zones and holds front to back.
 */
export interface AircraftLoad {
  readonly sampledAt: Timestamp;
  /** Passengers seated per cabin zone. */
  readonly passengers: readonly number[];
  /** Mass of one passenger as the aircraft counts it. */
  readonly passengerMass: Kilograms;
  /** Load per cargo hold, baggage included. */
  readonly cargo: readonly Kilograms[];
  /** Fuel on board. */
  readonly fuel: Kilograms;
  readonly grossWeight: Kilograms;
  /** The aircraft's own CG computations, `null` when it publishes none. */
  readonly zeroFuelCg: PercentMac | null;
  readonly grossWeightCg: PercentMac | null;
}

export const zeroFuelWeight = (load: AircraftLoad): Kilograms =>
  kilograms(load.grossWeight - load.fuel);
