import {
  buildFlightPlan,
  progressAtLeg,
  sequenceFlightPlan,
  type FlightPlan,
  type FlightPlanInput,
  type FlightPlanProgress,
  type GeoPoint,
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
import type { FmsFlightPlanReader, FmsLinkStatus } from '../ports/fms';
import type { Clock } from '../ports/clock';
import type { Cancel, Scheduler } from '../ports/scheduler';

/** Finds a runway threshold in the airport data; `null` when unknown. */
export type RunwayLocator = (icao: string, runway: string) => Promise<GeoPoint | null>;

export interface FlightPlanServiceOptions {
  readonly eventBus: EventBus;
  readonly repository: FlightPlanRepository;
  readonly simBrief: SimBriefSource;
  readonly parsePlanFile: PlanFileParser;
  readonly clock: Clock;
  /** Live link to the aircraft's FMS (ADR-0012); `null` disables it. */
  readonly fms?: {
    readonly reader: FmsFlightPlanReader;
    readonly scheduler: Scheduler;
    /** Poll period while connected (default 2 s) and while not (default 5 s). */
    readonly intervalMs?: number;
    readonly offlineIntervalMs?: number;
  } | null;
  /**
   * Locates the departure runway of imported plans (SimBrief and `.pln` give its name, not its
   * position), so the route starts at the threshold. Runs in the background: an import never
   * waits for the airport data.
   */
  readonly locateRunway?: RunwayLocator;
  readonly onPersistError?: (error: unknown) => void;
}

export interface FmsLink {
  readonly status: FmsLinkStatus;
  readonly detail: string;
}

interface LivePlan {
  readonly plan: FlightPlan;
  readonly activeLegIndex: number;
  /** Content signature: a new plan is announced only when the FMS plan really changed. */
  readonly signature: string;
}

/** Failed FMS reads in a row before the live plan is dropped (avoids flicker on one bad read). */
const DROP_LIVE_AFTER = 3;

/**
 * The active flight plan (FR-NAV-09, ADR-0011/0012). One plan for the whole installation:
 * - while the aircraft's FMS can be read, its plan is the active one, with the FMS's own active
 *   leg, followed live as the pilot edits it;
 * - otherwise, the plan imported from SimBrief or a `.pln` file, sequenced here.
 * Every device sees the same plan and active leg. Publishes `flightPlan.changed` and
 * `flightPlan.progressed`.
 */
export class FlightPlanService {
  private imported: FlightPlan | null = null;
  private live: LivePlan | null = null;
  private link: FmsLink;
  private failures = 0;
  private progressState: FlightPlanProgress | null = null;
  private readonly unsubscribe: () => void;
  private readonly loaded: Promise<void>;
  private pollTimer: Cancel | null = null;
  private stopped = false;
  private refining: Promise<void> = Promise.resolve();

  constructor(private readonly options: FlightPlanServiceOptions) {
    this.link = options.fms
      ? { status: 'unreachable', detail: 'Connecting to the aircraft FMS…' }
      : { status: 'disabled', detail: 'The live FMS link is turned off.' };
    this.loaded = options.repository.load().then(
      (plan) => {
        this.imported = plan;
      },
      (error: unknown) => {
        options.onPersistError?.(error);
      },
    );
    this.unsubscribe = options.eventBus.subscribe('aircraft.stateSampled', (event) => {
      const plan = this.current();
      if (!plan) return;
      const { position } = event.state;
      const sample = {
        position: position.position,
        groundSpeedKt: position.groundSpeed,
        onGround: position.onGround,
      };
      this.progressState = this.live
        ? progressAtLeg(plan, this.live.activeLegIndex, sample)
        : sequenceFlightPlan(plan, this.progressState?.activeLegIndex ?? null, sample);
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

  /** Resolves once the background runway lookups started so far have finished; for tests. */
  settled(): Promise<void> {
    return this.refining;
  }

  /** Starts polling the FMS, when a reader is configured. */
  start(): void {
    if (!this.options.fms || this.pollTimer || this.stopped) return;
    void this.pollFms();
  }

  /** The live FMS plan when available, otherwise the imported one. */
  current(): FlightPlan | null {
    return this.live?.plan ?? this.imported;
  }

  progress(): FlightPlanProgress | null {
    return this.current() ? this.progressState : null;
  }

  fmsLink(): FmsLink {
    return this.link;
  }

  async importSimBrief(pilot: SimBriefPilot): Promise<Result<FlightPlan, FlightPlanImportError>> {
    const input = await this.options.simBrief.fetchLatest(pilot);
    return input.ok ? ok(await this.activate(input.value)) : input;
  }

  async importPlanFile(content: string): Promise<Result<FlightPlan, FlightPlanImportError>> {
    const input = this.options.parsePlanFile(content, this.options.clock.now());
    return input.ok ? ok(await this.activate(input.value)) : err(input.error);
  }

  /** Clears the imported plan (the FMS plan, if any, stays: it belongs to the aircraft). */
  async clear(): Promise<void> {
    await this.replaceImported(null);
  }

  dispose(): void {
    this.stopped = true;
    this.pollTimer?.();
    this.pollTimer = null;
    this.unsubscribe();
  }

  /** One read of the FMS; exposed for tests. */
  async pollFms(): Promise<void> {
    const fms = this.options.fms;
    if (!fms) return;
    let result;
    try {
      result = await fms.reader.read();
    } catch (error) {
      result = {
        status: 'unreachable' as const,
        detail: error instanceof Error ? error.message : 'FMS read failed',
      };
    }
    if (this.stopped) return;

    if (result.status === 'connected') {
      this.failures = 0;
      this.link = { status: 'connected', detail: '' };
      const { input, activeLegIndex } = result.snapshot;
      const signature = JSON.stringify({ ...input, importedAt: 0 });
      if (signature !== this.live?.signature) {
        const plan = buildFlightPlan(input);
        const fresh = this.live?.plan.id !== plan.id;
        this.live = { plan, activeLegIndex, signature };
        if (fresh) this.progressState = null;
        this.options.eventBus.publish({ type: 'flightPlan.changed', plan });
      } else if (this.live.activeLegIndex !== activeLegIndex) {
        this.live = { ...this.live, activeLegIndex };
      }
    } else {
      this.link = { status: result.status, detail: result.detail };
      // An empty FMS plan is definite; connection trouble only counts after a few tries.
      this.failures = result.status === 'empty' ? DROP_LIVE_AFTER : this.failures + 1;
      if (this.live && this.failures >= DROP_LIVE_AFTER) {
        this.live = null;
        this.progressState = null;
        this.options.eventBus.publish({ type: 'flightPlan.changed', plan: this.imported });
      }
    }

    const interval =
      this.link.status === 'connected'
        ? (fms.intervalMs ?? 2_000)
        : (fms.offlineIntervalMs ?? 5_000);
    this.pollTimer = fms.scheduler.setTimeout(() => {
      this.pollTimer = null;
      void this.pollFms();
    }, interval);
  }

  private async activate(input: FlightPlanInput): Promise<FlightPlan> {
    const plan = buildFlightPlan(input);
    await this.replaceImported(plan);
    this.refining = this.refining.then(() => this.locateDepartureRunway(input, plan));
    return plan;
  }

  /** Rebuilds the imported plan from its departure runway threshold, once that is known. */
  private async locateDepartureRunway(input: FlightPlanInput, plan: FlightPlan): Promise<void> {
    const locate = this.options.locateRunway;
    const { icao, runway, runwayThreshold } = input.origin;
    if (!locate || !runway || runwayThreshold) return;
    let threshold: GeoPoint | null;
    try {
      threshold = await locate(icao, runway);
    } catch {
      return; // the plan simply keeps starting at the airport
    }
    // The pilot may have loaded another plan meanwhile.
    if (!threshold || this.stopped || this.imported !== plan) return;
    await this.replaceImported(
      buildFlightPlan({ ...input, origin: { ...input.origin, runwayThreshold: threshold } }),
    );
  }

  private async replaceImported(plan: FlightPlan | null): Promise<void> {
    await this.loaded;
    this.imported = plan;
    if (!this.live) {
      this.progressState = null; // a new plan starts sequencing afresh
      this.options.eventBus.publish({ type: 'flightPlan.changed', plan });
    }
    try {
      await this.options.repository.save(plan);
    } catch (error) {
      // The plan stays active in memory; it would only be lost on a restart.
      this.options.onPersistError?.(error);
    }
  }
}
