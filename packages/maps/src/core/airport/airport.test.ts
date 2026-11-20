import { describe, expect, it } from 'vitest';
import { destinationPoint, distanceBetween, meters, type GeoPoint } from '@remote-cockpit/domain';
import type { AirportSourceData } from './airport';
import { parseIcao } from './airport';
import { DEFAULT_WIDTH_M, buildAirport, mergeRunwaySegments } from './build-airport';
import { locateOnAirport } from './locate';
import { pointInPolygon, projectOnPolyline, projectOnSegment, projectionAt } from './planar';
import { formatDesignator, parseDesignator, reciprocal, runwayEnds } from './runway';
import { buildTaxiGraph, connectedComponentSizes } from './taxi-graph';

const ORIGIN: GeoPoint = { lat: 49.0, lon: 2.5 };
const at = (from: GeoPoint, bearing: number, distanceM: number): GeoPoint =>
  destinationPoint(from, bearing, meters(distanceM));

/**
 * Small synthetic airport, with geometry in metres around ORIGIN:
 * runway 09/27 from ORIGIN 3000 m east; taxiway A parallel 200 m north; link A1 joining A to
 * the runway threshold; stand S1 north of A; holding point on A1 100 m from the runway.
 */
const rwyWest = ORIGIN;
const rwyEast = at(ORIGIN, 90, 3000);
const twyWest = at(ORIGIN, 0, 200);
const twyEast = at(twyWest, 90, 3000);
const twyMid = at(twyWest, 90, 1500);
const holding = at(ORIGIN, 0, 100);
const stand = at(twyMid, 0, 80);

function sourceData(overrides: Partial<AirportSourceData> = {}): AirportSourceData {
  return {
    icao: 'TEST',
    iata: 'TST',
    name: 'Test Field',
    reference: at(ORIGIN, 90, 1500),
    elevationM: 100,
    runways: [
      { id: 'r1', ref: '27/09', centerline: [rwyWest, rwyEast], widthM: 45, surface: 'asphalt' },
    ],
    taxiways: [
      {
        id: 't1',
        kind: 'taxiway',
        name: 'A',
        centerline: [twyWest, twyMid, twyEast],
        widthM: null,
      },
      {
        id: 't2',
        kind: 'taxiway',
        name: 'A1',
        centerline: [twyWest, holding, rwyWest],
        widthM: 23,
      },
      {
        id: 't3',
        kind: 'taxilane',
        name: null,
        centerline: [twyMid, stand],
        widthM: null,
      },
    ],
    areas: [
      {
        id: 'a1',
        kind: 'apron',
        name: 'North',
        outline: [
          at(twyWest, 0, 50),
          at(at(twyWest, 0, 50), 90, 3000),
          at(at(twyWest, 0, 300), 90, 3000),
          at(twyWest, 0, 300),
        ],
      },
    ],
    stands: [{ id: 's1', kind: 'stand', name: 'S1', position: stand }],
    holdingPoints: [{ id: 'h1', name: 'A1', position: holding }],
    hotspots: [],
    source: { provider: 'test', attribution: 'test data', fetchedAt: 0 },
    ...overrides,
  };
}

describe('parseIcao', () => {
  it('accepts four-character codes case-insensitively and rejects anything else', () => {
    expect(parseIcao(' lfpg ')).toEqual({ ok: true, value: 'LFPG' });
    expect(parseIcao('K1G4').ok).toBe(true);
    for (const bad of ['', 'LFP', 'LFPGX', '1FPG', 'LF G', 'LF/G'])
      expect(parseIcao(bad).ok).toBe(false);
  });
});

describe('runway designators', () => {
  it('parse, format and find the reciprocal', () => {
    expect(parseDesignator('8l')).toEqual({ number: 8, suffix: 'L' });
    expect(parseDesignator('37')).toBeNull();
    expect(parseDesignator('00')).toBeNull();
    expect(formatDesignator({ number: 8, suffix: 'L' })).toBe('08L');
    expect(formatDesignator(reciprocal({ number: 8, suffix: 'L' }))).toBe('26R');
    expect(formatDesignator(reciprocal({ number: 18, suffix: 'C' }))).toBe('36C');
    expect(formatDesignator(reciprocal({ number: 36, suffix: '' }))).toBe('18');
  });

  it('assign each designator to the threshold it belongs to, whatever the ref order', () => {
    const { ends, derived } = runwayEnds('27/09', rwyWest, rwyEast);
    expect(derived).toBe(false);
    expect(ends[0].designator).toBe('09'); // west threshold: take-off heading east
    expect(ends[0].headingTrue).toBeCloseTo(90, 0);
    expect(ends[1].designator).toBe('27');
    expect(ends[1].headingTrue).toBeCloseTo(270, 0);
  });

  it('tolerate magnetic variation between true centreline and magnetic designator', () => {
    // True track 090°, published as 08/26 at a place with 8° east variation.
    expect(runwayEnds('26/08', rwyWest, rwyEast).ends.map((e) => e.designator)).toEqual([
      '08',
      '26',
    ]);
  });

  it('complete a single designator and derive missing ones from geometry', () => {
    expect(runwayEnds('27', rwyWest, rwyEast).ends.map((e) => e.designator)).toEqual(['09', '27']);
    const derived = runwayEnds(null, rwyEast, rwyWest);
    expect(derived.derived).toBe(true);
    expect(derived.ends.map((e) => e.designator)).toEqual(['27', '09']);
  });
});

describe('planar geometry', () => {
  const projection = projectionAt(ORIGIN);

  it('measures centreline offsets to centimetre accuracy', () => {
    const a = projection.toPlane(rwyWest);
    const b = projection.toPlane(rwyEast);
    const p = projection.toPlane(at(at(ORIGIN, 90, 1000), 0, 12.3));
    const hit = projectOnSegment(p, a, b);
    expect(hit.distance).toBeCloseTo(12.3, 1);
    expect(hit.t).toBeCloseTo(1 / 3, 3);
    expect(hit.side).toBe(-1); // north of an eastbound line is on its left
    expect(projectOnSegment(projection.toPlane(at(ORIGIN, 180, 5)), a, b).side).toBe(1);
  });

  it('projects onto polylines and reports distance along', () => {
    const line = [twyWest, holding, rwyWest].map(projection.toPlane);
    const hit = projectOnPolyline(projection.toPlane(at(ORIGIN, 0, 50)), line);
    expect(hit?.along).toBeCloseTo(150, 0);
    expect(hit?.length).toBeCloseTo(200, 0);
    expect(projectOnPolyline({ x: 0, y: 0 }, [{ x: 1, y: 1 }])).toBeNull();
  });

  it('tests points against polygons', () => {
    const square = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ];
    expect(pointInPolygon({ x: 5, y: 5 }, square)).toBe(true);
    expect(pointInPolygon({ x: 15, y: 5 }, square)).toBe(false);
  });
});

describe('buildAirport', () => {
  const airport = buildAirport(sourceData());

  it('names runway ends and measures the runway', () => {
    const [runway] = airport.runways;
    expect(runway?.name).toBe('09/27');
    expect(runway?.lengthM).toBeGreaterThan(2995);
    expect(runway?.lengthM).toBeLessThan(3005);
    expect(airport.elevationFt).toBe(328);
  });

  it('applies ICAO default widths when the source has none', () => {
    expect(airport.taxiways.find((t) => t.id === 't1')?.widthM).toBe(DEFAULT_WIDTH_M.taxiway);
    expect(airport.taxiways.find((t) => t.id === 't3')?.widthM).toBe(DEFAULT_WIDTH_M.taxilane);
  });

  it('links holding points to the runway they protect', () => {
    expect(airport.holdingPoints[0]?.runway).toBe('09/27');
    const far = buildAirport(
      sourceData({ holdingPoints: [{ id: 'h2', name: 'X', position: at(ORIGIN, 0, 450) }] }),
    );
    expect(far.holdingPoints[0]?.runway).toBeNull();
  });

  it('rounds coordinates to 1e-7 degrees without moving anything measurably', () => {
    const raw = { lat: 49.123456789, lon: 2.987654321 };
    const built = buildAirport(sourceData({ reference: raw }));
    expect(built.reference).toEqual({ lat: 49.1234568, lon: 2.9876543 });
    expect(distanceBetween(raw, built.reference)).toBeLessThan(0.02);
  });

  it('reports data quality instead of hiding it (risk R6)', () => {
    expect(airport.quality).toEqual({
      unnamedTaxiways: 0, // the unnamed path is a taxilane, which is normal
      taxiGraphComponents: 1,
      largestComponentShare: 1,
      warnings: [],
    });
    const fragmented = buildAirport(
      sourceData({
        runways: [],
        taxiways: [
          { id: 'x', kind: 'taxiway', name: null, centerline: [twyWest, twyEast], widthM: 20 },
          {
            id: 'y',
            kind: 'taxiway',
            name: 'Z',
            centerline: [at(ORIGIN, 180, 500), at(ORIGIN, 180, 900)],
            widthM: 20,
          },
        ],
      }),
    );
    expect(fragmented.quality.unnamedTaxiways).toBe(1);
    expect(fragmented.quality.taxiGraphComponents).toBe(2);
    expect(fragmented.quality.warnings).toEqual([
      'No runways in the source data',
      'Taxiway network is fragmented: some taxiways are not connected',
    ]);
  });

  it('drops degenerate geometry', () => {
    const built = buildAirport(
      sourceData({
        runways: [{ id: 'r', ref: '09/27', centerline: [ORIGIN], widthM: 45, surface: null }],
        areas: [{ id: 'a', kind: 'apron', name: null, outline: [ORIGIN, twyWest] }],
      }),
    );
    expect(built.runways).toEqual([]);
    expect(built.areas).toEqual([]);
  });
});

describe('taxi graph', () => {
  it('connects centrelines where they share a vertex, including runways', () => {
    const airport = buildAirport(sourceData());
    const graph = buildTaxiGraph(airport.taxiways, airport.runways);
    // Vertices: twyWest, twyMid, twyEast, holding, rwyWest, stand, rwyEast.
    expect(graph.nodes).toHaveLength(7);
    expect(graph.edges.map((e) => e.kind)).toContain('runway');
    expect(connectedComponentSizes(graph)).toEqual([7]);
    const disconnected = buildTaxiGraph(
      [
        ...airport.taxiways,
        {
          ...airport.taxiways[0]!,
          id: 'z',
          centerline: [at(ORIGIN, 180, 900), at(ORIGIN, 180, 950)],
        },
      ],
      airport.runways,
    );
    expect(connectedComponentSizes(disconnected)).toEqual([7, 2]);
    const a1 = graph.edges.filter((e) => e.name === 'A1');
    expect(a1).toHaveLength(2);
    expect(a1.reduce((total, e) => total + e.lengthM, 0)).toBeCloseTo(200, 0);
  });
});

describe('locateOnAirport', () => {
  const airport = buildAirport(sourceData());

  it('finds the runway, the direction the aircraft is lined up and its centreline offset', () => {
    const position = at(at(ORIGIN, 90, 400), 180, 3.2);
    expect(locateOnAirport(airport, position, 268)).toEqual({
      kind: 'runway',
      runway: '09/27',
      facing: '27',
      offsetM: 3.2,
      fromThresholdM: 2600,
    });
    expect(locateOnAirport(airport, position, 92)).toMatchObject({
      facing: '09',
      fromThresholdM: 400,
    });
    expect(locateOnAirport(airport, position)).toMatchObject({ facing: null });
  });

  it('does not count the runway beyond its half-width or ends', () => {
    expect(locateOnAirport(airport, at(at(ORIGIN, 90, 400), 0, 30)).kind).not.toBe('runway');
    expect(locateOnAirport(airport, at(rwyEast, 90, 10)).kind).toBe('none');
  });

  it('reports the taxiway and offset, preferring named taxiways', () => {
    expect(locateOnAirport(airport, at(at(twyWest, 90, 700), 0, 4))).toEqual({
      kind: 'taxiway',
      taxiway: 'A',
      taxiwayKind: 'taxiway',
      offsetM: 4,
    });
    // At the junction of A and the unnamed lead-in, A wins.
    expect(locateOnAirport(airport, at(twyMid, 0, 0.5))).toMatchObject({ taxiway: 'A' });
  });

  it('reports stands and aprons', () => {
    expect(locateOnAirport(airport, at(stand, 90, 5))).toEqual({
      kind: 'stand',
      stand: 'S1',
      distanceM: 5,
    });
    expect(locateOnAirport(airport, at(at(twyWest, 90, 2500), 0, 150))).toEqual({
      kind: 'apron',
      apron: 'North',
    });
  });
});

describe('mergeRunwaySegments', () => {
  const threshold = at(ORIGIN, 270, 300); // displaced-threshold piece west of the runway

  it('joins a displaced-threshold piece to its runway, whichever way it is drawn', () => {
    for (const piece of [
      [threshold, rwyWest],
      [rwyWest, threshold],
    ]) {
      const built = buildAirport(
        sourceData({
          runways: [
            {
              id: 'main',
              ref: '09/27',
              centerline: [rwyWest, rwyEast],
              widthM: 45,
              surface: 'asphalt',
            },
            { id: 'dt', ref: null, centerline: piece, widthM: null, surface: null },
          ],
        }),
      );
      expect(built.runways).toHaveLength(1);
      expect(built.runways[0]?.name).toBe('09/27');
      expect(built.runways[0]?.lengthM).toBeGreaterThan(3295);
    }
  });

  it('keeps crossing or differently named runways apart and drops short unnamed fragments', () => {
    const merged = mergeRunwaySegments([
      { id: 'a', ref: '09/27', centerline: [rwyWest, rwyEast], widthM: 45, surface: null },
      // Touches the west threshold but runs north: a crossing runway, not a continuation.
      {
        id: 'b',
        ref: '18/36',
        centerline: [rwyWest, at(rwyWest, 0, 2000)],
        widthM: 45,
        surface: null,
      },
      // Aligned and touching, but a different designator.
      {
        id: 'c',
        ref: '08/26',
        centerline: [rwyEast, at(rwyEast, 90, 500)],
        widthM: 45,
        surface: null,
      },
    ]);
    expect(merged.map((r) => r.id)).toEqual(['a', 'b', 'c']);

    const built = buildAirport(
      sourceData({
        runways: [
          { id: 'main', ref: '09/27', centerline: [rwyWest, rwyEast], widthM: 45, surface: null },
          {
            id: 'bit',
            ref: null,
            centerline: [at(ORIGIN, 180, 500), at(ORIGIN, 180, 535)],
            widthM: null,
            surface: null,
          },
        ],
      }),
    );
    expect(built.runways.map((r) => r.id)).toEqual(['main']);
  });
});
