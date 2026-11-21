import type { AircraftTypeId, Kilograms, Meters, PercentMac } from '@remote-cockpit/domain';

export { percentMac, type PercentMac } from '@remote-cockpit/domain';

/**
 * A place where mass is loaded. The balance arm is the station's distance aft of the aircraft's
 * reference datum (forward of it: negative).
 */
export interface LoadStation {
  readonly id: string;
  /** As on the loadsheet, e.g. "ROWS 1-6". */
  readonly name: string;
  readonly arm: Meters;
}

/** A passenger cabin zone. */
export interface CabinZone extends LoadStation {
  readonly seats: number;
}

export type CargoCompartment = 'forward' | 'aft';

/** A cargo hold (or a part of one): baggage and freight. */
export interface CargoHold extends LoadStation {
  readonly compartment: CargoCompartment;
  readonly maxLoad: Kilograms;
}

/** A fuel tank, or a symmetric pair counted as one station per side. */
export interface FuelTank extends LoadStation {
  /** Usable capacity at the definition's fuel density. */
  readonly capacity: Kilograms;
  /**
   * Refuelling order: tanks with a lower rank fill first, tanks of the same rank fill together
   * (left and right). Defuelling and burn take the reverse order.
   */
  readonly fillRank: number;
}

/** A point of a CG envelope or a load condition: weight against CG. */
export interface WeightCg {
  readonly weight: Kilograms;
  readonly cg: PercentMac;
}

/**
 * A CG envelope: a closed polygon in (CG, weight) space, its vertices in order. The last vertex
 * joins the first.
 */
export type CgEnvelope = readonly WeightCg[];

export type LoadCondition = 'zeroFuel' | 'takeoff' | 'landing';

export interface StructuralLimits {
  readonly maxZeroFuel: Kilograms;
  readonly maxTakeoff: Kilograms;
  readonly maxLanding: Kilograms;
  /** Maximum ramp (taxi) weight. */
  readonly maxRamp: Kilograms;
}

/**
 * Everything a loadsheet needs to know about one aircraft type and weight variant: pure data,
 * one module per type (docs/architecture/04-domain-model.md §6.9).
 */
export interface WeightBalanceDefinition {
  readonly aircraftType: AircraftTypeId;
  /** e.g. "A320-251N". */
  readonly model: string;
  /** Airbus weight variant, e.g. "WV055". */
  readonly weightVariant: string;
  /** Mean aerodynamic chord: arm of its leading edge, and its length. */
  readonly mac: { readonly leadingEdgeArm: Meters; readonly length: Meters };
  /**
   * Dry operating weight and its arm: the empty aircraft with crew, catering and the operator's
   * items, ready for payload and fuel.
   */
  readonly dryOperating: { readonly weight: Kilograms; readonly arm: Meters };
  readonly limits: StructuralLimits;
  /** Front to back. */
  readonly cabin: readonly CabinZone[];
  /** Front to back. */
  readonly holds: readonly CargoHold[];
  readonly tanks: readonly FuelTank[];
  readonly envelopes: Readonly<Record<LoadCondition, CgEnvelope>>;
  /** Standard masses used when the pilot does not enter their own. */
  readonly standardMasses: { readonly passenger: Kilograms; readonly baggage: Kilograms };
}
