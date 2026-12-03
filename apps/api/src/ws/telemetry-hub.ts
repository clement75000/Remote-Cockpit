import type {
  Clock,
  EventBus,
  FlightPlanService,
  TrafficService,
  VnavService,
  CommandService,
  ChecklistService,
  CameraShortcutsService,
  IAircraftStateService,
  OnlineNetworkService,
  Scheduler,
  SystemHealth,
} from '@remote-cockpit/application';
import type { DomainEvent } from '@remote-cockpit/domain';
import {
  assertNever,
  channelSchema,
  type Channel,
  type ServerMessage,
} from '@remote-cockpit/shared';
import { toAircraftIdentityDto, toAircraftStateDto, toFlightPlanProgressDto } from '../http/dto';
import { toAutoflightDto, toCommandLogDto, toSystemsDto } from '../http/command-dto';
import { toChecklistSessionDto } from '../http/checklist.routes';
import { toCameraShortcutsDto } from '../http/camera.routes';
import { toNetworkStatusDto } from '../http/network.routes';
import { toAircraftLoadDto } from '../http/weight-balance.routes';
import { ClientSession } from './client-session';

export interface TelemetryHubOptions {
  readonly getSystemHealth: () => SystemHealth;
  readonly aircraftState: IAircraftStateService;
  readonly flightPlans: Pick<FlightPlanService, 'current' | 'progress'>;
  readonly traffic: Pick<TrafficService, 'current'>;
  readonly vnav: Pick<VnavService, 'verticalProfile' | 'status'>;
  /** `null` without a simulator provider: the `commands` channel then stays empty. */
  readonly commands: Pick<CommandService, 'recent' | 'latency'> | null;
  readonly checklists: Pick<ChecklistService, 'snapshot'>;
  readonly cameraShortcuts: Pick<CameraShortcutsService, 'snapshot'>;
  /** `null` with `RC_NETWORK=none`: the `network` channel then reports `disabled`. */
  readonly network: Pick<OnlineNetworkService, 'status'> | null;
  readonly eventBus: EventBus;
  readonly clock: Clock;
  readonly scheduler: Scheduler;
}

/**
 * The telemetry every channel carries: its snapshot, and domain events from the EventBus fanned
 * out to the sessions that listen, throttled per session and channel. WebSocket clients
 * (`gateway.ts`) and the problem recorder (`diagnostics/`) are both sessions.
 */
export class TelemetryHub {
  private readonly sessions = new Set<ClientSession>();
  private readonly unsubscribeBus: () => void;

  constructor(private readonly options: TelemetryHubOptions) {
    this.unsubscribeBus = options.eventBus.subscribeAll((event) => {
      this.fanOut(event);
    });
  }

  add(session: ClientSession): void {
    this.sessions.add(session);
  }

  remove(session: ClientSession): void {
    session.close();
    this.sessions.delete(session);
  }

  /**
   * Listens to every channel like a client would: a snapshot of each first, then events, at most
   * once per `minIntervalMs` per channel. Returns the function that stops listening.
   */
  observe(
    send: (message: ServerMessage) => void,
    minIntervalMs: Readonly<Partial<Record<Channel, number>>>,
  ): () => void {
    const session = new ClientSession({
      send,
      clock: this.options.clock,
      scheduler: this.options.scheduler,
      minIntervalMs,
    });
    this.add(session);
    for (const channel of channelSchema.options) session.subscribe(channel, this.snapshot(channel));
    return () => {
      this.remove(session);
    };
  }

  dispose(): void {
    this.unsubscribeBus();
    for (const session of this.sessions) session.close();
    this.sessions.clear();
  }

  snapshot(channel: Channel): unknown {
    const options = this.options;
    switch (channel) {
      case 'simulator.connection':
        return options.getSystemHealth().simulator;
      case 'aircraft.identity':
        return toAircraftIdentityDto(options.aircraftState.detectedAircraft());
      case 'aircraft.position':
        return toAircraftStateDto(options.aircraftState.current());
      case 'flightPlan':
        return options.flightPlans.current();
      case 'flightPlan.progress':
        return toFlightPlanProgressDto(
          options.flightPlans.current()?.id ?? null,
          options.flightPlans.progress(),
        );
      case 'traffic':
        return options.traffic.current();
      case 'vnav':
        return options.vnav.verticalProfile().profile;
      case 'vnav.status':
        return options.vnav.status();
      case 'aircraft.autoflight':
        return toAutoflightDto(options.aircraftState.cockpit());
      case 'aircraft.systems':
        return toSystemsDto(options.aircraftState.cockpit());
      case 'aircraft.load':
        return toAircraftLoadDto(options.aircraftState.load());
      case 'commands':
        return options.commands
          ? toCommandLogDto(options.commands.recent(), options.commands.latency())
          : toCommandLogDto([], { samples: 0, p50: null, p95: null, max: null });
      case 'checklist':
        return toChecklistSessionDto(options.checklists.snapshot());
      case 'network':
        return toNetworkStatusDto(options.network?.status() ?? null);
      case 'taxi.progress':
        return null; // computed on each client (ADR-0010)
      case 'cameraShortcuts':
        return toCameraShortcutsDto(options.cameraShortcuts.snapshot());
    }
  }

  private fanOut(event: DomainEvent): void {
    const sessions = this.sessions;
    const snapshot = (channel: Channel): unknown => this.snapshot(channel);
    // Nothing to build for nobody: samples arrive many times a second, clients may be none.
    if (sessions.size === 0) return;
    const deliveries: [Channel, () => unknown][] = [];
    const lazily = <T>(build: () => T): (() => T) => {
      let built: { value: T } | null = null;
      return () => (built ??= { value: build() }).value;
    };
    const push = (...entries: [Channel, unknown][]): void => {
      for (const [channel, payload] of entries) deliveries.push([channel, () => payload]);
    };
    switch (event.type) {
      case 'simulator.connectionChanged':
        push(['simulator.connection', snapshot('simulator.connection')]);
        if (event.status === 'disconnected') {
          push(
            ['aircraft.identity', null],
            ['aircraft.position', null],
            ['aircraft.autoflight', null],
            ['aircraft.systems', null],
            ['aircraft.load', null],
            ['traffic', []],
          );
        }
        // The set in use follows the aircraft and the simulator.
        push(['cameraShortcuts', snapshot('cameraShortcuts')]);
        break;
      case 'simulator.flightLoaded':
        break; // the services react; the plan change, if any, is pushed as `flightPlan`
      case 'aircraft.detected':
        push(
          ['aircraft.identity', toAircraftIdentityDto(event.aircraft)],
          ['cameraShortcuts', snapshot('cameraShortcuts')],
        );
        break;
      case 'aircraft.stateSampled':
        deliveries.push(['aircraft.position', lazily(() => toAircraftStateDto(event.state))]);
        break;
      case 'traffic.updated':
        push(['traffic', event.targets]);
        break;
      case 'aircraft.cockpitSampled':
        // Throttled per client: built once, for the clients whose turn it is, or not at all.
        deliveries.push(
          ['aircraft.autoflight', lazily(() => toAutoflightDto(event.state))],
          ['aircraft.systems', lazily(() => toSystemsDto(event.state))],
        );
        break;
      case 'aircraft.loadSampled':
        deliveries.push(['aircraft.load', lazily(() => toAircraftLoadDto(event.load))]);
        break;
      case 'command.statusChanged':
        // The whole recent log, not a delta: latest-value delivery then never loses an update.
        push(['commands', snapshot('commands')]);
        break;
      case 'flightPlan.changed':
        push(
          ['flightPlan', event.plan],
          ['flightPlan.progress', null], // a new plan starts sequencing afresh
        );
        break;
      case 'flightPlan.progressed':
        deliveries.push([
          'flightPlan.progress',
          lazily(() => toFlightPlanProgressDto(event.planId, event.progress)),
        ]);
        break;
      case 'vnav.profileChanged':
        push(['vnav', event.profile]);
        break;
      case 'vnav.statusUpdated':
        push(['vnav.status', event.status]);
        break;
      case 'aircraft.phaseChanged':
        break; // the checklist service announces what is due in the new phase
      case 'checklist.sessionChanged':
        // The whole session, not a delta: latest-value delivery then never loses an update.
        push(['checklist', snapshot('checklist')]);
        break;
      case 'camera.shortcutsChanged':
        push(['cameraShortcuts', snapshot('cameraShortcuts')]);
        break;
      case 'network.snapshotUpdated':
        // Availability and time of the latest picture; clients refetch the data they show (REST).
        push(['network', snapshot('network')]);
        break;
      default:
        assertNever(event);
    }
    for (const session of sessions) {
      for (const [channel, payload] of deliveries) session.publishLazy(channel, payload);
    }
  }
}
