import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import websocket from '@fastify/websocket';
import {
  EventBus,
  createGetSystemHealth,
  type Clock,
  type ISimulatorProvider,
} from '@remote-cockpit/application';
import { timestamp } from '@remote-cockpit/domain';
import type { AppConfig } from './config';
import { healthRoutes } from './http/health.routes';
import { websocketGateway } from './ws/gateway';

export const API_VERSION = '0.0.0';

export interface CompositionOverrides {
  /** Tests inject a deterministic clock. */
  readonly clock?: Clock;
  /** Tests inject a `TestSimulatorProvider`. */
  readonly provider?: ISimulatorProvider | null;
}

export interface ComposedApp {
  readonly server: FastifyInstance;
  readonly eventBus: EventBus;
}

const systemClock: Clock = { now: () => timestamp(Date.now()) };

/**
 * Provider factories keyed by `RC_SIM_PROVIDER`. The Record type forces a factory for every
 * configured option. Phase 0 has no implementations; 'mock' and 'simbridge' arrive in Phase 1.
 */
const providerFactories: Readonly<
  Record<AppConfig['simProvider'], () => ISimulatorProvider | null>
> = {
  none: () => null,
};

/**
 * The single place where the object graph is assembled (ADR-0004). Everything below receives its
 * dependencies through parameters; nothing reaches for globals.
 */
export async function composeApp(
  config: AppConfig,
  overrides: CompositionOverrides = {},
): Promise<ComposedApp> {
  const clock = overrides.clock ?? systemClock;
  const provider =
    overrides.provider === undefined ? providerFactories[config.simProvider]() : overrides.provider;

  const server = Fastify({
    logger: config.logLevel === 'silent' ? false : { level: config.logLevel },
  });
  const eventBus = new EventBus({
    onHandlerError: (error, event) => {
      server.log.error({ err: error, event: event.type }, 'event handler failed');
    },
  });

  if (provider)
    provider.onEvent((event) => {
      eventBus.publish(event);
    });

  const getSystemHealth = createGetSystemHealth({
    clock,
    startedAt: clock.now(),
    version: API_VERSION,
    provider,
  });

  await server.register(cors, { origin: [...config.webOrigins] });
  await server.register(websocket, { options: { maxPayload: 64 * 1024 } });
  await server.register(healthRoutes, { prefix: '/api/v1', getSystemHealth });
  await server.register(websocketGateway, { getSystemHealth });

  server.addHook('onClose', async () => {
    await provider?.disconnect();
  });

  return { server, eventBus };
}
