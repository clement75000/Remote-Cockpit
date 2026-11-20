import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ManualClock,
  ManualScheduler,
  sampleAirportSourceData,
} from '@remote-cockpit/application/testing';
import type { AircraftState } from '@remote-cockpit/domain';
import { buildAirport, locateOnAirport, parseIcao, type Icao } from '@remote-cockpit/maps';
import { JsonFileAirportCache } from './json-file-airport-cache';
import { MOCK_AIRPORT_ICAO, MockAirportDataSource } from './mock-airport/mock-airport-source';
import { MockSimulatorProvider } from './mock-simulator/mock-simulator-provider';
import { MOCK_GROUND_SCENARIO } from './mock-simulator/scenario';

const icao = (value: string): Icao => {
  const parsed = parseIcao(value);
  if (!parsed.ok) throw new Error(value);
  return parsed.value;
};

describe('JsonFileAirportCache', () => {
  let directory: string | undefined;
  afterEach(async () => {
    if (directory) await rm(directory, { recursive: true, force: true });
    directory = undefined;
  });

  it('round-trips entries, one file per airport, and misses cleanly', async () => {
    directory = await mkdtemp(join(tmpdir(), 'rc-airports-'));
    const cache = new JsonFileAirportCache(join(directory, 'airports'));
    expect(await cache.read(icao('LFXX'))).toBeNull();
    const entry = { data: sampleAirportSourceData('LFXX'), storedAt: 1234 };
    await cache.write(icao('LFXX'), entry);
    expect(await cache.read(icao('LFXX'))).toEqual(entry);
    const raw = JSON.parse(await readFile(join(directory, 'airports', 'LFXX.json'), 'utf8')) as {
      version: number;
    };
    expect(raw.version).toBe(1);
  });

  it('treats corrupt or outdated files as a miss', async () => {
    directory = await mkdtemp(join(tmpdir(), 'rc-airports-'));
    const cache = new JsonFileAirportCache(directory);
    await writeFile(join(directory, 'LFXX.json'), '{not json');
    expect(await cache.read(icao('LFXX'))).toBeNull();
    await writeFile(join(directory, 'LFYY.json'), JSON.stringify({ version: 0, data: {} }));
    expect(await cache.read(icao('LFYY'))).toBeNull();
  });
});

describe('MockAirportDataSource', () => {
  const source = new MockAirportDataSource(() => 99);

  it('serves the scenario airport and nothing else', async () => {
    const found = await source.fetchAirport(icao(MOCK_AIRPORT_ICAO));
    expect(found.ok && found.value.source).toEqual({
      provider: 'mock',
      attribution: 'Synthetic mock data',
      fetchedAt: 99,
    });
    expect((await source.fetchAirport(icao('EGLL'))).ok).toBe(false);
    const near = await source.findAirportsNear({ lat: 49.01, lon: 2.548 }, 10_000);
    expect(near.ok && near.value.map((a) => a.icao)).toEqual([MOCK_AIRPORT_ICAO]);
    const far = await source.findAirportsNear({ lat: 51.47, lon: -0.46 }, 10_000);
    expect(far).toEqual({ ok: true, value: [] });
  });

  it('matches the mock flight: stand, taxiway A, taxiway B, holding point, runway 36', async () => {
    const result = await source.fetchAirport(icao(MOCK_AIRPORT_ICAO));
    if (!result.ok) throw new Error('mock airport missing');
    const airport = buildAirport(result.value);
    expect(airport.quality.taxiGraphComponents).toBe(1);
    expect(airport.holdingPoints[0]?.runway).toBe('36/18');

    const clock = new ManualClock();
    const scheduler = new ManualScheduler(clock);
    const provider = new MockSimulatorProvider({ scheduler, clock, sampleRateHz: 10 });
    const latest: { state: AircraftState | null } = { state: null };
    provider.onEvent((event) => {
      if (event.type === 'aircraft.stateSampled') latest.state = event.state;
    });
    await provider.connect();
    const whereAt = (seconds: number) => {
      scheduler.advance(seconds * 1_000 - clock.now());
      const { state } = latest;
      if (!state) throw new Error('no sample');
      return locateOnAirport(airport, state.position.position, state.position.heading);
    };
    expect(whereAt(5)).toMatchObject({ kind: 'stand', stand: 'M1' });
    expect(whereAt(35)).toMatchObject({ kind: 'taxiway', taxiway: 'A' });
    expect(whereAt(75)).toMatchObject({ kind: 'taxiway', taxiway: 'B' });
    expect(whereAt(115)).toMatchObject({ kind: 'runway', runway: '36/18', facing: '36' });
    // The mock traces its own path, so the aircraft rides the centreline.
    const onRunway = whereAt(120);
    expect(onRunway.kind === 'runway' ? onRunway.offsetM : NaN).toBeLessThan(0.5);
  });
});

describe('MOCK_GROUND_SCENARIO', () => {
  it('taxis from the stand onto the runway, then loops back to the stand', async () => {
    const result = await new MockAirportDataSource(() => 0).fetchAirport(icao(MOCK_AIRPORT_ICAO));
    if (!result.ok) throw new Error('mock airport missing');
    const airport = buildAirport(result.value);
    const clock = new ManualClock();
    const scheduler = new ManualScheduler(clock);
    const provider = new MockSimulatorProvider({
      scheduler,
      clock,
      sampleRateHz: 10,
      scenario: MOCK_GROUND_SCENARIO,
    });
    const latest: { state: AircraftState | null } = { state: null };
    provider.onEvent((event) => {
      if (event.type === 'aircraft.stateSampled') latest.state = event.state;
    });
    await provider.connect();
    const kindAt = (seconds: number) => {
      scheduler.advance(seconds * 1_000 - clock.now());
      const { state } = latest;
      if (!state) throw new Error('no sample');
      expect(state.position.onGround).toBe(true);
      return locateOnAirport(airport, state.position.position, state.position.heading).kind;
    };
    expect(kindAt(105)).toBe('runway');
    expect(kindAt(112)).toBe('stand');
  });
});
