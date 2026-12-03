import { describe, expect, it, vi } from 'vitest';
import { timestamp, type DomainEvent } from '@remote-cockpit/domain';
import { EventBus } from './events/event-bus';
import { createGetSystemHealth } from './use-cases/get-system-health';
import { TestSimulatorProvider } from './testing/test-simulator-provider';
import { describeSimulatorProviderContract } from './testing/provider-contract';

const connected: DomainEvent = { type: 'simulator.connectionChanged', status: 'connected' };

describe('EventBus', () => {
  it('delivers events to typed and wildcard subscribers in order', () => {
    const bus = new EventBus();
    const received: string[] = [];
    bus.subscribe('simulator.connectionChanged', (e) => received.push(`typed:${e.status}`));
    bus.subscribeAll((e) => received.push(`all:${e.type}`));
    bus.publish(connected);
    expect(received).toEqual(['typed:connected', 'all:simulator.connectionChanged']);
  });

  it('does not deliver events of other types', () => {
    const bus = new EventBus();
    const handler = vi.fn();
    bus.subscribe('aircraft.detected', handler);
    bus.publish(connected);
    expect(handler).not.toHaveBeenCalled();
  });

  it('stops delivery after unsubscribe', () => {
    const bus = new EventBus();
    const typed = vi.fn();
    const all = vi.fn();
    bus.subscribe('simulator.connectionChanged', typed)();
    bus.subscribeAll(all)();
    bus.publish(connected);
    expect(typed).not.toHaveBeenCalled();
    expect(all).not.toHaveBeenCalled();
  });

  it('isolates a throwing subscriber and reports the error', () => {
    const onHandlerError = vi.fn();
    const bus = new EventBus({ onHandlerError });
    const healthy = vi.fn();
    bus.subscribe('simulator.connectionChanged', () => {
      throw new Error('subscriber bug');
    });
    bus.subscribe('simulator.connectionChanged', healthy);
    bus.publish(connected);
    expect(healthy).toHaveBeenCalledOnce();
    expect(onHandlerError).toHaveBeenCalledWith(expect.any(Error), connected);
  });

  it('swallows subscriber errors when no error handler is configured', () => {
    const bus = new EventBus();
    bus.subscribeAll(() => {
      throw new Error('ignored');
    });
    expect(() => {
      bus.publish(connected);
    }).not.toThrow();
  });
});

describe('getSystemHealth', () => {
  const clock = { now: () => timestamp(65_500) };
  const base = { clock, startedAt: timestamp(0), version: '1.2.3' };

  it('is ok with no provider configured', () => {
    const health = createGetSystemHealth({ ...base, provider: null })();
    expect(health).toEqual({
      status: 'ok',
      version: '1.2.3',
      commit: 'unknown',
      uptimeSeconds: 65,
      simulator: {
        provider: 'none',
        connection: 'disconnected',
        transports: {},
        simulatorVersion: null,
      },
    });
  });

  it('is degraded while a configured provider is not connected', async () => {
    const provider = new TestSimulatorProvider();
    const getHealth = createGetSystemHealth({ ...base, provider });
    expect(getHealth().status).toBe('degraded');
    await provider.connect();
    expect(getHealth()).toMatchObject({
      status: 'ok',
      simulator: { provider: 'test', connection: 'connected' },
    });
  });
});

describe('TestSimulatorProvider', () => {
  it('can be told to fail the next connection attempt', async () => {
    const provider = new TestSimulatorProvider();
    provider.failNextConnect({
      kind: 'unreachable',
      transport: 'simulator',
      detail: 'not running',
    });
    const failed = await provider.connect();
    expect(failed.ok).toBe(false);
    expect(provider.status().connection).toBe('disconnected');
    expect((await provider.connect()).ok).toBe(true);
  });
});

describeSimulatorProviderContract('TestSimulatorProvider', () => new TestSimulatorProvider());
