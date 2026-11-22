import { describe, expect, it } from 'vitest';
import type { FlightPlanAirport } from '../flight-plan/flight-plan';
import type { Ofp } from '../flight-plan/ofp';
import { parseMetar } from '../weather/metar';
import { buildBriefings, type BriefingMetar, type BriefingPlan } from './briefing';
import { runwayHeadingDeg, runwayWind } from './wind';

const NOW = Date.UTC(2026, 10, 22, 12, 0);

const airport = (icao: string, runway: string | null): FlightPlanAirport => ({
  icao,
  name: icao,
  position: { lat: 0, lon: 0 },
  runway,
  runwayThreshold: null,
  elevationFt: 100,
});

const OFP: Ofp = {
  aircraftIcao: 'A20N',
  registration: 'F-HBNA',
  costIndex: 30,
  avgWindComponentKt: -12,
  airDistanceNm: 230,
  enrouteTimeMin: 55,
  scheduledOut: null,
  scheduledIn: null,
  fuel: {
    blockKg: 6000,
    taxiKg: 200,
    tripKg: 2800,
    contingencyKg: 140,
    alternateKg: 900,
    finalReserveKg: 1100,
    extraKg: 860,
    minTakeoffKg: 4940,
    takeoffKg: 5800,
    landingKg: 3000,
  },
  weights: {
    zeroFuelKg: 60000,
    maxZeroFuelKg: 64300,
    takeoffKg: 65800,
    maxTakeoffKg: 79000,
    landingKg: 63000,
    maxLandingKg: 67400,
  },
  originTransition: { altitudeFt: 5000, levelFt: 7000 },
  destinationTransition: { altitudeFt: 6000, levelFt: 7000 },
  originWeather: { metar: 'LFPG 221100Z 27010KT 9999 FEW030 15/08 Q1015 NOSIG', taf: 'TAF LFPG' },
  destinationWeather: { metar: 'EGLL 221100Z 09012KT 9999 BKN040 12/06 Q1012', taf: null },
  alternateWeather: { metar: 'EGKK 221100Z 22005KT 2000 BR OVC004 08/07 Q1012', taf: null },
};

const PLAN: BriefingPlan = {
  origin: airport('LFPG', '27L'),
  destination: airport('EGLL', '27R'),
  alternate: airport('EGKK', '26L'),
  sid: 'OPAL5A',
  star: 'BIG1E',
  approach: 'ILS27R',
  cruiseAltitudeFt: 35000,
  ofp: OFP,
};

const metar = (raw: string): BriefingMetar => {
  const parsed = parseMetar(raw, NOW);
  if (!parsed) throw new Error('bad metar');
  return parsed;
};
const codes = (threats: readonly { code: string }[]) => threats.map((t) => t.code);

describe('runway wind', () => {
  it('reads the heading from the designator', () => {
    expect(runwayHeadingDeg('27L')).toBe(270);
    expect(runwayHeadingDeg('9')).toBe(90);
    expect(runwayHeadingDeg('36')).toBe(360);
    expect(runwayHeadingDeg('37')).toBeNull();
    expect(runwayHeadingDeg('H1')).toBeNull();
    expect(runwayWind('XX', { directionDeg: 0, speedKt: 5, gustKt: null })).toBeNull();
  });

  it('splits the wind into head and cross components', () => {
    expect(runwayWind('27', { directionDeg: 300, speedKt: 20, gustKt: 30 })).toEqual({
      runway: '27',
      headingDeg: 270,
      headwindKt: 17,
      crosswindKt: 10,
      gustCrosswindKt: 15,
      from: 'right',
      variable: false,
    });
    expect(runwayWind('27', { directionDeg: 90, speedKt: 10, gustKt: null })).toMatchObject({
      headwindKt: -10,
      crosswindKt: 0,
      from: null,
    });
    expect(runwayWind('09', { directionDeg: 45, speedKt: 10, gustKt: null })?.from).toBe('left');
  });

  it('counts variable wind as full crosswind', () => {
    expect(runwayWind('27', { directionDeg: null, speedKt: 4, gustKt: null })).toMatchObject({
      crosswindKt: 4,
      variable: true,
    });
  });
});

describe('buildBriefings', () => {
  it('falls back to the OFP weather and fills both briefings', () => {
    const { departure, arrival } = buildBriefings({ plan: PLAN, live: new Map(), now: NOW });
    expect(departure).toMatchObject({
      icao: 'LFPG',
      runway: '27L',
      weatherSource: 'ofp',
      metarAgeMin: 60,
      taf: 'TAF LFPG',
      procedure: 'OPAL5A',
      cruiseAltitudeFt: 35000,
      fuelKg: 5800,
      transition: { altitudeFt: 5000 },
      runwayWind: { headwindKt: 10, crosswindKt: 0 },
    });
    expect(departure.threats).toEqual([]);
    expect(arrival).toMatchObject({
      procedure: 'BIG1E',
      approach: 'ILS27R',
      fuelKg: 3000,
      alternate: { icao: 'EGKK', flightCategory: 'LIFR' },
    });
    // 090/12 on 27R: 12 kt tailwind, and the alternate is in LIFR.
    expect(codes(arrival.threats)).toEqual(['tailwind', 'alternateWeather']);
    expect(arrival.threats[0]?.level).toBe('warning');
  });

  it('prefers the live METAR and flags its threats', () => {
    const live = new Map([
      ['LFPG', metar('LFPG 221130Z 32025G40KT 0600 +TSRA FZFG BKN001CB M02/M03 Q0998 TEMPO 3000')],
    ]);
    const { departure } = buildBriefings({ plan: PLAN, live, now: NOW });
    expect(departure.weatherSource).toBe('live');
    expect(codes(departure.threats)).toEqual([
      'convective',
      'freezingPrecipitation',
      'lowVisibility',
      'contamination',
      'crosswind',
      'gusts',
      'weatherTrend',
    ]);
  });

  it('flags icing, IFR, cold temperature, moderate wind and stale or missing reports', () => {
    const live = new Map([
      ['EGLL', metar('EGLL 220900Z 21030KT 2500 -RA OVC006 M01/M02 Q1001')],
      ['LFPG', null],
    ]);
    const { arrival } = buildBriefings({
      plan: { ...PLAN, ofp: null, alternate: null },
      live,
      now: NOW,
    });
    expect(codes(arrival.threats)).toEqual([
      'staleWeather',
      'icing',
      'instrumentConditions',
      'crosswind',
      'coldTemperature',
    ]);
    const { departure } = buildBriefings({ plan: { ...PLAN, ofp: null }, live, now: NOW });
    expect(departure).toMatchObject({ weatherSource: 'none', metar: null, fuelKg: null });
    expect(codes(departure.threats)).toEqual(['noWeather']);
  });

  it('cautions on a light tailwind and skips the wind without a runway', () => {
    const live = new Map([['LFPG', metar('LFPG 221130Z 09005KT CAVOK 20/10 Q1020')]]);
    const withRunway = buildBriefings({ plan: PLAN, live, now: NOW }).departure;
    expect(withRunway.threats.map((t) => [t.code, t.level])).toEqual([['tailwind', 'caution']]);
    const noRunway = buildBriefings({
      plan: { ...PLAN, origin: airport('LFPG', null) },
      live,
      now: NOW,
    }).departure;
    expect(noRunway.runwayWind).toBeNull();
  });
});
