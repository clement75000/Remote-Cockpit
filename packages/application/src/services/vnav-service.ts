import {
  A320_VNAV_PERFORMANCE,
  computeVerticalProfile,
  feet,
  knots,
  nauticalMiles,
  vnavStatus,
  type FlightPlan,
  type VerticalProfile,
  type VerticalProfileError,
  type VnavPerformance,
  type VnavStatus,
} from '@remote-cockpit/domain';
import type { EventBus } from '../events/event-bus';
import type { IAircraftStateService } from '../ports';
import type { FlightPlanService } from './flight-plan-service';

export interface VnavServiceOptions {
  readonly eventBus: EventBus;
  readonly flightPlans: Pick<FlightPlanService, 'current'>;
  readonly aircraftState: Pick<IAircraftStateService, 'current'>;
  readonly performance?: VnavPerformance;
}

/** Why the active plan has no profile. */
export type VerticalProfileUnavailable = 'noPlan' | VerticalProfileError['kind'];

export type VerticalProfileAnswer =
  | { readonly profile: VerticalProfile; readonly unavailable: null }
  | { readonly profile: null; readonly unavailable: VerticalProfileUnavailable };

interface Computed {
  readonly plan: FlightPlan;
  readonly answer: VerticalProfileAnswer;
}

/**
 * VNAV (Phase 6, ADR-0013): the computed vertical profile of the active flight plan, and the
 * aircraft's deviation from it with the descent advice. Server-side, like sequencing, so every
 * device shows the same thing. The profile is recomputed when the plan changes and published
 * as `vnav.profileChanged`; the status follows each sequencing result (`vnav.statusUpdated`).
 * Advisory: the aircraft FMS remains the authority.
 */
export class VnavService {
  private computed: Computed | null = null;
  private latest: VnavStatus | null = null;
  private readonly unsubscribes: (() => void)[];
  private readonly performance: VnavPerformance;

  constructor(private readonly options: VnavServiceOptions) {
    this.performance = options.performance ?? A320_VNAV_PERFORMANCE;
    const bus = options.eventBus;
    this.unsubscribes = [
      bus.subscribe('flightPlan.changed', (event) => {
        this.latest = null;
        bus.publish({ type: 'vnav.profileChanged', profile: this.answerFor(event.plan).profile });
        bus.publish({ type: 'vnav.statusUpdated', status: null });
      }),
      // Published while the aircraft sample is handled: the state service already holds it.
      bus.subscribe('flightPlan.progressed', (event) => {
        const plan = options.flightPlans.current();
        const profile = plan?.id === event.planId ? this.answerFor(plan).profile : null;
        const state = options.aircraftState.current();
        this.latest =
          profile && state && event.progress
            ? vnavStatus(
                profile,
                {
                  // Constraints and the FCU are barometric: compare with what the altimeter reads.
                  altitudeFt: feet(state.position.indicatedAltitude),
                  verticalSpeedFpm: state.position.verticalSpeed,
                  groundSpeedKt: knots(state.position.groundSpeed),
                  onGround: state.position.onGround,
                  distanceToDestinationNm: nauticalMiles(event.progress.distanceToDestinationNm),
                },
                this.performance,
              )
            : null;
        bus.publish({ type: 'vnav.statusUpdated', status: this.latest });
      }),
      bus.subscribe('simulator.connectionChanged', (event) => {
        if (event.status !== 'disconnected') return;
        this.latest = null;
        bus.publish({ type: 'vnav.statusUpdated', status: null });
      }),
    ];
  }

  /** The profile of the active plan, or why there is none. */
  verticalProfile(): VerticalProfileAnswer {
    return this.answerFor(this.options.flightPlans.current());
  }

  status(): VnavStatus | null {
    return this.latest;
  }

  dispose(): void {
    for (const unsubscribe of this.unsubscribes) unsubscribe();
  }

  /** Computed once per plan (plans are immutable: a change is a new object). */
  private answerFor(plan: FlightPlan | null): VerticalProfileAnswer {
    if (!plan) return { profile: null, unavailable: 'noPlan' };
    if (this.computed?.plan === plan) return this.computed.answer;
    const result = computeVerticalProfile(plan, this.performance);
    const answer: VerticalProfileAnswer = result.ok
      ? { profile: result.value, unavailable: null }
      : { profile: null, unavailable: result.error.kind };
    this.computed = { plan, answer };
    return answer;
  }
}
