import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '../events/event-bus';
import type { ProviderError } from '../ports';
import { TestSimulatorProvider } from '../testing/test-simulator-provider';
import {
  FakeCrypto,
  InMemoryDeviceRepository,
  ManualClock,
  ManualScheduler,
} from '../testing/fakes';
import { sampleAircraftState, sampleDetectedA32nx } from '../testing/builders';
import { AircraftStateService } from './aircraft-state-service';
import { SimulatorSupervisor } from './simulator-supervisor';
import {
  PAIRING_CODE_TTL_MS,
  PAIRING_MAX_FAILED_ATTEMPTS,
  PairingService,
} from './pairing-service';

/** Lets pending promise continuations (provider.connect) run. */
const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('AircraftStateService', () => {
  it('tracks detection and samples, and clears them on disconnect', () => {
    const bus = new EventBus();
    const service = new AircraftStateService(bus);
    expect(service.current()).toBeNull();

    bus.publish({ type: 'aircraft.detected', aircraft: sampleDetectedA32nx() });
    const state = sampleAircraftState();
    bus.publish({ type: 'aircraft.stateSampled', state });
    expect(service.detectedAircraft()?.capabilities.aircraftType).toBe('FBW_A32NX');
    expect(service.current()).toBe(state);

    bus.publish({ type: 'simulator.connectionChanged', status: 'degraded' });
    expect(service.current()).toBe(state);

    bus.publish({ type: 'simulator.connectionChanged', status: 'disconnected' });
    expect(service.current()).toBeNull();
    expect(service.detectedAircraft()).toBeNull();
  });

  it('drops the previous aircraft state when a new aircraft is detected', () => {
    const bus = new EventBus();
    const service = new AircraftStateService(bus);
    bus.publish({ type: 'aircraft.stateSampled', state: sampleAircraftState() });
    bus.publish({ type: 'aircraft.detected', aircraft: sampleDetectedA32nx() });
    expect(service.current()).toBeNull();
  });

  it('stops listening after dispose', () => {
    const bus = new EventBus();
    const service = new AircraftStateService(bus);
    service.dispose();
    bus.publish({ type: 'aircraft.stateSampled', state: sampleAircraftState() });
    expect(service.current()).toBeNull();
  });
});

describe('SimulatorSupervisor', () => {
  const unreachable = {
    kind: 'unreachable',
    transport: 'simulator',
    detail: 'sim not running',
  } as const;

  it('retries failed connects with exponential backoff capped at the maximum', async () => {
    const provider = new TestSimulatorProvider();
    const scheduler = new ManualScheduler();
    const onAttemptFailed = vi.fn<(error: ProviderError, nextAttemptInMs: number) => void>();
    const connect = vi.spyOn(provider, 'connect');
    for (let i = 0; i < 4; i++) provider.failNextConnect(unreachable);
    // TestSimulatorProvider only remembers one failure, so fail via spy instead.
    connect.mockImplementation(() => Promise.resolve({ ok: false, error: unreachable }));

    const supervisor = new SimulatorSupervisor(provider, scheduler, {
      initialDelayMs: 1_000,
      maxDelayMs: 4_000,
      onAttemptFailed,
    });
    supervisor.start();
    await flush();
    for (const delay of [1_000, 2_000, 4_000, 4_000]) {
      scheduler.advance(delay);
      await flush();
    }
    expect(onAttemptFailed.mock.calls.map((call) => call[1])).toEqual([
      1_000, 2_000, 4_000, 4_000, 4_000,
    ]);
    expect(connect).toHaveBeenCalledTimes(5);
    await supervisor.stop();
  });

  it('reconnects after the link drops and resets the backoff', async () => {
    const provider = new TestSimulatorProvider();
    const scheduler = new ManualScheduler();
    const supervisor = new SimulatorSupervisor(provider, scheduler, { initialDelayMs: 500 });

    provider.failNextConnect(unreachable);
    supervisor.start();
    await flush();
    expect(provider.status().connection).toBe('disconnected');
    scheduler.advance(500);
    await flush();
    expect(provider.status().connection).toBe('connected');

    await provider.disconnect(); // simulator closed
    expect(scheduler.pending).toBe(1);
    scheduler.advance(500); // backoff was reset by the successful connect
    await flush();
    expect(provider.status().connection).toBe('connected');
    await supervisor.stop();
  });

  it('stops retrying and disconnects on stop', async () => {
    const provider = new TestSimulatorProvider();
    const scheduler = new ManualScheduler();
    const supervisor = new SimulatorSupervisor(provider, scheduler);
    provider.failNextConnect(unreachable);
    supervisor.start();
    supervisor.start(); // idempotent
    await flush();
    await supervisor.stop();
    expect(scheduler.pending).toBe(0);
    expect(provider.status().connection).toBe('disconnected');
  });
});

describe('PairingService', () => {
  const setup = (fixedCode?: string) => {
    const clock = new ManualClock(1_000);
    const devices = new InMemoryDeviceRepository();
    const issued: string[] = [];
    const service = new PairingService({
      clock,
      crypto: new FakeCrypto(['111111', '222222', '333333']),
      devices,
      onCodeIssued: (code) => issued.push(code.code),
      ...(fixedCode === undefined ? {} : { fixedCode }),
    });
    return { clock, devices, issued, service };
  };

  it('pairs with the current code, stores only the token hash, and rotates the code', async () => {
    const { devices, issued, service } = setup();
    expect(service.currentCode().code).toBe('111111');

    const result = await service.pair('111111', 'iPad');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const stored = await devices.list();
    expect(stored).toEqual([
      expect.objectContaining({ name: 'iPad', tokenHash: `sha256(${result.value.token})` }),
    ]);
    expect(issued).toEqual(['111111', '222222']);
    expect(await service.authenticate(result.value.token)).toEqual(result.value.device);
  });

  it('rejects wrong codes and rotates after too many failures', async () => {
    const { service } = setup();
    for (let i = 0; i < PAIRING_MAX_FAILED_ATTEMPTS; i++) {
      expect(await service.pair('999999', 'x')).toEqual({
        ok: false,
        error: { kind: 'invalidCode' },
      });
    }
    expect(service.currentCode().code).toBe('222222');
    expect((await service.pair('111111', 'x')).ok).toBe(false);
  });

  it('expires codes after their TTL', async () => {
    const { clock, service } = setup();
    clock.advance(PAIRING_CODE_TTL_MS);
    expect(await service.pair('111111', 'x')).toEqual({
      ok: false,
      error: { kind: 'expiredCode' },
    });
    expect(service.currentCode().code).toBe('222222');
    clock.advance(PAIRING_CODE_TTL_MS);
    expect(service.currentCode().code).toBe('333333');
  });

  it('keeps a fixed development code valid indefinitely', async () => {
    const { clock, service } = setup('424242');
    clock.advance(PAIRING_CODE_TTL_MS * 10);
    expect((await service.pair('424242', 'e2e')).ok).toBe(true);
    expect(service.currentCode().code).toBe('424242');
  });

  it('rejects empty and unknown tokens', async () => {
    const { service } = setup();
    expect(await service.authenticate('')).toBeNull();
    expect(await service.authenticate('nope')).toBeNull();
  });
});

describe('ManualScheduler', () => {
  it('fires intervals repeatedly in order and honours cancel', () => {
    const clock = new ManualClock();
    const scheduler = new ManualScheduler(clock);
    const fired: string[] = [];
    const cancel = scheduler.setInterval(() => fired.push(`i@${String(clock.now())}`), 100);
    scheduler.setTimeout(() => fired.push(`t@${String(clock.now())}`), 150);
    scheduler.advance(250);
    cancel();
    scheduler.advance(1_000);
    expect(fired).toEqual(['i@100', 't@150', 'i@200']);
    expect(clock.now()).toBe(1_250);
  });
});

describe('InMemoryDeviceRepository', () => {
  it('removes devices', async () => {
    const repo = new InMemoryDeviceRepository();
    const device = { id: 'd1', name: 'iPad', tokenHash: 'h', pairedAt: new ManualClock().now() };
    await repo.save(device);
    await repo.remove('d1');
    expect(await repo.list()).toEqual([]);
  });
});
