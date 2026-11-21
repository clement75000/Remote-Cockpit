import { describe, expect, it } from 'vitest';
import {
  feet,
  knots,
  type AircraftCommand,
  type CockpitState,
  type CommandExecution,
} from '@remote-cockpit/domain';
import { EventBus } from '../events/event-bus';
import {
  ManualClock,
  ManualScheduler,
  TestSimulatorProvider,
  sampleAircraftState,
  sampleCockpitState,
  sampleDetectedA32nx,
  sampleDetectedA32nxWithControls,
} from '../testing';
import { AircraftStateService } from './aircraft-state-service';
import { CommandService, describeProviderError } from './command-service';

const ALT_35000: AircraftCommand = { type: 'fcu.setAltitude', altitude: feet(35_000) };

async function harness(
  options: {
    readonly connect?: boolean;
    readonly aircraft?: boolean;
    readonly cockpit?: CockpitState;
    readonly groundSpeed?: number;
    readonly onGround?: boolean;
  } = {},
) {
  const clock = new ManualClock(10_000);
  const scheduler = new ManualScheduler(clock);
  const bus = new EventBus();
  const provider = new TestSimulatorProvider();
  provider.onEvent((event) => {
    bus.publish(event);
  });
  const aircraftState = new AircraftStateService(bus);
  let nextId = 0;
  const service = new CommandService({
    provider,
    aircraftState,
    eventBus: bus,
    clock,
    scheduler,
    newId: () => `cmd-${String(nextId++)}`,
  });
  const published: CommandExecution[] = [];
  bus.subscribe('command.statusChanged', (event) => published.push(event.execution));
  if (options.connect !== false) await provider.connect();
  if (options.aircraft !== false) {
    provider.emit({ type: 'aircraft.detected', aircraft: sampleDetectedA32nxWithControls() });
    provider.emit({
      type: 'aircraft.stateSampled',
      state: sampleAircraftState({
        position: {
          groundSpeed: knots(options.groundSpeed ?? 0),
          onGround: options.onGround ?? true,
        },
      }),
    });
    provider.emit({
      type: 'aircraft.cockpitSampled',
      state: options.cockpit ?? sampleCockpitState(),
    });
  }
  /** The aircraft reads `cockpit` back after `ms`. */
  const answer = (cockpit: CockpitState, ms: number) => {
    scheduler.advance(ms);
    provider.emit({ type: 'aircraft.cockpitSampled', state: cockpit });
  };
  const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  return { clock, scheduler, bus, provider, service, published, answer, flush };
}

const withAltitude = (altitude: number): CockpitState => {
  const base = sampleCockpitState();
  return { ...base, autoflight: { ...base.autoflight, selectedAltitude: feet(altitude) } };
};

describe('CommandService', () => {
  it('sends a command as pending and confirms it on read-back, measuring the round trip', async () => {
    const { service, provider, published, answer, flush } = await harness();
    const execution = service.submit(ALT_35000);
    expect(execution).toMatchObject({ status: 'pending', target: 'fcu.altitude', id: 'cmd-0' });
    await flush();
    expect(provider.executed).toEqual([ALT_35000]);

    answer(withAltitude(35_000), 80);
    expect(service.get('cmd-0')).toMatchObject({
      status: 'confirmed',
      roundTrip: 80,
      outcome: null,
    });
    expect(published.map((e) => e.status)).toEqual(['pending', 'confirmed']);
    expect(service.latency()).toEqual({ samples: 1, p50: 80, p95: 80, max: 80 });
  });

  it('confirms an already-satisfied command without waiting for a change', async () => {
    const { service, flush } = await harness({ cockpit: withAltitude(35_000) });
    service.submit(ALT_35000);
    await flush();
    expect(service.get('cmd-0')?.status).toBe('confirmed');
  });

  it('fails a command the aircraft does not read back within 1 s', async () => {
    const { service, answer, scheduler, flush } = await harness();
    service.submit(ALT_35000);
    await flush();
    answer(withAltitude(34_000), 500); // a sample, but not the expected one
    expect(service.get('cmd-0')?.status).toBe('pending');
    scheduler.advance(500);
    expect(service.get('cmd-0')).toMatchObject({
      status: 'failed',
      outcome: { code: 'NO_READBACK' },
      roundTrip: null,
    });
    // The detail says what usually causes it for this command.
    expect(service.get('cmd-0')?.outcome?.detail).toContain('ALT increment switch');
    // A late read-back no longer changes the outcome.
    answer(withAltitude(35_000), 10);
    expect(service.get('cmd-0')?.status).toBe('failed');
    expect(service.latency().samples).toBe(0);
  });

  it('fails when the provider cannot take the command', async () => {
    const { service, provider, flush } = await harness();
    provider.failNextExecute({ kind: 'unsupported', detail: 'No mapping for this command.' });
    service.submit(ALT_35000);
    await flush();
    expect(service.get('cmd-0')).toMatchObject({
      status: 'failed',
      outcome: { code: 'PROVIDER_ERROR', detail: 'No mapping for this command.' },
    });
  });

  it('fails pending commands when the simulator disconnects', async () => {
    const { service, provider, flush } = await harness();
    service.submit(ALT_35000);
    await flush();
    await provider.disconnect();
    expect(service.get('cmd-0')?.outcome?.code).toBe('DISCONNECTED');
  });

  it('supersedes a pending command on the same control', async () => {
    const { service, answer, flush } = await harness();
    service.submit({ type: 'fcu.setAltitude', altitude: feet(6000) });
    service.submit({ type: 'fcu.setAltitude', altitude: feet(7000) });
    service.submit({
      type: 'fcu.setHeading',
      heading: sampleCockpitState().autoflight.selectedHeading!,
    });
    await flush();
    expect(service.get('cmd-0')?.outcome?.code).toBe('SUPERSEDED');
    expect(service.get('cmd-2')?.status).toBe('confirmed'); // already at that heading
    answer(withAltitude(7000), 40);
    expect(service.get('cmd-1')?.status).toBe('confirmed');
    expect(service.recent().map((e) => e.id)).toEqual(['cmd-1', 'cmd-2', 'cmd-0']);
  });

  it.each<[string, Parameters<typeof harness>[0], AircraftCommand, string]>([
    [
      'invalid values',
      {},
      { type: 'fcu.setAltitude', altitude: feet(50_000) },
      'FCU_ALT_OUT_OF_RANGE',
    ],
    ['no simulator', { connect: false, aircraft: false }, ALT_35000, 'NOT_CONNECTED'],
    ['no aircraft', { aircraft: false }, ALT_35000, 'NO_AIRCRAFT'],
    [
      'operational rules',
      { groundSpeed: 12 },
      { type: 'door.set', door: 'main', open: true },
      'NOT_STOPPED_ON_GROUND',
    ],
    [
      'unconfirmed guards',
      {},
      { type: 'engine.master', engine: 1, on: false },
      'GUARD_CONFIRMATION_REQUIRED',
    ],
  ])('rejects %s', async (_name, setup, command, code) => {
    const { service, provider, published, flush } = await harness(setup);
    const execution = service.submit(command);
    await flush();
    expect(execution).toMatchObject({ status: 'rejected', outcome: { code } });
    expect(published.map((e) => e.status)).toEqual(['rejected']);
    expect(provider.executed).toEqual([]);
  });

  it('rejects commands the aircraft has no capability for, or before its first sample', async () => {
    const { service, provider } = await harness({ aircraft: false });
    provider.emit({ type: 'aircraft.detected', aircraft: sampleDetectedA32nx() });
    expect(service.submit({ type: 'apu.start' }).outcome?.code).toBe('UNSUPPORTED_BY_AIRCRAFT');
    expect(service.submit(ALT_35000).outcome?.code).toBe('NO_AIRCRAFT_STATE');
  });

  it('sends a guarded command once the pilot confirmed it', async () => {
    const { service, provider, flush } = await harness({ onGround: false, groundSpeed: 450 });
    const command: AircraftCommand = { type: 'engine.master', engine: 2, on: false };
    const refused = service.submit(command);
    expect(refused.outcome?.detail).toMatch(/^ENG 2 MASTER OFF IN FLIGHT: /);
    const sent = service.submit(command, { guardConfirmed: true });
    await flush();
    expect(sent).toMatchObject({ status: 'pending', guardConfirmed: true });
    expect(provider.executed).toEqual([command]);
  });

  it('keeps a bounded history', () => {
    const clock = new ManualClock(0);
    const bus = new EventBus();
    const provider = new TestSimulatorProvider();
    provider.onEvent((event) => {
      bus.publish(event);
    });
    const aircraftState = new AircraftStateService(bus);
    let id = 0;
    const service = new CommandService({
      provider,
      aircraftState,
      eventBus: bus,
      clock,
      scheduler: new ManualScheduler(clock),
      newId: () => String(id++),
      historySize: 3,
      latencyWindow: 2,
    });
    for (let i = 0; i < 5; i += 1) service.submit(ALT_35000); // rejected: not connected
    expect(service.recent().map((e) => e.id)).toEqual(['4', '3', '2']);
    expect(service.get('0')).toBeNull();
    service.dispose();
  });

  it('describes provider errors for the pilot', () => {
    expect(describeProviderError({ kind: 'aborted' })).toMatch(/cancelled/);
    expect(
      describeProviderError({ kind: 'unreachable', transport: 'simconnect', detail: 'down' }),
    ).toBe('The simulator is not reachable: down');
    expect(describeProviderError({ kind: 'protocol', detail: 'bad' })).toBe('bad');
  });

  it('reports latency percentiles over the recent window', async () => {
    const { service, answer, flush } = await harness();
    for (const [i, ms] of [30, 60, 90, 120].entries()) {
      service.submit({ type: 'fcu.setAltitude', altitude: feet(10_000 + i * 1000) });
      await flush();
      answer(withAltitude(10_000 + i * 1000), ms);
    }
    expect(service.latency()).toEqual({ samples: 4, p50: 60, p95: 120, max: 120 });
  });
});
