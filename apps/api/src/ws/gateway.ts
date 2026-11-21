import type { FastifyPluginAsync } from 'fastify';
import type { WebSocket } from 'ws';
import type {
  Clock,
  EventBus,
  FlightPlanService,
  TrafficService,
  VnavService,
  IAircraftStateService,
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
import { ClientSession } from './client-session';

export interface WebsocketGatewayOptions {
  readonly getSystemHealth: () => SystemHealth;
  readonly aircraftState: IAircraftStateService;
  readonly flightPlans: Pick<FlightPlanService, 'current' | 'progress'>;
  readonly traffic: Pick<TrafficService, 'current'>;
  readonly vnav: Pick<VnavService, 'verticalProfile' | 'status'>;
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
      case 'aircraft.systems':
      case 'aircraft.autoflight':
      case 'commands':
      case 'taxi.progress':
      case 'checklist':
      case 'network':
        return null; // delivered by later phases
    }
  };

  const fanOut = (event: DomainEvent): void => {
    const deliveries: [Channel, unknown][] = [];
    switch (event.type) {
      case 'simulator.connectionChanged':
        deliveries.push(['simulator.connection', snapshot('simulator.connection')]);
        if (event.status === 'disconnected') {
          deliveries.push(
            ['aircraft.identity', null],
            ['aircraft.position', null],
            ['traffic', []],
          );
        }
        break;
      case 'simulator.flightLoaded':
        break; // the services react; the plan change, if any, is pushed as `flightPlan`
      case 'aircraft.detected':
        deliveries.push(['aircraft.identity', toAircraftIdentityDto(event.aircraft)]);
        break;
      case 'aircraft.stateSampled':
        deliveries.push(['aircraft.position', toAircraftStateDto(event.state)]);
        break;
      case 'traffic.updated':
        deliveries.push(['traffic', event.targets]);
        break;
      case 'flightPlan.changed':
        deliveries.push(
          ['flightPlan', event.plan],
          ['flightPlan.progress', null], // a new plan starts sequencing afresh
        );
        break;
      case 'flightPlan.progressed':
        deliveries.push([
          'flightPlan.progress',
          toFlightPlanProgressDto(event.planId, event.progress),
        ]);
        break;
      case 'vnav.profileChanged':
        deliveries.push(['vnav', event.profile]);
        break;
      case 'vnav.statusUpdated':
        deliveries.push(['vnav.status', event.status]);
        break;
      default:
        assertNever(event);
    }
    for (const session of sessions) {
      for (const [channel, payload] of deliveries) session.publish(channel, payload);
    }
  };
  const unsubscribeBus = options.eventBus.subscribeAll(fanOut);
  server.addHook('onClose', () => {
    unsubscribeBus();
    for (const session of sessions) session.close();
    sessions.clear();
    return Promise.resolve();
  });

  server.get('/ws', { websocket: true }, (socket: WebSocket) => {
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
