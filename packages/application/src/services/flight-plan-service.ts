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
 * - while the aircraft's FMS can be read, the app follows it exactly: its plan, its active leg,
 *   every edit, and no plan when the MCDU is empty (a new or restarted flight);
 * - only while it cannot be read (other aircraft, link off, simulator closed), the plan imported
 *   from SimBrief or a `.pln` file, sequenced here.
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
  private readonly unsubscribeFlight: () => void;
  /**
   * The aircraft FMS can be read: the app follows it, an empty MCDU included (no plan), exactly
   * as the aircraft does. Imported plans apply only while the FMS cannot be read.
   */
  private fmsAuthoritative = false;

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
    this.unsubscribeFlight = options.eventBus.subscribe('simulator.flightLoaded', () => {
      this.onFlightLoaded();
    });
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

  /**
   * A flight was loaded or restarted in the simulator: the previous plan belongs to the previous
   * flight. The imported plan is cleared and sequencing starts afresh; the FMS plan, if any,
   * follows the MCDU (a restart empties it, and the next read shows that).
   */
  private onFlightLoaded(): void {
    this.progressState = null;
    this.fmsCruise = null;
    const hadImport = this.imported !== null;
    if (hadImport) void this.replaceImported(null); // announces, unless the FMS has the say
    // Clients drop the old progress with the plan they are told about.
    if (this.fmsAuthoritative || !hadImport) this.announce();
  }

  /** Announces the current plan; clients restart its progress. */
  private announce(): void {
    this.options.eventBus.publish({ type: 'flightPlan.changed', plan: this.current() });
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
    if (!this.fmsAuthoritative) return this.imported;
    const live = this.live?.plan ?? null;
    const imported = this.imported;
    if (!live || !imported) return live;
    // The FMS has no OFP: keep the imported briefing data when both describe the same flight.
    const sameFlight =
      live.origin.icao === imported.origin.icao &&
      live.destination.icao === imported.destination.icao;
    if (!sameFlight || (imported.ofp === null && imported.plannedLoad === null)) return live;
    const cached = this.enriched;
    if (cached?.live === live && cached.imported === imported) return cached.plan;
    const plan: FlightPlan = {
      ...live,
      ofp: live.ofp ?? imported.ofp,
      plannedLoad: live.plannedLoad ?? imported.plannedLoad,
    };
    this.enriched = { live, imported, plan };
    return plan;
  }

  /** The live plan enriched with the imported OFP; memoised so its identity stays stable. */
  private enriched: {
    readonly live: FlightPlan;
    readonly imported: FlightPlan;
    readonly plan: FlightPlan;
  } | null = null;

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
    this.unsubscribeFlight();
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

    const before = this.current();
    if (result.status === 'connected') {
      this.failures = 0;
      this.fmsAuthoritative = true;
      this.link = { status: 'connected', detail: '' };
      const { activeLegIndex } = result.snapshot;
      const input = this.withKnownCruise(result.snapshot.input);
      const signature = JSON.stringify({ ...input, importedAt: 0 });
      if (signature !== this.live?.signature) {
        this.live = { plan: buildFlightPlan(input), activeLegIndex, signature };
      } else if (this.live.activeLegIndex !== activeLegIndex) {
        this.live = { ...this.live, activeLegIndex };
      }
    } else {
      this.link = { status: result.status, detail: result.detail };
      if (result.status === 'empty') {
        // A definite answer: the aircraft has no plan, so neither has the app.
        this.failures = 0;
        this.fmsAuthoritative = true;
        this.live = null;
        this.fmsCruise = null;
      } else if (++this.failures >= DROP_LIVE_AFTER) {
        // Connection trouble only counts after a few tries (avoids flicker on one bad read).
        this.fmsAuthoritative = false;
        this.live = null;
      }
    }
    const after = this.current();
    if (after !== before) {
      if (after?.id !== before?.id) this.progressState = null; // a new plan sequences afresh
      this.announce();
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

  /**
   * The A32NX clears its CRZ FL on entering the descent phase, as the real FMGC does, but the
   * plan still has one: keep the level last read for this flight, else the imported plan's level
   * when it describes the same flight.
   */
  private withKnownCruise(input: FlightPlanInput): FlightPlanInput {
    if (input.cruiseAltitudeFt !== null) {
      this.fmsCruise = { planId: input.id, altitudeFt: input.cruiseAltitudeFt };
      return input;
    }
    const imported = this.imported;
    const fromImport =
      imported?.origin.icao === input.origin.icao &&
      imported.destination.icao === input.destination.icao
        ? imported.cruiseAltitudeFt
        : null;
    const known =
      (this.fmsCruise?.planId === input.id ? this.fmsCruise.altitudeFt : null) ?? fromImport;
    return known === null ? input : { ...input, cruiseAltitudeFt: known };
  }

  /** CRZ FL last read from the FMS, for {@link withKnownCruise}. */
  private fmsCruise: { readonly planId: string; readonly altitudeFt: number } | null = null;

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
    const before = this.current();
    this.imported = plan;
    if (!this.fmsAuthoritative) {
      this.progressState = null; // a new plan starts sequencing afresh
      this.announce();
    } else if (this.current() !== before) {
      this.announce(); // the live plan gained or lost the imported OFP
    }
    try {
      await this.options.repository.save(plan);
    } catch (error) {
      // The plan stays active in memory; it would only be lost on a restart.
      this.options.onPersistError?.(error);
    }
  }
}
