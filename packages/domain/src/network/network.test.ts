import { describe, expect, it } from 'vitest';
import { distanceBetween, type GeoPoint } from '../geo';
import { timestamp } from '../units';
import type {
  ControllerFacility,
  NetworkAtis,
  NetworkController,
  NetworkFlightPlan,
  NetworkPilot,
} from './network';
import {
  AirspaceIndex,
  atisCode,
  atisKind,
  circleRing,
  controllerFacility,
  distanceToNm,
  groupStations,
  isCallableFrequency,
  isInsideBoundary,
  networkTrafficTarget,
  pilotSession,
  type AirspaceReference,
  type SectorBoundary,
} from './stations';

const square = (id: string, lat: number, lon: number, oceanic = false): SectorBoundary => ({
  id,
  oceanic,
  label: { lat, lon },
  rings: [
    [
      { lat: lat - 1, lon: lon - 1 },
      { lat: lat - 1, lon: lon + 1 },
      { lat: lat + 1, lon: lon + 1 },
      { lat: lat + 1, lon: lon - 1 },
      { lat: lat - 1, lon: lon - 1 },
    ],
  ],
});

const airport = (
  icao: string,
  lat: number,
  lon: number,
  iata: string | null = null,
  pseudo = false,
) => ({
  icao,
  name: `${icao} airport`,
  position: { lat, lon },
  iata,
  pseudo,
});

/** A trimmed slice of the VATSpy data, with the shapes found in the real files. */
const REFERENCE: AirspaceReference = {
  airports: [
    airport('LFPG', 49.0097, 2.5478),
    airport('EGLL', 51.4775, -0.4614, 'LHR'),
    airport('EDDM', 48.3538, 11.7861, 'MUC'),
    airport('KJFK', 40.6398, -73.7789, 'JFK'),
    airport('KFLL', 26.0726, -80.1527, 'FLL'),
    airport('KMEM', 35.0424, -89.9767, 'MEM'),
    airport('LTBA', 40.9769, 28.8146, 'IST', true),
    airport('LTFM', 41.2753, 28.7519, 'IST'),
    airport('LSGG', 46.2381, 6.109, 'GVA'),
  ],
  sectors: [
    { id: 'LFFF', name: 'Paris', callsignPrefix: null, boundaryId: 'LFFF' },
    { id: 'EGTT', name: 'London', callsignPrefix: 'LON', boundaryId: 'EGTT' },
    { id: 'EGTT-S', name: 'London ACC (South)', callsignPrefix: 'LON_S', boundaryId: 'EGTT-S' },
    { id: 'EDMM', name: 'Muenchen', callsignPrefix: null, boundaryId: 'EDMM' },
    {
      id: 'EDMM-ZUG',
      name: 'Muenchen ACC (Zugspitze)',
      callsignPrefix: 'EDMM_WLD',
      boundaryId: 'EDMM-ZUG',
    },
    { id: 'BIRD', name: 'Reykjavik', callsignPrefix: null, boundaryId: 'BIRD' },
    { id: 'BIRD', name: 'Reykjavik', callsignPrefix: 'BIRD_S1', boundaryId: 'BIRD' },
    { id: 'KZNY', name: 'New York', callsignPrefix: 'NY', boundaryId: 'KZNY' },
    { id: 'KZLA', name: 'Los Angeles', callsignPrefix: 'LAX', boundaryId: 'KZLA' },
    { id: 'EDUU', name: 'Rhein', callsignPrefix: null, boundaryId: 'EDUU' },
  ],
  uirs: [{ id: 'EURM', name: 'Eurocontrol Middle', sectorIds: ['EDUU', 'EDMM'] }],
  boundaries: [
    square('LFFF', 48.75, 2.33),
    square('EGTT', 51.9, -1.5),
    square('EGTT-S', 50.5, 0.5),
    square('EDMM', 49.7, 11.8),
    square('EDMM-ZUG', 48.36, 10.85),
    square('BIRD', 64, -20),
    square('KZNY', 31.5, -58.5, true),
    square('KZNY', 40.5, -74),
    square('KZLA', 34, -118),
    square('EDUU', 50, 8),
  ],
};
const INDEX = new AirspaceIndex(REFERENCE);

const LOGON = timestamp(Date.UTC(2026, 10, 21, 10, 0));

/** A controller as the feed adapter builds it: facility from the callsign and the feed code. */
function controller(
  callsign: string,
  facilityCode: number,
  frequency = '121.900',
): NetworkController {
  const facility = controllerFacility(callsign, facilityCode);
  if (!facility) throw new Error(`${callsign} is not a controller`);
  return { cid: 1, callsign, facility, frequency, rating: 'S2', info: [], logonAt: LOGON };
}

const atis = (callsign: string, code: string | null = 'A'): NetworkAtis => ({
  cid: 2,
  callsign,
  frequency: '128.000',
  code,
  lines: [],
  logonAt: LOGON,
});

/** `{ ICAO: ['DEL', 'GND', …] }` for compact expectations. */
const facilitiesByAirport = (airports: ReturnType<typeof groupStations>['airports']) =>
  Object.fromEntries(
    airports.map((group) => [group.icao, group.controllers.map((c) => c.facility)]),
  ) as Record<string, ControllerFacility[]>;

describe('controllerFacility', () => {
  it('prefers the callsign suffix and falls back on the feed facility code', () => {
    expect(controllerFacility('LFPG_DEP', 5)).toBe('DEP');
    expect(controllerFacility('LFPG_APP', 5)).toBe('APP');
    expect(controllerFacility('EGLL_RMP', 3)).toBe('GND');
    expect(controllerFacility('UWWW_TMU', 6)).toBe('CTR');
    expect(controllerFacility('NAT_FSS', 1)).toBe('FSS');
    expect(controllerFacility('EHAM_DEL', 2)).toBe('DEL');
    expect(controllerFacility('EHAM_X', 4)).toBe('TWR');
  });

  it('leaves out observers, ATIS and unknown codes', () => {
    expect(controllerFacility('JC0OBS', 0)).toBeNull();
    expect(controllerFacility('GR_OBS', 0)).toBeNull();
    expect(controllerFacility('LFPG_ATIS', 4)).toBeNull();
    expect(controllerFacility('SOMETHING', 9)).toBeNull();
  });

  it('only lists stations on the COM band', () => {
    expect(isCallableFrequency('121.900')).toBe(true);
    expect(isCallableFrequency('118.005')).toBe(true);
    expect(isCallableFrequency('199.998')).toBe(false);
    expect(isCallableFrequency('200.100')).toBe(false);
    expect(isCallableFrequency('n/a')).toBe(false);
  });
});

describe('ATIS', () => {
  it('tells departure, arrival and combined stations apart', () => {
    expect(atisKind('EGLL_D_ATIS')).toBe('departure');
    expect(atisKind('EGLL_A_ATIS')).toBe('arrival');
    expect(atisKind('LFPG_ATIS')).toBe('combined');
    expect(atisKind('LTFM_X_ATIS')).toBe('combined');
  });

  it('reads the letter from the text when none is published', () => {
    expect(atisCode('K', [])).toBe('K');
    expect(atisCode(null, ['HEATHROW INFORMATION B 1820Z'])).toBe('B');
    expect(atisCode('', ['THIS IS PARIS INFO Q'])).toBe('Q');
    expect(atisCode(null, ['NO LETTER HERE'])).toBeNull();
  });
});

/**
 * Phase 9 exit criterion: correct facility grouping for 10 sample snapshots. Callsigns are taken
 * from real VATSIM snapshots, including their irregular shapes.
 */
describe('groupStations: 10 sample snapshots', () => {
  it('1. a fully staffed airport, DEL to DEP, under its FIR', () => {
    const picture = groupStations(
      {
        controllers: [
          controller('LFPG_TWR', 4, '118.650'),
          controller('LFFF_CTR', 6, '128.105'),
          controller('LFPG_DEP', 5, '133.375'),
          controller('LFPG_DEL', 2, '126.655'),
          controller('LFPG_APP', 5, '121.150'),
          controller('LFPG_GND', 3, '121.805'),
        ],
        atis: [atis('LFPG_ATIS', 'K')],
      },
      INDEX,
    );
    expect(facilitiesByAirport(picture.airports)).toEqual({
      LFPG: ['DEL', 'GND', 'TWR', 'APP', 'DEP'],
    });
    const [lfpg] = picture.airports;
    expect(lfpg?.name).toBe('LFPG airport');
    expect(lfpg?.atis.map((a) => a.code)).toEqual(['K']);
    expect(picture.enroute.map((e) => [e.controller.callsign, e.sector?.name])).toEqual([
      ['LFFF_CTR', 'Paris'],
    ]);
  });

  it('2. callsigns with empty segments (EDDM_N__TWR)', () => {
    const picture = groupStations(
      {
        controllers: [
          controller('EDDM_N__TWR', 4),
          controller('EDDM__DEL', 2),
          controller('EDDM_3__GND', 3),
          controller('EDDM_NH_APP', 5),
          controller('EDDM_S_TWR', 4),
        ],
        atis: [],
      },
      INDEX,
    );
    expect(facilitiesByAirport(picture.airports)).toEqual({
      EDDM: ['DEL', 'GND', 'TWR', 'TWR', 'APP'],
    });
  });

  it('3. US stations named by their IATA/LID code', () => {
    const picture = groupStations(
      {
        controllers: [
          controller('JFK_TWR', 4),
          controller('FLL_N_GND', 3),
          controller('MEM_2_GND', 3),
        ],
        atis: [atis('KJFK_ATIS')],
      },
      INDEX,
    );
    expect(facilitiesByAirport(picture.airports)).toEqual({
      KFLL: ['GND'],
      KJFK: ['TWR'],
      KMEM: ['GND'],
    });
    expect(picture.airports.find((a) => a.icao === 'KJFK')?.atis).toHaveLength(1);
  });

  it('4. sector positions found by their callsign prefix', () => {
    const picture = groupStations(
      { controllers: [controller('LON_S_CTR', 6), controller('EDMM_WLD_CTR', 6)], atis: [] },
      INDEX,
    );
    expect(picture.airports).toEqual([]);
    expect(
      picture.enroute.map((e) => [e.controller.callsign, e.sector?.name, e.sector?.boundaryIds]),
    ).toEqual([
      ['EDMM_WLD_CTR', 'Muenchen ACC (Zugspitze)', ['EDMM-ZUG']],
      ['LON_S_CTR', 'London ACC (South)', ['EGTT-S']],
    ]);
  });

  it('5. an upper airspace made of several sectors', () => {
    const [eurm] = groupStations(
      { controllers: [controller('EURM_CTR', 6)], atis: [] },
      INDEX,
    ).enroute;
    expect(eurm?.sector?.name).toBe('Eurocontrol Middle');
    expect(eurm?.sector?.boundaryIds).toEqual(['EDUU', 'EDMM']);
  });

  it('6. an airport with only its departure and arrival ATIS', () => {
    const picture = groupStations(
      { controllers: [], atis: [atis('EGLL_D_ATIS', 'G'), atis('EGLL_A_ATIS', 'E')] },
      INDEX,
    );
    expect(picture.airports).toHaveLength(1);
    expect(picture.airports[0]?.controllers).toEqual([]);
    expect(picture.airports[0]?.atis.map((a) => [a.callsign, atisKind(a.callsign)])).toEqual([
      ['EGLL_A_ATIS', 'arrival'],
      ['EGLL_D_ATIS', 'departure'],
    ]);
  });

  it('7. suffixes the network does not name map through the facility code', () => {
    const picture = groupStations(
      {
        controllers: [
          controller('LSGG_A_GND', 3),
          controller('LSGG_RMP', 3),
          controller('LSGG_X', 4),
        ],
        atis: [],
      },
      INDEX,
    );
    expect(facilitiesByAirport(picture.airports)).toEqual({ LSGG: ['GND', 'GND', 'TWR'] });
  });

  it('8. airports missing from the reference, and no reference at all', () => {
    const snapshot = {
      controllers: [controller('ZZZZ_TWR', 4), controller('LFPG_GND', 3)],
      atis: [],
    };
    const located = groupStations(snapshot, INDEX);
    const zzzz = located.airports.find((a) => a.icao === 'ZZZZ');
    expect(zzzz).toMatchObject({ name: null, position: null });
    const unlocated = groupStations(snapshot, null);
    expect(facilitiesByAirport(unlocated.airports)).toEqual({ LFPG: ['GND'], ZZZZ: ['TWR'] });
    expect(unlocated.airports.every((a) => a.position === null)).toBe(true);
  });

  it('9. a sector with domestic and oceanic outlines is labelled on land', () => {
    const [ny, bird] = groupStations(
      { controllers: [controller('NY_CTR', 6), controller('BIRD_S1_CTR', 6)], atis: [] },
      INDEX,
    ).enroute.toSorted((a, b) => b.controller.callsign.localeCompare(a.controller.callsign));
    expect(ny?.sector?.name).toBe('New York');
    expect(INDEX.boundaries(ny?.sector?.boundaryIds ?? [])).toHaveLength(2);
    expect(ny?.sector?.label).toEqual({ lat: 40.5, lon: -74 });
    expect(bird?.sector?.name).toBe('Reykjavik');
  });

  it('10. FSS and centre positions sorted after each other, unknown sectors kept', () => {
    const picture = groupStations(
      {
        controllers: [
          controller('NAT_FSS', 1, '131.900'),
          controller('LAX_25_CTR', 6, '126.525'),
          controller('XXX_CTR', 6, '125.000'),
        ],
        atis: [],
      },
      INDEX,
    );
    expect(
      picture.enroute.map((e) => [
        e.controller.callsign,
        e.controller.facility,
        e.sector?.name ?? null,
      ]),
    ).toEqual([
      ['LAX_25_CTR', 'CTR', 'Los Angeles'],
      ['XXX_CTR', 'CTR', null],
      ['NAT_FSS', 'FSS', null],
    ]);
  });
});

describe('AirspaceIndex', () => {
  it('prefers real airports over alias entries for a shared IATA code', () => {
    expect(INDEX.airport('IST')?.icao).toBe('LTFM');
    expect(INDEX.airport('lfpg')?.icao).toBe('LFPG');
    expect(INDEX.airport('QQQ')).toBeNull();
    expect(INDEX.stationAirport('IST_W_APP')?.icao).toBe('LTFM');
  });

  it('returns no sector for a callsign without a known prefix', () => {
    expect(INDEX.sector('QQQ_CTR')).toBeNull();
    expect(INDEX.boundaries(['nope'])).toEqual([]);
  });
});

const PLAN: NetworkFlightPlan = {
  flightRules: 'IFR',
  aircraftType: 'A20N',
  departure: 'LFPG',
  arrival: 'EGLL',
  alternate: 'EGKK',
  cruiseAltitude: '35000',
  cruiseTasKt: 450,
  route: 'OPALE UL610 LAM',
  remarks: '/V/',
  assignedSquawk: '4721',
  departureTime: '1800',
  enrouteTime: '0105',
  fuelTime: '0300',
  revision: 1,
};

const PILOT: NetworkPilot = {
  cid: 1_234_567,
  callsign: 'AFR1234',
  server: 'GERMANY',
  pilotRating: 'PPL',
  position: { lat: 49.1, lon: 2.6 },
  altitudeFt: 12_000,
  groundSpeedKt: 300,
  headingTrue: 270,
  transponder: '4721',
  qnhHpa: 1016,
  flightPlan: PLAN,
  logonAt: LOGON,
};

describe('pilotSession', () => {
  const snapshot = {
    pilots: [PILOT],
    controllers: [{ ...controller('LFPG_TWR', 4), cid: 7_654_321 }],
    prefiles: [{ cid: 1_111_111, callsign: 'BAW12', flightPlan: PLAN }],
  };

  it('finds the member as a pilot, a controller, a prefile or nowhere', () => {
    expect(pilotSession(snapshot, 1_234_567)).toMatchObject({ status: 'flying', pilot: PILOT });
    expect(pilotSession(snapshot, 7_654_321).status).toBe('controlling');
    expect(pilotSession(snapshot, 1_111_111)).toMatchObject({
      status: 'prefiled',
      prefile: { callsign: 'BAW12' },
    });
    expect(pilotSession(snapshot, 42)).toEqual({
      cid: 42,
      status: 'offline',
      pilot: null,
      prefile: null,
      controller: null,
    });
  });
});

describe('network traffic and coverage helpers', () => {
  it('turns a network pilot into a map traffic target', () => {
    expect(networkTrafficTarget(PILOT)).toMatchObject({
      id: 'network:AFR1234',
      callsign: 'AFR1234',
      aircraftType: 'A20N',
      onGround: false,
      source: 'network',
    });
    expect(networkTrafficTarget({ ...PILOT, groundSpeedKt: 12, flightPlan: null })).toMatchObject({
      onGround: true,
      aircraftType: null,
    });
  });

  it('draws a closed circle at the requested radius', () => {
    const center: GeoPoint = { lat: 49, lon: 2.5 };
    const ring = circleRing(center, 30, 12);
    expect(ring).toHaveLength(13);
    expect(ring[0]?.lat).toBeCloseTo(ring[12]?.lat ?? 0, 9);
    for (const point of ring) expect(distanceBetween(center, point) / 1852).toBeCloseTo(30, 1);
  });

  it('measures distances in NM, null when the place is unknown', () => {
    expect(distanceToNm({ lat: 49, lon: 2 }, { lat: 50, lon: 2 })).toBeCloseTo(60, 0);
    expect(distanceToNm({ lat: 49, lon: 2 }, null)).toBeNull();
  });
});

describe('isInsideBoundary', () => {
  it('tells whether a position is inside a sector outline', () => {
    const boundary = square('LFFF', 48.75, 2.33);
    expect(isInsideBoundary({ lat: 49, lon: 2.5 }, boundary)).toBe(true);
    expect(isInsideBoundary({ lat: 51, lon: 2.5 }, boundary)).toBe(false);
  });
});
