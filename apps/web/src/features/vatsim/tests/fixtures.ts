import type {
  MetarReportDto,
  NetworkMemberDto,
  NetworkStationsDto,
  NetworkStatusDto,
  SystemsDto,
} from '@remote-cockpit/shared';
import { SYSTEMS } from '../../flight-deck/tests/fixtures';

export const NOW = Date.UTC(2026, 10, 21, 19, 0);
export const CID = 1_000_001;

export const STATUS: NetworkStatusDto = {
  state: 'ok',
  updatedAt: NOW,
  fetchedAt: NOW,
  pilots: 4,
  controllers: 6,
  error: null,
  airspace: 'ready',
};

const controller = (
  callsign: string,
  facility: 'DEL' | 'GND' | 'TWR' | 'APP' | 'CTR',
  frequency: string,
) => ({
  callsign,
  facility,
  frequency,
  rating: 'S2',
  info: [],
  logonAt: NOW - 3_600_000,
});

export const STATIONS: NetworkStationsDto = {
  updatedAt: NOW,
  airports: [
    {
      icao: 'LFPG',
      name: 'Paris Charles de Gaulle',
      position: { lat: 49.0097, lon: 2.5479 },
      distanceNm: 0.4,
      controllers: [
        controller('LFPG_GND', 'GND', '121.805'),
        controller('LFPG_TWR', 'TWR', '118.650'),
      ],
      atis: [
        {
          callsign: 'LFPG_D_ATIS',
          frequency: '127.125',
          kind: 'departure',
          code: 'K',
          lines: ['CHARLES DE GAULLE DEPARTURE INFORMATION K', 'DEP RWY 26R 27L'],
          logonAt: NOW - 600_000,
        },
      ],
    },
    {
      icao: 'LFPO',
      name: 'Paris Orly',
      position: { lat: 48.7233, lon: 2.3794 },
      distanceNm: 18,
      controllers: [controller('LFPO_TWR', 'TWR', '118.705')],
      atis: [],
    },
  ],
  enroute: [
    {
      controller: controller('LFFF_CTR', 'CTR', '128.105'),
      sectorName: 'Paris',
      label: { lat: 48.6, lon: 2.4 },
      overhead: true,
      distanceNm: 25,
    },
  ],
};

export const MEMBER: NetworkMemberDto = {
  updatedAt: NOW,
  cid: CID,
  status: 'flying',
  pilot: {
    callsign: 'AFR1234',
    server: 'MOCK',
    pilotRating: 'IR',
    position: { lat: 49.0097, lon: 2.5479 },
    altitudeFt: 392,
    groundSpeedKt: 0,
    headingTrue: 270,
    transponder: '2000',
    qnhHpa: 1016,
    logonAt: NOW - 25 * 60_000,
    flightPlan: {
      flightRules: 'IFR',
      aircraftType: 'A20N',
      departure: 'LFPG',
      arrival: 'EGLL',
      alternate: 'EGKK',
      cruiseAltitude: '35000',
      cruiseTasKt: 450,
      route: 'OPALE1A OPALE UL610 LAM LAM2A',
      remarks: '/V/',
      assignedSquawk: '4721',
      departureTime: '1800',
      enrouteTime: '0105',
      fuelTime: '0300',
      revision: 2,
    },
  },
  prefile: null,
  controller: null,
  profile: {
    pilotRating: 'IR',
    atcRating: 'OBS',
    region: 'EMEA',
    division: 'EUD',
    registeredAt: NOW - 4 * 365 * 86_400_000,
    pilotHours: 812.5,
    atcHours: 0,
  },
};

export const METARS: { reports: MetarReportDto[] } = {
  reports: [
    {
      station: 'LFPG',
      raw: 'LFPG 211830Z 26008KT 9999 FEW030 12/06 Q1016 NOSIG',
      fetchedAt: NOW,
      metar: {
        station: 'LFPG',
        raw: 'LFPG 211830Z 26008KT 9999 FEW030 12/06 Q1016 NOSIG',
        observedAt: NOW - 30 * 60_000,
        automated: false,
        wind: {
          directionDeg: 260,
          speedKt: 8,
          gustKt: null,
          variableFromDeg: null,
          variableToDeg: null,
        },
        visibility: { meters: 10_000, orMore: true },
        cavok: false,
        weather: [],
        clouds: [{ cover: 'FEW', baseFt: 3000, convective: null }],
        temperatureC: 12,
        dewpointC: 6,
        qnhHpa: 1016,
        altimeterInHg: 30,
        ceilingFt: null,
        flightCategory: 'VFR',
        trend: 'NOSIG',
      },
    },
    { station: 'EGLL', raw: null, metar: null, fetchedAt: NOW },
  ],
};

/** The Flight Deck read-back with the given XPDR code and COM1 standby. */
export function systemsWithRadios(
  transponderCode: string,
  standbyKhz = 122_800,
): NonNullable<SystemsDto> {
  return {
    ...SYSTEMS,
    radios: { ...SYSTEMS.radios, com1: { active: 118_650, standby: standbyKhz }, transponderCode },
  };
}
