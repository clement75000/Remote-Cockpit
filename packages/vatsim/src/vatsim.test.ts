import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { AirspaceIndex, groupStations } from '@remote-cockpit/domain';
import { toNetworkSnapshot, VatsimFeedClient } from './feed-client';
import { VatsimMemberClient } from './member-client';
import { VatsimMetarClient } from './metar-client';
import { parseBoundaries, parseVatspyDat, VatspyAirspaceSource } from './vatspy';

const fixture = (name: string) => readFile(join(import.meta.dirname, 'fixtures', name), 'utf8');
const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));
/** The URL a fake fetch was called with. */
const urlOf = (input: string | URL | Request) =>
  typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
const text = (status: number, body: string) => Promise.resolve(new Response(body, { status }));

describe('VATSIM feed ACL', () => {
  it('normalises a real (anonymised) snapshot', async () => {
    const result = toNetworkSnapshot(JSON.parse(await fixture('vatsim-data.sample.json')));
    if (!result.ok) throw new Error(JSON.stringify(result.error));
    const snapshot = result.value;
    expect(snapshot.updatedAt).toBe(Date.parse('2026-11-21T18:38:29.0778897Z'));
    expect(snapshot.pilots).toHaveLength(5);
    const [azg] = snapshot.pilots;
    expect(azg).toMatchObject({
      callsign: 'AZG032',
      transponder: '3112',
      pilotRating: 'PPL',
      flightPlan: {
        flightRules: 'IFR',
        aircraftType: 'B77L',
        departure: 'KORD',
        arrival: 'LLBG',
        cruiseAltitude: '37000',
        cruiseTasKt: 485,
        assignedSquawk: '3112',
      },
    });
    // `0000` means no squawk assigned; a pilot without a plan has none.
    expect(
      snapshot.pilots.find((p) => p.callsign === 'BFL6074')?.flightPlan?.assignedSquawk,
    ).toBeNull();
    expect(snapshot.pilots.find((p) => p.callsign === 'N4914F')?.flightPlan).toBeNull();
    // Observers and positions without a callable frequency are dropped.
    const callsigns = snapshot.controllers.map((c) => c.callsign);
    expect(callsigns.some((c) => c.endsWith('OBS'))).toBe(false);
    expect(callsigns).not.toContain('UWWW_TMU');
    expect(callsigns).not.toContain('UWWW_I_CTR');
    expect(callsigns).toContain('NAT_FSS');
    expect(snapshot.controllers.find((c) => c.callsign === 'EGLL_N_APP')).toMatchObject({
      facility: 'APP',
      frequency: '119.730',
    });
    expect(snapshot.atis.find((a) => a.callsign === 'EGLL_D_ATIS')?.code).toBe('G');
    expect(snapshot.atis.find((a) => a.callsign === 'URSS_ATIS')).toMatchObject({
      code: null,
      lines: [],
    });
    expect(snapshot.prefiles.map((p) => p.callsign)).toEqual(['AAL816', 'ATA1993']);
    // Names are never read.
    expect(JSON.stringify(snapshot)).not.toContain('"name"');
  });

  it('groups the real snapshot by airport with the real VATSpy data', async () => {
    const snapshot = toNetworkSnapshot(JSON.parse(await fixture('vatsim-data.sample.json')));
    if (!snapshot.ok) throw new Error('feed');
    const index = new AirspaceIndex({
      ...parseVatspyDat(await fixture('VATSpy.sample.dat')),
      boundaries: parseBoundaries(JSON.parse(await fixture('Boundaries.sample.geojson'))),
    });
    const picture = groupStations(snapshot.value, index);
    const eddm = picture.airports.find((a) => a.icao === 'EDDM');
    expect(eddm?.name).toBe('Munich');
    expect([...new Set(eddm?.controllers.map((c) => c.facility))]).toEqual([
      'DEL',
      'GND',
      'TWR',
      'APP',
    ]);
    expect(eddm?.atis.map((a) => a.code)).toEqual(['S']);
    expect(
      picture.airports.find((a) => a.icao === 'KFLL')?.controllers.map((c) => c.callsign),
    ).toEqual(['FLL_N_GND']);
    const wld = picture.enroute.find((e) => e.controller.callsign === 'EDMM_WLD_CTR');
    expect(wld?.sector).toMatchObject({
      name: 'Muenchen ACC (Zugspitze) - Muenchen',
      boundaryIds: ['EDMM-ZUG'],
    });
  });

  it('drops odd entries and rejects a document that is not a feed', () => {
    const result = toNetworkSnapshot({
      general: { update_timestamp: '2026-11-21T18:00:00Z' },
      pilots: [{ cid: 'nope' }],
      controllers: [
        {
          cid: 1,
          callsign: 'LFPG_TWR',
          frequency: '118.650',
          facility: 4,
          rating: 3,
          logon_time: 'x',
        },
      ],
      atis: [],
    });
    expect(result.ok && result.value.pilots).toEqual([]);
    expect(result.ok && result.value.controllers[0]?.logonAt).toBe(0);
    expect(toNetworkSnapshot({ pilots: [] })).toMatchObject({
      ok: false,
      error: { kind: 'invalidData' },
    });
    expect(
      toNetworkSnapshot({
        general: { update_timestamp: 'never' },
        pilots: [],
        controllers: [],
        atis: [],
      }),
    ).toMatchObject({ ok: false });
  });

  it('fetches the feed with the software user agent', async () => {
    const fetchMock = vi.fn<typeof fetch>(
      async () => new Response(await fixture('vatsim-data.sample.json')),
    );
    const client = new VatsimFeedClient({ fetch: fetchMock, userAgent: 'remote-cockpit/test' });
    expect((await client.fetchSnapshot()).ok).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://data.vatsim.net/v3/vatsim-data.json');
    expect(init?.headers).toMatchObject({ 'user-agent': 'remote-cockpit/test' });
  });

  it('reports network failures and HTTP errors', async () => {
    const down = new VatsimFeedClient({ fetch: () => Promise.reject(new Error('ECONNREFUSED')) });
    expect(await down.fetchSnapshot()).toMatchObject({
      ok: false,
      error: { kind: 'unavailable', reason: 'VATSIM unreachable (ECONNREFUSED)' },
    });
    const busy = new VatsimFeedClient({ fetch: () => text(503, 'busy') });
    expect(await busy.fetchSnapshot()).toMatchObject({
      ok: false,
      error: { reason: 'VATSIM answered HTTP 503' },
    });
    const garbled = new VatsimFeedClient({ fetch: () => text(200, '{not json') });
    expect(await garbled.fetchSnapshot()).toMatchObject({
      ok: false,
      error: { kind: 'invalidData' },
    });
  });
});

describe('VATSpy reference', () => {
  it('parses airports, sectors and upper airspaces', () => {
    const data = parseVatspyDat(
      [
        '[Airports]',
        'LFPG|Paris-Charles de Gaulle|49.009747|2.547819||LFFF|0',
        'XXXX|Broken|north|east||LFFF|0',
        'LFPX|Alias|49|2|CDG|LFFF|1',
        '[FIRs]',
        ';ICAO|NAME|CALLSIGN PREFIX|FIR BOUNDARY',
        'EGTT-S|London South|LON_S|EGTT-S',
        'LFFF|Paris||',
        '[UIRs]',
        'EURM|Eurocontrol Middle|EDUU, EDMM',
        '[IDL]',
        '90.0|-180.0',
      ].join('\n'),
    );
    expect(data.airports).toEqual([
      {
        icao: 'LFPG',
        name: 'Paris-Charles de Gaulle',
        position: { lat: 49.009747, lon: 2.547819 },
        iata: null,
        pseudo: false,
      },
      { icao: 'LFPX', name: 'Alias', position: { lat: 49, lon: 2 }, iata: 'CDG', pseudo: true },
    ]);
    expect(data.sectors).toEqual([
      { id: 'EGTT-S', name: 'London South', callsignPrefix: 'LON_S', boundaryId: 'EGTT-S' },
      { id: 'LFFF', name: 'Paris', callsignPrefix: null, boundaryId: 'LFFF' },
    ]);
    expect(data.uirs).toEqual([
      { id: 'EURM', name: 'Eurocontrol Middle', sectorIds: ['EDUU', 'EDMM'] },
    ]);
  });

  it('parses the real boundaries, oceanic flags and labels', async () => {
    const boundaries = parseBoundaries(JSON.parse(await fixture('Boundaries.sample.geojson')));
    const kzny = boundaries.filter((b) => b.id === 'KZNY');
    expect(kzny.map((b) => b.oceanic).sort()).toEqual([false, true]);
    const lfff = boundaries.find((b) => b.id === 'LFFF');
    expect(lfff?.label).toEqual({ lat: 48.75, lon: 2.33 });
    expect(lfff?.rings[0]?.length).toBeGreaterThan(10);
    expect(parseBoundaries({ nope: true })).toEqual([]);
    expect(
      parseBoundaries({
        features: [
          {
            properties: { id: 'abc' },
            geometry: {
              type: 'Polygon',
              coordinates: [
                [
                  [1, 2],
                  [3, 4],
                  [1, 2],
                ],
              ],
            },
          },
          { properties: { id: 'bad' }, geometry: { type: 'Point', coordinates: [1, 2] } },
        ],
      }),
    ).toEqual([
      {
        id: 'ABC',
        oceanic: false,
        label: { lat: 2, lon: 1 },
        rings: [
          [
            { lat: 2, lon: 1 },
            { lat: 4, lon: 3 },
            { lat: 2, lon: 1 },
          ],
        ],
      },
    ]);
  });

  const mapData = {
    vatspy_dat_url: 'https://example.test/VATSpy.dat',
    fir_boundaries_geojson_url: 'https://example.test/Boundaries.geojson',
  };
  const serve = (calls: string[]) => async (input: string | URL | Request) => {
    const url = urlOf(input);
    calls.push(url);
    if (url.includes('map_data')) return json(200, mapData);
    if (url.endsWith('.dat')) return new Response(await fixture('VATSpy.sample.dat'));
    return new Response(await fixture('Boundaries.sample.geojson'));
  };

  it('downloads the current release once, then serves the disk cache', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'rc-vatspy-'));
    const cacheFile = join(dir, 'vatsim', 'airspace.json');
    const calls: string[] = [];
    let now = 1_000;
    const source = new VatspyAirspaceSource({ cacheFile, now: () => now, fetch: serve(calls) });
    const first = await source.load();
    expect(first.ok && first.value.airports.length).toBe(12);
    expect(calls).toHaveLength(3);
    const again = await new VatspyAirspaceSource({
      cacheFile,
      now: () => now,
      fetch: serve(calls),
    }).load();
    expect(again.ok && again.value.sectors.length).toBe(first.ok ? first.value.sectors.length : -1);
    expect(calls).toHaveLength(3);

    // A week later the cache is refreshed; when the download fails, the old cache still serves.
    now += 8 * 24 * 60 * 60_000;
    const offline = new VatspyAirspaceSource({
      cacheFile,
      now: () => now,
      fetch: () => text(503, ''),
    });
    expect((await offline.load()).ok).toBe(true);
  });

  it('fails without a cache when VATSIM is unreachable or sends nonsense', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'rc-vatspy-'));
    const unreachable = new VatspyAirspaceSource({
      cacheFile: null,
      now: () => 0,
      fetch: () => text(503, ''),
    });
    expect((await unreachable.load()).ok).toBe(false);
    const nonsense = new VatspyAirspaceSource({
      cacheFile: null,
      now: () => 0,
      fetch: () => json(200, { nope: 1 }),
    });
    expect(await nonsense.load()).toMatchObject({ ok: false, error: { kind: 'invalidData' } });
    const empty = new VatspyAirspaceSource({
      cacheFile: join(dir, 'a.json'),
      now: () => 0,
      fetch: (input) =>
        urlOf(input).includes('map_data')
          ? json(200, mapData)
          : urlOf(input).endsWith('.dat')
            ? text(200, '[Airports]\n')
            : json(200, { features: [] }),
    });
    expect(await empty.load()).toMatchObject({
      ok: false,
      error: { reason: 'VATSpy data without airports' },
    });
    const datDown = new VatspyAirspaceSource({
      cacheFile: null,
      now: () => 0,
      fetch: (input) => (urlOf(input).includes('map_data') ? json(200, mapData) : text(500, '')),
    });
    expect((await datDown.load()).ok).toBe(false);
    // A corrupt cache file is a cache miss.
    const corrupt = join(dir, 'corrupt.json');
    await writeFile(corrupt, '{"version":0}');
    const calls: string[] = [];
    expect(
      (
        await new VatspyAirspaceSource({
          cacheFile: corrupt,
          now: () => 0,
          fetch: serve(calls),
        }).load()
      ).ok,
    ).toBe(true);
    expect(calls).toHaveLength(3);
  });
});

describe('VATSIM METAR service', () => {
  it('asks for every station at once and keeps one report per station', async () => {
    const fetchMock = vi.fn<typeof fetch>(() =>
      text(
        200,
        'LFPG 211830Z 09006KT 9999 Q1016\nEGLL 211820Z 10009KT 9999 Q1015\nLFPG duplicate\n\n',
      ),
    );
    const client = new VatsimMetarClient({ fetch: fetchMock });
    const result = await client.fetchMetars(['LFPG', 'EGLL', 'ZZZZ', 'bad!']);
    expect(urlOf(fetchMock.mock.calls[0]?.[0] ?? '')).toBe(
      'https://metar.vatsim.net/metar.php?id=LFPG%2CEGLL%2CZZZZ',
    );
    expect(result.ok && [...result.value.keys()]).toEqual(['LFPG', 'EGLL']);
    expect(result.ok && result.value.get('LFPG')).toBe('LFPG 211830Z 09006KT 9999 Q1016');
  });

  it('needs no request for no valid station, and reports failures', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    expect(await new VatsimMetarClient({ fetch: fetchMock }).fetchMetars(['x'])).toEqual({
      ok: true,
      value: new Map(),
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(
      await new VatsimMetarClient({ fetch: () => text(404, '') }).fetchMetars(['LFPG']),
    ).toEqual({
      ok: true,
      value: new Map(),
    });
    expect(
      await new VatsimMetarClient({ fetch: () => text(500, '') }).fetchMetars(['LFPG']),
    ).toEqual({
      ok: false,
      error: { kind: 'unavailable', reason: 'VATSIM answered HTTP 500' },
    });
  });
});

describe('VATSIM member API', () => {
  const profile = {
    id: 1_234_567,
    rating: 3,
    pilotrating: 3,
    militaryrating: 0,
    susp_date: null,
    reg_date: '2015-01-01T00:00:00',
    region_id: 'EMEA',
    division_id: 'EUD',
    subdivision_id: null,
    lastratingchange: '2020-01-01T00:00:00',
  };

  it('reads ratings and hours', async () => {
    const calls: string[] = [];
    const client = new VatsimMemberClient({
      fetch: (input) => {
        calls.push(urlOf(input));
        return urlOf(input).endsWith('/stats')
          ? json(200, { id: 1, pilot: 812.5, atc: 12 })
          : json(200, profile);
      },
    });
    expect(await client.fetchMember(1_234_567)).toEqual({
      ok: true,
      value: {
        cid: 1_234_567,
        pilotRating: 'IR',
        atcRating: 'S2',
        region: 'EMEA',
        division: 'EUD',
        registeredAt: Date.parse('2015-01-01T00:00:00'),
        pilotHours: 812.5,
        atcHours: 12,
      },
    });
    expect(calls).toEqual([
      'https://api.vatsim.net/v2/members/1234567',
      'https://api.vatsim.net/v2/members/1234567/stats',
    ]);
  });

  it('keeps the profile without stats, and tells an unknown member', async () => {
    const noStats = new VatsimMemberClient({
      fetch: (input) =>
        urlOf(input).endsWith('/stats')
          ? text(500, '')
          : json(200, { ...profile, pilotrating: 0, rating: 99, reg_date: null }),
    });
    expect(await noStats.fetchMember(1)).toMatchObject({
      ok: true,
      value: { pilotRating: 'NEW', atcRating: null, registeredAt: null, pilotHours: null },
    });
    expect(await new VatsimMemberClient({ fetch: () => text(404, '') }).fetchMember(5)).toEqual({
      ok: false,
      error: { kind: 'notFound' },
    });
    expect(await new VatsimMemberClient().fetchMember(-3)).toEqual({
      ok: false,
      error: { kind: 'notFound' },
    });
    expect(
      await new VatsimMemberClient({ fetch: () => json(200, { nope: true }) }).fetchMember(5),
    ).toMatchObject({
      ok: false,
      error: { kind: 'invalidData' },
    });
  });
});
