import { kilograms, type Kilograms } from '@remote-cockpit/domain';
import { assertNever } from '@remote-cockpit/shared';
import {
  percentMac,
  type CargoCompartment,
  type LoadCondition,
  type LoadStation,
  type PercentMac,
  type WeightBalanceDefinition,
  type WeightCg,
} from './definition';
import { isWithinEnvelope } from './envelope';

/**
 * What is loaded, station by station, in the definition's order (docs §6.9 `LoadPlan`). Hold
 * loads include the passengers' baggage, as the aircraft loads them.
 */
export interface LoadPlan {
  /** Passengers per cabin zone. */
  readonly passengers: readonly number[];
  /** Mass of one passenger, without baggage. */
  readonly passengerMass: Kilograms;
  /** Load per cargo hold: baggage and freight. */
  readonly cargo: readonly Kilograms[];
  readonly blockFuel: Kilograms;
  readonly taxiFuel: Kilograms;
  readonly tripFuel: Kilograms;
}

export type LoadsheetViolation =
  | {
      readonly kind: 'overweight';
      readonly condition: LoadCondition | 'ramp';
      readonly weight: Kilograms;
      readonly limit: Kilograms;
    }
  | {
      readonly kind: 'cgOutOfLimits';
      readonly condition: LoadCondition;
      readonly weight: Kilograms;
      readonly cg: PercentMac;
    }
  | {
      readonly kind: 'seatsExceeded';
      readonly zone: string;
      readonly passengers: number;
      readonly seats: number;
    }
  | {
      readonly kind: 'holdOverloaded';
      readonly hold: string;
      readonly load: Kilograms;
      readonly limit: Kilograms;
    }
  | { readonly kind: 'fuelOverCapacity'; readonly fuel: Kilograms; readonly capacity: Kilograms }
  | {
      readonly kind: 'fuelBelowRequired';
      readonly blockFuel: Kilograms;
      readonly required: Kilograms;
    };

/** The computed loadsheet (docs §6.9 `WeightAndBalance`). Weights in kg, CGs in %MAC. */
export interface Loadsheet {
  readonly passengers: number;
  readonly passengerWeight: Kilograms;
  readonly cargo: Kilograms;
  /** Passengers, baggage and freight. */
  readonly payload: Kilograms;
  readonly zeroFuel: WeightCg;
  /** Zero fuel weight plus block fuel. */
  readonly ramp: WeightCg;
  readonly takeoff: WeightCg;
  readonly landing: WeightCg;
  readonly takeoffFuel: Kilograms;
  readonly landingFuel: Kilograms;
  /**
   * Weight that can still be added before the most limiting of MZFW, MTOW and MLW (the
   * loadsheet's "underload"); negative when a limit is exceeded.
   */
  readonly underload: Kilograms;
  readonly limitedBy: LoadCondition;
  readonly violations: readonly LoadsheetViolation[];
}

interface Mass {
  readonly weight: number;
  /** kg·m about the datum. */
  readonly moment: number;
}

const add = (a: Mass, b: Mass): Mass => ({
  weight: a.weight + b.weight,
  moment: a.moment + b.moment,
});
const at = (weight: number, station: Pick<LoadStation, 'arm'>): Mass => ({
  weight,
  moment: weight * station.arm,
});
const sum = (masses: readonly Mass[]): Mass => masses.reduce(add, { weight: 0, moment: 0 });

/** CG of a mass in %MAC. */
function weightCg(definition: WeightBalanceDefinition, mass: Mass): WeightCg {
  const { leadingEdgeArm, length } = definition.mac;
  const arm = mass.weight > 0 ? mass.moment / mass.weight : leadingEdgeArm;
  return {
    weight: kilograms(mass.weight),
    cg: percentMac(((arm - leadingEdgeArm) / length) * 100),
  };
}

function requireLength(name: string, values: readonly unknown[], expected: number): void {
  if (values.length !== expected)
    throw new RangeError(
      `${name}: expected ${String(expected)} stations, got ${String(values.length)}`,
    );
}

function requireNonNegative(name: string, value: number): void {
  if (!Number.isFinite(value) || value < 0)
    throw new RangeError(`${name} must be a non-negative number, got ${String(value)}`);
}

/**
 * Fuel per tank for a total quantity, in the definition's tank order: tanks fill by rank, a rank's
 * tanks equally. Fuel above the total capacity is not placed.
 */
export function distributeFuel(
  definition: WeightBalanceDefinition,
  fuel: Kilograms,
): readonly Kilograms[] {
  requireNonNegative('Fuel', fuel);
  const quantities = definition.tanks.map(() => 0);
  const ranks = [...new Set(definition.tanks.map((tank) => tank.fillRank))].sort((a, b) => a - b);
  let remaining: number = fuel;
  for (const rank of ranks) {
    const indices = definition.tanks.flatMap((tank, index) =>
      tank.fillRank === rank ? [index] : [],
    );
    const capacity = indices.reduce((total, i) => total + (definition.tanks[i]?.capacity ?? 0), 0);
    const placed = Math.min(remaining, capacity);
    for (const i of indices) {
      const tank = definition.tanks[i];
      if (tank) quantities[i] = (placed * tank.capacity) / capacity;
    }
    remaining -= placed;
  }
  return quantities.map((quantity) => kilograms(quantity));
}

export const fuelCapacity = (definition: WeightBalanceDefinition): Kilograms =>
  kilograms(definition.tanks.reduce((total, tank) => total + tank.capacity, 0));

function fuelMass(definition: WeightBalanceDefinition, fuel: number): Mass {
  const quantities = distributeFuel(definition, kilograms(Math.max(0, fuel)));
  return sum(definition.tanks.map((tank, i) => at(quantities[i] ?? 0, tank)));
}

/**
 * The loadsheet of a load plan (FR-OPS-01/02): ZFW, TOW and LW with their CGs, the underload, and
 * every limit the plan breaks. Pure; throws `RangeError` on a malformed plan (wrong number of
 * stations, negative or fractional passengers, negative masses): parse at the boundary.
 */
export function computeLoadsheet(definition: WeightBalanceDefinition, plan: LoadPlan): Loadsheet {
  requireLength('Passengers', plan.passengers, definition.cabin.length);
  requireLength('Cargo', plan.cargo, definition.holds.length);
  for (const count of plan.passengers) {
    requireNonNegative('Passengers', count);
    if (!Number.isInteger(count))
      throw new RangeError(`Passengers must be whole, got ${String(count)}`);
  }
  for (const load of plan.cargo) requireNonNegative('Cargo', load);
  requireNonNegative('Passenger mass', plan.passengerMass);
  requireNonNegative('Block fuel', plan.blockFuel);
  requireNonNegative('Taxi fuel', plan.taxiFuel);
  requireNonNegative('Trip fuel', plan.tripFuel);

  const violations: LoadsheetViolation[] = [];
  const cabin = definition.cabin.map((zone, i) => {
    const count = plan.passengers[i] ?? 0;
    if (count > zone.seats)
      violations.push({
        kind: 'seatsExceeded',
        zone: zone.name,
        passengers: count,
        seats: zone.seats,
      });
    return at(count * plan.passengerMass, zone);
  });
  const holds = definition.holds.map((hold, i) => {
    const load = plan.cargo[i] ?? 0;
    if (load > hold.maxLoad + 0.5)
      violations.push({
        kind: 'holdOverloaded',
        hold: hold.name,
        load: kilograms(load),
        limit: hold.maxLoad,
      });
    return at(load, hold);
  });
  const passengerMass = sum(cabin);
  const cargoMass = sum(holds);
  const zeroFuelMass = sum([
    at(definition.dryOperating.weight, definition.dryOperating),
    passengerMass,
    cargoMass,
  ]);

  const capacity = fuelCapacity(definition);
  if (plan.blockFuel > capacity + 0.5)
    violations.push({ kind: 'fuelOverCapacity', fuel: plan.blockFuel, capacity });
  const required = plan.taxiFuel + plan.tripFuel;
  if (plan.blockFuel < required)
    violations.push({
      kind: 'fuelBelowRequired',
      blockFuel: plan.blockFuel,
      required: kilograms(required),
    });
  const takeoffFuel = Math.max(0, plan.blockFuel - plan.taxiFuel);
  const landingFuel = Math.max(0, takeoffFuel - plan.tripFuel);

  const zeroFuel = weightCg(definition, zeroFuelMass);
  const ramp = weightCg(definition, add(zeroFuelMass, fuelMass(definition, plan.blockFuel)));
  const takeoff = weightCg(definition, add(zeroFuelMass, fuelMass(definition, takeoffFuel)));
  const landing = weightCg(definition, add(zeroFuelMass, fuelMass(definition, landingFuel)));

  const { limits } = definition;
  const checks = [
    ['zeroFuel', zeroFuel, limits.maxZeroFuel],
    ['takeoff', takeoff, limits.maxTakeoff],
    ['landing', landing, limits.maxLanding],
  ] as const;
  if (ramp.weight > limits.maxRamp + 0.5)
    violations.push({
      kind: 'overweight',
      condition: 'ramp',
      weight: ramp.weight,
      limit: limits.maxRamp,
    });
  for (const [condition, point, limit] of checks) {
    if (point.weight > limit + 0.5)
      violations.push({ kind: 'overweight', condition, weight: point.weight, limit });
    if (!isWithinEnvelope(definition.envelopes[condition], point))
      violations.push({ kind: 'cgOutOfLimits', condition, weight: point.weight, cg: point.cg });
  }

  let limitedBy: LoadCondition = 'zeroFuel';
  let underload = Number.POSITIVE_INFINITY;
  for (const [condition, point, limit] of checks) {
    if (limit - point.weight < underload) {
      underload = limit - point.weight;
      limitedBy = condition;
    }
  }

  return {
    passengers: plan.passengers.reduce((total, count) => total + count, 0),
    passengerWeight: kilograms(passengerMass.weight),
    cargo: kilograms(cargoMass.weight),
    payload: kilograms(passengerMass.weight + cargoMass.weight),
    zeroFuel,
    ramp,
    takeoff,
    landing,
    takeoffFuel: kilograms(takeoffFuel),
    landingFuel: kilograms(landingFuel),
    underload: kilograms(underload),
    limitedBy,
    violations,
  };
}

const CONDITION_NAMES: Readonly<Record<LoadCondition | 'ramp', string>> = {
  zeroFuel: 'ZFW',
  takeoff: 'TOW',
  landing: 'LW',
  ramp: 'Ramp weight',
};
const LIMIT_NAMES: Readonly<Record<LoadCondition | 'ramp', string>> = {
  zeroFuel: 'MZFW',
  takeoff: 'MTOW',
  landing: 'MLW',
  ramp: 'MRW',
};
const kg = (value: number): string => `${Math.round(value).toLocaleString('en-US')} kg`;

/** One sentence for the pilot. */
export function describeViolation(violation: LoadsheetViolation): string {
  switch (violation.kind) {
    case 'overweight':
      return `${CONDITION_NAMES[violation.condition]} ${kg(violation.weight)} exceeds ${LIMIT_NAMES[violation.condition]} ${kg(violation.limit)}.`;
    case 'cgOutOfLimits':
      return `${CONDITION_NAMES[violation.condition]} CG ${violation.cg.toFixed(1)} % MAC is outside the envelope.`;
    case 'seatsExceeded':
      return `${violation.zone}: ${String(violation.passengers)} passengers for ${String(violation.seats)} seats.`;
    case 'holdOverloaded':
      return `${violation.hold}: ${kg(violation.load)} exceeds its ${kg(violation.limit)} limit.`;
    case 'fuelOverCapacity':
      return `Block fuel ${kg(violation.fuel)} exceeds the tank capacity of ${kg(violation.capacity)}.`;
    case 'fuelBelowRequired':
      return `Block fuel ${kg(violation.blockFuel)} is less than taxi plus trip fuel (${kg(violation.required)}).`;
    default:
      return assertNever(violation);
  }
}

// ── Building a plan from the pilot's entries ────────────────────────────────

/**
 * Splits a whole quantity in proportion to `shares` (largest remainder): the parts are whole
 * numbers and add up to the rounded total.
 */
export function apportion(total: number, shares: readonly number[]): readonly number[] {
  const whole = Math.max(0, Math.round(total));
  const sumOfShares = shares.reduce((a, b) => a + b, 0);
  if (sumOfShares <= 0 || shares.length === 0) return shares.map(() => 0);
  const exact = shares.map((share) => (whole * share) / sumOfShares);
  const parts = exact.map(Math.floor);
  let left = whole - parts.reduce((a, b) => a + b, 0);
  const byRemainder = exact
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const { index } of byRemainder) {
    if (left <= 0) break;
    parts[index] = (parts[index] ?? 0) + 1;
    left -= 1;
  }
  return parts;
}

/** What the pilot enters on the loadsheet page (W-5). */
export interface LoadEntries {
  readonly passengers: number;
  readonly passengerMass: Kilograms;
  /** Baggage per passenger, loaded in the holds. */
  readonly baggageMass: Kilograms;
  /** Freight in the forward and aft compartments, besides the baggage. */
  readonly freight: Readonly<Record<CargoCompartment, Kilograms>>;
  readonly blockFuel: Kilograms;
  readonly taxiFuel: Kilograms;
  readonly tripFuel: Kilograms;
}

/** Passengers seated across the cabin in proportion to each zone's seats. */
export const distributePassengers = (
  definition: WeightBalanceDefinition,
  passengers: number,
): readonly number[] =>
  apportion(
    passengers,
    definition.cabin.map((zone) => zone.seats),
  );

/**
 * Hold loads, as the aircraft's boarding loads them: the baggage spread over every hold in
 * proportion to its capacity, and each compartment's freight over its own holds.
 */
export function distributeCargo(
  definition: WeightBalanceDefinition,
  baggage: Kilograms,
  freight: Readonly<Record<CargoCompartment, Kilograms>>,
): readonly Kilograms[] {
  const capacities = definition.holds.map((hold) => hold.maxLoad);
  const bags = apportion(baggage, capacities);
  const loads = [...bags];
  for (const compartment of ['forward', 'aft'] as const) {
    const indices = definition.holds.flatMap((hold, i) =>
      hold.compartment === compartment ? [i] : [],
    );
    const shares = apportion(
      freight[compartment],
      indices.map((i) => capacities[i] ?? 0),
    );
    indices.forEach((holdIndex, k) => {
      loads[holdIndex] = (loads[holdIndex] ?? 0) + (shares[k] ?? 0);
    });
  }
  return loads.map((load) => kilograms(load));
}

/** The load plan for the pilot's entries. */
export function buildLoadPlan(definition: WeightBalanceDefinition, entries: LoadEntries): LoadPlan {
  const passengers = distributePassengers(definition, entries.passengers);
  const total = passengers.reduce((a, b) => a + b, 0);
  return {
    passengers,
    passengerMass: entries.passengerMass,
    cargo: distributeCargo(definition, kilograms(total * entries.baggageMass), entries.freight),
    blockFuel: entries.blockFuel,
    taxiFuel: entries.taxiFuel,
    tripFuel: entries.tripFuel,
  };
}

/** Every passenger seat of the aircraft. */
export const seatCount = (definition: WeightBalanceDefinition): number =>
  definition.cabin.reduce((total, zone) => total + zone.seats, 0);
