import { describe, expect, it } from 'vitest';
import type { ProviderEvent } from '@remote-cockpit/application';
import { ManualClock } from '@remote-cockpit/application/testing';
import { kilograms, timestamp, type AircraftCommand } from '@remote-cockpit/domain';
import { A320NEO_WEIGHT_BALANCE, JET_A_KG_PER_US_GALLON } from '@remote-cockpit/performance';
import { SimConnectTransport } from '../../simconnect-transport';
import {
  A32NX_COCKPIT_FIRST_VARIABLE,
  FakeSimConnectConnector,
  a32nxCockpitValues,
  a32nxLoadValues,
} from '../../testing';
import { a32nxProfile, genericProfile } from '../profiles';
import { toA32nxCockpitState } from './a32nx-cockpit-state';
import { translateA32nxCommand } from './a32nx-commands';
import {
  A32NX_LOAD_VARIABLES,
  A32NX_TANK_GALLONS,
  fuelTargetsGallons,
  seatBits,
  seatsTaken,
  toA32nxLoad,
} from './a32nx-loading';

const at = timestamp(1_000);
const parked = () => {
  const state = toA32nxCockpitState(a32nxCockpitValues(), at);
  if (!state) throw new Error('sample must parse');
  return state;
};

const loadsheet = (
  patch: Partial<Extract<AircraftCommand, { type: 'loading.loadsheet' }>> = {},
): Extract<AircraftCommand, { type: 'loading.loadsheet' }> => ({
  type: 'loading.loadsheet',
  passengers: [30, 40, 48, 20],
  passengerMass: kilograms(90),
  baggageMass: kilograms(15),
  cargo: [2_000, 1_000, 900, 400].map(kilograms),
  fuel: kilograms(15_000),
  ...patch,
});

describe('A32NX seat bit fields', () => {
  it('counts the seats taken', () => {
    expect(seatsTaken(0)).toBe(0);
    expect(seatsTaken(0b1011)).toBe(3);
    expect(seatsTaken(2 ** 48 - 1)).toBe(48);
  });

  it('keeps seated passengers and fills the first free seats', () => {
    expect(seatBits(3, 6, 0)).toBe(0b111);
    // Seats 1 and 4 taken: both stay, then seats 0 and 2.
    expect(seatBits(4, 6, 0b10010)).toBe(0b10111);
    // Fewer passengers: the lowest seated seats stay.
    expect(seatBits(1, 6, 0b10010)).toBe(0b10);
    // Never more than the zone's seats.
    expect(seatBits(50, 48, 0)).toBe(2 ** 48 - 1);
  });
});

describe('A32NX fuel targets', () => {
  it('fills the outer cells, then the inner cells, then the centre tank', () => {
    expect(fuelTargetsGallons(300)).toEqual({ outer: 150, inner: 0, centre: 0 });
    expect(fuelTargetsGallons(2 * 228 + 1_000)).toEqual({ outer: 228, inner: 500, centre: 0 });
    const full = fuelTargetsGallons(10_000);
    expect(full).toEqual({ outer: 228, inner: 1_816, centre: A32NX_TANK_GALLONS.centre });
    expect(fuelTargetsGallons(-5)).toEqual({ outer: 0, inner: 0, centre: 0 });
  });

  it('matches the W&B definition of the tanks', () => {
    const [outer, , inner, , centre] = A320NEO_WEIGHT_BALANCE.tanks;
    expect(outer?.capacity).toBeCloseTo(A32NX_TANK_GALLONS.outer * JET_A_KG_PER_US_GALLON, 6);
    expect(inner?.capacity).toBeCloseTo(A32NX_TANK_GALLONS.inner * JET_A_KG_PER_US_GALLON, 6);
    expect(centre?.capacity).toBeCloseTo(A32NX_TANK_GALLONS.centre * JET_A_KG_PER_US_GALLON, 6);
  });
});

describe('A32NX loading read-back', () => {
  it('reads the loadsheet targets with the flight deck', () => {
    expect(parked().loading).toEqual({
      boardingActive: false,
      refuelActive: false,
      passengerMass: 84,
      baggageMass: 20,
      targetPassengers: [31, 36, 42, 41],
      targetCargo: [1_660, 1_420, 1_235, 876],
      targetFuel: expect.closeTo(9_800, 0) as number,
    });
    const boarding = toA32nxCockpitState(
      a32nxCockpitValues({ boardingStarted: 1, refuelStarted: 1, fuelDensity: 0 }),
      at,
    );
    expect(boarding?.loading?.boardingActive).toBe(true);
    // Without a density the aircraft's Jet A is assumed.
    expect(boarding?.loading?.targetFuel).toBeCloseTo(3_224.7 * JET_A_KG_PER_US_GALLON, 3);
  });

  it('declares the boarding capability and reads the load', () => {
    expect(a32nxProfile.capabilities.capabilities.has('boarding')).toBe(true);
    expect(a32nxProfile.load?.variables).toBe(A32NX_LOAD_VARIABLES);
    expect(genericProfile.load).toBeNull();
  });
});

describe('A32NX loadsheet push', () => {
  const writes = (command: AircraftCommand) =>
    Object.fromEntries(
      translateA32nxCommand(command, parked(), a32nxCockpitValues()).map((action) => {
        if (action.kind !== 'setLVar') throw new Error(`unexpected ${action.kind}`);
        return [action.name, action.value];
      }),
    );

  it('writes the targets, then starts boarding and refuelling', () => {
    const actions = translateA32nxCommand(loadsheet(), parked(), a32nxCockpitValues());
    expect(actions.slice(-2)).toEqual([
      { kind: 'setLVar', name: 'A32NX_BOARDING_STARTED_BY_USR', value: 1 },
      { kind: 'setLVar', name: 'A32NX_REFUEL_STARTED_BY_USR', value: 1 },
    ]);
    const w = writes(loadsheet());
    expect(w.A32NX_WB_PER_PAX_WEIGHT).toBe(90);
    expect(w.A32NX_WB_PER_BAG_WEIGHT).toBe(15);
    expect(seatsTaken(w.A32NX_PAX_A_DESIRED ?? 0)).toBe(30);
    expect(seatsTaken(w.A32NX_PAX_C_DESIRED ?? 0)).toBe(48);
    expect(w.A32NX_PAX_D_DESIRED).toBe(2 ** 20 - 1);
    expect(w.A32NX_CARGO_FWD_BAGGAGE_CONTAINER_DESIRED).toBe(2_000);
    expect(w.A32NX_CARGO_AFT_BULK_LOOSE_DESIRED).toBe(400);
    const gallons = 15_000 / 3.039;
    expect(w.A32NX_FUEL_TOTAL_DESIRED).toBeCloseTo(gallons, 6);
    expect(w.A32NX_FUEL_LEFT_AUX_DESIRED).toBe(228);
    expect(w.A32NX_FUEL_RIGHT_MAIN_DESIRED).toBe(1_816);
    expect(w.A32NX_FUEL_CENTER_DESIRED).toBeCloseTo(gallons - 2 * 228 - 2 * 1_816, 6);
    expect(w.A32NX_FUEL_DESIRED).toBe(15_000);
  });

  it('clamps to the seats, holds and tanks of the aircraft', () => {
    const w = writes(
      loadsheet({
        passengers: [99, 0, 0, 0],
        cargo: [5_000, 0, 0, 0].map(kilograms),
        fuel: kilograms(30_000),
      }),
    );
    expect(seatsTaken(w.A32NX_PAX_A_DESIRED ?? 0)).toBe(36);
    expect(w.A32NX_CARGO_FWD_BAGGAGE_CONTAINER_DESIRED).toBe(3_402);
    expect(w.A32NX_FUEL_TOTAL_DESIRED).toBe(6_267);
  });

  it('is confirmed by the read-back of what it wrote', () => {
    const command = loadsheet();
    const w = writes(command);
    const after = toA32nxCockpitState(
      a32nxCockpitValues({
        paxMass: w.A32NX_WB_PER_PAX_WEIGHT ?? 0,
        bagMass: w.A32NX_WB_PER_BAG_WEIGHT ?? 0,
        paxADesired: w.A32NX_PAX_A_DESIRED ?? 0,
        paxBDesired: w.A32NX_PAX_B_DESIRED ?? 0,
        paxCDesired: w.A32NX_PAX_C_DESIRED ?? 0,
        paxDDesired: w.A32NX_PAX_D_DESIRED ?? 0,
        cargoFwdDesired: w.A32NX_CARGO_FWD_BAGGAGE_CONTAINER_DESIRED ?? 0,
        cargoAftContainerDesired: w.A32NX_CARGO_AFT_CONTAINER_DESIRED ?? 0,
        cargoAftBaggageDesired: w.A32NX_CARGO_AFT_BAGGAGE_DESIRED ?? 0,
        cargoAftBulkDesired: w.A32NX_CARGO_AFT_BULK_LOOSE_DESIRED ?? 0,
        fuelTotalDesired: w.A32NX_FUEL_TOTAL_DESIRED ?? 0,
      }),
      at,
    );
    expect(after?.loading).toMatchObject({
      targetPassengers: command.passengers,
      targetCargo: command.cargo,
      passengerMass: 90,
    });
    expect(after?.loading?.targetFuel).toBeCloseTo(15_000, 3);
  });
});

describe('A32NX load sample', () => {
  it('reads passengers, holds, fuel, weights and the aircraft CG', () => {
    expect(toA32nxLoad(a32nxLoadValues(), at)).toEqual({
      sampledAt: at,
      passengers: [31, 36, 42, 41],
      passengerMass: 84,
      cargo: [1_660, 1_420, 1_235, 876],
      fuel: 9_800,
      grossWeight: 70_091,
      zeroFuelCg: 27.4,
      grossWeightCg: 28.1,
    });
  });

  it('reports no CG the aircraft has not computed, and rejects malformed samples', () => {
    const load = toA32nxLoad(a32nxLoadValues({ 11: 0, 12: 0 }), at);
    expect(load?.zeroFuelCg).toBeNull();
    expect(load?.grossWeightCg).toBeNull();
    expect(toA32nxLoad(a32nxLoadValues().slice(1), at)).toBeNull();
    expect(toA32nxLoad(a32nxLoadValues({ 3: Number.NaN }), at)).toBeNull();
    expect(toA32nxLoad(['x', ...a32nxLoadValues().slice(1)], at)).toBeNull();
  });

  it('is published once per second by the transport, and stops with the aircraft', async () => {
    const connector = new FakeSimConnectConnector();
    const transport = new SimConnectTransport({ connector, clock: new ManualClock(5_000) });
    const events: ProviderEvent[] = [];
    transport.onEvent((event) => events.push(event));
    await transport.start();
    connector.session.push('TITLE', ['FlyByWire A320neo (LEAP)']);
    const subscription = [...connector.session.subscriptions].find(
      (s) => s.variables === A32NX_LOAD_VARIABLES,
    );
    expect(subscription?.rate).toEqual({ kind: 'secondOnChange' });
    connector.session.push(A32NX_COCKPIT_FIRST_VARIABLE, a32nxCockpitValues());
    connector.session.push('L:A32NX_PAX_A', a32nxLoadValues());
    connector.session.push('L:A32NX_PAX_A', ['bad']);
    const loads = events.filter((event) => event.type === 'aircraft.loadSampled');
    expect(loads).toHaveLength(1);
    connector.session.quit();
    expect(
      [...connector.session.subscriptions].some((s) => s.variables === A32NX_LOAD_VARIABLES),
    ).toBe(false);
  });
});
