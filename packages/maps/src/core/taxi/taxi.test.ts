import { describe, expect, it } from 'vitest';
import { destinationPoint, distanceBetween, meters, type GeoPoint } from '@remote-cockpit/domain';
import type { AirportSourceData } from '../airport/airport';
import { buildAirport } from '../airport/build-airport';
import { buildTaxiGraph } from '../airport/taxi-graph';
import {
  describeTaxiParseError,
  formatTaxiInstruction,
  normalizeTaxiwayName,
  parseTaxiInstruction,
  type TaxiInstruction,
} from './taxi-instruction';
import { trackTaxiProgress } from './taxi-progress';
import { describeTaxiRouteError, resolveTaxiRoute, type TaxiRoute } from './taxi-route';

// ---------------------------------------------------------------------------------------------
// Synthetic airport, coordinates in metres east (x) / north (y) of ORIGIN:
//
//   y=300                                        S1 (stand)
//   y=200  A ===+==============+==============+===+===  A (x 0..3000)
//              A1              C               lead-in (unnamed)
//   y=90       h A1            h C1
//   y=0    RWY 09/27 ==========+=========================
//   y=-90                      h C2
//   y=-200 B ==================+=========================  B
// ---------------------------------------------------------------------------------------------
const ORIGIN: GeoPoint = { lat: 49.0, lon: 2.5 };
const p = (x: number, y: number): GeoPoint =>
  destinationPoint(destinationPoint(ORIGIN, 90, meters(x)), 0, meters(y));

function source(withHoldingPoints = true): AirportSourceData {
  return {
    icao: 'TEST',
    iata: null,
    name: 'Test',
    reference: p(1500, 0),
    elevationM: 0,
    runways: [
      {
        id: 'r',
        ref: '09/27',
        centerline: [p(0, 0), p(1500, 0), p(3000, 0)],
        widthM: 45,
        surface: null,
      },
    ],
    taxiways: [
      {
        id: 'A',
        kind: 'taxiway',
        name: 'A',
        centerline: [p(0, 200), p(1500, 200), p(2500, 200), p(3000, 200)],
        widthM: 23,
      },
      {
        id: 'A1',
        kind: 'taxiway',
        name: 'A1',
        centerline: [p(0, 200), p(0, 90), p(0, 0)],
        widthM: 23,
      },
      {
        id: 'C',
        kind: 'taxiway',
        name: 'Taxiway C',
        centerline: [p(1500, 200), p(1500, 90), p(1500, 0), p(1500, -90), p(1500, -200)],
        widthM: 23,
      },
      {
        id: 'B',
        kind: 'taxiway',
        name: 'B',
        centerline: [p(0, -200), p(1500, -200), p(3000, -200)],
        widthM: 23,
      },
      {
        id: 'lead',
        kind: 'taxilane',
        name: null,
        centerline: [p(2500, 200), p(2500, 300)],
        widthM: 15,
      },
    ],
    areas: [],
    stands: [{ id: 's', kind: 'stand', name: 'S1', position: p(2500, 300) }],
    holdingPoints: withHoldingPoints
      ? [
          { id: 'h1', name: 'A1', position: p(0, 90) },
          { id: 'h2', name: 'C1', position: p(1500, 90) },
          { id: 'h3', name: 'C2', position: p(1500, -90) },
        ]
      : [],
    hotspots: [],
    source: { provider: 'test', attribution: 'test', fetchedAt: 0 },
  };
}

const AIRPORT = buildAirport(source());
const GRAPH = buildTaxiGraph(AIRPORT.taxiways, AIRPORT.runways);

function parse(text: string): TaxiInstruction {
  const result = parseTaxiInstruction(text);
  if (!result.ok) throw new Error(describeTaxiParseError(result.error));
  return result.value;
}

function route(text: string, from: GeoPoint, airport = AIRPORT): TaxiRoute {
  const graph = airport === AIRPORT ? GRAPH : buildTaxiGraph(airport.taxiways, airport.runways);
  const result = resolveTaxiRoute(airport, graph, parse(text), from);
  if (!result.ok) throw new Error(describeTaxiRouteError(result.error));
  return result.value;
}

describe('parseTaxiInstruction', () => {
  it('parses the basic form, ignoring case and punctuation', () => {
    expect(parseTaxiInstruction('taxi via a, a3. b hold short 26l')).toEqual({
      ok: true,
      value: {
        via: ['A', 'A3', 'B'],
        destination: null,
        holdShort: { kind: 'runway', runway: '26L' },
        crossings: [],
      },
    });
  });

  it('parses destinations, crossings and taxiway hold-shorts', () => {
    expect(parse('TAXI TO HOLDING POINT A1 RUNWAY 9 VIA A')).toMatchObject({
      destination: { kind: 'holdingPoint', name: 'A1', runway: '09' },
    });
    expect(parse('taxi to holding point runway 27 via A A1').destination).toEqual({
      kind: 'runway',
      runway: '27',
    });
    expect(parse('holding point C1 via A').destination).toEqual({
      kind: 'holdingPoint',
      name: 'C1',
      runway: null,
    });
    expect(parse('RUNWAY 27 VIA B, C CROSS RUNWAY 9 AND 36R HOLD SHORT OF RUNWAY 27')).toEqual({
      via: ['B', 'C'],
      destination: { kind: 'runway', runway: '27' },
      holdShort: { kind: 'runway', runway: '27' },
      crossings: ['09', '36R'],
    });
    expect(parse('taxi to stand K12 via B then taxiway TL40')).toEqual({
      via: ['B', 'TL40'],
      destination: { kind: 'stand', name: 'K12' },
      holdShort: null,
      crossings: [],
    });
    expect(parse('taxi via A hold short taxiway B').holdShort).toEqual({
      kind: 'taxiway',
      name: 'B',
    });
    expect(parse('taxi A and B hold short Z').holdShort).toEqual({ kind: 'taxiway', name: 'Z' });
    expect(parse('via A B to gate 21').destination).toEqual({ kind: 'stand', name: '21' });
  });

  it('explains what is missing or not understood', () => {
    const error = (text: string) => {
      const result = parseTaxiInstruction(text);
      return result.ok ? null : result.error;
    };
    expect(error('  ')).toEqual({ kind: 'empty' });
    expect(error('taxi hold short 26L')).toEqual({ kind: 'missingVia' });
    expect(error('taxi via A')).toEqual({ kind: 'noClearanceLimit' });
    expect(error('taxi via A hold 26L')).toEqual({
      kind: 'expected',
      expected: 'SHORT',
      found: '26L',
    });
    expect(error('taxi via A hold short')).toEqual({
      kind: 'expected',
      expected: 'a runway or taxiway',
      found: null,
    });
    expect(error('taxi to runway 99 via A')).toEqual({
      kind: 'expected',
      expected: 'a runway designator',
      found: '99',
    });
    expect(error('taxi via A ?? hold short 26')).toEqual({ kind: 'unexpected', token: '??' });
    expect(error('taxi to holding A1 via A')).toMatchObject({
      kind: 'expected',
      expected: 'POINT',
    });
    expect(error('taxi via A cross runway')).toMatchObject({ expected: 'a runway designator' });
    expect(error('taxi to stand via A')).toMatchObject({ expected: 'a stand name', found: 'VIA' });

    const messages = [
      { kind: 'empty' },
      { kind: 'missingVia' },
      { kind: 'noClearanceLimit' },
      { kind: 'expected', expected: 'SHORT', found: null },
      { kind: 'expected', expected: 'SHORT', found: 'X' },
      { kind: 'unexpected', token: '??' },
    ] as const;
    for (const e of messages) expect(describeTaxiParseError(e)).toMatch(/\.$/);
  });

  it('reads the clearance back in canonical form', () => {
    expect(formatTaxiInstruction(parse('rwy 27 via b c cross 9 hold short of runway 27'))).toBe(
      'TAXI TO HOLDING POINT RWY 27 VIA B C CROSS RWY 09 HOLD SHORT RWY 27',
    );
    expect(formatTaxiInstruction(parse('to holding point A1 rwy 9 via A'))).toBe(
      'TAXI TO HOLDING POINT A1 RWY 09 VIA A',
    );
    expect(formatTaxiInstruction(parse('to stand S1 via A hold short twy C'))).toBe(
      'TAXI TO STAND S1 VIA A HOLD SHORT TWY C',
    );
  });

  it('normalises taxiway names', () => {
    expect(normalizeTaxiwayName('Taxiway C')).toBe('C');
    expect(normalizeTaxiwayName('twy a 3')).toBe('A3');
  });
});

describe('resolveTaxiRoute', () => {
  const STAND = p(2500, 300);

  it('follows the cleared taxiways in order to the runway holding point', () => {
    const r = route('TAXI VIA A A1 HOLD SHORT RWY 09', STAND);
    expect(r.legs.map((l) => l.name)).toEqual([null, 'A', 'A1']);
    expect(r.lengthM).toBeGreaterThan(2700);
    expect(r.lengthM).toBeLessThan(2720);
    expect(r.limit).toMatchObject({
      kind: 'holdShort',
      label: 'HOLD SHORT RWY 09',
      estimated: false,
    });
    expect(distanceBetween(r.limit.position, p(0, 90))).toBeLessThan(0.1);
    expect(r.runwayCrossings).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.readback).toBe('TAXI VIA A A1 HOLD SHORT RWY 09');
  });

  it('reports runway crossings and whether the clearance covers them', () => {
    const uncleared = route('TAXI VIA A C HOLD SHORT TWY B', STAND);
    expect(uncleared.runwayCrossings).toHaveLength(1);
    expect(uncleared.runwayCrossings[0]).toMatchObject({ runway: '09/27', cleared: false });
    expect(uncleared.warnings).toContain(
      'Route crosses runway 09/27: crossing clearance required.',
    );
    expect(uncleared.limit).toMatchObject({ label: 'HOLD SHORT TWY B', estimated: true });
    // Estimated 30 m before taxiway B.
    expect(distanceBetween(uncleared.limit.position, p(1500, -170))).toBeLessThan(1);

    const cleared = route('TAXI VIA A C CROSS RUNWAY 27 HOLD SHORT TWY B', STAND);
    expect(cleared.runwayCrossings[0]?.cleared).toBe(true);
    expect(cleared.warnings.some((w) => w.includes('crossing clearance'))).toBe(false);
  });

  it('estimates the hold-short position when the data has no holding point', () => {
    const bare = buildAirport(source(false));
    const r = route('TAXI VIA A A1 HOLD SHORT 9', STAND, bare);
    expect(r.limit.estimated).toBe(true);
    expect(distanceBetween(r.limit.position, p(0, 90))).toBeLessThan(1);
    expect(r.runwayCrossings).toEqual([]); // the held runway is not "crossed"
    expect(r.warnings[0]).toMatch(/no holding point in the airport data/);
  });

  it('reaches stands and named holding points off the last taxiway', () => {
    const toStand = route('TAXI TO STAND S1 VIA B C A CROSS RWY 09', p(500, -200));
    expect(toStand.legs.map((l) => l.name)).toEqual(['B', 'Taxiway C', 'A', null]);
    expect(toStand.limit.kind).toBe('stand');
    expect(distanceBetween(toStand.path.at(-1) ?? ORIGIN, STAND)).toBeLessThan(0.1);
    expect(toStand.runwayCrossings[0]?.cleared).toBe(true);

    const toHold = route('TAXI TO HOLDING POINT C1 VIA A', STAND);
    expect(toHold.limit).toMatchObject({ kind: 'holdingPoint', label: 'HOLDING POINT C1' });
    expect(toHold.legs.map((l) => l.name)).toEqual([null, 'A', 'Taxiway C']);

    const withRunway = route('TAXI TO HOLDING POINT A1 RUNWAY 09 VIA A A1', STAND);
    expect(withRunway.limit.kind).toBe('holdingPoint');
  });

  it('reaches the first cleared taxiway over apron taxiways the clearance does not name', () => {
    // From the stand, "VIA C" needs A (not in the clearance) to reach C: apron movement.
    const r = route('TAXI VIA C HOLD SHORT TWY B', STAND);
    expect(r.legs.map((l) => l.name)).toEqual([null, 'A', 'Taxiway C']);
  });

  it('avoids uncleared runway crossings on the apron when another way exists', () => {
    // From taxiway B (south of the runway), "VIA A1" can only be reached across the runway:
    // the route still does it, but flags the crossing.
    const forced = route('TAXI VIA A1 HOLD SHORT RWY 09', p(1000, -200));
    expect(forced.runwayCrossings.map((c) => c.cleared)).toEqual([false]);
    // From the stand, the same clearance never touches the runway.
    expect(route('TAXI VIA A1 HOLD SHORT RWY 09', STAND).runwayCrossings).toEqual([]);
  });

  it('starts at the aircraft, linking it to the network when it stands off it', () => {
    const offNetwork = p(2530, 300); // 30 m from the stand lead-in
    const r = route('TAXI VIA A A1 HOLD SHORT 09', offNetwork);
    expect(distanceBetween(r.path[0] ?? ORIGIN, offNetwork)).toBeLessThan(0.01);
    expect(r.legs[0]).toMatchObject({ name: null });
    expect(trackTaxiProgress(r, AIRPORT, offNetwork, 180).alerts).toEqual([]);
  });

  it('starts from the aircraft, wherever it is on the network', () => {
    const r = route('TAXI VIA A A1 HOLD SHORT 09', p(800, 205));
    expect(r.legs.map((l) => l.name)).toEqual(['A', 'A1']);
    expect(r.lengthM).toBeGreaterThan(905);
    expect(r.lengthM).toBeLessThan(915);
  });

  it('skips the cleared taxiways the aircraft has already passed', () => {
    // On C, south of A: "VIA A C" goes on down C instead of back up to A.
    const onC = route('TAXI VIA A C CROSS 09 HOLD SHORT TWY B', p(1500, 150));
    expect(onC.legs.map((l) => l.name)).toEqual(['Taxiway C']);
    expect(onC.lengthM).toBeLessThan(330);

    // On the unnamed link between D and E: straight on to E, not back to D.
    const linked = buildAirport({
      ...source(),
      taxiways: [
        ...source().taxiways,
        { id: 'D', kind: 'taxiway', name: 'D', centerline: [p(0, 600), p(1000, 600)], widthM: 23 },
        {
          id: 'l',
          kind: 'taxiway',
          name: null,
          centerline: [p(1000, 600), p(1300, 600)],
          widthM: 23,
        },
        {
          id: 'E',
          kind: 'taxiway',
          name: 'E',
          centerline: [p(1300, 600), p(2000, 600)],
          widthM: 23,
        },
        {
          id: 'F',
          kind: 'taxiway',
          name: 'F',
          centerline: [p(2000, 600), p(2000, 800)],
          widthM: 23,
        },
      ],
    });
    const onLink = route('TAXI VIA D E HOLD SHORT TWY F', p(1100, 600), linked);
    expect(onLink.legs.map((l) => l.name)).toEqual([null, 'E']);
    expect(onLink.lengthM).toBeLessThan(900);
    // Before D, the whole clearance is still flown.
    const beforeD = route('TAXI VIA D E HOLD SHORT TWY F', p(500, 600), linked);
    expect(beforeD.legs.map((l) => l.name)).toEqual(['D', null, 'E']);
  });

  it('explains why a clearance cannot be resolved', () => {
    const failure = (text: string, from: GeoPoint = STAND) => {
      const result = resolveTaxiRoute(AIRPORT, GRAPH, parse(text), from);
      return result.ok ? null : result.error;
    };
    expect(failure('TAXI VIA A Z HOLD SHORT 09')).toEqual({ kind: 'unknownTaxiway', name: 'Z' });
    expect(failure('TAXI VIA A A1 HOLD SHORT 09', p(1000, 2000))).toEqual({ kind: 'startTooFar' });
    expect(failure('TAXI VIA A HOLD SHORT 36')).toEqual({
      kind: 'limitNotFound',
      label: 'HOLD SHORT RWY 36',
    });
    expect(failure('TAXI VIA A HOLD SHORT TWY B')).toMatchObject({ kind: 'limitNotFound' });
    expect(failure('TAXI TO STAND Q9 VIA A')).toMatchObject({ kind: 'limitNotFound' });
    expect(failure('TAXI TO HOLDING POINT X9 VIA A')).toMatchObject({ kind: 'limitNotFound' });
    // B and A do not meet: B cannot be followed directly by A.
    expect(failure('TAXI VIA B A HOLD SHORT TWY C')).toEqual({ kind: 'noRoute' });
    for (const error of [
      { kind: 'unknownTaxiway', name: 'Z' },
      { kind: 'startTooFar' },
      { kind: 'limitNotFound', label: 'X' },
      { kind: 'noRoute' },
    ] as const)
      expect(describeTaxiRouteError(error)).toMatch(/\.$/);
  });
});

describe('trackTaxiProgress', () => {
  const toA1 = route('TAXI VIA A A1 HOLD SHORT RWY 09', p(2500, 300));
  const kinds = (x: number, y: number, heading: number, r = toA1) =>
    trackTaxiProgress(r, AIRPORT, p(x, y), heading).alerts.map((a) => `${a.kind}:${a.severity}`);

  it('reports progress along the route', () => {
    const atStand = trackTaxiProgress(toA1, AIRPORT, p(2500, 300), 180);
    expect(atStand).toMatchObject({
      alongM: 0,
      onRoute: true,
      currentLeg: null,
      nextLeg: 'A',
      alerts: [],
    });
    expect(atStand.remainingM).toBe(toA1.lengthM);
    const onA = trackTaxiProgress(toA1, AIRPORT, p(1000, 203), 270);
    expect(onA).toMatchObject({ currentLeg: 'A', nextLeg: 'A1', onRoute: true, alerts: [] });
    expect(onA.crossTrackM).toBeCloseTo(3, 0);
    expect(onA.remainingM).toBeGreaterThan(1100);
  });

  it('counts down to the clearance limit, then warns on passing it', () => {
    expect(kinds(0, 140, 180)).toEqual(['limitAhead:caution']);
    expect(trackTaxiProgress(toA1, AIRPORT, p(0, 140), 180).alerts[0]).toMatchObject({
      distanceM: 50,
    });
    // 20 m before the hold: the runway edge is 87 m ahead and not cleared.
    expect(kinds(0, 110, 180)).toEqual(['runwayAhead:warning', 'limitAhead:caution']);
    expect(kinds(0, 95, 180)).toEqual(['runwayAhead:warning', 'limitReached:advisory']);
    expect(kinds(0, 70, 180)).toEqual(['limitPassed:warning', 'runwayAhead:warning']);
    expect(kinds(0, 5, 180)).toEqual(['limitPassed:warning', 'onRunway:warning']);
  });

  it('flags leaving the route and taking a taxiway that is not cleared', () => {
    expect(kinds(1000, 120, 270)).toEqual(['offRoute:caution']);
    expect(kinds(1500, 130, 180)).toEqual(['offRoute:caution', 'wrongTaxiway:caution']);
  });

  it('announces runway crossings ahead, cleared or not', () => {
    const uncleared = route('TAXI VIA A C HOLD SHORT TWY B', p(2500, 300));
    expect(kinds(1500, 60, 180, uncleared)).toEqual(['runwayAhead:warning']);
    const cleared = route('TAXI VIA A C CROSS RWY 09 HOLD SHORT TWY B', p(2500, 300));
    expect(kinds(1500, 60, 180, cleared)).toEqual(['runwayAhead:caution']);
    expect(kinds(1500, 0, 180, cleared)).toEqual(['onRunway:caution']);
    // Taxiing along a parallel taxiway does not trigger runway alerts.
    expect(kinds(2000, 200, 270, cleared)).toEqual([]);
  });
});
