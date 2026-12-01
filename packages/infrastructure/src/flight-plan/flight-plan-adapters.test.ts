import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildFlightPlan } from '@remote-cockpit/domain';
import { flightPlanDtoSchema } from '@remote-cockpit/shared';
import { JsonFileFlightPlanRepository } from './json-file-flight-plan-repository';
import { parseMsfsPlanFile, parseWorldPosition } from './msfs-plan-file';
import { SimBriefClient } from './simbrief-source';

/** Shaped like SimBrief's `json=v2` output: numbers as strings, single alternate as an object. */
const OFP = {
  fetch: { userid: '123456', static_id: '', status: 'Success', time: '0.04' },
  params: { request_id: '98765432', time_generated: '1795000000' },
  general: {
    icao_airline: 'AFR',
    flight_number: '1080',
    route: 'OPAL5A OPALE UN859 ABNUR BIG1E',
    initial_altitude: '35000',
  },
  origin: {
    icao_code: 'LFPG',
    name: 'CHARLES DE GAULLE',
    pos_lat: '49.009722',
    pos_long: '2.547778',
    plan_rwy: '27L',
    elevation: '392',
  },
  destination: {
    icao_code: 'EGLL',
    name: 'HEATHROW',
    pos_lat: '51.4775',
    pos_long: '-0.461389',
    plan_rwy: '27R',
    elevation: '83',
  },
  alternate: {
    icao_code: 'EGKK',
    name: 'GATWICK',
    pos_lat: '51.148056',
    pos_long: '-0.190278',
    plan_rwy: '26L',
    elevation: '202',
  },
  navlog: {
    fix: [
      {
        ident: 'PG270',
        name: 'PG270',
        type: 'wpt',
        pos_lat: '49.016667',
        pos_long: '2.333333',
        via_airway: 'OPAL5A',
        is_sid_star: '1',
        altitude_feet: '4000',
      },
      {
        ident: 'OPALE',
        name: 'OPALE',
        type: 'wpt',
        pos_lat: '49.906111',
        pos_long: '2.0175',
        via_airway: 'OPAL5A',
        is_sid_star: '1',
        altitude_feet: '18000',
      },
      {
        ident: 'TOC',
        name: 'TOP OF CLIMB',
        type: 'ltlg',
        pos_lat: '50.2',
        pos_long: '1.8',
        via_airway: 'UN859',
        is_sid_star: '0',
        altitude_feet: '35000',
      },
      {
        ident: 'ABNUR',
        name: 'ABNUR',
        type: 'wpt',
        pos_lat: '50.633333',
        pos_long: '1.5',
        via_airway: 'UN859',
        is_sid_star: '0',
        altitude_feet: '35000',
      },
      {
        ident: 'TOD',
        name: 'TOP OF DESCENT',
        type: 'ltlg',
        pos_lat: '50.8',
        pos_long: '1.0',
        via_airway: 'UN859',
        is_sid_star: '0',
        altitude_feet: '35000',
      },
      {
        ident: 'BIG',
        name: 'BIGGIN',
        type: 'vor',
        pos_lat: '51.330833',
        pos_long: '0.0325',
        via_airway: 'BIG1E',
        is_sid_star: '1',
        altitude_feet: '7000',
      },
      {
        ident: 'EGLL',
        name: 'HEATHROW',
        type: 'apt',
        pos_lat: '51.4775',
        pos_long: '-0.461389',
        via_airway: 'DCT',
        is_sid_star: '0',
        altitude_feet: '83',
      },
    ],
  },
};

const jsonResponse = (status: number, body: unknown) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }),
  );

describe('SimBriefClient', () => {
  it('maps the latest OFP: airports, runways, SID/STAR, airways, TOC/TOD markers', async () => {
    const fetchMock = vi.fn<typeof fetch>(() => jsonResponse(200, OFP));
    const client = new SimBriefClient({ now: () => 42, fetch: fetchMock });
    const result = await client.fetchLatest({ username: 'pilot_1' });
    if (!result.ok) throw new Error(JSON.stringify(result.error));
    const url = fetchMock.mock.calls[0]?.[0];
    if (!(url instanceof URL)) throw new Error('expected a URL');
    expect(url.searchParams.get('username')).toBe('pilot_1');
    expect(url.searchParams.get('json')).toBe('v2');

    const plan = buildFlightPlan(result.value);
    expect(plan).toMatchObject({
      id: 'simbrief-98765432',
      callsign: 'AFR1080',
      cruiseAltitudeFt: 35_000,
      sid: 'OPAL5A',
      star: 'BIG1E',
      origin: { icao: 'LFPG', runway: '27L', elevationFt: 392 },
      destination: { icao: 'EGLL', runway: '27R' },
      alternate: { icao: 'EGKK' },
    });
    expect(plan.legs.map((l) => [l.to.ident, l.segment, l.via, l.to.kind])).toEqual([
      ['PG270', 'sid', 'OPAL5A', 'fix'],
      ['OPALE', 'sid', 'OPAL5A', 'fix'],
      ['ABNUR', 'enroute', 'UN859', 'fix'],
      ['BIG', 'star', 'BIG1E', 'navaid'],
      ['EGLL', 'destination', null, 'airport'],
    ]);
    expect(plan.markers.map((m) => m.kind)).toEqual(['toc', 'tod']);
    expect(flightPlanDtoSchema.safeParse(plan).success).toBe(true);
  });

  it('reads the load figures of the OFP in kg, baggage split off the passenger weight', async () => {
    const loaded = {
      ...OFP,
      params: { ...OFP.params, units: 'lbs' },
      weights: { pax_count: '150', pax_weight: '230', bag_weight: '50', cargo: '4400' },
      fuel: { plan_ramp: '21600', taxi: '440', enroute_burn: '13450' },
    };
    const client = new SimBriefClient({ now: () => 42, fetch: () => jsonResponse(200, loaded) });
    const result = await client.fetchLatest({ username: 'pilot_1' });
    if (!result.ok) throw new Error(JSON.stringify(result.error));
    expect(buildFlightPlan(result.value).plannedLoad).toEqual({
      passengers: 150,
      passengerMassKg: 82,
      baggageMassKg: 23,
      freightKg: 1_996,
      blockFuelKg: 9_798,
      taxiFuelKg: 200,
      tripFuelKg: 6_101,
    });
    const none = await new SimBriefClient({
      now: () => 1,
      fetch: () => jsonResponse(200, OFP),
    }).fetchLatest({ username: 'pilot_1' });
    expect(none.ok && buildFlightPlan(none.value).plannedLoad).toBeNull();
  });

  it('reads the OFP figures: fuel, weights, times, transitions and weather texts', async () => {
    const full = {
      ...OFP,
      params: { ...OFP.params, units: 'lbs' },
      origin: { ...OFP.origin, trans_alt: '5000', trans_level: '7000' },
      destination: { ...OFP.destination, trans_alt: '6000', trans_level: {} },
      general: { ...OFP.general, costindex: '30', avg_wind_comp: '-12', air_distance: '230' },
      aircraft: { icaocode: 'A20N', reg: 'F-HBNA' },
      times: { est_time_enroute: '3300', sched_out: '1795000000', sched_in: {} },
      fuel: { plan_ramp: '10000', plan_takeoff: '9500', plan_landing: '4000', reserve: '2400' },
      weights: { est_zfw: '130000', max_zfw: '141757' },
      weather: { orig_metar: ' LFPG 221100Z 27010KT CAVOK 15/08 Q1015 ', dest_taf: {} },
    };
    const client = new SimBriefClient({ now: () => 0, fetch: () => jsonResponse(200, full) });
    const result = await client.fetchLatest({ userId: '123456' });
    if (!result.ok) throw new Error(JSON.stringify(result.error));
    const plan = buildFlightPlan(result.value);
    expect(plan.ofp).toMatchObject({
      aircraftIcao: 'A20N',
      registration: 'F-HBNA',
      costIndex: 30,
      avgWindComponentKt: -12,
      airDistanceNm: 230,
      enrouteTimeMin: 55,
      scheduledOut: 1_795_000_000_000,
      scheduledIn: null,
      fuel: {
        blockKg: 4_536,
        takeoffKg: 4_309,
        landingKg: 1_814,
        finalReserveKg: 1_089,
        taxiKg: null,
      },
      weights: { zeroFuelKg: 58_967, maxZeroFuelKg: 64_300, takeoffKg: null },
      originTransition: { altitudeFt: 5000, levelFt: 7000 },
      destinationTransition: { altitudeFt: 6000, levelFt: null },
      originWeather: { metar: 'LFPG 221100Z 27010KT CAVOK 15/08 Q1015', taf: null },
      destinationWeather: { metar: null, taf: null },
    });
    expect(flightPlanDtoSchema.safeParse(plan).success).toBe(true);
  });

  it('ignores unreadable OFP figures instead of failing the import', async () => {
    const odd = {
      ...OFP,
      times: { est_time_enroute: 'N/A', sched_out: '', sched_in: ['1', '2'] },
      fuel: { plan_ramp: '6000', contingency: 'abc' },
      weights: { est_zfw: { value: '1' } },
      aircraft: { icaocode: ['A20N'], reg: 'F-HBNA' },
      weather: { orig_metar: ['LFPG 1', 'LFPG 2'], dest_metar: 'EGLL' },
    };
    const client = new SimBriefClient({ now: () => 0, fetch: () => jsonResponse(200, odd) });
    const result = await client.fetchLatest({ userId: '123456' });
    if (!result.ok) throw new Error(JSON.stringify(result.error));
    expect(buildFlightPlan(result.value).ofp).toMatchObject({
      enrouteTimeMin: null,
      scheduledOut: null,
      scheduledIn: null,
      aircraftIcao: null,
      registration: 'F-HBNA',
      fuel: { blockKg: 6000, contingencyKg: null },
      weights: { zeroFuelKg: null },
      originWeather: { metar: null },
      destinationWeather: { metar: 'EGLL' },
    });
  });

  it('accepts a single fix as an object and appends a missing destination', async () => {
    const single = { ...OFP, navlog: { fix: OFP.navlog.fix[3] } };
    const client = new SimBriefClient({
      now: () => 0,
      fetch: () => jsonResponse(200, single),
    });
    const result = await client.fetchLatest({ userId: '123456' });
    expect(result.ok && result.value.waypoints.map((w) => w.ident)).toEqual(['ABNUR', 'EGLL']);
  });

  it('accepts the json=v2 navlog, an array of fixes without the `fix` wrapper', async () => {
    const v2 = { ...OFP, navlog: OFP.navlog.fix };
    const client = new SimBriefClient({ now: () => 0, fetch: () => jsonResponse(200, v2) });
    const result = await client.fetchLatest({ userId: '123456' });
    if (!result.ok) throw new Error(JSON.stringify(result.error));
    expect(result.value.waypoints.map((w) => w.ident)).toEqual([
      'PG270',
      'OPALE',
      'ABNUR',
      'BIG',
      'EGLL',
    ]);
    expect(result.value.markers?.map((m) => m.kind)).toEqual(['toc', 'tod']);
  });

  it('treats empty XML elements (serialised as {}) as absent', async () => {
    const [first, ...rest] = OFP.navlog.fix;
    const sparse = {
      ...OFP,
      general: { ...OFP.general, route: {}, initial_altitude: {} },
      origin: { ...OFP.origin, plan_rwy: {}, name: {} },
      alternate: {},
      navlog: { fix: [{ ...first, name: {}, via_airway: {}, altitude_feet: {} }, ...rest] },
    };
    const client = new SimBriefClient({ now: () => 0, fetch: () => jsonResponse(200, sparse) });
    const result = await client.fetchLatest({ userId: '123456' });
    if (!result.ok) throw new Error(JSON.stringify(result.error));
    expect(result.value).toMatchObject({
      route: '',
      cruiseAltitudeFt: null,
      alternate: null,
      origin: { runway: null, name: null },
    });
    expect(result.value.waypoints[0]).toMatchObject({
      ident: 'PG270',
      via: null,
      plannedAltitudeFt: null,
    });
  });

  it('names the offending field when the OFP is malformed', async () => {
    const broken = { ...OFP, origin: { ...OFP.origin, pos_lat: 'north' } };
    const client = new SimBriefClient({ now: () => 0, fetch: () => jsonResponse(200, broken) });
    const result = await client.fetchLatest({ userId: '123456' });
    expect(!result.ok && result.error).toMatchObject({
      kind: 'invalidData',
      reason: expect.stringContaining('origin.pos_lat') as unknown,
    });

    const badFix = {
      ...OFP,
      navlog: { fix: OFP.navlog.fix.map((f, i) => (i === 2 ? { ...f, pos_long: 'x' } : f)) },
    };
    const fixResult = await new SimBriefClient({
      now: () => 0,
      fetch: () => jsonResponse(200, badFix),
    }).fetchLatest({ userId: '123456' });
    expect(
      !fixResult.ok && fixResult.error.kind === 'invalidData' && fixResult.error.reason,
    ).toContain('navlog.fix.2.pos_long');
  });

  it('reports unknown pilots, outages and malformed answers', async () => {
    const answer = (fetchImpl: () => Promise<Response>) =>
      new SimBriefClient({ now: () => 0, fetch: fetchImpl }).fetchLatest({
        username: 'x',
      });
    const kind = async (fetchImpl: () => Promise<Response>) => {
      const result = await answer(fetchImpl);
      return result.ok ? null : result.error.kind;
    };
    expect(
      await kind(() => jsonResponse(400, { fetch: { status: 'Error: Unknown UserID' } })),
    ).toBe('unknownPilot');
    expect(await kind(() => jsonResponse(503, {}))).toBe('unavailable');
    expect(await kind(() => Promise.reject(new TypeError('fetch failed')))).toBe('unavailable');
    expect(
      await kind(() => jsonResponse(200, { fetch: { status: 'Error: Something else' } })),
    ).toBe('invalidData');
    expect(await kind(() => jsonResponse(200, { fetch: { status: 'Success' }, origin: {} }))).toBe(
      'invalidData',
    );
  });
});

/** As the MSFS World Map / Little Navmap write it (whitespace and entities included). */
const PLN = `<?xml version="1.0" encoding="UTF-8"?>
<SimBase.Document Type="AceXML" version="1,0">
    <Descr>AceXML Document</Descr>
    <FlightPlan.FlightPlan>
        <Title>LFPG to EGLL</Title>
        <FPType>IFR</FPType>
        <RouteType>HighAlt</RouteType>
        <CruisingAlt>35000.000</CruisingAlt>
        <DepartureID>LFPG</DepartureID>
        <DepartureLLA>N49° 0' 35.08",E2° 32' 52.00",+000392.00</DepartureLLA>
        <DestinationID>EGLL</DestinationID>
        <DepartureName>Paris Charles de Gaulle</DepartureName>
        <DestinationName>London Heathrow &amp; Co</DestinationName>
        <DeparturePosition>RUNWAY 27L</DeparturePosition>
        <ATCWaypoint id="LFPG">
            <ATCWaypointType>Airport</ATCWaypointType>
            <WorldPosition>N49° 0' 35.08",E2° 32' 52.00",+000392.00</WorldPosition>
            <ICAO><ICAOIdent>LFPG</ICAOIdent></ICAO>
        </ATCWaypoint>
        <ATCWaypoint id="PG270">
            <ATCWaypointType>Intersection</ATCWaypointType>
            <WorldPosition>N49° 1' 0.00",E2° 20' 0.00",+000000.00</WorldPosition>
            <DepartureFP>OPAL5A</DepartureFP>
            <RunwayNumberFP>27</RunwayNumberFP>
            <RunwayDesignatorFP>LEFT</RunwayDesignatorFP>
            <ICAO><ICAORegion>LF</ICAORegion><ICAOIdent>PG270</ICAOIdent></ICAO>
        </ATCWaypoint>
        <ATCWaypoint id="OPALE">
            <ATCWaypointType>Intersection</ATCWaypointType>
            <WorldPosition>N49° 54' 22.00",E2° 1' 3.00",+000000.00</WorldPosition>
            <DepartureFP>OPAL5A</DepartureFP>
            <ICAO><ICAOIdent>OPALE</ICAOIdent></ICAO>
        </ATCWaypoint>
        <ATCWaypoint id="ABNUR">
            <ATCWaypointType>Intersection</ATCWaypointType>
            <WorldPosition>N50° 38' 0.00",E1° 30' 0.00",+000000.00</WorldPosition>
            <ATCAirway>UN859</ATCAirway>
            <ICAO><ICAOIdent>ABNUR</ICAOIdent></ICAO>
        </ATCWaypoint>
        <ATCWaypoint id="BIG">
            <ATCWaypointType>VOR</ATCWaypointType>
            <WorldPosition>N51° 19' 51.00",E0° 1' 57.00",+000000.00</WorldPosition>
            <ArrivalFP>BIG1E</ArrivalFP>
            <ICAO><ICAOIdent>BIG</ICAOIdent></ICAO>
        </ATCWaypoint>
        <ATCWaypoint id="CI27R">
            <ATCWaypointType>Intersection</ATCWaypointType>
            <WorldPosition>N51° 27' 50.00",W0° 15' 0.00",+000000.00</WorldPosition>
            <ApproachTypeFP>ILS</ApproachTypeFP>
            <RunwayNumberFP>27</RunwayNumberFP>
            <RunwayDesignatorFP>RIGHT</RunwayDesignatorFP>
            <ICAO><ICAOIdent>CI27R</ICAOIdent></ICAO>
        </ATCWaypoint>
        <ATCWaypoint id="EGLL">
            <ATCWaypointType>Airport</ATCWaypointType>
            <WorldPosition>N51° 28' 39.00",W0° 27' 41.00",+000083.00</WorldPosition>
            <ICAO><ICAOIdent>EGLL</ICAOIdent></ICAO>
        </ATCWaypoint>
    </FlightPlan.FlightPlan>
</SimBase.Document>`;

describe('parseMsfsPlanFile', () => {
  it('reads airports, runways, SID/airway/STAR/approach and the route string', () => {
    const result = parseMsfsPlanFile(PLN, 7);
    if (!result.ok) throw new Error(JSON.stringify(result.error));
    const plan = buildFlightPlan(result.value);
    expect(plan).toMatchObject({
      source: 'planFile',
      cruiseAltitudeFt: 35_000,
      sid: 'OPAL5A',
      star: 'BIG1E',
      approach: 'ILS 27R',
      origin: { icao: 'LFPG', name: 'Paris Charles de Gaulle', runway: '27L', elevationFt: 392 },
      destination: { icao: 'EGLL', name: 'London Heathrow & Co', runway: '27R', elevationFt: 83 },
    });
    expect(plan.legs.map((l) => [l.to.ident, l.segment])).toEqual([
      ['PG270', 'sid'],
      ['OPALE', 'sid'],
      ['ABNUR', 'enroute'],
      ['BIG', 'star'],
      ['CI27R', 'approach'],
      ['EGLL', 'destination'],
    ]);
    // The approach is not part of an ICAO route string: its fix appears as a direct point.
    expect(plan.route).toBe('OPAL5A OPALE UN859 ABNUR BIG1E BIG CI27R');
    expect(plan.legs[0]?.to.position.lat).toBeCloseTo(49.016667, 5);
    expect(plan.legs.at(-1)?.to.position.lon).toBeCloseTo(-0.461389, 5);
    expect(flightPlanDtoSchema.safeParse(plan).success).toBe(true);
  });

  it('parses MSFS coordinates, whatever the degree sign became', () => {
    expect(parseWorldPosition(`S33° 56' 48.00",W118° 24' 29.00",+000125.00`)).toEqual({
      position: { lat: -(33 + 56 / 60 + 48 / 3600), lon: -(118 + 24 / 60 + 29 / 3600) },
      elevationFt: 125,
    });
    expect(parseWorldPosition(`N49Â° 0' 35.08",E2Â° 32' 52.00"`)?.position.lat).toBeCloseTo(
      49.00974,
      5,
    );
    expect(parseWorldPosition('N91° 0\' 0",E0° 0\' 0"')).toBeNull();
    expect(parseWorldPosition('nonsense')).toBeNull();
  });

  it('rejects files that are not usable plans', () => {
    const reason = (content: string) => {
      const result = parseMsfsPlanFile(content, 0);
      return result.ok ? null : result.error;
    };
    expect(reason('<html></html>')).toEqual({
      kind: 'invalidPlanFile',
      reason: 'not an MSFS flight plan (.pln) file',
    });
    expect(reason(PLN.replace(/<ATCWaypoint id="EGLL">[\s\S]*?<\/ATCWaypoint>/, ''))).toMatchObject(
      {
        reason: 'the plan must start and end at an airport',
      },
    );
    expect(reason(PLN.replace('N50° 38\' 0.00",E1° 30\' 0.00"', 'garbage'))).toMatchObject({
      reason: 'waypoint "ABNUR" has no valid position',
    });
  });

  it('names a waypoint from its id when it has no ICAOIdent', () => {
    const result = parseMsfsPlanFile(PLN.replace('<ICAOIdent>ABNUR</ICAOIdent>', ''), 0);
    if (!result.ok) throw new Error(JSON.stringify(result.error));
    expect(result.value.route).toBe('OPAL5A OPALE UN859 ABNUR BIG1E BIG CI27R');
  });

  // CodeQL js/polynomial-redos: a crafted upload must not hang the API. With the earlier regexes
  // each of these took seconds to minutes; scanning keeps them linear.
  it('reads crafted, unterminated files in linear time', () => {
    const n = 50_000;
    const crafted = [
      `<FlightPlan.FlightPlan>${'<ATCWaypoint '.repeat(n)}</FlightPlan.FlightPlan>`,
      `<FlightPlan.FlightPlan><ATCWaypoint ${' '.repeat(n * 10)}</FlightPlan.FlightPlan>`,
      `<FlightPlan.FlightPlan><ATCWaypoint>${'<ATCWaypoint>x'.repeat(n)}</FlightPlan.FlightPlan>`,
      '<FlightPlan.FlightPlan>'.repeat(n),
    ];
    const started = performance.now();
    for (const content of crafted) expect(parseMsfsPlanFile(content, 0).ok).toBe(false);
    expect(performance.now() - started).toBeLessThan(1_000);
  });
});

describe('JsonFileFlightPlanRepository', () => {
  let directory: string | undefined;
  afterEach(async () => {
    if (directory) await rm(directory, { recursive: true, force: true });
    directory = undefined;
  });

  it('saves, reloads and clears the active plan; ignores unreadable files', async () => {
    directory = await mkdtemp(join(tmpdir(), 'rc-plan-'));
    const file = join(directory, 'flight-plan.json');
    const repository = new JsonFileFlightPlanRepository(file);
    expect(await repository.load()).toBeNull();
    const parsed = parseMsfsPlanFile(PLN, 1);
    if (!parsed.ok) throw new Error('parse');
    const plan = buildFlightPlan(parsed.value);
    await repository.save(plan);
    expect(await repository.load()).toEqual(plan);
    await repository.save(null);
    expect(await repository.load()).toBeNull();
    await writeFile(file, '{broken');
    expect(await repository.load()).toBeNull();
    await writeFile(file, JSON.stringify({ id: 'old format' }));
    expect(await repository.load()).toBeNull();
    expect(await readFile(file, 'utf8')).toContain('old format');
  });
});
