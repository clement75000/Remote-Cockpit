import type { FastifyPluginAsync } from 'fastify';
import type { WebSocket } from 'ws';
import type { SystemHealth } from '@remote-cockpit/application';
import {
  WS_PROTOCOL_VERSION,
  assertNever,
  clientMessageSchema,
  type Channel,
  type ServerMessage,
} from '@remote-cockpit/shared';

export interface WebsocketGatewayOptions {
  readonly getSystemHealth: () => SystemHealth;
}

/**
 * `/ws` gateway (ADR-0005). Phase 0 implements the envelope, validation, ping/pong and
 * snapshot-on-subscribe for `simulator.connection`. Event fan-out from the EventBus with
 * per-channel throttling arrives with the first live channels in Phase 1.
 */
export const websocketGateway: FastifyPluginAsync<WebsocketGatewayOptions> = (server, options) => {
  server.get('/ws', { websocket: true }, (socket: WebSocket) => {
    const subscriptions = new Set<Channel>();
    const send = (message: ServerMessage): void => {
      socket.send(JSON.stringify(message));
    };
    const sendError = (code: string, message: string): void => {
      send({ v: WS_PROTOCOL_VERSION, kind: 'error', code, message });
    };

    const snapshotFor = (channel: Channel): ServerMessage | null =>
      channel === 'simulator.connection'
        ? {
            v: WS_PROTOCOL_VERSION,
            kind: 'snapshot',
            channel,
            payload: options.getSystemHealth().simulator,
          }
        : null;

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
      const message = parsed.data;
      switch (message.kind) {
        case 'ping':
          send({ v: WS_PROTOCOL_VERSION, kind: 'pong', id: message.id });
          return;
        case 'subscribe':
          for (const channel of message.channels) {
            subscriptions.add(channel);
            const snapshot = snapshotFor(channel);
            if (snapshot) send(snapshot);
          }
          return;
        case 'unsubscribe':
          for (const channel of message.channels) subscriptions.delete(channel);
          return;
        default:
          assertNever(message);
      }
    });
  });
  return Promise.resolve();
};
