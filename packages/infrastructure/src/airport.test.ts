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
import {
  buildAirport,
  buildTaxiGraph,
  locateOnAirport,
  parseIcao,
  parseTaxiInstruction,
  resolveTaxiRoute,
  type Icao,
} from '@remote-cockpit/maps';
import { JsonFileAirportCache } from './json-file-airport-cache';
import {
  MOCK_AIRPORT_ICAO,
  MockAirportDataSource,
  noAirportCache,
} from './mock-airport/mock-airport-source';
import { MockSimulatorProvider } from './mock-simulator/mock-simulator-provider';
import { LFPG_MOCK_DEPARTURE } from './mock-simulator/lfpg-departure';
import {
  GROUND_LOOP_CLEARANCE,
  MOCK_GROUND_SCENARIO,
  MOCK_SCENARIO,
  scenarioDurationS,
  type ScenarioSegment,
} from './mock-simulator/scenario';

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

  it('lists readable entries, skipping corrupt, temporary and foreign files', async () => {
    directory = await mkdtemp(join(tmpdir(), 'rc-airports-'));
    const cache = new JsonFileAirportCache(join(directory, 'airports'));
    expect(await cache.list()).toEqual([]); // no directory yet
    const entry = { data: sampleAirportSourceData('LFXX'), storedAt: 1 };
    await cache.write(icao('LFXX'), entry);
    await writeFile(join(directory, 'airports', 'LFYY.json'), '{not json');
    await writeFile(join(directory, 'airports', 'LFZZ.json.tmp'), '{}');
    await writeFile(join(directory, 'airports', 'notes.json'), '{}');
    expect(await cache.list()).toEqual([entry]);
  });
});

/** Runs a mock scenario and reports where the aircraft is on the mock airport over time. */
async function fly(scenario: readonly ScenarioSegment[]) {
  const result = await new MockAirportDataSource(() => 0).fetchAirport(icao(MOCK_AIRPORT_ICAO));
  if (!result.ok) throw new Error('mock airport missing');
  const airport = buildAirport(result.value);
  const clock = new ManualClock();
  const scheduler = new ManualScheduler(clock);
  const provider = new MockSimulatorProvider({ scheduler, clock, sampleRateHz: 10, scenario });
  const latest: { state: AircraftState | null } = { state: null };
  provider.onEvent((event) => {
    if (event.type === 'aircraft.stateSampled') latest.state = event.state;
  });
  await provider.connect();
  const at = (seconds: number) => {
    scheduler.advance(seconds * 1_000 - clock.now());
    const { state } = latest;
    if (!state) throw new Error('no sample');
    return {
      state,
      location: locateOnAirport(airport, state.position.position, state.position.heading),
    };
  };
  return { airport, at };
}

const startOf = (scenario: readonly ScenarioSegment[], name: string): number => {
  let t = 0;
  for (const segment of scenario) {
    if (segment.name === name) return t;
    t += segment.durationS;
  }
  throw new Error(name);
};

describe('MockAirportDataSource', () => {
  const source = new MockAirportDataSource(() => 99);

  it('serves the real-geometry mock airport, with OSM attribution, and nothing else', async () => {
    const found = await source.fetchAirport(icao(MOCK_AIRPORT_ICAO));
    expect(found.ok && found.value.source).toEqual({
      provider: 'mock',
      attribution: '© OpenStreetMap contributors (ODbL), mock subset',
      fetchedAt: 99,
    });
    expect((await source.fetchAirport(icao('EGLL'))).ok).toBe(false);
    const near = await source.findAirportsNear(LFPG_MOCK_DEPARTURE.stand.position, 10_000);
    expect(near.ok && near.value.map((a) => a.icao)).toEqual([MOCK_AIRPORT_ICAO]);
    const far = await source.findAirportsNear({ lat: 51.47, lon: -0.46 }, 10_000);
    expect(far).toEqual({ ok: true, value: [] });
  });

  it('is never cached on disk, so a changed mock layout shows at once', async () => {
    expect(await noAirportCache.read(icao(MOCK_AIRPORT_ICAO))).toBeNull();
    await noAirportCache.write(icao(MOCK_AIRPORT_ICAO), {
      data: sampleAirportSourceData(),
      storedAt: 0,
    });
    expect(await noAirportCache.read(icao(MOCK_AIRPORT_ICAO))).toBeNull();
  });

  it('resolves the published departure clearance from stand R01 without runway crossings', async () => {
    const { airport } = await fly(MOCK_SCENARIO);
    expect(airport.runways.map((r) => r.name)).toEqual(['09R/27L']);
    expect(airport.quality.taxiGraphComponents).toBe(1);
    expect(airport.holdingPoints[0]?.runway).toBe('09R/27L');
    const instruction = parseTaxiInstruction(LFPG_MOCK_DEPARTURE.clearance);
    if (!instruction.ok) throw new Error('clearance');
    const route = resolveTaxiRoute(
      airport,
      buildTaxiGraph(airport.taxiways, airport.runways),
      instruction.value,
      LFPG_MOCK_DEPARTURE.stand.position,
    );
    expect(route.ok && route.value.limit.label).toBe('HOLD SHORT RWY 27L');
    expect(route.ok && route.value.runwayCrossings).toEqual([]);
  });
});

describe('MOCK_SCENARIO on real CDG geometry', () => {
  it('taxis from stand R01 along N, B, Q, Q5 on the centrelines, then takes off from 27L', async () => {
    const { at } = await fly(MOCK_SCENARIO);
    expect(at(5).location).toMatchObject({ kind: 'stand', stand: 'R01' });

    const names: string[] = [];
    let worstOffset = 0;
    const taxiEnd = startOf(MOCK_SCENARIO, 'holding point');
    for (let t = startOf(MOCK_SCENARIO, 'taxi') + 5; t < taxiEnd; t += 2) {
      const { location } = at(t);
      if (location.kind === 'taxiway') {
        worstOffset = Math.max(worstOffset, location.offsetM);
        if (location.taxiway && names.at(-1) !== location.taxiway) names.push(location.taxiway);
      }
    }
    expect(names.filter((n) => ['N', 'B', 'Q', 'Q5'].includes(n))).toEqual(['N', 'B', 'Q', 'Q5']);
    expect(worstOffset).toBeLessThan(1);

    const roll = at(startOf(MOCK_SCENARIO, 'takeoff roll') + 20);
    expect(roll.location).toMatchObject({ kind: 'runway', runway: '09R/27L', facing: '27L' });
    expect(roll.location.kind === 'runway' ? roll.location.offsetM : NaN).toBeLessThan(1);
    expect(roll.state.position.groundSpeed).toBeGreaterThan(60);
  });
});

describe('MOCK_GROUND_SCENARIO', () => {
  it('taxis on Q past the 27L holding point onto the runway, then loops', async () => {
    expect(GROUND_LOOP_CLEARANCE).toBe('TAXI VIA Q Q5 HOLD SHORT 27L');
    const { at } = await fly(MOCK_GROUND_SCENARIO);
    const names: (string | null)[] = [];
    for (let t = 1; t < startOf(MOCK_GROUND_SCENARIO, 'stopped on runway'); t += 1) {
      const { location } = at(t);
      const name = location.kind === 'taxiway' ? location.taxiway : location.kind;
      if (names.at(-1) !== name) names.push(name);
    }
    // Starts on the unnamed link just before Q, then Q, Q5, and runs onto the runway.
    expect(names.filter((n) => n !== null)).toEqual(['Q', 'Q5', 'runway']);
    const stopped = startOf(MOCK_GROUND_SCENARIO, 'stopped on runway');
    const end = at(stopped + 2);
    expect(end.location).toMatchObject({ kind: 'runway', runway: '09R/27L' });
    expect(end.state.position.onGround).toBe(true);
    // Looped: back at the start, off the runway.
    expect(at(scenarioDurationS(MOCK_GROUND_SCENARIO) + 2).location.kind).toBe('taxiway');
  });
});
