import type {
  AirspaceReferenceSource,
  MetarSource,
  NetworkFeedSource,
  NetworkMemberSource,
  NetworkSourceError,
  WeatherSourceError,
} from '@remote-cockpit/application';
import {
  destinationPoint,
  meters,
  timestamp,
  type AirspaceReference,
  type GeoPoint,
  type NetworkController,
  type NetworkFlightPlan,
  type NetworkMember,
  type NetworkPilot,
  type NetworkSnapshot,
} from '@remote-cockpit/domain';
import { err, ok, type Result } from '@remote-cockpit/shared';

/**
 * Mock online network for development and e2e (`RC_NETWORK=mock`): Paris staffed from delivery to
 * control, a few pilots circling Paris, and the pilot of the CID `MOCK_NETWORK_CID` flying the
 * simulated aircraft. Never contacts VATSIM.
 */
export const MOCK_NETWORK_CID = 1_000_001;

const LFPG: GeoPoint = { lat: 49.0097, lon: 2.5479 };
const LFPO: GeoPoint = { lat: 48.7233, lon: 2.3794 };
const EGLL: GeoPoint = { lat: 51.4775, lon: -0.4614 };

/** What the mock pilot reports: the simulated aircraft, when there is one. */
export interface MockOwnAircraft {
  readonly position: GeoPoint;
  readonly altitudeFt: number;
  readonly groundSpeedKt: number;
  readonly headingTrue: number;
  readonly transponder: string;
}

const PLAN: NetworkFlightPlan = {
  flightRules: 'IFR',
  aircraftType: 'A20N',
  departure: 'LFPG',
  arrival: 'EGLL',
  alternate: 'EGKK',
  cruiseAltitude: 'FL350',
  cruiseTasKt: 450,
  route: 'OPALE1A OPALE UL610 LAM LAM2A',
  remarks: 'PBN/A1B1C1D1 /V/',
  assignedSquawk: '4721',
  departureTime: '1800',
  enrouteTime: '0105',
  fuelTime: '0300',
  revision: 2,
};

const controller = (
  callsign: string,
  facility: NetworkController['facility'],
  frequency: string,
  info: readonly string[] = [],
): NetworkController => ({
  cid: 900_000 + callsign.length,
  callsign,
  facility,
  frequency,
  rating: facility === 'CTR' ? 'C1' : 'S2',
  info,
  logonAt: timestamp(0),
});

const CONTROLLERS: readonly NetworkController[] = [
  controller('LFPG_DEL', 'DEL', '126.655', ['Paris Delivery - PDC available']),
  controller('LFPG_GND', 'GND', '121.805'),
  controller('LFPG_TWR', 'TWR', '118.650'),
  controller('LFPG_APP', 'APP', '121.150'),
  controller('LFPG_DEP', 'DEP', '133.375'),
  controller('LFFF_CTR', 'CTR', '128.105', [
    'Paris Control',
    'Charts: sia.aviation-civile.gouv.fr',
  ]),
  controller('LON_S_CTR', 'CTR', '129.430'),
  controller('EGLL_TWR', 'TWR', '118.505'),
];

export interface MockNetworkFeedOptions {
  readonly now: () => number;
  readonly ownAircraft: () => MockOwnAircraft | null;
}

export class MockNetworkFeed implements NetworkFeedSource {
  constructor(private readonly options: MockNetworkFeedOptions) {}

  fetchSnapshot(): Promise<Result<NetworkSnapshot, NetworkSourceError>> {
    const now = this.options.now();
    // Mock traffic circles Paris at 30 NM, one lap every 20 minutes.
    const angle = ((now / 1000) * 360) / 1200;
    const circling = (
      callsign: string,
      offset: number,
      altitudeFt: number,
      cid: number,
    ): NetworkPilot => ({
      cid,
      callsign,
      server: 'MOCK',
      pilotRating: 'PPL',
      position: destinationPoint(LFPG, angle + offset, meters(30 * 1852)),
      altitudeFt,
      groundSpeedKt: 280,
      headingTrue: (angle + offset + 90) % 360,
      transponder: '1000',
      qnhHpa: 1016,
      flightPlan: { ...PLAN, departure: 'EGLL', arrival: 'LFPG', assignedSquawk: '1000' },
      logonAt: timestamp(0),
    });
    const own = this.options.ownAircraft();
    const pilots: NetworkPilot[] = [
      circling('BAW307', 0, 11_000, 2_000_001),
      circling('EZY12AB', 120, 7_000, 2_000_002),
      circling('DLH1029', 240, 9_000, 2_000_003),
    ];
    if (own)
      pilots.push({
        cid: MOCK_NETWORK_CID,
        callsign: 'AFR1234',
        server: 'MOCK',
        pilotRating: 'IR',
        position: own.position,
        altitudeFt: Math.round(own.altitudeFt),
        groundSpeedKt: Math.round(own.groundSpeedKt),
        headingTrue: Math.round(own.headingTrue),
        transponder: own.transponder,
        qnhHpa: 1016,
        flightPlan: PLAN,
        logonAt: timestamp(now - 25 * 60_000),
      });
    return Promise.resolve(
      ok({
        // The mock network publishes every 15 s, like the real feed.
        updatedAt: timestamp(Math.floor(now / 15_000) * 15_000),
        pilots,
        controllers: CONTROLLERS,
        atis: [
          {
            cid: 900_100,
            callsign: 'LFPG_D_ATIS',
            frequency: '127.125',
            code: 'K',
            lines: ['CHARLES DE GAULLE DEPARTURE INFORMATION K', 'DEP RWY 26R 27L', 'QNH 1016'],
            logonAt: timestamp(0),
          },
          {
            cid: 900_101,
            callsign: 'LFPG_A_ATIS',
            frequency: '128.000',
            code: 'L',
            lines: ['CHARLES DE GAULLE ARRIVAL INFORMATION L', 'EXPECT ILS APPROACH RWY 26L 27R'],
            logonAt: timestamp(0),
          },
          {
            cid: 900_102,
            callsign: 'EGLL_ATIS',
            frequency: '113.750',
            code: 'E',
            lines: ['HEATHROW INFORMATION E', 'ARRIVALS 27L DEPARTURES 27R'],
            logonAt: timestamp(0),
          },
        ],
        prefiles: [
          {
            cid: 1_000_002,
            callsign: 'AFR1235',
            flightPlan: { ...PLAN, departure: 'EGLL', arrival: 'LFPG' },
          },
        ],
      }),
    );
  }
}

const square = (id: string, center: GeoPoint, halfDeg: number) => ({
  id,
  oceanic: false,
  label: center,
  rings: [
    [
      { lat: center.lat - halfDeg, lon: center.lon - halfDeg * 1.5 },
      { lat: center.lat - halfDeg, lon: center.lon + halfDeg * 1.5 },
      { lat: center.lat + halfDeg, lon: center.lon + halfDeg * 1.5 },
      { lat: center.lat + halfDeg, lon: center.lon - halfDeg * 1.5 },
      { lat: center.lat - halfDeg, lon: center.lon - halfDeg * 1.5 },
    ],
  ],
});

export const MOCK_AIRSPACE: AirspaceReference = {
  airports: [
    { icao: 'LFPG', name: 'Paris Charles de Gaulle', position: LFPG, iata: 'CDG', pseudo: false },
    { icao: 'LFPO', name: 'Paris Orly', position: LFPO, iata: 'ORY', pseudo: false },
    { icao: 'EGLL', name: 'London Heathrow', position: EGLL, iata: 'LHR', pseudo: false },
    {
      icao: 'EGKK',
      name: 'London Gatwick',
      position: { lat: 51.1481, lon: -0.1903 },
      iata: 'LGW',
      pseudo: false,
    },
  ],
  sectors: [
    { id: 'LFFF', name: 'Paris', callsignPrefix: null, boundaryId: 'LFFF' },
    { id: 'EGTT-S', name: 'London ACC (South)', callsignPrefix: 'LON_S', boundaryId: 'EGTT-S' },
  ],
  uirs: [],
  boundaries: [
    square('LFFF', { lat: 48.6, lon: 2.4 }, 1.3),
    square('EGTT-S', { lat: 50.9, lon: -0.3 }, 0.6),
  ],
};

export class MockAirspaceSource implements AirspaceReferenceSource {
  load(): Promise<Result<AirspaceReference, NetworkSourceError>> {
    return Promise.resolve(ok(MOCK_AIRSPACE));
  }
}

export class MockMemberSource implements NetworkMemberSource {
  constructor(private readonly now: () => number) {}

  fetchMember(cid: number): Promise<Result<NetworkMember, NetworkSourceError>> {
    if (cid !== MOCK_NETWORK_CID) return Promise.resolve(err({ kind: 'notFound' }));
    return Promise.resolve(
      ok({
        cid,
        pilotRating: 'IR',
        atcRating: 'OBS',
        region: 'EMEA',
        division: 'EUD',
        registeredAt: timestamp(this.now() - 4 * 365 * 24 * 3_600_000),
        pilotHours: 812.5,
        atcHours: 0,
      }),
    );
  }
}

/** Plausible METARs for any station, issued on the last half hour. */
export class MockMetarSource implements MetarSource {
  constructor(private readonly now: () => number) {}

  fetchMetars(
    stations: readonly string[],
  ): Promise<Result<ReadonlyMap<string, string>, WeatherSourceError>> {
    const issued = new Date(Math.floor(this.now() / 1_800_000) * 1_800_000);
    const time = `${String(issued.getUTCDate()).padStart(2, '0')}${String(issued.getUTCHours()).padStart(2, '0')}${String(issued.getUTCMinutes()).padStart(2, '0')}Z`;
    const reports = new Map<string, string>();
    for (const station of stations) {
      if (!/^[A-Z]{4}$/.test(station) || station === 'ZZZZ') continue;
      reports.set(
        station,
        station.startsWith('EG')
          ? `${station} ${time} 24012G22KT 210V280 6000 -RA BKN012 OVC025 11/09 Q1009 TEMPO 3000 RA`
          : `${station} ${time} 26008KT 9999 FEW030 SCT250 12/06 Q1016 NOSIG`,
      );
    }
    return Promise.resolve(ok(reports));
  }
}
