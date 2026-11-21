import {
  kilograms,
  percentMac,
  type AircraftCommand,
  type AircraftLoad,
  type LoadingState,
  type Timestamp,
} from '@remote-cockpit/domain';
import { A320NEO_WEIGHT_BALANCE, JET_A_KG_PER_US_GALLON } from '@remote-cockpit/performance';
import type { SimAction } from '../aircraft-profile';
import type { SimVarDefinition, SimVarValue } from '../../session';

/**
 * A32NX boarding and refuelling (Phase 10, ADR-0017), through the variables the flyPad's
 * Payload and Fuel pages use: per-zone seat bit fields and per-hold targets (`*_DESIRED`), then
 * `A32NX_BOARDING_STARTED_BY_USR`; per-tank fuel targets in US gallons, then
 * `A32NX_REFUEL_STARTED_BY_USR`. The aircraft then boards and refuels at the rate set on the
 * flyPad. Names verified against the installed package (risk R2).
 */

const lvar = (name: string): SimVarDefinition => ({
  name: `L:${name}`,
  unit: 'number',
  type: 'float64',
});
const simvar = (name: string, unit: string): SimVarDefinition => ({ name, unit, type: 'float64' });

/** Cabin zones A-D front to back, in the W&B definition's order. */
const PAX_ZONES = ['A', 'B', 'C', 'D'] as const;
/** Holds front to back: the `A32NX_CARGO_*` names and `PAYLOAD STATION WEIGHT` indices. */
const HOLDS = [
  { name: 'A32NX_CARGO_FWD_BAGGAGE_CONTAINER', station: 5 },
  { name: 'A32NX_CARGO_AFT_CONTAINER', station: 6 },
  { name: 'A32NX_CARGO_AFT_BAGGAGE', station: 7 },
  { name: 'A32NX_CARGO_AFT_BULK_LOOSE', station: 8 },
] as const;

/** Tank capacities in US gallons, as the flyPad fills them: outer cells, inner cells, centre. */
export const A32NX_TANK_GALLONS = { outer: 228, inner: 1_816, centre: 2_179 } as const;
const TOTAL_GALLONS =
  2 * A32NX_TANK_GALLONS.outer + 2 * A32NX_TANK_GALLONS.inner + A32NX_TANK_GALLONS.centre;

/** Read with the flight deck (on change): the loadsheet targets and whether loading runs. */
export const A32NX_LOADING_VARIABLES = [
  ['boardingStarted', lvar('A32NX_BOARDING_STARTED_BY_USR')],
  ['refuelStarted', lvar('A32NX_REFUEL_STARTED_BY_USR')],
  ['paxMass', lvar('A32NX_WB_PER_PAX_WEIGHT')],
  ['bagMass', lvar('A32NX_WB_PER_BAG_WEIGHT')],
  // Seats taken now: kept when the loadsheet is sent, so boarding does not reshuffle the cabin.
  ['paxA', lvar('A32NX_PAX_A')],
  ['paxB', lvar('A32NX_PAX_B')],
  ['paxC', lvar('A32NX_PAX_C')],
  ['paxD', lvar('A32NX_PAX_D')],
  ['paxADesired', lvar('A32NX_PAX_A_DESIRED')],
  ['paxBDesired', lvar('A32NX_PAX_B_DESIRED')],
  ['paxCDesired', lvar('A32NX_PAX_C_DESIRED')],
  ['paxDDesired', lvar('A32NX_PAX_D_DESIRED')],
  ['cargoFwdDesired', lvar('A32NX_CARGO_FWD_BAGGAGE_CONTAINER_DESIRED')],
  ['cargoAftContainerDesired', lvar('A32NX_CARGO_AFT_CONTAINER_DESIRED')],
  ['cargoAftBaggageDesired', lvar('A32NX_CARGO_AFT_BAGGAGE_DESIRED')],
  ['cargoAftBulkDesired', lvar('A32NX_CARGO_AFT_BULK_LOOSE_DESIRED')],
  // US gallons.
  ['fuelTotalDesired', lvar('A32NX_FUEL_TOTAL_DESIRED')],
  ['fuelDensity', simvar('FUEL WEIGHT PER GALLON', 'kilograms')],
] as const;

export type A32nxLoadingKey = (typeof A32NX_LOADING_VARIABLES)[number][0];
type Read = (key: A32nxLoadingKey) => number;

const SEATED_KEYS = ['paxA', 'paxB', 'paxC', 'paxD'] as const satisfies readonly A32nxLoadingKey[];
const DESIRED_KEYS = [
  'paxADesired',
  'paxBDesired',
  'paxCDesired',
  'paxDDesired',
] as const satisfies readonly A32nxLoadingKey[];
const CARGO_KEYS = [
  'cargoFwdDesired',
  'cargoAftContainerDesired',
  'cargoAftBaggageDesired',
  'cargoAftBulkDesired',
] as const satisfies readonly A32nxLoadingKey[];

/** Seats of a zone are bits of one L-var (up to 48 bits: exact in a float64). */
export function seatsTaken(bits: number): number {
  let value = Math.max(0, Math.floor(bits));
  let count = 0;
  while (value > 0) {
    count += value % 2;
    value = Math.floor(value / 2);
  }
  return count;
}

/**
 * The seat bit field for `count` passengers in a zone of `seats`: passengers already seated keep
 * their seats (lowest first, when fewer stay), the others take the first free seats.
 */
export function seatBits(count: number, seats: number, seated: number): number {
  const wanted = Math.min(Math.max(0, Math.round(count)), seats);
  const taken: boolean[] = [];
  let value = Math.max(0, Math.floor(seated));
  for (let seat = 0; seat < seats; seat++) {
    taken.push(value % 2 === 1);
    value = Math.floor(value / 2);
  }
  const chosen = taken.map(() => false);
  let left = wanted;
  for (const keep of [true, false])
    for (let seat = 0; seat < seats && left > 0; seat++)
      if (!chosen[seat] && taken[seat] === keep) {
        chosen[seat] = true;
        left -= 1;
      }
  return chosen.reduce((bits, on, seat) => (on ? bits + 2 ** seat : bits), 0);
}

const densityOf = (read: Read): number => {
  const density = read('fuelDensity');
  return Number.isFinite(density) && density > 0 ? density : JET_A_KG_PER_US_GALLON;
};

/** The loadsheet targets as the aircraft holds them. */
export function toA32nxLoadingState(read: Read): LoadingState {
  return {
    boardingActive: read('boardingStarted') > 0.5,
    refuelActive: read('refuelStarted') > 0.5,
    passengerMass: kilograms(read('paxMass')),
    baggageMass: kilograms(read('bagMass')),
    targetPassengers: DESIRED_KEYS.map((key) => seatsTaken(read(key))),
    targetCargo: CARGO_KEYS.map((key) => kilograms(Math.max(0, read(key)))),
    targetFuel: kilograms(Math.max(0, read('fuelTotalDesired')) * densityOf(read)),
  };
}

/** Per-tank targets, as the flyPad splits them: outer cells, then inner cells, then the centre. */
export function fuelTargetsGallons(total: number): {
  readonly outer: number;
  readonly inner: number;
  readonly centre: number;
} {
  let left = Math.min(Math.max(0, total), TOTAL_GALLONS);
  const outer = Math.min(left / 2, A32NX_TANK_GALLONS.outer);
  left -= 2 * outer;
  const inner = Math.min(left / 2, A32NX_TANK_GALLONS.inner);
  left -= 2 * inner;
  return { outer, inner, centre: left };
}

const set = (name: string, value: number): SimAction => ({ kind: 'setLVar', name, value });

/** The writes that load a loadsheet, then start boarding and refuelling. */
export function loadsheetActions(
  command: Extract<AircraftCommand, { type: 'loading.loadsheet' }>,
  read: Read,
): readonly SimAction[] {
  const { cabin, holds } = A320NEO_WEIGHT_BALANCE;
  const actions: SimAction[] = [
    set('A32NX_WB_PER_PAX_WEIGHT', command.passengerMass),
    set('A32NX_WB_PER_BAG_WEIGHT', command.baggageMass),
  ];
  PAX_ZONES.forEach((zone, i) => {
    const seats = cabin[i]?.seats ?? 0;
    const seated = read(SEATED_KEYS[i] ?? 'paxA');
    actions.push(
      set(`A32NX_PAX_${zone}_DESIRED`, seatBits(command.passengers[i] ?? 0, seats, seated)),
    );
  });
  HOLDS.forEach((hold, i) => {
    const max = holds[i]?.maxLoad ?? 0;
    actions.push(
      set(`${hold.name}_DESIRED`, Math.min(max, Math.max(0, Math.round(command.cargo[i] ?? 0)))),
    );
  });
  const gallons = Math.min(command.fuel / densityOf(read), TOTAL_GALLONS);
  const tanks = fuelTargetsGallons(gallons);
  actions.push(
    set('A32NX_FUEL_LEFT_AUX_DESIRED', tanks.outer),
    set('A32NX_FUEL_RIGHT_AUX_DESIRED', tanks.outer),
    set('A32NX_FUEL_LEFT_MAIN_DESIRED', tanks.inner),
    set('A32NX_FUEL_RIGHT_MAIN_DESIRED', tanks.inner),
    set('A32NX_FUEL_CENTER_DESIRED', tanks.centre),
    set('A32NX_FUEL_TOTAL_DESIRED', gallons),
    // What the flyPad's fuel page shows (kg) and its slider.
    set('A32NX_FUEL_DESIRED', Math.round(gallons * densityOf(read))),
    set('A32NX_FUEL_DESIRED_PERCENT', (gallons / TOTAL_GALLONS) * 100),
    set('A32NX_BOARDING_STARTED_BY_USR', 1),
    set('A32NX_REFUEL_STARTED_BY_USR', 1),
  );
  return actions;
}

// ── What is on board (1 Hz) ─────────────────────────────────────────────────

export const A32NX_LOAD_VARIABLES = [
  ...PAX_ZONES.map((zone) => lvar(`A32NX_PAX_${zone}`)),
  lvar('A32NX_WB_PER_PAX_WEIGHT'),
  ...HOLDS.map((hold) => simvar(`PAYLOAD STATION WEIGHT:${String(hold.station)}`, 'kilograms')),
  simvar('FUEL TOTAL QUANTITY WEIGHT', 'kilograms'),
  simvar('TOTAL WEIGHT', 'kilograms'),
  lvar('A32NX_AIRFRAME_ZFW_CG_PERCENT_MAC'),
  lvar('A32NX_AIRFRAME_GW_CG_PERCENT_MAC'),
] as const satisfies readonly SimVarDefinition[];

/** Anti-corruption layer: the load variables → `AircraftLoad`; `null` if malformed. */
export function toA32nxLoad(
  values: readonly SimVarValue[],
  sampledAt: Timestamp,
): AircraftLoad | null {
  if (values.length !== A32NX_LOAD_VARIABLES.length) return null;
  const numbers: number[] = [];
  for (const value of values) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    numbers.push(value);
  }
  const at = (index: number): number => numbers[index] ?? 0;
  const zones = PAX_ZONES.length;
  const holds = HOLDS.length;
  const after = zones + 1 + holds;
  /** 0 means the aircraft has not computed it (an aircraft CG is never at the MAC's edge). */
  const cg = (value: number) => (value === 0 ? null : percentMac(value));
  return {
    sampledAt,
    passengers: PAX_ZONES.map((_, i) => seatsTaken(at(i))),
    passengerMass: kilograms(at(zones)),
    cargo: HOLDS.map((_, i) => kilograms(Math.max(0, at(zones + 1 + i)))),
    fuel: kilograms(Math.max(0, at(after))),
    grossWeight: kilograms(at(after + 1)),
    zeroFuelCg: cg(at(after + 2)),
    grossWeightCg: cg(at(after + 3)),
  };
}
