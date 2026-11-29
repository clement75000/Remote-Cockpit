import type {
  AirportStationsDto,
  ControllerFacilityDto,
  EnrouteStationDto,
} from '@remote-cockpit/shared';
import { assertNever } from '@remote-cockpit/shared';

/** The station types a pilot filters the ATC list by. `radar` is en-route control (CTR, FSS). */
export type StationType = 'all' | 'atis' | 'DEL' | 'GND' | 'TWR' | 'APP' | 'DEP' | 'radar';

export const STATION_TYPES: readonly { readonly value: StationType; readonly label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'atis', label: 'ATIS' },
  { value: 'DEL', label: 'Delivery' },
  { value: 'GND', label: 'Ground' },
  { value: 'TWR', label: 'Tower' },
  { value: 'APP', label: 'Approach' },
  { value: 'DEP', label: 'Departure' },
  { value: 'radar', label: 'Radar' },
];

export interface StationFilter {
  readonly type: StationType;
  /** Free text matched against ICAO, airport or sector name, callsign and frequency. */
  readonly query: string;
}

export const NO_FILTER: StationFilter = { type: 'all', query: '' };

export function isFiltering(filter: StationFilter): boolean {
  return filter.type !== 'all' || normalise(filter.query) !== '';
}

function normalise(text: string): string {
  return text.trim().toUpperCase();
}

function contains(value: string | null, query: string): boolean {
  return query === '' || (value?.toUpperCase().includes(query) ?? false);
}

function facilityMatches(type: StationType, facility: ControllerFacilityDto): boolean {
  switch (type) {
    case 'all':
      return true;
    case 'atis':
      return false;
    case 'radar':
      return facility === 'CTR' || facility === 'FSS';
    case 'DEL':
    case 'GND':
    case 'TWR':
    case 'APP':
    case 'DEP':
      return facility === type;
    default:
      return assertNever(type);
  }
}

function stationMatches(
  station: { readonly callsign: string; readonly frequency: string },
  query: string,
) {
  return contains(station.callsign, query) || contains(station.frequency, query);
}

/**
 * The airport with only the stations that pass the filter, or `null` when nothing is left. Text
 * that names the airport (ICAO or name) keeps all its stations of the chosen type; with no type
 * chosen, a named airport stays even with nobody online, so the pilot sees it is unstaffed.
 */
export function filterAirport(
  airport: AirportStationsDto,
  filter: StationFilter,
): AirportStationsDto | null {
  const query = normalise(filter.query);
  const named = contains(airport.icao, query) || contains(airport.name, query);
  const keep = (station: { readonly callsign: string; readonly frequency: string }) =>
    named || stationMatches(station, query);
  const controllers = airport.controllers.filter(
    (controller) => facilityMatches(filter.type, controller.facility) && keep(controller),
  );
  const atis = filter.type === 'all' || filter.type === 'atis' ? airport.atis.filter(keep) : [];
  if (controllers.length === 0 && atis.length === 0 && !(named && filter.type === 'all')) {
    return null;
  }
  return { ...airport, controllers, atis };
}

/** En-route sectors that pass the filter (matched on sector name, callsign or frequency). */
export function filterEnroute(
  stations: readonly EnrouteStationDto[],
  filter: StationFilter,
): EnrouteStationDto[] {
  const query = normalise(filter.query);
  return stations.filter(
    (station) =>
      facilityMatches(filter.type, station.controller.facility) &&
      (contains(station.sectorName, query) || stationMatches(station.controller, query)),
  );
}

/** Whether the type filter can show en-route sectors. */
export function showsEnroute(type: StationType): boolean {
  return type === 'all' || type === 'radar';
}

/** Other staffed airports shown around the aircraft. */
export const NEARBY_RADIUS_NM = 150;
const NEARBY_COUNT = 6;
/** A search looks at every staffed airport, not only nearby ones; this caps the result. */
const SEARCH_COUNT = 24;
const ENROUTE_COUNT = 8;

export interface AtcView {
  /** The flight's airports, in flight order. */
  readonly ours: readonly AirportStationsDto[];
  readonly nearby: readonly AirportStationsDto[];
  readonly enroute: readonly EnrouteStationDto[];
  /** En-route sectors that pass the filter, before `allEnroute` trims the list. */
  readonly enrouteTotal: number;
  readonly enrouteLimit: number;
}

export interface AtcViewInput {
  readonly airports: readonly AirportStationsDto[];
  readonly enroute: readonly EnrouteStationDto[];
  /** ICAO codes of the flight's airports, in order. */
  readonly flight: readonly string[];
  readonly hasPosition: boolean;
  readonly filter: StationFilter;
  readonly allEnroute: boolean;
}

function unstaffed(icao: string): AirportStationsDto {
  return { icao, name: null, position: null, distanceNm: null, controllers: [], atis: [] };
}

/** What the ATC page lists for this filter: the flight's airports, nearby or found ones, sectors. */
export function atcView(input: AtcViewInput): AtcView {
  const { filter } = input;
  const filtering = isFiltering(filter);
  const searching = normalise(filter.query) !== '';
  const apply = (airport: AirportStationsDto) =>
    filtering ? filterAirport(airport, filter) : airport;
  const ours = input.flight
    .map((icao) => apply(input.airports.find((a) => a.icao === icao) ?? unstaffed(icao)))
    .filter((airport) => airport !== null);
  const others = input.airports.filter((a) => !input.flight.includes(a.icao));
  const nearby = searching
    ? others
        .map(apply)
        .filter((airport) => airport !== null)
        .slice(0, SEARCH_COUNT)
    : input.hasPosition
      ? others
          .filter((a) => a.distanceNm !== null && a.distanceNm <= NEARBY_RADIUS_NM)
          .map(apply)
          .filter((airport) => airport !== null)
          .filter((a) => a.controllers.length > 0 || (filter.type === 'atis' && a.atis.length > 0))
          .slice(0, NEARBY_COUNT)
      : [];
  const sectors = showsEnroute(filter.type) ? filterEnroute(input.enroute, filter) : [];
  return {
    ours,
    nearby,
    enroute: input.allEnroute ? sectors : sectors.slice(0, ENROUTE_COUNT),
    enrouteTotal: sectors.length,
    enrouteLimit: ENROUTE_COUNT,
  };
}
