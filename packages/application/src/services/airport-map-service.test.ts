import { describe, expect, it } from 'vitest';
import { parseIcao, type Icao } from '@remote-cockpit/maps';
import {
  FakeAirportDataSource,
  InMemoryAirportCache,
  sampleAirportSourceData,
} from '../testing/airport-fakes';
import { ManualClock } from '../testing/fakes';
import { createResolveTaxiRoute } from '../use-cases/resolve-taxi-route';
import { AirportMapService } from './airport-map-service';

const DAY = 86_400_000;
const icao = (value: string): Icao => {
  const parsed = parseIcao(value);
  if (!parsed.ok) throw new Error(value);
  return parsed.value;
};

function setup(options: { memoryEntries?: number } = {}) {
  const clock = new ManualClock(10 * DAY);
  const source = new FakeAirportDataSource();
  const cache = new InMemoryAirportCache();
  const cacheErrors: unknown[] = [];
  source.airports.set('LFXX', sampleAirportSourceData('LFXX'));
  source.airports.set('LFYY', sampleAirportSourceData('LFYY'));
  const service = new AirportMapService({
    source,
    cache,
    clock,
    maxAgeMs: 7 * DAY,
    onCacheError: (error) => cacheErrors.push(error),
    ...options,
  });
  return { clock, source, cache, service, cacheErrors };
}

describe('AirportMapService.getAirport', () => {
  it('fetches once, builds the airport, stores it and then serves it from memory', async () => {
    const { source, cache, service } = setup();
    const first = await service.getAirport(icao('LFXX'));
    expect(first.ok && first.value.airport.runways[0]?.name).toBe('09/27');
    expect(first.ok && first.value.stale).toBe(false);
    expect(cache.entries.get('LFXX')?.storedAt).toBe(10 * DAY);
    await service.getAirport(icao('LFXX'));
    expect(source.fetchCount).toBe(1);
  });

  it('uses a fresh persistent cache entry without asking the provider (offline start)', async () => {
    const { source, cache, service } = setup();
    cache.entries.set('LFXX', { data: sampleAirportSourceData('LFXX'), storedAt: 9 * DAY });
    expect((await service.getAirport(icao('LFXX'))).ok).toBe(true);
    expect(source.fetchCount).toBe(0);
  });

  it('ignores cache entries written by another provider', async () => {
    const { source, cache, service } = setup();
    const mock = sampleAirportSourceData('LFXX', {
      name: 'Mock',
      source: { provider: 'mock', attribution: 'mock', fetchedAt: 0 },
    });
    cache.entries.set('LFXX', { data: mock, storedAt: 9 * DAY });
    const result = await service.getAirport(icao('LFXX'));
    expect(result.ok && result.value.airport.name).toBe('LFXX Test');
    expect(source.fetchCount).toBe(1);
    expect(cache.entries.get('LFXX')?.data.source.provider).toBe('fake');
  });

  it('refreshes expired entries', async () => {
    const { clock, source, cache, service } = setup();
    await service.getAirport(icao('LFXX'));
    clock.advance(8 * DAY);
    await service.getAirport(icao('LFXX'));
    expect(source.fetchCount).toBe(2);
    expect(cache.entries.get('LFXX')?.storedAt).toBe(18 * DAY);
  });

  it('serves an expired entry, marked stale, while the provider is unavailable', async () => {
    const { source, cache, service } = setup();
    cache.entries.set('LFXX', { data: sampleAirportSourceData('LFXX'), storedAt: 1 * DAY });
    source.failure = { kind: 'unavailable', reason: 'busy' };
    const result = await service.getAirport(icao('LFXX'));
    expect(result.ok && result.value.stale).toBe(true);
  });

  it('reports provider errors when there is nothing to fall back on', async () => {
    const { source, service } = setup();
    expect(await service.getAirport(icao('ZZZZ'))).toEqual({
      ok: false,
      error: { kind: 'notFound', icao: 'ZZZZ' },
    });
    source.failure = { kind: 'unavailable', reason: 'busy' };
    const result = await service.getAirport(icao('LFXX'));
    expect(result.ok ? null : result.error.kind).toBe('unavailable');
  });

  it('shares one provider request between concurrent callers', async () => {
    const { source, service } = setup();
    source.hold();
    const pending = [service.getAirport(icao('LFXX')), service.getAirport(icao('LFXX'))];
    await Promise.resolve();
    source.resume();
    const results = await Promise.all(pending);
    expect(results.every((r) => r.ok)).toBe(true);
    expect(source.fetchCount).toBe(1);
  });

  it('keeps working when the persistent cache fails', async () => {
    const { cache, service, cacheErrors } = setup();
    cache.failing = true;
    expect((await service.getAirport(icao('LFXX'))).ok).toBe(true);
    expect(cacheErrors).toHaveLength(2); // read and write
  });

  it('evicts the least recently used airport from memory', async () => {
    const { source, service } = setup({ memoryEntries: 1 });
    await service.getAirport(icao('LFXX'));
    await service.getAirport(icao('LFYY'));
    await service.getAirport(icao('LFXX')); // memory miss: served from the persistent cache
    expect(source.fetchCount).toBe(2);
  });
});

describe('AirportMapService.runwayThreshold', () => {
  it('finds a runway end by designator, ignoring leading zeros and case', async () => {
    const { service } = setup();
    const built = await service.getAirport(icao('LFXX'));
    const ends = built.ok ? built.value.airport.runways[0]?.ends : undefined;
    expect(await service.runwayThreshold('LFXX', '27')).toEqual(ends?.[1].threshold);
    expect(await service.runwayThreshold('lfxx', '9')).toEqual(ends?.[0].threshold);
  });

  it('answers null for an unknown runway, airport or code', async () => {
    const { service } = setup();
    expect(await service.runwayThreshold('LFXX', '18')).toBeNull();
    expect(await service.runwayThreshold('ZZZZ', '09')).toBeNull();
    expect(await service.runwayThreshold('not an icao', '09')).toBeNull();
  });
});

describe('AirportMapService.findNearest', () => {
  it('returns the closest candidate, reusing the search within a grid cell', async () => {
    const { source, service } = setup();
    source.nearby.push(
      { icao: 'LFFAR', name: 'Far', reference: { lat: 49.05, lon: 2.55 } },
      { icao: 'LFXX', name: 'Near', reference: { lat: 49.011, lon: 2.55 } },
    );
    const nearest = await service.findNearest({ lat: 49.01, lon: 2.55 });
    expect(nearest.ok && nearest.value?.icao).toBe('LFXX');
    expect(nearest.ok && nearest.value?.distanceM).toBeCloseTo(111, 0);
    await service.findNearest({ lat: 49.011, lon: 2.551 });
    expect(source.searchCount).toBe(1);
    await service.findNearest({ lat: 50, lon: 2.55 });
    expect(source.searchCount).toBe(2);
  });

  it('answers from the persistent cache when the aircraft stands on a cached airport', async () => {
    const { source, cache, clock } = setup();
    await cache.write(icao('LFXX'), { data: sampleAirportSourceData('LFXX'), storedAt: 0 });
    // Written by another provider: never used.
    await cache.write(icao('LFZZ'), {
      data: sampleAirportSourceData('LFZZ', {
        source: { provider: 'other', attribution: '', fetchedAt: 0 },
      }),
      storedAt: 0,
    });
    // A fresh process (e.g. after an API restart): nothing in memory.
    const service = new AirportMapService({ source, cache, clock });

    const onRunway = await service.findNearest({ lat: 49.01, lon: 2.58 });
    expect(onRunway.ok && onRunway.value?.icao).toBe('LFXX');
    expect(source.searchCount).toBe(0);

    // Outside the footprint (≈ 5.5 km north): the provider is searched as before.
    await service.findNearest({ lat: 49.06, lon: 2.55 });
    expect(source.searchCount).toBe(1);
  });

  it('learns the footprint of airports fetched after start-up', async () => {
    const { source, service } = setup();
    expect((await service.findNearest({ lat: 0, lon: 0 })).ok).toBe(true); // loads the index
    await service.getAirport(icao('LFYY'));
    const searches = source.searchCount;
    const nearest = await service.findNearest({ lat: 49.0101, lon: 2.53 });
    expect(nearest.ok && nearest.value?.icao).toBe('LFYY');
    expect(source.searchCount).toBe(searches);
  });

  it('falls back to the provider when the cache cannot be listed', async () => {
    const { source, cache, service, cacheErrors } = setup();
    cache.failing = true;
    source.nearby.push({ icao: 'LFXX', name: 'Near', reference: { lat: 49.011, lon: 2.55 } });
    const nearest = await service.findNearest({ lat: 49.01, lon: 2.55 });
    expect(nearest.ok && nearest.value?.icao).toBe('LFXX');
    expect(cacheErrors).toHaveLength(1);
  });

  it('answers null when no airport is in range and passes provider errors on', async () => {
    const { source, service } = setup();
    expect(await service.findNearest({ lat: 0, lon: 0 })).toEqual({ ok: true, value: null });
    source.failure = { kind: 'unavailable', reason: 'busy' };
    const result = await service.findNearest({ lat: 10, lon: 10 });
    expect(result.ok).toBe(false);
  });
});

describe('createResolveTaxiRoute', () => {
  const from = { lat: 49.011, lon: 2.512 }; // on taxiway A of the sample airport

  it('parses, loads the airport and resolves the route', async () => {
    const { service, source } = setup();
    const resolve = createResolveTaxiRoute({ airports: service });
    const result = await resolve(icao('LFXX'), 'taxi via A hold short 09', from);
    expect(result.ok && result.value.limit.label).toBe('HOLD SHORT RWY 09');
    await resolve(icao('LFXX'), 'taxi via A hold short 27', from);
    expect(source.fetchCount).toBe(1);
  });

  it('separates clearance, airport and routing failures', async () => {
    const { service } = setup();
    const resolve = createResolveTaxiRoute({ airports: service });
    const kind = async (code: string, text: string) => {
      const result = await resolve(icao(code), text, from);
      return result.ok ? null : result.error.kind;
    };
    expect(await kind('LFXX', 'hold short 09')).toBe('instruction');
    expect(await kind('ZZZZ', 'taxi via A hold short 09')).toBe('airport');
    expect(await kind('LFXX', 'taxi via Q hold short 09')).toBe('route');
  });
});
