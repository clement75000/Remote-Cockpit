import type { RunwayConditionCode } from '@remote-cockpit/performance';
import type { AirportDto, MetarDto } from '@remote-cockpit/shared';
import type { EnvironmentDraft } from './performance-draft';

/** What the flight knows about one end of it: the departure or the arrival. */
export interface FlightEnd {
  readonly icao: string;
  /** Planned runway designator, e.g. "27L". */
  readonly runway: string | null;
  readonly elevationFt: number | null;
  readonly airport: AirportDto | null;
  readonly metar: MetarDto | null;
  /** From the W&B loadsheet or the aircraft. */
  readonly weightKg: number | null;
  readonly weightSource: string | null;
}

export interface Prefill<D> {
  readonly draft: D;
  /** What was filled from where (FR-OPS-06: the inputs used are listed). */
  readonly sources: readonly string[];
}

/** "RW09L", "09L" and "9L" are the same runway. */
const normalize = (designator: string): string =>
  designator
    .trim()
    .toUpperCase()
    .replace(/^RW/, '')
    .replace(/^0+(?=\d)/, '');

/** The planned runway end of an airport layout: its length and true take-off heading. */
export function runwayEndOf(
  airport: AirportDto,
  designator: string,
): { readonly lengthM: number; readonly headingTrue: number } | null {
  const wanted = normalize(designator);
  for (const runway of airport.runways)
    for (const end of runway.ends)
      if (normalize(end.designator) === wanted)
        return { lengthM: Math.round(runway.lengthM), headingTrue: Math.round(end.headingTrue) };
  return null;
}

/** The runway condition a METAR's present weather suggests: rain wet, snow medium. */
export function conditionFromMetar(metar: MetarDto): RunwayConditionCode | null {
  const groups = metar.weather.join(' ');
  if (/SN|SG|PL/.test(groups)) return 3;
  if (/RA|DZ/.test(groups)) return 5;
  return null;
}

/**
 * Fills a draft from the flight: the planned runway's length and heading from the airport
 * layout, the elevation from the plan, the wind, temperature and QNH from the METAR, the weight
 * from the loadsheet. Only what is known is filled; the rest stays as entered.
 */
export function prefillFromFlight<D extends EnvironmentDraft & { readonly weightKg: number }>(
  draft: D,
  flight: FlightEnd,
): Prefill<D> {
  const sources: string[] = [];
  let next: D = {
    ...draft,
    place: flight.runway ? `${flight.icao} ${flight.runway}` : flight.icao,
  };

  const end = flight.airport && flight.runway ? runwayEndOf(flight.airport, flight.runway) : null;
  if (end) {
    next = { ...next, lengthM: end.lengthM, headingTrue: end.headingTrue };
    sources.push(
      `Runway ${flight.runway ?? ''} length and heading: airport data (check the chart)`,
    );
    // The airport data has no declared distances: those typed for another runway don't apply.
    const typed = draft.clearwayM + draft.stopwayM + draft.displacedThresholdM > 0;
    if (next.place !== draft.place && typed) {
      next = { ...next, clearwayM: 0, stopwayM: 0, displacedThresholdM: 0 };
      sources.push('Clearway, stopway, displaced threshold: cleared, not in the airport data');
    }
  }
  const elevation = flight.elevationFt ?? flight.airport?.elevationFt ?? null;
  if (elevation !== null) {
    next = { ...next, elevationFt: Math.round(elevation) };
    sources.push(`Elevation: ${flight.elevationFt !== null ? 'flight plan' : 'airport data'}`);
  }
  const metar = flight.metar;
  if (metar) {
    const wind = metar.wind;
    if (wind)
      next = {
        ...next,
        // Variable wind: taken as a tailwind, the conservative side.
        windDirectionTrue: wind.directionDeg ?? (next.headingTrue + 180) % 360,
        // The steady wind: crediting the gust as headwind would not be conservative.
        windSpeedKt: wind.speedKt,
      };
    if (metar.temperatureC !== null) next = { ...next, oatC: metar.temperatureC };
    if (metar.qnhHpa !== null) next = { ...next, qnhHpa: Math.round(metar.qnhHpa) };
    const condition = conditionFromMetar(metar);
    if (condition !== null) next = { ...next, condition };
    sources.push(
      `Wind (steady), OAT, QNH${condition !== null ? ', runway condition' : ''}: METAR ${metar.station}`,
    );
  }
  if (flight.weightKg !== null) {
    next = { ...next, weightKg: Math.round(flight.weightKg / 100) * 100 };
    sources.push(`Weight: ${flight.weightSource ?? 'loadsheet'}`);
  }
  return { draft: next, sources };
}
