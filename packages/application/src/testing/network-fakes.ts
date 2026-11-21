import {
  timestamp,
  type AirspaceReference,
  type NetworkController,
  type NetworkFlightPlan,
  type NetworkMember,
  type NetworkPilot,
  type NetworkSnapshot,
} from '@remote-cockpit/domain';
import { err, ok, type Result } from '@remote-cockpit/shared';
import type {
  AirspaceReferenceSource,
  NetworkFeedSource,
  NetworkMemberSource,
  NetworkSourceError,
} from '../ports/online-network';
import type { MetarSource, WeatherSourceError } from '../ports/weather';

export const SAMPLE_CID = 1_234_567;

export const sampleNetworkFlightPlan = (
  overrides: Partial<NetworkFlightPlan> = {},
): NetworkFlightPlan => ({
  flightRules: 'IFR',
  aircraftType: 'A20N',
  departure: 'LFPG',
  arrival: 'EGLL',
  alternate: 'EGKK',
  cruiseAltitude: '35000',
  cruiseTasKt: 450,
  route: 'OPALE UL610 LAM',
  remarks: 'PBN/A1B1 /V/',
  assignedSquawk: '4721',
  departureTime: '1800',
  enrouteTime: '0105',
  fuelTime: '0300',
  revision: 1,
  ...overrides,
});

export const sampleNetworkPilot = (overrides: Partial<NetworkPilot> = {}): NetworkPilot => ({
  cid: SAMPLE_CID,
  callsign: 'AFR1234',
  server: 'GERMANY',
  pilotRating: 'PPL',
  position: { lat: 49.0097, lon: 2.5479 },
  altitudeFt: 392,
  groundSpeedKt: 0,
  headingTrue: 270,
  transponder: '2000',
  qnhHpa: 1016,
  flightPlan: sampleNetworkFlightPlan(),
  logonAt: timestamp(0),
  ...overrides,
});

export const sampleController = (
  callsign: string,
  facility: NetworkController['facility'],
  frequency = '121.900',
  cid = 900_000,
): NetworkController => ({
  cid,
  callsign,
  facility,
  frequency,
  rating: 'S2',
  info: [],
  logonAt: timestamp(0),
});

/** Paris staffed: LFPG ground to approach, Paris control; one other pilot 20 NM north. */
export function sampleNetworkSnapshot(updatedAt = 0): NetworkSnapshot {
  return {
    updatedAt: timestamp(updatedAt),
    pilots: [
      sampleNetworkPilot(),
      sampleNetworkPilot({
        cid: 2_000_000,
        callsign: 'BAW307',
        position: { lat: 49.34, lon: 2.55 },
        altitudeFt: 11_000,
        groundSpeedKt: 280,
      }),
    ],
    controllers: [
      sampleController('LFPG_GND', 'GND', '121.805'),
      sampleController('LFPG_TWR', 'TWR', '118.650'),
      sampleController('LFPG_APP', 'APP', '121.150'),
      sampleController('LFFF_CTR', 'CTR', '128.105'),
    ],
    atis: [
      {
        cid: 900_001,
        callsign: 'LFPG_ATIS',
        frequency: '128.000',
        code: 'K',
        lines: ['CHARLES DE GAULLE INFORMATION K'],
        logonAt: timestamp(0),
      },
    ],
    prefiles: [],
  };
}

/** LFPG and EGLL, the Paris FIR as a square around the city. */
export const SAMPLE_AIRSPACE: AirspaceReference = {
  airports: [
    {
      icao: 'LFPG',
      name: 'Paris Charles de Gaulle',
      position: { lat: 49.0097, lon: 2.5479 },
      iata: 'CDG',
      pseudo: false,
    },
    {
      icao: 'EGLL',
      name: 'London Heathrow',
      position: { lat: 51.4775, lon: -0.4614 },
      iata: 'LHR',
      pseudo: false,
    },
  ],
  sectors: [{ id: 'LFFF', name: 'Paris', callsignPrefix: null, boundaryId: 'LFFF' }],
  uirs: [],
  boundaries: [
    {
      id: 'LFFF',
      oceanic: false,
      label: { lat: 48.75, lon: 2.33 },
      rings: [
        [
          { lat: 47.5, lon: 0.5 },
          { lat: 47.5, lon: 4.5 },
          { lat: 50, lon: 4.5 },
          { lat: 50, lon: 0.5 },
          { lat: 47.5, lon: 0.5 },
        ],
      ],
    },
  ],
};

/** Scriptable feed: answers with `next` (a snapshot or an error) and counts the calls. */
export class FakeNetworkFeed implements NetworkFeedSource {
  calls = 0;
  next: Result<NetworkSnapshot, NetworkSourceError>;

  constructor(snapshot: NetworkSnapshot = sampleNetworkSnapshot()) {
    this.next = ok(snapshot);
  }

  fail(reason = 'feed down'): void {
    this.next = err({ kind: 'unavailable', reason });
  }

  fetchSnapshot(): Promise<Result<NetworkSnapshot, NetworkSourceError>> {
    this.calls++;
    return Promise.resolve(this.next);
  }
}

export class FakeAirspaceSource implements AirspaceReferenceSource {
  calls = 0;
  constructor(
    private readonly result: Result<AirspaceReference, NetworkSourceError> = ok(SAMPLE_AIRSPACE),
  ) {}

  load(): Promise<Result<AirspaceReference, NetworkSourceError>> {
    this.calls++;
    return Promise.resolve(this.result);
  }
}

export const sampleMember = (cid = SAMPLE_CID): NetworkMember => ({
  cid,
  pilotRating: 'PPL',
  atcRating: 'OBS',
  region: 'EMEA',
  division: 'EUD',
  registeredAt: timestamp(Date.UTC(2015, 0, 1)),
  pilotHours: 812.5,
  atcHours: 0,
});

export class FakeMemberSource implements NetworkMemberSource {
  calls = 0;
  next: Result<NetworkMember, NetworkSourceError> | null = null;

  fetchMember(cid: number): Promise<Result<NetworkMember, NetworkSourceError>> {
    this.calls++;
    return Promise.resolve(this.next ?? ok(sampleMember(cid)));
  }
}

/** Answers with the given reports; stations not in the map have none. */
export class FakeMetarSource implements MetarSource {
  readonly requests: string[][] = [];
  failure: WeatherSourceError | null = null;

  constructor(readonly reports: Map<string, string> = new Map()) {}

  fetchMetars(
    stations: readonly string[],
  ): Promise<Result<ReadonlyMap<string, string>, WeatherSourceError>> {
    this.requests.push([...stations]);
    if (this.failure) return Promise.resolve(err(this.failure));
    const found = new Map<string, string>();
    for (const station of stations) {
      const report = this.reports.get(station);
      if (report !== undefined) found.set(station, report);
    }
    return Promise.resolve(ok(found));
  }
}
