import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { ProviderEvent } from '@remote-cockpit/application';
import {
  ManualClock,
  ManualScheduler,
  describeSimulatorProviderContract,
} from '@remote-cockpit/application/testing';
import {
  CAMERA_TRAVEL_PLAN_BY_ID,
  classifyFlightRegime,
  timestamp,
  travelPlanDurationSec,
  type AircraftState,
  type CockpitState,
} from '@remote-cockpit/domain';
import { NodeCrypto } from './node-crypto';
import { JsonFileDeviceRepository } from './json-file-device-repository';
import { MockSimulatorProvider } from './mock-simulator/mock-simulator-provider';
import { MOCK_SCENARIO, scenarioDurationS, segmentAt } from './mock-simulator/scenario';
import { systemScheduler } from './system-scheduler';

describe('NodeCrypto', () => {
  const crypto = new NodeCrypto();

  it('produces codes, tokens and ids of the expected shape', () => {
    expect(crypto.randomDigits(6)).toMatch(/^\d{6}$/);
    expect(crypto.randomToken()).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(crypto.randomId()).not.toBe(crypto.randomId());
  });

  it('hashes deterministically and compares safely', () => {
    expect(crypto.sha256('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(crypto.safeEqual('123456', '123456')).toBe(true);
    expect(crypto.safeEqual('123456', '123457')).toBe(false);
    expect(crypto.safeEqual('123', '123456')).toBe(false);
  });
});

describe('JsonFileDeviceRepository', () => {
  let dir: string | undefined;
  afterEach(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  it('persists devices across instances and removes them', async () => {
    dir = await mkdtemp(join(tmpdir(), 'rc-devices-'));
    const file = join(dir, 'nested', 'devices.json');
    const device = { id: 'd1', name: 'iPad', tokenHash: 'h1', pairedAt: timestamp(5) };

    await new JsonFileDeviceRepository(file).save(device);
    const reopened = new JsonFileDeviceRepository(file);
    expect(await reopened.findByTokenHash('h1')).toEqual(device);
    expect(await reopened.findByTokenHash('other')).toBeNull();

    await reopened.remove('d1');
    await reopened.remove('missing');
    expect(await new JsonFileDeviceRepository(file).list()).toEqual([]);
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ version: 1, devices: [] });
  });

  it('refuses to load a corrupted file', async () => {
    dir = await mkdtemp(join(tmpdir(), 'rc-devices-'));
    const file = join(dir, 'devices.json');
    await writeFile(file, '{"version": 2}', 'utf8');
    await expect(new JsonFileDeviceRepository(file).list()).rejects.toThrow();
  });
});

describe('MockSimulatorProvider', () => {
  const create = () => {
    const clock = new ManualClock();
    const scheduler = new ManualScheduler(clock);
    const provider = new MockSimulatorProvider({ scheduler, clock, sampleRateHz: 10 });
    const samples: AircraftState[] = [];
    const events: ProviderEvent['type'][] = [];
    provider.onEvent((event) => {
      events.push(event.type);
      if (event.type === 'aircraft.stateSampled') samples.push(event.state);
    });
    return { clock, scheduler, provider, samples, events };
  };

  it('announces the aircraft and samples at the configured rate', async () => {
    const { scheduler, provider, samples, events } = create();
    await provider.connect();
    expect(events.slice(0, 3)).toEqual([
      'simulator.connectionChanged',
      'simulator.connectionChanged',
      'aircraft.detected',
    ]);
    scheduler.advance(1_000);
    expect(samples).toHaveLength(11);
    expect(samples.at(-1)?.sampledAt).toBe(1_000);
    await provider.connect(); // idempotent while connected
    expect(samples).toHaveLength(11);
  });

  it('flies the scenario: parked, taxi, takeoff roll, then climbing', async () => {
    const { scheduler, provider, samples } = create();
    await provider.connect();
    const regimeAt = (seconds: number) => {
      scheduler.advance(seconds * 1_000 - (samples.length - 1) * 100);
      const latest = samples.at(-1);
      if (!latest) throw new Error('no sample');
      return classifyFlightRegime(latest.position);
    };
    // Segment start times follow from the (path-length based) scenario durations.
    const startOf = (name: string) => {
      let t = 0;
      for (const segment of MOCK_SCENARIO) {
        if (segment.name === name) return t;
        t += segment.durationS;
      }
      throw new Error(name);
    };
    expect(regimeAt(5)).toBe('parked');
    expect(regimeAt(startOf('taxi') + 30)).toBe('taxi');
    expect(regimeAt(startOf('takeoff roll') + 25)).toBe('groundRoll');
    expect(regimeAt(startOf('climb') + 40)).toBe('climb');
    const climbing = samples.at(-1);
    expect(climbing?.position.altitudeMsl).toBeGreaterThan(1_000);
    expect(climbing?.position.onGround).toBe(false);
  });

  it('gives the pilot view back when a travelling plan is over', async () => {
    const clock = new ManualClock();
    const scheduler = new ManualScheduler(clock);
    const provider = new MockSimulatorProvider({ scheduler, clock, sampleRateHz: 10 });
    let camera: CockpitState['camera'] = null;
    provider.onEvent((event) => {
      if (event.type === 'aircraft.cockpitSampled') camera = event.state.camera;
    });
    await provider.connect();
    await provider.execute({ type: 'camera.travel', plan: 'gateOrbit' });
    scheduler.advance(500);
    expect(camera).toMatchObject({ mode: 'other' });
    scheduler.advance(travelPlanDurationSec(CAMERA_TRAVEL_PLAN_BY_ID.gateOrbit) * 1_000);
    expect(camera).toMatchObject({ mode: 'cockpit', view: { type: 'pilot', index: 2 } });
  });

  it('ends a plan of held shots after the hold time the pilot set', async () => {
    const clock = new ManualClock();
    const scheduler = new ManualScheduler(clock);
    const provider = new MockSimulatorProvider({ scheduler, clock, sampleRateHz: 10 });
    let camera: CockpitState['camera'] = null;
    provider.onEvent((event) => {
      if (event.type === 'aircraft.cockpitSampled') camera = event.state.camera;
    });
    await provider.connect();
    await provider.execute({ type: 'camera.travel', plan: 'fixedCuts', holdSec: 3 });
    const shots = CAMERA_TRAVEL_PLAN_BY_ID.fixedCuts.segments.length;
    scheduler.advance((shots * 3 - 1) * 1_000);
    expect(camera).toMatchObject({ mode: 'other' });
    scheduler.advance(1_500);
    expect(camera).toMatchObject({ mode: 'cockpit', view: { type: 'pilot', index: 2 } });
  });

  it('stops sampling after disconnect', async () => {
    const { scheduler, provider, samples } = create();
    await provider.connect();
    await provider.disconnect();
    const count = samples.length;
    scheduler.advance(5_000);
    expect(samples).toHaveLength(count);
    expect(scheduler.pending).toBe(0);
  });

  it('restarts the scenario from the stand when it loops', async () => {
    const { scheduler, provider, samples } = create();
    await provider.connect();
    scheduler.advance(scenarioDurationS(MOCK_SCENARIO) * 1_000 + 200);
    const latest = samples.at(-1);
    expect(latest?.position.onGround).toBe(true);
    expect(latest?.position.groundSpeed).toBeLessThan(1);
  });

  it('runs the scenario faster with a time scale', async () => {
    const clock = new ManualClock();
    const scheduler = new ManualScheduler(clock);
    const provider = new MockSimulatorProvider({
      scheduler,
      clock,
      sampleRateHz: 10,
      timeScale: 4,
    });
    const samples: AircraftState[] = [];
    provider.onEvent((event) => {
      if (event.type === 'aircraft.stateSampled') samples.push(event.state);
    });
    await provider.connect();
    // Climbing after a quarter of the real time the unscaled scenario needs to get there.
    const climbAt = MOCK_SCENARIO.slice(
      0,
      MOCK_SCENARIO.findIndex((s) => s.name === 'climb'),
    ).reduce((t, s) => t + s.durationS, 0);
    scheduler.advance(((climbAt + 40) * 1_000) / 4);
    const latest = samples.at(-1);
    expect(latest && classifyFlightRegime(latest.position)).toBe('climb');
  });
});

describe('scenario', () => {
  it('loops segments by elapsed time', () => {
    expect(segmentAt(MOCK_SCENARIO, 0).name).toBe('parked');
    expect(segmentAt(MOCK_SCENARIO, scenarioDurationS(MOCK_SCENARIO) + 1).name).toBe('parked');
    expect(segmentAt(MOCK_SCENARIO, -1).name).toBe('descent');
    expect(() => segmentAt([], 0)).toThrow();
  });
});

describe('systemScheduler', () => {
  it('runs and cancels real timers', async () => {
    let fired = 0;
    const cancelInterval = systemScheduler.setInterval(() => {
      fired += 1;
    }, 5);
    const cancelTimeout = systemScheduler.setTimeout(() => {
      fired += 100;
    }, 1_000);
    await new Promise((resolve) => setTimeout(resolve, 30));
    cancelInterval();
    cancelTimeout();
    expect(fired).toBeGreaterThan(0);
    expect(fired).toBeLessThan(100);
  });
});

let contractScheduler = new ManualScheduler();
describeSimulatorProviderContract(
  'MockSimulatorProvider',
  () => {
    const clock = new ManualClock();
    contractScheduler = new ManualScheduler(clock);
    return new MockSimulatorProvider({ scheduler: contractScheduler, clock });
  },
  {
    advance: (ms) => {
      contractScheduler.advance(ms);
    },
  },
);
