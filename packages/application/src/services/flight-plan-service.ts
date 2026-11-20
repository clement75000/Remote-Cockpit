import {
  buildFlightPlan,
  sequenceFlightPlan,
  type FlightPlan,
  type FlightPlanInput,
  type FlightPlanProgress,
} from '@remote-cockpit/domain';
import { err, ok, type Result } from '@remote-cockpit/shared';
import type { EventBus } from '../events/event-bus';
import type {
  FlightPlanImportError,
  FlightPlanRepository,
  PlanFileParser,
  SimBriefPilot,
  SimBriefSource,
} from '../ports/flight-plan';
import type { Clock } from '../ports/clock';

export interface FlightPlanServiceOptions {
  readonly eventBus: EventBus;
  readonly repository: FlightPlanRepository;
  readonly simBrief: SimBriefSource;
  readonly parsePlanFile: PlanFileParser;
  readonly clock: Clock;
  readonly onPersistError?: (error: unknown) => void;
}

/**
 * The active flight plan (FR-NAV-09). One plan for the whole installation: every device shows
 * the same plan and the same active leg, because sequencing runs here, on every aircraft sample,
 * rather than on each tablet. Publishes `flightPlan.changed` and `flightPlan.progressed`.
 */
export class FlightPlanService {
  private plan: FlightPlan | null = null;
  private progressState: FlightPlanProgress | null = null;
  private readonly unsubscribe: () => void;
  private loaded: Promise<void>;

  constructor(private readonly options: FlightPlanServiceOptions) {
    this.loaded = options.repository.load().then(
      (plan) => {
        this.plan = plan;
      },
      (error: unknown) => {
        options.onPersistError?.(error);
      },
    );
    this.unsubscribe = options.eventBus.subscribe('aircraft.stateSampled', (event) => {
      const { plan } = this;
      if (!plan) return;
      const { position } = event.state;
      this.progressState = sequenceFlightPlan(plan, this.progressState?.activeLegIndex ?? null, {
        position: position.position,
        groundSpeedKt: position.groundSpeed,
        onGround: position.onGround,
      });
      options.eventBus.publish({
        type: 'flightPlan.progressed',
        planId: plan.id,
        progress: this.progressState,
      });
    });
  }

  /** Resolves once the persisted plan (if any) has been read. */
  ready(): Promise<void> {
    return this.loaded;
  }

  current(): FlightPlan | null {
    return this.plan;
  }

  progress(): FlightPlanProgress | null {
    return this.plan ? this.progressState : null;
  }

  async importSimBrief(pilot: SimBriefPilot): Promise<Result<FlightPlan, FlightPlanImportError>> {
    const input = await this.options.simBrief.fetchLatest(pilot);
    return input.ok ? ok(await this.activate(input.value)) : input;
  }

  async importPlanFile(content: string): Promise<Result<FlightPlan, FlightPlanImportError>> {
    const input = this.options.parsePlanFile(content, this.options.clock.now());
    return input.ok ? ok(await this.activate(input.value)) : err(input.error);
  }

  async clear(): Promise<void> {
    await this.replace(null);
  }

  dispose(): void {
    this.unsubscribe();
  }

  private async activate(input: FlightPlanInput): Promise<FlightPlan> {
    const plan = buildFlightPlan(input);
    await this.replace(plan);
    return plan;
  }

  private async replace(plan: FlightPlan | null): Promise<void> {
    await this.loaded;
    this.plan = plan;
    this.progressState = null; // a new plan starts sequencing afresh
    this.options.eventBus.publish({ type: 'flightPlan.changed', plan });
    try {
      await this.options.repository.save(plan);
    } catch (error) {
      // The plan stays active in memory; it would only be lost on a restart.
      this.options.onPersistError?.(error);
    }
  }
}
