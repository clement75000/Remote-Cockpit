import { describe, expect, it, vi } from 'vitest';
import type { ProviderEvent } from '@remote-cockpit/application';
import {
  ManualClock,
  ManualScheduler,
  describeSimulatorProviderContract,
} from '@remote-cockpit/application/testing';
import { SimConnectTransport } from '@remote-cockpit/simconnect';
import {
  A32NX_COCKPIT_FIRST_VARIABLE,
  FakeSimConnectConnector,
  a32nxCockpitValues,
} from '@remote-cockpit/simconnect/testing';
import { SimBridgeClient } from './simbridge-client';
import { SimBridgeProvider } from './simbridge-provider';

const flush = () => new Promise((resolve) => setImmediate(resolve));

function setup(simBridgeUp = true) {
  const connector = new FakeSimConnectConnector();
  const scheduler = new ManualScheduler();
  const simBridge = { isAvailable: vi.fn(() => Promise.resolve(simBridgeUp)) };
  const provider = new SimBridgeProvider({
    stateTransport: new SimConnectTransport({ connector, clock: new ManualClock() }),
    simBridge,
    scheduler,
    healthPollMs: 1_000,
  });
  const statuses: string[] = [];
  const events: ProviderEvent['type'][] = [];
  provider.onEvent((event) => {
    events.push(event.type);
    if (event.type === 'simulator.connectionChanged') statuses.push(event.status);
  });
  return { connector, scheduler, simBridge, provider, statuses, events };
}

describe('SimBridgeProvider', () => {
  it('is connected when both SimConnect and SimBridge are up', async () => {
    const { provider, statuses } = setup(true);
    expect((await provider.connect()).ok).toBe(true);
    expect(provider.status()).toEqual({
      connection: 'connected',
      transports: { simconnect: 'connected', simbridge: 'connected' },
      simulatorVersion: 'msfs2020',
    });
    expect(statuses).toEqual(['connecting', 'connected']);
  });

  it('is degraded without SimBridge and recovers when it appears', async () => {
    const { provider, simBridge, scheduler } = setup(false);
    await provider.connect();
    expect(provider.status().connection).toBe('degraded');

    simBridge.isAvailable.mockResolvedValue(true);
    scheduler.advance(1_000);
    await flush();
    expect(provider.status().connection).toBe('connected');
  });

  it('fails to connect while the simulator is not running', async () => {
    const { provider, connector, scheduler } = setup(true);
    connector.failWith = new Error('ECONNREFUSED');
    const result = await provider.connect();
    expect(result.ok).toBe(false);
    expect(provider.status().connection).toBe('disconnected');
    expect(scheduler.pending).toBe(0); // no SimBridge polling without a simulator
  });

  it('goes disconnected and stops polling when the simulator quits', async () => {
    const { provider, connector, scheduler, statuses } = setup(true);
    await provider.connect();
    connector.session.quit();
    expect(provider.status()).toMatchObject({
      connection: 'disconnected',
      transports: { simbridge: 'disconnected' },
    });
    expect(scheduler.pending).toBe(0);
    expect(statuses.at(-1)).toBe('disconnected');
  });

  it('forwards aircraft events from the state transport', async () => {
    const { provider, connector, events } = setup(true);
    await provider.connect();
    connector.session.push('TITLE', ['FlyByWire A320neo (LEAP)']);
    expect(events).toContain('aircraft.detected');
  });
});

describe('SimBridgeClient', () => {
  it('reports availability from the health endpoint', async () => {
    const fetch = vi.fn(() => Promise.resolve({ ok: true }));
    const client = new SimBridgeClient({ baseUrl: 'http://127.0.0.1:8380', fetch });
    expect(await client.isAvailable()).toBe(true);
    expect(fetch).toHaveBeenCalledWith('http://127.0.0.1:8380/health', expect.anything());
  });

  it('treats errors, timeouts and non-2xx as unavailable', async () => {
    const failing = new SimBridgeClient({
      baseUrl: 'http://127.0.0.1:8380',
      fetch: () => Promise.reject(new Error('ECONNREFUSED')),
    });
    const unhealthy = new SimBridgeClient({
      baseUrl: 'http://127.0.0.1:8380',
      fetch: () => Promise.resolve({ ok: false }),
    });
    expect(await failing.isAvailable()).toBe(false);
    expect(await unhealthy.isAvailable()).toBe(false);
  });
});

let contractConnector = new FakeSimConnectConnector();
describeSimulatorProviderContract(
  'SimBridgeProvider',
  () => {
    contractConnector = new FakeSimConnectConnector();
    return new SimBridgeProvider({
      stateTransport: new SimConnectTransport({
        connector: contractConnector,
        clock: new ManualClock(),
      }),
      simBridge: { isAvailable: () => Promise.resolve(true) },
      scheduler: new ManualScheduler(),
    });
  },
  {
    // The fake simulator reports an A32NX and its flight deck, as the real one does.
    prepareAircraft: () => {
      contractConnector.session.push('TITLE', ['FlyByWire A320neo (LEAP)']);
      contractConnector.session.push(A32NX_COCKPIT_FIRST_VARIABLE, a32nxCockpitValues());
    },
  },
);
