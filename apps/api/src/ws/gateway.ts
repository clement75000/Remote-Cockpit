import type { FastifyPluginAsync } from 'fastify';
import type { WebSocket } from 'ws';
import type { Clock, PairingService, Scheduler } from '@remote-cockpit/application';
import {
  WS_CLOSE_UNAUTHORIZED,
  WS_PROTOCOL_VERSION,
  assertNever,
  clientMessageSchema,
  type ClientMessage,
  type ServerMessage,
} from '@remote-cockpit/shared';
import { ClientSession } from './client-session';
import type { TelemetryHub } from './telemetry-hub';

export interface WebsocketGatewayOptions {
  readonly hub: TelemetryHub;
  readonly pairing: PairingService;
  readonly clock: Clock;
  readonly scheduler: Scheduler;
  readonly authTimeoutMs?: number;
}

/**
 * `/ws` gateway (ADR-0005, docs/architecture/11-api-design.md §15.2):
 * 1. the first message must be `auth` with a paired device token (else close 4401);
 * 2. `subscribe` sends a snapshot per channel, then events as they happen;
 * 3. domain events fan out to subscribed clients through the telemetry hub, throttled per channel.
 */
export const websocketGateway: FastifyPluginAsync<WebsocketGatewayOptions> = (server, options) => {
  const { hub } = options;
  server.addHook('onClose', () => {
    hub.dispose();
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
        hub.add(session);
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
          for (const channel of message.channels) session.subscribe(channel, hub.snapshot(channel));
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
      if (session) hub.remove(session);
    });
  });
  return Promise.resolve();
};
