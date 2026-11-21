import {
  kilograms,
  type AircraftLoad,
  type Kilograms,
  type LoadingState,
  type Timestamp,
} from '@remote-cockpit/domain';
import { A320NEO_WEIGHT_BALANCE, computeLoadsheet } from '@remote-cockpit/performance';

/** What the simulated A32NX carries. */
export interface MockLoad {
  readonly passengers: readonly number[];
  readonly cargo: readonly number[];
  readonly fuel: number;
}

/** Boarding and refuelling rates of the simulated aircraft (the flyPad's "fast" setting). */
export const MOCK_LOADING_RATES = {
  passengersPerSecond: 3,
  cargoKgPerSecond: 120,
  fuelKgPerSecond: 150,
} as const;

/** The scenario's aircraft: a typical flight, already boarded and fuelled. */
export const INITIAL_MOCK_LOAD: MockLoad = {
  passengers: [31, 36, 42, 41],
  cargo: [1_660, 1_420, 1_235, 876],
  fuel: 9_800,
};

/** The loadsheet targets matching the initial load: nothing to board. */
export const initialMockLoading = (): LoadingState => ({
  boardingActive: false,
  refuelActive: false,
  passengerMass: kilograms(84),
  baggageMass: kilograms(20),
  targetPassengers: INITIAL_MOCK_LOAD.passengers,
  targetCargo: INITIAL_MOCK_LOAD.cargo.map(kilograms),
  targetFuel: kilograms(INITIAL_MOCK_LOAD.fuel),
});

const towards = (current: number, target: number, maxStep: number): number =>
  current < target ? Math.min(target, current + maxStep) : Math.max(target, current - maxStep);

/**
 * One step of boarding and refuelling towards the targets: passengers board one zone after the
 * other, holds load together, fuel flows at a constant rate. Pure.
 */
export function stepMockLoad(load: MockLoad, loading: LoadingState, dtS: number): MockLoad {
  let seats = MOCK_LOADING_RATES.passengersPerSecond * dtS;
  const passengers = load.passengers.map((count, i) => {
    const target = loading.targetPassengers[i] ?? count;
    const next = towards(count, target, seats);
    seats -= Math.abs(next - count);
    return next;
  });
  return {
    passengers: loading.boardingActive ? passengers : load.passengers,
    cargo: loading.boardingActive
      ? load.cargo.map((kg, i) =>
          towards(kg, loading.targetCargo[i] ?? kg, MOCK_LOADING_RATES.cargoKgPerSecond * dtS),
        )
      : load.cargo,
    fuel: loading.refuelActive
      ? towards(load.fuel, loading.targetFuel, MOCK_LOADING_RATES.fuelKgPerSecond * dtS)
      : load.fuel,
  };
}

export const boardingDone = (load: MockLoad, loading: LoadingState): boolean =>
  load.passengers.every((count, i) => count === loading.targetPassengers[i]) &&
  load.cargo.every((kg, i) => kg === loading.targetCargo[i]);

export const refuelDone = (load: MockLoad, loading: LoadingState): boolean =>
  load.fuel === loading.targetFuel;

/** The load sample, with the CG the simulated aircraft computes. */
export function toMockAircraftLoad(
  load: MockLoad,
  passengerMass: Kilograms,
  sampledAt: Timestamp,
): AircraftLoad {
  const passengers = load.passengers.map(Math.floor);
  const cargo = load.cargo.map((kg) => kilograms(kg));
  const sheet = computeLoadsheet(A320NEO_WEIGHT_BALANCE, {
    passengers,
    passengerMass,
    cargo,
    blockFuel: kilograms(load.fuel),
    taxiFuel: kilograms(0),
    tripFuel: kilograms(0),
  });
  return {
    sampledAt,
    passengers,
    passengerMass,
    cargo,
    fuel: kilograms(load.fuel),
    grossWeight: sheet.ramp.weight,
    zeroFuelCg: sheet.zeroFuel.cg,
    grossWeightCg: sheet.ramp.cg,
  };
}
