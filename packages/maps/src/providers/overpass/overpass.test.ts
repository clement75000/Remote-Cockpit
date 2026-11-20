import { describe, expect, it } from 'vitest';
import { parseIcao, type Icao } from '../../core/airport/airport';
import { buildAirport } from '../../core/airport/build-airport';
import {
  OverpassAirportSource,
  type HttpPostForm,
  type HttpResponse,
} from './overpass-airport-source';
import {
  OSM_ATTRIBUTION,
  aerodromeBoundingBox,
  mapFeatures,
  parseWidth,
  pickAerodrome,
} from './overpass-mapper';
import type { OverpassElement } from './overpass-schema';

const icao = (value: string): Icao => {
  const parsed = parseIcao(value);
  if (!parsed.ok) throw new Error(value);
  return parsed.value;
};

const g = (lat: number, lon: number) => ({ lat, lon });

/** As `out tags bb` returns it (real Overpass output: bounds, no centre). */
const AERODROME_WAY: OverpassElement = {
  type: 'relation',
  id: 1,
  tags: { aeroway: 'aerodrome', icao: 'LFXX', iata: 'XXX', name: 'Testville', ele: '119' },
  bounds: { minlat: 49.0, minlon: 2.5, maxlat: 49.02, maxlon: 2.6 },
};
const AERODROME_NODE: OverpassElement = {
  type: 'node',
  id: 2,
  lat: 49.01,
  lon: 2.55,
  tags: { aeroway: 'aerodrome', icao: 'LFXX' },
};

/** Elements as Overpass returns them for `out geom`, covering every tagging variant handled. */
const FEATURES: OverpassElement[] = [
  {
    type: 'way',
    id: 10,
    tags: { aeroway: 'runway', ref: '09/27', width: '45', surface: 'asphalt' },
    geometry: [g(49.01, 2.51), g(49.01, 2.59)],
  },
  // Helicopter FATO tagged as a runway: not for aeroplanes, ignored.
  {
    type: 'way',
    id: 12,
    tags: { aeroway: 'runway', ref: 'H01/H19', surface: 'grass' },
    geometry: [g(49.005, 2.52), g(49.0052, 2.52)],
  },
  // Runway also mapped as an area: not a centreline, ignored.
  {
    type: 'way',
    id: 11,
    tags: { aeroway: 'runway', area: 'yes' },
    geometry: [g(49.0, 2.5), g(49.0, 2.6), g(49.02, 2.6), g(49.0, 2.5)],
  },
  {
    type: 'way',
    id: 20,
    tags: { aeroway: 'taxiway', ref: 'A', width: '75 ft' },
    geometry: [g(49.012, 2.51), null, g(49.012, 2.59)],
  },
  {
    type: 'way',
    id: 21,
    tags: { aeroway: 'taxilane', name: 'Lane 1' },
    geometry: [g(49.013, 2.52), g(49.014, 2.52)],
  },
  { type: 'way', id: 22, tags: { aeroway: 'taxiway' }, geometry: [g(49.0125, 2.53)] },
  {
    type: 'way',
    id: 30,
    tags: { aeroway: 'apron', name: 'Apron North' },
    geometry: [g(49.013, 2.51), g(49.013, 2.52), g(49.015, 2.52), g(49.015, 2.51), g(49.013, 2.51)],
  },
  // Unclosed apron outline: unusable.
  {
    type: 'way',
    id: 31,
    tags: { aeroway: 'apron' },
    geometry: [g(49.0, 2.5), g(49.0, 2.51), g(49.01, 2.51)],
  },
  {
    type: 'relation',
    id: 40,
    tags: { aeroway: 'terminal', name: 'T1' },
    members: [
      {
        type: 'way',
        ref: 41,
        role: 'outer',
        geometry: [
          g(49.016, 2.53),
          g(49.016, 2.54),
          g(49.017, 2.54),
          g(49.017, 2.53),
          g(49.016, 2.53),
        ],
      },
      { type: 'way', ref: 42, role: 'inner', geometry: [g(49.0162, 2.532), g(49.0162, 2.533)] },
    ],
  },
  {
    type: 'node',
    id: 50,
    lat: 49.014,
    lon: 2.52,
    tags: { aeroway: 'parking_position', ref: 'K12' },
  },
  {
    type: 'way',
    id: 51,
    tags: { aeroway: 'parking_position', ref: 'K13' },
    geometry: [g(49.013, 2.521), g(49.0141, 2.521)],
  },
  { type: 'node', id: 52, lat: 49.0165, lon: 2.53, tags: { aeroway: 'gate', ref: '21' } },
  {
    type: 'node',
    id: 60,
    lat: 49.011,
    lon: 2.512,
    tags: { aeroway: 'holding_position', ref: 'A1' },
  },
  {
    type: 'way',
    id: 61,
    tags: { aeroway: 'holding_position' },
    geometry: [g(49.011, 2.55), g(49.0111, 2.55), g(49.0112, 2.55)],
  },
  { type: 'node', id: 70, lat: 49.0, lon: 2.5, tags: { aeroway: 'windsock' } },
];

describe('Overpass mapping (anti-corruption layer)', () => {
  it('maps every OSM aeroway variant to source data', () => {
    const mapped = mapFeatures(FEATURES);
    expect(mapped.runways).toEqual([
      {
        id: 'osm:way/10',
        ref: '09/27',
        centerline: [g(49.01, 2.51), g(49.01, 2.59)],
        widthM: 45,
        surface: 'asphalt',
      },
    ]);
    expect(mapped.taxiways.map((t) => [t.name, t.kind, t.centerline.length])).toEqual([
      ['A', 'taxiway', 2],
      ['Lane 1', 'taxilane', 2],
    ]);
    expect(mapped.taxiways[0]?.widthM).toBeCloseTo(22.86, 2);
    expect(mapped.areas.map((a) => [a.id, a.kind, a.name])).toEqual([
      ['osm:way/30', 'apron', 'Apron North'],
      ['osm:relation/40#41', 'terminal', 'T1'],
    ]);
    expect(mapped.stands).toEqual([
      { id: 'osm:node/50', kind: 'stand', name: 'K12', position: g(49.014, 2.52) },
      { id: 'osm:way/51', kind: 'stand', name: 'K13', position: g(49.0141, 2.521) },
      { id: 'osm:node/52', kind: 'gate', name: '21', position: g(49.0165, 2.53) },
    ]);
    expect(mapped.holdingPoints).toEqual([
      { id: 'osm:node/60', name: 'A1', position: g(49.011, 2.512) },
      { id: 'osm:way/61', name: null, position: g(49.0111, 2.55) },
    ]);
  });

  it('parses widths in metres and feet and rejects nonsense', () => {
    expect(parseWidth('45')).toBe(45);
    expect(parseWidth('45.5 m')).toBe(45.5);
    expect(parseWidth("150'")).toBeCloseTo(45.72, 2);
    expect(parseWidth('wide')).toBeNull();
    expect(parseWidth('0')).toBeNull();
    expect(parseWidth(undefined)).toBeNull();
  });

  it('prefers the aerodrome outline over a point and pads its bounding box', () => {
    expect(pickAerodrome([AERODROME_NODE, AERODROME_WAY])?.id).toBe(1);
    expect(pickAerodrome([FEATURES[0]!])).toBeNull();
    const box = aerodromeBoundingBox(AERODROME_WAY);
    expect(box?.south).toBeLessThan(49.0);
    expect(box?.east).toBeGreaterThan(2.6);
  });

  it('builds a box around aerodromes mapped only as a point', () => {
    const box = aerodromeBoundingBox(AERODROME_NODE);
    expect(box).not.toBeNull();
    expect((box?.north ?? 0) - (box?.south ?? 0)).toBeCloseTo(0.06, 5);
  });
});

/** Fake Overpass server: answers queries in order and records them. */
function fakeHttp(
  responses: (HttpResponse | Error)[],
): HttpPostForm & { queries: string[]; urls: string[] } {
  const queries: string[] = [];
  const urls: string[] = [];
  const http = (url: string, form: Readonly<Record<string, string>>) => {
    urls.push(url);
    queries.push(form.data ?? '');
    const next = responses.shift();
    if (!next) throw new Error('unexpected request');
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
  };
  return Object.assign(http, { queries, urls });
}
const json = (body: unknown, status = 200): HttpResponse => ({
  status,
  json: () => Promise.resolve(body),
});

const instantSleep = () => Promise.resolve();
/** Single try, so each test controls exactly which responses are consumed. */
const source = (http: HttpPostForm) =>
  new OverpassAirportSource({
    http,
    endpoints: ['https://overpass.test/api'],
    now: () => 42,
    sleep: instantSleep,
    retry: { attempts: 1, baseDelayMs: 0 },
  });

describe('OverpassAirportSource', () => {
  it('looks up the aerodrome, then fetches its features inside the bounding box', async () => {
    const http = fakeHttp([json({ elements: [AERODROME_WAY] }), json({ elements: FEATURES })]);
    const result = await source(http).fetchAirport(icao('LFXX'));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toMatchObject({
      icao: 'LFXX',
      iata: 'XXX',
      name: 'Testville',
      elevationM: 119,
      source: { provider: 'overpass', attribution: OSM_ATTRIBUTION, fetchedAt: 42 },
    });
    // Reference point from the middle of the bounding box (Overpass returns no centre with bb).
    expect(result.value.reference.lat).toBeCloseTo(49.01, 9);
    expect(result.value.reference.lon).toBeCloseTo(2.55, 9);
    expect(http.queries[0]).toContain('["icao"="LFXX"];out tags bb;');

    expect(http.queries[1]).toMatch(/\[bbox:48\.99\d+,2\.49\d+,49\.02\d+,2\.60\d+\]/);
    // The built airport names the runway ends and links the holding point to the runway.
    const airport = buildAirport(result.value);
    expect(airport.runways[0]?.name).toBe('09/27');
    expect(airport.holdingPoints.find((h) => h.name === 'A1')?.runway).toBe('09/27');
  });

  it('reports unknown airports as not found without a second request', async () => {
    const http = fakeHttp([json({ elements: [] })]);
    expect(await source(http).fetchAirport(icao('ZZZZ'))).toEqual({
      ok: false,
      error: { kind: 'notFound', icao: 'ZZZZ' },
    });
    expect(http.queries).toHaveLength(1);
  });

  it('treats back-pressure, network failures and truncated results as unavailable', async () => {
    for (const response of [json(null, 429), json(null, 504), new Error('ECONNREFUSED')]) {
      const result = await source(fakeHttp([response])).fetchAirport(icao('LFXX'));
      expect(result.ok ? null : result.error.kind).toBe('unavailable');
    }
    const truncated = await source(
      fakeHttp([
        json({ elements: [AERODROME_WAY] }),
        json({ elements: [], remark: 'runtime error: Query timed out' }),
      ]),
    ).fetchAirport(icao('LFXX'));
    expect(truncated).toEqual({
      ok: false,
      error: { kind: 'unavailable', reason: 'Overpass: runtime error: Query timed out' },
    });
  });

  it('retries with exponential backoff, rotating through the endpoints', async () => {
    const http = fakeHttp([
      json(null, 502),
      new Error('ETIMEDOUT'),
      json({ elements: [], remark: 'runtime error: Query timed out' }),
      json({ elements: [AERODROME_WAY] }),
      json({ elements: FEATURES }),
    ]);
    const waits: number[] = [];
    const retrying = new OverpassAirportSource({
      http,
      endpoints: ['https://own.test/api', 'https://public.test/api'],
      now: () => 42,
      sleep: (ms) => {
        waits.push(ms);
        return Promise.resolve();
      },
    });
    const result = await retrying.fetchAirport(icao('LFXX'));
    expect(result.ok).toBe(true);
    expect(waits).toEqual([2_000, 4_000, 8_000]);
    expect(http.urls).toEqual([
      'https://own.test/api',
      'https://public.test/api',
      'https://own.test/api',
      'https://public.test/api',
      'https://own.test/api', // second query starts again from the first endpoint
    ]);
  });

  it('gives up after the last try, and never retries invalid answers', async () => {
    const busy = fakeHttp([json(null, 502), json(null, 502), json(null, 502)]);
    const limited = new OverpassAirportSource({
      http: busy,
      endpoints: ['https://overpass.test/api'],
      now: () => 0,
      sleep: instantSleep,
      retry: { attempts: 3, baseDelayMs: 10 },
    });
    expect(await limited.fetchAirport(icao('LFXX'))).toEqual({
      ok: false,
      error: { kind: 'unavailable', reason: 'Overpass busy (HTTP 502)' },
    });
    expect(busy.queries).toHaveLength(3);

    const invalid = fakeHttp([json(null, 400)]);
    const once = new OverpassAirportSource({
      http: invalid,
      endpoints: ['https://overpass.test/api'],
      now: () => 0,
      sleep: instantSleep,
    });
    expect((await once.fetchAirport(icao('LFXX'))).ok).toBe(false);
    expect(invalid.queries).toHaveLength(1);

    const none = new OverpassAirportSource({
      http: invalid,
      endpoints: [],
      now: () => 0,
      sleep: instantSleep,
    });
    const result = await none.fetchAirport(icao('LFXX'));
    expect(result.ok ? null : result.error.kind).toBe('unavailable');
  });

  it('rejects malformed responses as invalid data', async () => {
    for (const response of [json({ nope: true }), json(null, 400)]) {
      const result = await source(fakeHttp([response])).fetchAirport(icao('LFXX'));
      expect(result.ok ? null : result.error.kind).toBe('invalidData');
    }
    const broken: HttpResponse = { status: 200, json: () => Promise.reject(new SyntaxError()) };
    const result = await source(fakeHttp([broken])).fetchAirport(icao('LFXX'));
    expect(result.ok ? null : result.error.kind).toBe('invalidData');
  });

  it('finds aerodromes near a point, once per ICAO', async () => {
    const http = fakeHttp([
      json({
        elements: [
          AERODROME_NODE,
          AERODROME_WAY,
          {
            type: 'node',
            id: 3,
            lat: 49.1,
            lon: 2.6,
            tags: { aeroway: 'aerodrome', icao: 'lfyy', name: 'Other' },
          },
          { type: 'node', id: 4, lat: 49.1, lon: 2.6, tags: { aeroway: 'aerodrome' } },
        ],
      }),
    ]);
    const result = await source(http).findAirportsNear(g(49.0, 2.5), 10_000);
    expect(result).toEqual({
      ok: true,
      value: [
        { icao: 'LFXX', name: 'LFXX', reference: g(49.01, 2.55) },
        { icao: 'LFYY', name: 'Other', reference: g(49.1, 2.6) },
      ],
    });
    expect(http.queries[0]).toContain('(around:10000,49.000000,2.500000)');
  });
});
