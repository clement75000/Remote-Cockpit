import type { FlightPlan, FlightPlanAirport } from '../flight-plan/flight-plan';
import type { OfpTransition } from '../flight-plan/ofp';
import { parseMetar, type FlightCategory, type Metar } from '../weather/metar';
import { runwayWind, type RunwayWind } from './wind';

/**
 * Departure and arrival briefings (Phase 12), generated from the OFP and the weather: what the
 * pilot briefs before pushback and before top of descent, and the threats in it. Pure: the
 * caller supplies the live METARs and the time. Advisory only, like everything in the EFB.
 */

/** A METAR as it crosses the wire (plain-number time); the domain `Metar` is assignable. */
export type BriefingMetar = Omit<Metar, 'observedAt'> & { readonly observedAt: number | null };

export type ThreatLevel = 'warning' | 'caution' | 'advisory';

export type ThreatCode =
  | 'noWeather'
  | 'staleWeather'
  | 'convective'
  | 'freezingPrecipitation'
  | 'icing'
  | 'contamination'
  | 'lowVisibility'
  | 'instrumentConditions'
  | 'tailwind'
  | 'crosswind'
  | 'gusts'
  | 'coldTemperature'
  | 'weatherTrend'
  | 'alternateWeather';

export interface BriefingThreat {
  readonly level: ThreatLevel;
  readonly code: ThreatCode;
  readonly message: string;
}

/** `live`: network METAR; `ofp`: the METAR printed in the OFP (older); `none`: neither. */
export type WeatherSource = 'live' | 'ofp' | 'none';

export interface AirportBriefing {
  readonly kind: 'departure' | 'arrival';
  readonly icao: string;
  readonly name: string | null;
  readonly runway: string | null;
  readonly elevationFt: number | null;
  readonly weatherSource: WeatherSource;
  readonly metar: BriefingMetar | null;
  /** Minutes since the observation; `null` without a timed report. */
  readonly metarAgeMin: number | null;
  readonly taf: string | null;
  readonly runwayWind: RunwayWind | null;
  readonly transition: OfpTransition | null;
  /** SID (departure) or STAR (arrival). */
  readonly procedure: string | null;
  readonly approach: string | null;
  /** Departure: initial cruise altitude. Arrival: `null`. */
  readonly cruiseAltitudeFt: number | null;
  /** Planned fuel on board at takeoff (departure) or landing (arrival), kg. */
  readonly fuelKg: number | null;
  /** Arrival only: the alternate and its flight category. */
  readonly alternate: {
    readonly icao: string;
    readonly flightCategory: FlightCategory | null;
  } | null;
  readonly threats: readonly BriefingThreat[];
}

export interface Briefings {
  readonly departure: AirportBriefing;
  readonly arrival: AirportBriefing;
}

export type BriefingPlan = Pick<
  FlightPlan,
  'origin' | 'destination' | 'alternate' | 'sid' | 'star' | 'approach' | 'cruiseAltitudeFt' | 'ofp'
>;

export interface BriefingInput {
  readonly plan: BriefingPlan;
  /** Live METARs by station; a missing or `null` entry falls back to the OFP's. */
  readonly live: ReadonlyMap<string, BriefingMetar | null>;
  readonly now: number;
}

/**
 * Thresholds. Crosswind: the A320 family's demonstrated 38 kt (gust included), caution from 20 kt.
 * Tailwind: the usual 10 kt limit, caution from 3 kt.
 */
export const BRIEFING_LIMITS = {
  crosswindWarningKt: 38,
  crosswindCautionKt: 20,
  tailwindWarningKt: 10,
  tailwindCautionKt: 3,
  gustSpreadKt: 10,
  staleMetarMin: 90,
  lowVisibilityM: 800,
  lowCeilingFt: 200,
} as const;

const CONTAMINANT = /SN|SG|PL|GR|GS|FZ/;
const MOISTURE = /RA|DZ|SN|SG|PL|IC|FG|BR|GR|GS/;

function threatsOf(
  metar: BriefingMetar,
  wind: RunwayWind | null,
  kind: AirportBriefing['kind'],
): BriefingThreat[] {
  const L = BRIEFING_LIMITS;
  const threats: BriefingThreat[] = [];
  const add = (level: ThreatLevel, code: ThreatCode, message: string) =>
    threats.push({ level, code, message });
  const weather = metar.weather.join(' ');

  if (weather.includes('TS') || metar.clouds.some((layer) => layer.convective === 'CB'))
    add('warning', 'convective', 'Thunderstorm or CB reported: windshear and turbulence possible');
  if (weather.includes('FZ'))
    add('warning', 'freezingPrecipitation', 'Freezing precipitation: de-icing and holdover time');
  else if (
    metar.temperatureC !== null &&
    metar.temperatureC <= 10 &&
    (MOISTURE.test(weather) || (metar.visibility !== null && metar.visibility.meters <= 1600))
  )
    add('caution', 'icing', 'Icing conditions (≤ 10 °C with visible moisture): engine anti-ice');
  if (CONTAMINANT.test(weather))
    add('caution', 'contamination', 'Runway may be contaminated: check the runway condition');

  const vis = metar.visibility?.meters ?? null;
  const ceiling = metar.ceilingFt;
  if ((vis !== null && vis < L.lowVisibilityM) || (ceiling !== null && ceiling < L.lowCeilingFt))
    add('warning', 'lowVisibility', 'Low visibility: LVP likely, check CAT II/III minima');
  else if (metar.flightCategory === 'IFR' || metar.flightCategory === 'LIFR')
    add('caution', 'instrumentConditions', `${metar.flightCategory} conditions`);

  if (wind) {
    const tail = -wind.headwindKt;
    if (tail > L.tailwindWarningKt)
      add('warning', 'tailwind', `Tailwind ${String(tail)} kt on ${wind.runway}: above 10 kt`);
    else if (tail >= L.tailwindCautionKt)
      add('caution', 'tailwind', `Tailwind ${String(tail)} kt on ${wind.runway}`);
    const cross = wind.gustCrosswindKt;
    if (cross > L.crosswindWarningKt)
      add('warning', 'crosswind', `Crosswind ${String(cross)} kt: above the demonstrated 38 kt`);
    else if (cross >= L.crosswindCautionKt)
      add('caution', 'crosswind', `Crosswind ${String(cross)} kt on ${wind.runway}`);
  }
  const w = metar.wind;
  if (w && w.gustKt !== null && w.gustKt - w.speedKt >= L.gustSpreadKt)
    add('caution', 'gusts', `Gusts to ${String(w.gustKt)} kt: add the gust increment to VAPP`);

  if (kind === 'arrival' && metar.temperatureC !== null && metar.temperatureC <= 0)
    add('advisory', 'coldTemperature', 'Temperature ≤ 0 °C: apply cold temperature corrections');
  if (metar.trend !== null && metar.trend !== 'NOSIG')
    add('advisory', 'weatherTrend', `Trend: ${metar.trend}`);
  return threats;
}

const LEVEL_ORDER: Record<ThreatLevel, number> = { warning: 0, caution: 1, advisory: 2 };

function pickMetar(
  station: string,
  live: BriefingInput['live'],
  ofpRaw: string | null,
  now: number,
): { metar: BriefingMetar | null; source: WeatherSource } {
  const fromLive = live.get(station);
  if (fromLive) return { metar: fromLive, source: 'live' };
  const fromOfp = ofpRaw ? parseMetar(ofpRaw, now) : null;
  return fromOfp ? { metar: fromOfp, source: 'ofp' } : { metar: null, source: 'none' };
}

function airportBriefing(
  kind: AirportBriefing['kind'],
  airport: FlightPlanAirport,
  input: BriefingInput,
  extra: Pick<
    AirportBriefing,
    'transition' | 'procedure' | 'approach' | 'cruiseAltitudeFt' | 'fuelKg' | 'alternate' | 'taf'
  >,
  ofpMetar: string | null,
): AirportBriefing {
  const { metar, source } = pickMetar(airport.icao, input.live, ofpMetar, input.now);
  const wind = metar?.wind && airport.runway ? runwayWind(airport.runway, metar.wind) : null;
  const metarAgeMin =
    metar?.observedAt === null || metar?.observedAt === undefined
      ? null
      : Math.max(0, Math.round((input.now - metar.observedAt) / 60_000));
  const threats: BriefingThreat[] = [];
  if (!metar)
    threats.push({ level: 'caution', code: 'noWeather', message: 'No METAR for this airport' });
  else {
    if (metarAgeMin !== null && metarAgeMin > BRIEFING_LIMITS.staleMetarMin)
      threats.push({
        level: 'caution',
        code: 'staleWeather',
        message: `METAR is ${String(metarAgeMin)} min old`,
      });
    threats.push(...threatsOf(metar, wind, kind));
  }
  const category = extra.alternate?.flightCategory;
  if (category === 'IFR' || category === 'LIFR')
    threats.push({
      level: 'caution',
      code: 'alternateWeather',
      message: `Alternate ${extra.alternate?.icao ?? ''} is ${category}`,
    });
  return {
    kind,
    icao: airport.icao,
    name: airport.name,
    runway: airport.runway,
    elevationFt: airport.elevationFt,
    weatherSource: source,
    metar,
    metarAgeMin,
    runwayWind: wind,
    ...extra,
    threats: threats.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]),
  };
}

/** Both briefings of a plan. */
export function buildBriefings(input: BriefingInput): Briefings {
  const { plan, now } = input;
  const ofp = plan.ofp;
  const alternate = plan.alternate
    ? {
        icao: plan.alternate.icao,
        flightCategory:
          pickMetar(plan.alternate.icao, input.live, ofp?.alternateWeather.metar ?? null, now).metar
            ?.flightCategory ?? null,
      }
    : null;
  return {
    departure: airportBriefing(
      'departure',
      plan.origin,
      input,
      {
        taf: ofp?.originWeather.taf ?? null,
        transition: ofp?.originTransition ?? null,
        procedure: plan.sid,
        approach: null,
        cruiseAltitudeFt: plan.cruiseAltitudeFt,
        fuelKg: ofp?.fuel.takeoffKg ?? null,
        alternate: null,
      },
      ofp?.originWeather.metar ?? null,
    ),
    arrival: airportBriefing(
      'arrival',
      plan.destination,
      input,
      {
        taf: ofp?.destinationWeather.taf ?? null,
        transition: ofp?.destinationTransition ?? null,
        procedure: plan.star,
        approach: plan.approach,
        cruiseAltitudeFt: null,
        fuelKg: ofp?.fuel.landingKg ?? null,
        alternate,
      },
      ofp?.destinationWeather.metar ?? null,
    ),
  };
}
