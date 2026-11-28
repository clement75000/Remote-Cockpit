import { describe, expect, it } from 'vitest';
import {
  buildFlightPlan,
  feet,
  feetPerMinute,
  knots,
  type DomainEvent,
  type FlightPlan,
} from '@remote-cockpit/domain';
import { verticalProfileDtoSchema, vnavStatusDtoSchema } from '@remote-cockpit/shared';
import { EventBus } from '../events/event-bus';
import { sampleAircraftState } from '../testing/builders';
import { sampleFlightPlanInput } from '../testing/flight-plan-fakes';
import { AircraftStateService } from './aircraft-state-service';
import { VnavService } from './vnav-service';

const PLAN = buildFlightPlan(sampleFlightPlanInput('plan-1'));

function setup(initial: FlightPlan | null = PLAN) {
  const eventBus = new EventBus();
  const events: DomainEvent[] = [];
  const aircraftState = new AircraftStateService(eventBus);
  let plan = initial;
  const service = new VnavService({
    eventBus,
    flightPlans: { current: () => plan },
    aircraftState,
  });
  eventBus.subscribeAll((event) => events.push(event));
  const setPlan = (next: FlightPlan | null) => {
    plan = next;
    eventBus.publish({ type: 'flightPlan.changed', plan: next });
  };
  /** An aircraft sample in descent, then the sequencing result that follows it. */
  const fly = (distanceToDestinationNm: number, planId = 'plan-1') => {
    eventBus.publish({
      type: 'aircraft.stateSampled',
      state: sampleAircraftState({
        position: {
          altitudeMsl: feet(12_000),
          indicatedAltitude: feet(12_000),
          verticalSpeed: feetPerMinute(-1_500),
          groundSpeed: knots(320),
          onGround: false,
        },
      }),
    });
    eventBus.publish({
      type: 'flightPlan.progressed',
      planId,
      progress: {
        activeLegIndex: 2,
        distanceToNextNm: distanceToDestinationNm,
        crossTrackNm: 0,
        timeToNextS: 300,
        distanceToDestinationNm,
        complete: false,
      },
    });
  };
  const last = <T extends DomainEvent['type']>(type: T) =>
    events.filter((e): e is Extract<DomainEvent, { type: T }> => e.type === type).at(-1);
  return { eventBus, events, service, setPlan, fly, last };
}

describe('VnavService', () => {
  it('computes the profile of the active plan, in the wire format', () => {
    const { service } = setup();
    const answer = service.verticalProfile();
    expect(answer.unavailable).toBeNull();
    expect(answer.profile?.planId).toBe('plan-1');
    expect(verticalProfileDtoSchema.safeParse(answer.profile).success).toBe(true);
    // Computed once per plan.
    expect(service.verticalProfile().profile).toBe(answer.profile);
  });

  it('says why there is no profile', () => {
    expect(setup(null).service.verticalProfile()).toEqual({ profile: null, unavailable: 'noPlan' });
    const noCruise = buildFlightPlan({
      ...sampleFlightPlanInput('x'),
      cruiseAltitudeFt: null,
      waypoints: sampleFlightPlanInput('x').waypoints.map((w) => ({
        ...w,
        plannedAltitudeFt: null,
      })),
    });
    expect(setup(noCruise).service.verticalProfile()).toEqual({
      profile: null,
      unavailable: 'noCruiseAltitude',
    });
  });

  it('falls back on the highest level flown when the FMS cleared its cruise level', () => {
    const noCruise = buildFlightPlan({
      ...sampleFlightPlanInput('plan-1'),
      cruiseAltitudeFt: null,
      waypoints: sampleFlightPlanInput('plan-1').waypoints.map((w) => ({
        ...w,
        plannedAltitudeFt: null,
      })),
    });
    const { service, fly, events } = setup(noCruise);
    expect(service.verticalProfile().unavailable).toBe('noCruiseAltitude');
    fly(30);
    const answer = service.verticalProfile();
    expect(answer.profile?.cruiseAltitudeFt).toBe(12_000);
    const published = events.filter((e) => e.type === 'vnav.profileChanged');
    expect(published).toHaveLength(1);
    expect(service.status()).not.toBeNull();
    fly(28); // same level: nothing new to publish
    expect(events.filter((e) => e.type === 'vnav.profileChanged')).toHaveLength(1);
    expect(service.verticalProfile().profile).toBe(answer.profile);
  });

  it('publishes the new profile when the plan changes, and resets the status', () => {
    const { setPlan, last, service, fly } = setup(null);
    setPlan(PLAN);
    expect(last('vnav.profileChanged')?.profile?.planId).toBe('plan-1');
    fly(30);
    expect(service.status()).not.toBeNull();
    setPlan(null);
    expect(last('vnav.profileChanged')?.profile).toBeNull();
    expect(last('vnav.statusUpdated')?.status).toBeNull();
    expect(service.status()).toBeNull();
  });

  it('follows each sequencing result with the deviation and advice', () => {
    const { fly, last, service } = setup();
    fly(30);
    const status = last('vnav.statusUpdated')?.status;
    expect(status).toMatchObject({
      planId: 'plan-1',
      phase: 'descent',
      currentVerticalSpeedFpm: -1_500,
    });
    expect(vnavStatusDtoSchema.safeParse(status).success).toBe(true);
    expect(service.status()).toBe(status);
  });

  it('has no status for a progress of another plan, or after a disconnect', () => {
    const { fly, last, eventBus, service } = setup();
    fly(30, 'other-plan');
    expect(last('vnav.statusUpdated')?.status).toBeNull();
    fly(30);
    eventBus.publish({ type: 'simulator.connectionChanged', status: 'connecting' });
    expect(service.status()).not.toBeNull();
    eventBus.publish({ type: 'simulator.connectionChanged', status: 'disconnected' });
    expect(service.status()).toBeNull();
    expect(last('vnav.statusUpdated')?.status).toBeNull();
  });

  it('stops listening once disposed', () => {
    const { service, fly } = setup();
    service.dispose();
    fly(30);
    expect(service.status()).toBeNull();
  });
});
