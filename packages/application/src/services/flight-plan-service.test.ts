import { describe, expect, it } from 'vitest';
import {
  buildFlightPlan,
  destinationPoint,
  meters,
  type DomainEvent,
  type FlightPlanInput,
  type GeoPoint,
} from '@remote-cockpit/domain';
import type { FmsFlightPlanReader, FmsReadResult } from '../ports/fms';
import { err } from '@remote-cockpit/shared';
import { EventBus } from '../events/event-bus';
import { sampleAircraftState } from '../testing/builders';
import { ManualClock, ManualScheduler } from '../testing/fakes';
import {
  FakeSimBriefSource,
  InMemoryFlightPlanRepository,
  fakePlanFileParser,
  sampleFlightPlanInput,
} from '../testing/flight-plan-fakes';
import { FlightPlanService } from './flight-plan-service';

function setup(
  stored = new InMemoryFlightPlanRepository(),
  locateRunway?: (icao: string, runway: string) => Promise<GeoPoint | null>,
) {
  const eventBus = new EventBus();
  const events: DomainEvent[] = [];
  eventBus.subscribeAll((event) => events.push(event));
  const simBrief = new FakeSimBriefSource();
  const persistErrors: unknown[] = [];
  const service = new FlightPlanService({
    eventBus,
    repository: stored,
    simBrief,
    parsePlanFile: fakePlanFileParser,
    clock: new ManualClock(5_000),
    onPersistError: (error) => persistErrors.push(error),
    ...(locateRunway ? { locateRunway } : {}),
  });
  const sample = (lat: number, lon: number, onGround = false, groundSpeed = 300) => {
    eventBus.publish({
      type: 'aircraft.stateSampled',
      state: sampleAircraftState({
        position: { position: { lat, lon }, onGround, groundSpeed: groundSpeed as never },
      }),
    });
  };
  return { eventBus, events, simBrief, service, repository: stored, persistErrors, sample };
}

describe('FlightPlanService', () => {
  it('starts with the persisted plan', async () => {
    const repository = new InMemoryFlightPlanRepository();
    repository.stored = buildFlightPlan(sampleFlightPlanInput('saved'));
    const { service } = setup(repository);
    await service.ready();
    expect(service.current()?.id).toBe('saved');
  });

  it('imports from SimBrief, persists the plan and announces it', async () => {
    const { service, simBrief, repository, events } = setup();
    const result = await service.importSimBrief({ username: 'pilot' });
    expect(result.ok && result.value.sid).toBe('SID1');
    expect(simBrief.requests).toEqual([{ username: 'pilot' }]);
    expect(repository.stored?.id).toBe('plan-1');
    expect(events.find((e) => e.type === 'flightPlan.changed')).toMatchObject({
      plan: { id: 'plan-1' },
    });
  });

  it('imports plan files and passes import errors on unchanged', async () => {
    const { service, simBrief } = setup();
    const file = await service.importPlanFile('PLAN:from-file');
    expect(file.ok && file.value).toMatchObject({ id: 'from-file', importedAt: 5_000 });
    expect(await service.importPlanFile('junk')).toEqual({
      ok: false,
      error: { kind: 'invalidPlanFile', reason: 'not a plan' },
    });
    simBrief.next = err({ kind: 'unknownPilot' });
    expect(await service.importSimBrief({ userId: '1' })).toEqual({
      ok: false,
      error: { kind: 'unknownPilot' },
    });
    expect(service.current()?.id).toBe('from-file'); // a failed import keeps the active plan
  });

  it('sequences the active plan on every aircraft sample and publishes progress', async () => {
    const { service, sample, events } = setup();
    await service.importSimBrief({ username: 'pilot' });
    const plan = service.current();
    if (!plan) throw new Error('plan');
    sample(plan.origin.position.lat, plan.origin.position.lon, true, 10);
    expect(service.progress()?.activeLegIndex).toBe(0);
    // Halfway along the second leg.
    const onLeg2 = destinationPoint(
      plan.legs[0]?.to.position ?? plan.origin.position,
      0,
      meters(20 * 1852),
    );
    sample(onLeg2.lat, onLeg2.lon);
    expect(service.progress()?.activeLegIndex).toBe(1);
    const progressed = events.filter((e) => e.type === 'flightPlan.progressed');
    expect(progressed.at(-1)).toMatchObject({ planId: 'plan-1', progress: { activeLegIndex: 1 } });
  });

  it('restarts sequencing with a new plan and stops after clearing', async () => {
    const { service, sample, repository, events } = setup();
    await service.importSimBrief({ username: 'pilot' });
    sample(49.5, 2.0);
    await service.importPlanFile('PLAN:second');
    expect(service.progress()).toBeNull();
    await service.clear();
    expect(service.current()).toBeNull();
    expect(repository.stored).toBeNull();
    const count = events.length;
    sample(49.5, 2.0);
    expect(events.filter((e) => e.type === 'flightPlan.progressed')).toHaveLength(
      events.slice(0, count).filter((e) => e.type === 'flightPlan.progressed').length,
    );
    expect(events.at(-2)).toMatchObject({ type: 'flightPlan.changed', plan: null });
  });

  it('starts an imported plan at its departure runway threshold once located', async () => {
    const threshold = { lat: 49.0245, lon: 2.5248 };
    const asked: string[] = [];
    const { service, repository, events } = setup(undefined, (icao, runway) => {
      asked.push(`${icao} ${runway}`);
      return Promise.resolve(threshold);
    });
    const result = await service.importSimBrief({ username: 'pilot' });
    expect(result.ok && result.value.origin.runwayThreshold).toBeNull(); // the import does not wait
    await service.settled();
    expect(asked).toEqual(['LFPG 27L']);
    const plan = service.current();
    expect(plan?.origin.runwayThreshold).toEqual(threshold);
    expect(repository.stored?.origin.runwayThreshold).toEqual(threshold);
    const changed = events.filter((e) => e.type === 'flightPlan.changed');
    expect(changed).toHaveLength(2);
    // The first leg is now measured from the threshold.
    const before = result.ok ? (result.value.legs[0]?.distanceNm ?? 0) : 0;
    expect(plan?.legs[0]?.distanceNm).not.toBe(before);
  });

  it('keeps the airport start when the runway is unknown, fails, or a newer plan arrived', async () => {
    let release: (point: GeoPoint | null) => void = () => undefined;
    const { service } = setup(
      undefined,
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    await service.importSimBrief({ username: 'pilot' });
    await service.clear(); // the pilot moves on before the airport data answers
    release({ lat: 1, lon: 1 });
    await service.settled();
    expect(service.current()).toBeNull();

    const failing = setup(undefined, () => Promise.reject(new Error('offline')));
    await failing.service.importSimBrief({ username: 'pilot' });
    await failing.service.settled();
    expect(failing.service.current()?.origin.runwayThreshold).toBeNull();

    const unknown = setup(undefined, () => Promise.resolve(null));
    await unknown.service.importSimBrief({ username: 'pilot' });
    await unknown.service.settled();
    expect(unknown.service.current()?.origin.runwayThreshold).toBeNull();
  });

  it('clears the imported plan and its progress when the simulator loads a flight', async () => {
    const { service, eventBus, events, repository, sample } = setup();
    await service.importSimBrief({ username: 'pilot' });
    sample(49.0097, 2.5479, true, 0);
    expect(service.progress()).not.toBeNull();
    events.length = 0;
    eventBus.publish({ type: 'simulator.flightLoaded', flight: null });
    await service.settled();
    await Promise.resolve();
    expect(service.current()).toBeNull();
    expect(service.progress()).toBeNull();
    expect(repository.stored).toBeNull();
    expect(events).toContainEqual({ type: 'flightPlan.changed', plan: null });
  });

  it('keeps the plan active when it cannot be saved', async () => {
    const repository = new InMemoryFlightPlanRepository();
    repository.failing = true;
    const { service, persistErrors } = setup(repository);
    expect((await service.importSimBrief({ username: 'pilot' })).ok).toBe(true);
    expect(service.current()?.id).toBe('plan-1');
    expect(persistErrors).toHaveLength(1);
    service.dispose();
  });
});

describe('FlightPlanService with a live FMS link', () => {
  class ScriptedReader implements FmsFlightPlanReader {
    next: FmsReadResult = { status: 'unreachable', detail: 'Developer Mode is off' };
    reads = 0;
    read(): Promise<FmsReadResult> {
      this.reads += 1;
      return Promise.resolve(this.next);
    }
  }
  const connected = (
    id: string,
    activeLegIndex = 0,
    extra: Partial<FlightPlanInput> = {},
  ): FmsReadResult => ({
    status: 'connected',
    snapshot: { input: { ...sampleFlightPlanInput(id), source: 'fms', ...extra }, activeLegIndex },
  });

  function setupLive() {
    const eventBus = new EventBus();
    const events: DomainEvent[] = [];
    eventBus.subscribeAll((event) => events.push(event));
    const clock = new ManualClock(0);
    const scheduler = new ManualScheduler(clock);
    const reader = new ScriptedReader();
    const simBrief = new FakeSimBriefSource();
    const service = new FlightPlanService({
      eventBus,
      repository: new InMemoryFlightPlanRepository(),
      simBrief,
      parsePlanFile: fakePlanFileParser,
      clock,
      fms: { reader, scheduler, intervalMs: 2_000, offlineIntervalMs: 5_000 },
    });
    const changes = () => events.filter((e) => e.type === 'flightPlan.changed');
    const flush = async (ms: number) => {
      scheduler.advance(ms);
      for (let i = 0; i < 5; i++) await Promise.resolve();
    };
    return { eventBus, events, scheduler, reader, simBrief, service, changes, flush };
  }

  it('reports the link state, and that it is off without a reader', async () => {
    const { service, reader, flush } = setupLive();
    expect(service.fmsLink().status).toBe('unreachable');
    service.start();
    await flush(0);
    expect(service.fmsLink()).toEqual({ status: 'unreachable', detail: 'Developer Mode is off' });
    expect(reader.reads).toBe(1);
    await flush(5_000); // slower polling while offline
    expect(reader.reads).toBe(2);
    expect(setup().service.fmsLink().status).toBe('disabled');
  });

  it('gives the FMS plan priority and announces it only when it changes', async () => {
    const { service, reader, changes, flush } = setupLive();
    await service.importPlanFile('PLAN:imported');
    reader.next = connected('fms-EDDM-LFPG');
    service.start();
    await flush(0);
    expect(service.current()?.id).toBe('fms-EDDM-LFPG');
    expect(service.fmsLink().status).toBe('connected');
    const announced = changes().length;
    await flush(2_000); // same plan
    expect(changes()).toHaveLength(announced);
    reader.next = connected('fms-EDDM-LFPG', 0, { approach: 'ILS09L' }); // pilot edits the MCDU
    await flush(2_000);
    expect(changes()).toHaveLength(announced + 1);
    expect(service.current()?.approach).toBe('ILS09L');
    // Importing while the FMS is connected stores the import but keeps the FMS plan active.
    await service.importPlanFile('PLAN:later');
    expect(service.current()?.id).toBe('fms-EDDM-LFPG');
    service.dispose();
  });

  it('keeps the SimBrief briefing data on the FMS plan of the same flight', async () => {
    const { service, simBrief, reader, changes, flush } = setupLive();
    const load = {
      passengers: 150,
      passengerMassKg: 12_600,
      baggageMassKg: 2_000,
      freightKg: 500,
      blockFuelKg: 6_000,
      taxiFuelKg: 200,
      tripFuelKg: 2_800,
    };
    reader.next = connected('fms-plan');
    service.start();
    await flush(0);
    const announced = changes().length;
    simBrief.next = { ok: true, value: { ...sampleFlightPlanInput('sb'), plannedLoad: load } };
    await service.importSimBrief({ username: 'pilot' });
    expect(changes()).toHaveLength(announced + 1); // clients see the OFP data appear
    const plan = service.current();
    expect(plan).toMatchObject({ id: 'fms-plan', source: 'fms', plannedLoad: load });
    await flush(2_000);
    expect(service.current()).toBe(plan); // stable identity: no re-announce
    reader.next = connected('fms-other', 0, {
      destination: { ...sampleFlightPlanInput('x').destination, icao: 'EGLL' },
    });
    await flush(2_000);
    expect(service.current()?.plannedLoad).toBeNull(); // another flight: no stale OFP
    service.dispose();
  });

  it('keeps the cruise level the FMS clears on entering the descent', async () => {
    const { service, reader, changes, flush } = setupLive();
    reader.next = connected('fms-plan', 0, { cruiseAltitudeFt: 35_000 });
    service.start();
    await flush(0);
    const plan = service.current();
    const announced = changes().length;
    reader.next = connected('fms-plan', 0, { cruiseAltitudeFt: null }); // DESCENT phase
    await flush(2_000);
    expect(service.current()).toBe(plan); // nothing changed for the clients
    expect(changes()).toHaveLength(announced);
    // Another flight does not inherit it.
    reader.next = connected('fms-next', 0, { cruiseAltitudeFt: null });
    await flush(2_000);
    expect(service.current()?.cruiseAltitudeFt).toBeNull();
    service.dispose();
  });

  it('takes the imported cruise level for the same flight when the FMS has none', async () => {
    const { service, reader, flush } = setupLive();
    await service.importPlanFile('PLAN:briefed'); // same airports as the FMS plan, 30,000 ft
    reader.next = connected('fms-plan', 0, { cruiseAltitudeFt: null });
    service.start();
    await flush(0);
    expect(service.current()?.cruiseAltitudeFt).toBe(30_000);
    service.dispose();
  });

  it('on a flight restart, drops the old import and follows what the FMS holds next', async () => {
    const { service, reader, eventBus, changes, flush } = setupLive();
    await service.importPlanFile('PLAN:old-flight');
    reader.next = connected('fms-plan');
    service.start();
    await flush(0);
    const announced = changes().length;
    eventBus.publish({ type: 'simulator.flightLoaded', flight: 'restart.flt' });
    await flush(0);
    expect(changes()).toHaveLength(announced + 1); // clients reset the progress
    expect(service.current()?.id).toBe('fms-plan');
    reader.next = { status: 'empty', detail: 'No flight plan in the MCDU' }; // the MCDU reset
    await flush(2_000);
    expect(service.current()).toBeNull(); // not the previous flight's import
    service.dispose();
  });

  it('uses the FMS active leg instead of sequencing', async () => {
    const { service, reader, eventBus, flush } = setupLive();
    reader.next = connected('fms-plan', 2);
    service.start();
    await flush(0);
    eventBus.publish({ type: 'aircraft.stateSampled', state: sampleAircraftState() }); // at the origin
    expect(service.progress()?.activeLegIndex).toBe(2);
    reader.next = connected('fms-plan', 1);
    await flush(2_000);
    eventBus.publish({ type: 'aircraft.stateSampled', state: sampleAircraftState() });
    expect(service.progress()?.activeLegIndex).toBe(1);
    service.dispose();
  });

  it('falls back to the imported plan only once the FMS cannot be read', async () => {
    const { service, reader, changes, flush } = setupLive();
    await service.importPlanFile('PLAN:imported');
    reader.next = connected('fms-plan');
    service.start();
    await flush(0);
    reader.next = { status: 'unreachable', detail: 'gone' };
    await flush(2_000);
    await flush(5_000);
    expect(service.current()?.id).toBe('fms-plan'); // two failures: kept
    await flush(5_000);
    expect(service.current()?.id).toBe('imported');
    expect(changes().at(-1)).toMatchObject({ plan: { id: 'imported' } });

    reader.next = connected('fms-plan');
    await flush(5_000);
    expect(service.current()?.id).toBe('fms-plan');
    // An empty MCDU is the aircraft's answer: no plan, whatever was imported.
    reader.next = { status: 'empty', detail: 'The MCDU has no active flight plan.' };
    await flush(2_000);
    expect(service.current()).toBeNull();
    expect(changes().at(-1)).toMatchObject({ plan: null });
    // Importing while the FMS is readable stores the plan for later but does not show it.
    await service.importPlanFile('PLAN:later');
    expect(service.current()).toBeNull();
    service.dispose();
  });
});
