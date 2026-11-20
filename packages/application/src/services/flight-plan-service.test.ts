import { describe, expect, it } from 'vitest';
import {
  buildFlightPlan,
  destinationPoint,
  meters,
  type DomainEvent,
} from '@remote-cockpit/domain';
import { err } from '@remote-cockpit/shared';
import { EventBus } from '../events/event-bus';
import { sampleAircraftState } from '../testing/builders';
import { ManualClock } from '../testing/fakes';
import {
  FakeSimBriefSource,
  InMemoryFlightPlanRepository,
  fakePlanFileParser,
  sampleFlightPlanInput,
} from '../testing/flight-plan-fakes';
import { FlightPlanService } from './flight-plan-service';

function setup(stored = new InMemoryFlightPlanRepository()) {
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
