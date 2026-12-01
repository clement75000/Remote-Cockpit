import type { FastifyPluginAsync } from 'fastify';
import type { WebSocket } from 'ws';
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
  PairingService,
  Scheduler,
  SystemHealth,
} from '@remote-cockpit/application';
import type { DomainEvent } from '@remote-cockpit/domain';
import {
  WS_CLOSE_UNAUTHORIZED,
  WS_PROTOCOL_VERSION,
  assertNever,
  clientMessageSchema,
  type Channel,
  type ClientMessage,
  type ServerMessage,
} from '@remote-cockpit/shared';
import { toAircraftIdentityDto, toAircraftStateDto, toFlightPlanProgressDto } from '../http/dto';
import { toAutoflightDto, toCommandLogDto, toSystemsDto } from '../http/command-dto';
import { toChecklistSessionDto } from '../http/checklist.routes';
import { toCameraShortcutsDto } from '../http/camera.routes';
import { toNetworkStatusDto } from '../http/network.routes';
import { toAircraftLoadDto } from '../http/weight-balance.routes';
import { ClientSession } from './client-session';

export interface WebsocketGatewayOptions {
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
  readonly pairing: PairingService;
  readonly eventBus: EventBus;
  readonly clock: Clock;
  readonly scheduler: Scheduler;
  readonly authTimeoutMs?: number;
}

/**
 * `/ws` gateway (ADR-0005, docs/architecture/11-api-design.md §15.2):
 * 1. the first message must be `auth` with a paired device token (else close 4401);
 * 2. `subscribe` sends a snapshot per channel, then events as they happen;
 * 3. domain events from the EventBus fan out to subscribed clients, throttled per channel.
 */
export const websocketGateway: FastifyPluginAsync<WebsocketGatewayOptions> = (server, options) => {
  const sessions = new Set<ClientSession>();

  const snapshot = (channel: Channel): unknown => {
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
  };

  const fanOut = (event: DomainEvent): void => {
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
  };
  const unsubscribeBus = options.eventBus.subscribeAll(fanOut);
  server.addHook('onClose', () => {
    unsubscribeBus();
    for (const session of sessions) session.close();
    sessions.clear();
    return Promise.resolve();
  });

  // Not rate limited: one long-lived socket per device that must authenticate in its first
  // message, and the limiter's hooks break the upgrade handshake.
  server.get('/ws', { websocket: true, config: { rateLimit: false } }, (socket: WebSocket) => {
    const send = (message: ServerMessage): void => {
      if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(message));
    };
    const sendError = (code: string, message: string): void => {
      send({ v: WS_PROTOCOL_VERSION, kind: 'error', code, message });
    };
    const reject = (message: string): void => {
      sendError('UNAUTHORIZED', message);
      socket.close(WS_CLOSE_UNAUTHORIZED, 'unauthorized');
    };

    let session: ClientSession | null = null;
    let queue: Promise<void> = Promise.resolve();
    const cancelAuthTimeout = options.scheduler.setTimeout(() => {
      if (!session) reject('Authentication timed out');
    }, options.authTimeoutMs ?? 5_000);

    const handle = async (message: ClientMessage): Promise<void> => {
      if (!session) {
        if (message.kind !== 'auth') {
          reject('First message must be auth');
          return;
        }
        const device = await options.pairing.authenticate(message.token);
        if (!device) {
          reject('Unknown device token');
          return;
        }
        cancelAuthTimeout();
        session = new ClientSession({ send, clock: options.clock, scheduler: options.scheduler });
        sessions.add(session);
        send({ v: WS_PROTOCOL_VERSION, kind: 'ready', deviceId: device.id });
        return;
      }
      switch (message.kind) {
        case 'auth':
          return; // already authenticated
        case 'ping':
          send({ v: WS_PROTOCOL_VERSION, kind: 'pong', id: message.id });
          return;
        case 'subscribe':
          for (const channel of message.channels) session.subscribe(channel, snapshot(channel));
          return;
        case 'unsubscribe':
          for (const channel of message.channels) session.unsubscribe(channel);
          return;
        default:
          assertNever(message);
      }
    };

    socket.on('message', (raw: Buffer) => {
      let json: unknown;
      try {
        json = JSON.parse(raw.toString('utf8'));
      } catch {
        sendError('INVALID_JSON', 'Message is not valid JSON');
        return;
      }
      const parsed = clientMessageSchema.safeParse(json);
      if (!parsed.success) {
        sendError('INVALID_MESSAGE', parsed.error.issues.map((issue) => issue.message).join('; '));
        return;
      }
      // Process in order: a `subscribe` sent right after `auth` must wait for authentication.
      queue = queue
        .then(() => handle(parsed.data))
        .catch((error: unknown) => {
          server.log.error({ err: error }, 'ws message handling failed');
        });
    });

    socket.on('close', () => {
      cancelAuthTimeout();
      if (session) {
        session.close();
        sessions.delete(session);
      }
    });
  });
  return Promise.resolve();
};
