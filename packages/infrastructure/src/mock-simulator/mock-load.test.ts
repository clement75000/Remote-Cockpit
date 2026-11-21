import { describe, expect, it } from 'vitest';
import type { ProviderEvent } from '@remote-cockpit/application';
import { ManualClock, ManualScheduler } from '@remote-cockpit/application/testing';
import {
  kilograms,
  timestamp,
  type AircraftCommand,
  type AircraftLoad,
} from '@remote-cockpit/domain';
import {
  INITIAL_MOCK_LOAD,
  boardingDone,
  initialMockLoading,
  refuelDone,
  stepMockLoad,
  toMockAircraftLoad,
} from './mock-load';
import { MockSimulatorProvider } from './mock-simulator-provider';

const loadsheet: AircraftCommand = {
  type: 'loading.loadsheet',
  passengers: [36, 42, 48, 48],
  passengerMass: kilograms(84),
  baggageMass: kilograms(20),
  cargo: [2_000, 1_500, 1_300, 900].map(kilograms),
  fuel: kilograms(11_000),
};

describe('mock boarding', () => {
  it('starts boarded: nothing to load', () => {
    const loading = initialMockLoading();
    expect(boardingDone(INITIAL_MOCK_LOAD, loading)).toBe(true);
    expect(refuelDone(INITIAL_MOCK_LOAD, loading)).toBe(true);
  });

  it('boards zone after zone, loads holds and refuels at the rates', () => {
    const loading = {
      ...initialMockLoading(),
      boardingActive: true,
      refuelActive: true,
      targetPassengers: [36, 42, 48, 48],
      targetCargo: [1_000, 1_420, 1_235, 876].map(kilograms),
      targetFuel: kilograms(9_000),
    };
    const next = stepMockLoad(INITIAL_MOCK_LOAD, loading, 1);
    expect(next.passengers).toEqual([34, 36, 42, 41]);
    expect(next.cargo[0]).toBe(1_540);
    expect(next.fuel).toBe(9_650);
    const idle = stepMockLoad(
      INITIAL_MOCK_LOAD,
      { ...loading, boardingActive: false, refuelActive: false },
      1,
    );
    expect(idle).toEqual(INITIAL_MOCK_LOAD);
  });

  it('reports the aircraft CG of what is on board', () => {
    const load = toMockAircraftLoad(INITIAL_MOCK_LOAD, kilograms(84), timestamp(5));
    expect(load.grossWeight).toBe(70_091);
    expect(load.zeroFuelCg).not.toBeNull();
    expect(load.passengers).toEqual([31, 36, 42, 41]);
  });

  it('loads a loadsheet sent to the provider, then stops loading', async () => {
    const clock = new ManualClock(0);
    const scheduler = new ManualScheduler(clock);
    const provider = new MockSimulatorProvider({
      clock,
      scheduler,
      commandLatencyMs: { min: 0, max: 0 },
    });
    const events: ProviderEvent[] = [];
    provider.onEvent((event) => events.push(event));
    await provider.connect();
    const loads = () =>
      events.flatMap((e): AircraftLoad[] => (e.type === 'aircraft.loadSampled' ? [e.load] : []));
    expect(loads()).toHaveLength(1);
    await provider.execute(loadsheet);
    scheduler.advance(1);
    const cockpit = () =>
      events.flatMap((e) => (e.type === 'aircraft.cockpitSampled' ? [e.state] : [])).at(-1);
    expect(cockpit()?.loading).toMatchObject({ boardingActive: true, targetFuel: 11_000 });
    scheduler.advance(60_000);
    expect(cockpit()?.loading).toMatchObject({ boardingActive: false, refuelActive: false });
    expect(loads().at(-1)).toMatchObject({ passengers: [36, 42, 48, 48], fuel: 11_000 });
    await provider.disconnect();
  });
});
