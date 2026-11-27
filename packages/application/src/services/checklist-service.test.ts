import { describe, expect, it } from 'vitest';
import {
  A320_NORMAL_CHECKLISTS,
  itemStatus,
  newChecklistSession,
  withItemStatus,
} from '@remote-cockpit/checklist';
import {
  feet,
  feetPerMinute,
  knots,
  timestamp,
  type CockpitState,
  type DomainEvent,
  volts,
} from '@remote-cockpit/domain';
import { EventBus } from '../events/event-bus';
import { sampleAircraftState, sampleDetectedA32nx } from '../testing/builders';
import { InMemoryChecklistSessionRepository } from '../testing/checklist-fakes';
import { sampleCockpitState } from '../testing/cockpit-fakes';
import { ManualClock } from '../testing/fakes';
import { AircraftStateService } from './aircraft-state-service';
import { ChecklistService } from './checklist-service';
import { FlightPhaseService } from './flight-phase-service';

function setup(repository = new InMemoryChecklistSessionRepository(), senseEveryMs = 0) {
  const eventBus = new EventBus();
  const events: DomainEvent[] = [];
  const clock = new ManualClock(1_000);
  const aircraftState = new AircraftStateService(eventBus);
  const flightPhase = new FlightPhaseService({ eventBus, aircraftState });
  let ids = 0;
  const errors: unknown[] = [];
  const service = new ChecklistService({
    eventBus,
    repository,
    clock,
    newId: () => `flight-${String((ids += 1))}`,
    checklists: A320_NORMAL_CHECKLISTS,
    aircraftState,
    flightPhase,
    onPersistError: (error) => errors.push(error),
    senseEveryMs,
  });
  eventBus.subscribeAll((event) => events.push(event));
  const cockpit = (state: CockpitState) => {
    eventBus.publish({ type: 'aircraft.cockpitSampled', state });
  };
  const sample = (position: Parameters<typeof sampleAircraftState>[0] = {}) => {
    eventBus.publish({ type: 'aircraft.stateSampled', state: sampleAircraftState(position) });
  };
  const count = (type: DomainEvent['type']) => events.filter((e) => e.type === type).length;
  return { eventBus, service, repository, cockpit, sample, count, errors, flightPhase, clock };
}

/** At the gate, batteries off: only the A32NX defaults that hold count. */
const atGateBatteriesOff = (): CockpitState => {
  const state = sampleCockpitState();
  return {
    ...state,
    overhead: {
      ...state.overhead,
      batteries: { bat1: false, bat2: false },
      batteryVoltage: { bat1: volts(28), bat2: volts(27.6) },
      pushbuttons: {
        gen1: true,
        gen2: true,
        apuGen: true,
        busTie: true,
        acEssFeed: true,
        commercial: true,
        galyCab: true,
        hydEng1Pump: true,
        hydEng2Pump: true,
        hydBlueElecPump: true,
        hydYellowElecPump: true,
        hydPtu: true,
        fuelModeSel: true,
        adirsIr1: true,
        adirsIr2: true,
        adirsIr3: true,
        adirsAdr1: true,
        adirsAdr2: true,
        adirsAdr3: true,
        engBleed1: true,
        engBleed2: true,
        hotAir: true,
        ramAir: true,
      },
      lights: {
        batteries: { bat1: { upper: false, lower: false }, bat2: { upper: false, lower: false } },
        fuelPumps: {
          l1: { upper: false, lower: false },
          l2: { upper: false, lower: false },
          c1: { upper: false, lower: false },
          c2: { upper: false, lower: false },
          r1: { upper: false, lower: false },
          r2: { upper: false, lower: false },
        },
        crossfeed: { upper: false, lower: false },
        externalPower: { upper: false, lower: false },
        packs: { pack1: { upper: false, lower: false }, pack2: { upper: false, lower: false } },
        antiIce: {
          wing: { upper: false, lower: false },
          eng1: { upper: false, lower: false },
          eng2: { upper: false, lower: false },
        },
        probeWindowHeat: { upper: false, lower: false },
        crewOxygen: { upper: false, lower: false },
        pressModeSel: { upper: false, lower: false },
        ditching: { upper: false, lower: false },
        pushbuttons: {
          gen1: { upper: false, lower: false },
          gen2: { upper: false, lower: false },
          apuGen: { upper: false, lower: false },
          busTie: { upper: false, lower: false },
          acEssFeed: { upper: false, lower: false },
          commercial: { upper: false, lower: false },
          galyCab: { upper: false, lower: false },
          hydEng1Pump: { upper: false, lower: false },
          hydEng2Pump: { upper: false, lower: false },
          hydBlueElecPump: { upper: false, lower: false },
          hydYellowElecPump: { upper: false, lower: false },
          hydPtu: { upper: false, lower: false },
          fuelModeSel: { upper: false, lower: false },
          adirsIr1: { upper: false, lower: false },
          adirsIr2: { upper: false, lower: false },
          adirsIr3: { upper: false, lower: false },
          adirsAdr1: { upper: false, lower: false },
          adirsAdr2: { upper: false, lower: false },
          adirsAdr3: { upper: false, lower: false },
          engBleed1: { upper: false, lower: false },
          engBleed2: { upper: false, lower: false },
          hotAir: { upper: false, lower: false },
          ramAir: { upper: false, lower: false },
          idg1: { upper: false, lower: false },
          idg2: { upper: false, lower: false },
          adirsOnBat: { upper: false, lower: false },
          apuBleed: { upper: false, lower: false },
        },
      },
      adirs: { ir1: 'off', ir2: 'off', ir3: 'off' },
    },
  };
};

describe('FlightPhaseService', () => {
  it('derives the phase from the samples and announces changes only', () => {
    const { flightPhase, sample, count, eventBus } = setup();
    expect(flightPhase.current()).toBeNull();
    sample();
    sample({ sampledAt: 1_000 });
    expect(flightPhase.current()).toBe('preflight');
    sample({ sampledAt: 2_000, position: { groundSpeed: knots(15) } });
    expect(flightPhase.current()).toBe('taxiOut');
    expect(count('aircraft.phaseChanged')).toBe(2);
    eventBus.publish({ type: 'simulator.flightLoaded', flight: null });
    expect(flightPhase.current()).toBeNull();
    eventBus.publish({ type: 'simulator.flightLoaded', flight: null }); // already unknown
    expect(count('aircraft.phaseChanged')).toBe(3);
  });

  it('uses the cockpit read-back and forgets the phase with the aircraft', () => {
    const { flightPhase, sample, cockpit, eventBus } = setup();
    cockpit(
      sampleCockpitState({
        flightControls: { ...sampleCockpitState().flightControls, flaps: '1' },
      }),
    );
    sample({
      position: {
        onGround: false,
        altitudeMsl: feet(15_000),
        indicatedAltitude: feet(15_000),
        verticalSpeed: feetPerMinute(-1_000),
      },
    });
    expect(flightPhase.current()).toBe('approach'); // flaps out
    eventBus.publish({ type: 'aircraft.detected', aircraft: sampleDetectedA32nx() });
    expect(flightPhase.current()).toBeNull();
    sample();
    eventBus.publish({ type: 'simulator.connectionChanged', status: 'connected' });
    expect(flightPhase.current()).toBe('preflight');
    eventBus.publish({ type: 'simulator.connectionChanged', status: 'disconnected' });
    expect(flightPhase.current()).toBeNull();
    flightPhase.dispose();
  });

  it('keeps the pre-flight while the tug pushes back', async () => {
    const { service, flightPhase, sample, cockpit } = setup();
    await service.ready();
    const base = sampleCockpitState();
    const pushing = (pushback: boolean): CockpitState => ({
      ...base,
      ground: { ...base.ground, pushback },
    });
    sample();
    cockpit(pushing(true));
    sample({ sampledAt: 1_000, position: { groundSpeed: knots(4) } });
    expect(flightPhase.current()).toBe('preflight');
    cockpit(pushing(false));
    sample({ sampledAt: 2_000, position: { groundSpeed: knots(10) } });
    expect(flightPhase.current()).toBe('taxiOut');
    flightPhase.dispose();
  });

  it('does not taxi out while no engine runs', () => {
    const { flightPhase, sample, cockpit } = setup();
    const base = sampleCockpitState();
    const off = { ...base.engines.engine1, state: 'off' as const };
    cockpit({ ...base, engines: { ...base.engines, engine1: off, engine2: off } });
    sample();
    sample({ sampledAt: 1_000, position: { groundSpeed: knots(5) } });
    expect(flightPhase.current()).toBe('preflight');
    flightPhase.dispose();
  });
});

describe('ChecklistService', () => {
  it('starts a session with the first checklist due', async () => {
    const { service } = setup();
    await service.ready();
    const { session, phase, due } = service.snapshot();
    expect(session.flightId).toBe('flight-1');
    expect(session.startedAt).toBe(1_000);
    expect(phase).toBeNull();
    expect(due).toBe('cold-and-dark');
    expect(service.definitions().checklists).toHaveLength(15);
  });

  it('restores the stored session (FR-OPS-09)', async () => {
    const stored = withItemStatus(
      newChecklistSession('stored', timestamp(5)),
      'cold-and-dark',
      'nav-logo',
      'checked',
    );
    const { service } = setup(new InMemoryChecklistSessionRepository(stored));
    await service.ready();
    expect(service.snapshot().session).toBe(stored);
  });

  it('keeps a fresh session when the stored one cannot be read', async () => {
    const repository = new InMemoryChecklistSessionRepository();
    repository.failWith = new Error('disk');
    const { service, errors } = setup(repository);
    await service.ready();
    expect(service.snapshot().session.flightId).toBe('flight-1');
    expect(errors).toHaveLength(1);
  });

  it('ticks items of the due checklist from the cockpit read-back, and persists them', async () => {
    const { service, cockpit, sample, repository, count } = setup();
    await service.ready();
    sample();
    cockpit(atGateBatteriesOff());
    const before = service.snapshot().session;
    expect(itemStatus(before, 'cold-and-dark', 'batteries')).toBe('pending');
    expect(itemStatus(before, 'cold-and-dark', 'crew-oxygen')).toBe('sensedComplete');
    // Not due: AFTER START senses nothing although APU BLEED is off.
    expect(itemStatus(before, 'after-start', 'apu-bleed')).toBe('pending');

    cockpit(sampleCockpitState());
    expect(itemStatus(service.snapshot().session, 'cold-and-dark', 'batteries')).toBe(
      'sensedComplete',
    );
    await service.settled();
    expect(repository.stored).toBe(service.snapshot().session);
    expect(count('checklist.sessionChanged')).toBeGreaterThan(0);
  });

  it('senses aircraft samples at most every senseEveryMs', async () => {
    const { service, cockpit, sample, clock } = setup(undefined, 250);
    await service.ready();
    sample();
    cockpit(atGateBatteriesOff()); // the first cockpit sample is sensed
    expect(itemStatus(service.snapshot().session, 'cold-and-dark', 'crew-oxygen')).toBe(
      'sensedComplete',
    );
    cockpit(sampleCockpitState()); // batteries on, but within 250 ms: not sensed yet
    expect(itemStatus(service.snapshot().session, 'cold-and-dark', 'batteries')).toBe('pending');
    clock.advance(250);
    sample(); // the next sample senses the latest cockpit state
    expect(itemStatus(service.snapshot().session, 'cold-and-dark', 'batteries')).toBe(
      'sensedComplete',
    );
  });

  it('does not announce a sample that changes nothing', async () => {
    const { service, cockpit, count } = setup();
    await service.ready();
    cockpit(sampleCockpitState());
    const announced = count('checklist.sessionChanged');
    cockpit(sampleCockpitState({ sampledAt: 50 }));
    expect(count('checklist.sessionChanged')).toBe(announced);
  });

  it('lets the pilot check, skip and uncheck items; unchecked items sense again', async () => {
    const { service, cockpit } = setup();
    await service.ready();
    const checked = service.setItem('cold-and-dark', 'nav-logo', 'checked');
    expect(checked.ok && itemStatus(checked.value.session, 'cold-and-dark', 'nav-logo')).toBe(
      'checked',
    );
    cockpit(sampleCockpitState());
    service.setItem('cold-and-dark', 'batteries', 'skipped');
    expect(itemStatus(service.snapshot().session, 'cold-and-dark', 'batteries')).toBe('skipped');
    service.setItem('cold-and-dark', 'batteries', 'pending');
    expect(itemStatus(service.snapshot().session, 'cold-and-dark', 'batteries')).toBe(
      'sensedComplete',
    );
  });

  it('refuses unknown checklists and items', async () => {
    const { service } = setup();
    await service.ready();
    expect(service.setItem('nope', 'x', 'checked')).toEqual({
      ok: false,
      error: { kind: 'unknownChecklist', checklistId: 'nope' },
    });
    expect(service.setItem('taxi', 'nope', 'checked')).toEqual({
      ok: false,
      error: { kind: 'unknownItem', checklistId: 'taxi', itemId: 'nope' },
    });
    expect(service.resetChecklist('nope').ok).toBe(false);
  });

  it('resets one checklist', async () => {
    const { service } = setup();
    await service.ready();
    service.setItem('taxi', 'brakes', 'checked');
    service.setItem('cruise', 'fuel', 'checked');
    const reset = service.resetChecklist('taxi');
    expect(reset.ok && reset.value.session.progress).toEqual({ cruise: { fuel: 'checked' } });
  });

  it('moves what is due with the flight phase', async () => {
    const { service, sample, count } = setup();
    await service.ready();
    sample();
    expect(service.snapshot()).toMatchObject({ phase: 'preflight', due: 'cold-and-dark' });
    const announced = count('checklist.sessionChanged');
    sample({ sampledAt: 1_000, position: { groundSpeed: knots(15) } });
    expect(service.snapshot()).toMatchObject({ phase: 'taxiOut', due: 'taxi' });
    expect(count('checklist.sessionChanged')).toBe(announced + 1);
  });

  it('starts a new session when the simulator loads a flight', async () => {
    const { service, eventBus } = setup();
    await service.ready();
    service.setItem('taxi', 'brakes', 'checked');
    eventBus.publish({ type: 'simulator.flightLoaded', flight: 'flight.FLT' });
    expect(service.snapshot().session).toMatchObject({ flightId: 'flight-2', progress: {} });
    expect(service.startNewFlight().session.flightId).toBe('flight-3');
  });

  it('reports write failures and keeps working', async () => {
    const { service, repository, errors } = setup();
    await service.ready();
    repository.failWith = new Error('disk full');
    service.setItem('taxi', 'brakes', 'checked');
    await service.settled();
    expect(errors).toHaveLength(1);
    repository.failWith = null;
    service.setItem('taxi', 'flight-controls', 'checked');
    await service.settled();
    expect(repository.stored?.progress.taxi).toEqual({
      brakes: 'checked',
      'flight-controls': 'checked',
    });
    service.dispose();
  });
});
