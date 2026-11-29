import { describe, expect, it } from 'vitest';
import {
  NO_FILTER,
  atcView,
  filterAirport,
  filterEnroute,
  isFiltering,
  type StationFilter,
} from '../models/station-filter';
import { STATIONS } from './fixtures';

const [LFPG, LFPO] = STATIONS.airports;
if (!LFPG || !LFPO) throw new Error('fixture airports missing');

const view = (filter: StationFilter, flight: readonly string[] = ['LFPG']) =>
  atcView({
    airports: STATIONS.airports,
    enroute: STATIONS.enroute,
    flight,
    hasPosition: true,
    filter,
    allEnroute: false,
  });

describe('station filter', () => {
  it('is off for All with blank text', () => {
    expect(isFiltering(NO_FILTER)).toBe(false);
    expect(isFiltering({ type: 'all', query: '  ' })).toBe(false);
    expect(isFiltering({ type: 'TWR', query: '' })).toBe(true);
  });

  it('keeps only the chosen position type, without ATIS', () => {
    const tower = filterAirport(LFPG, { type: 'TWR', query: '' });
    expect(tower?.controllers.map((c) => c.callsign)).toEqual(['LFPG_TWR']);
    expect(tower?.atis).toEqual([]);
    expect(filterAirport(LFPO, { type: 'GND', query: '' })).toBeNull();
  });

  it('keeps only the ATIS for the ATIS type', () => {
    const atis = filterAirport(LFPG, { type: 'atis', query: '' });
    expect(atis?.controllers).toEqual([]);
    expect(atis?.atis.map((a) => a.callsign)).toEqual(['LFPG_D_ATIS']);
    expect(filterAirport(LFPO, { type: 'atis', query: '' })).toBeNull();
  });

  it('matches the airport ICAO or name, case-insensitively', () => {
    expect(filterAirport(LFPO, { type: 'all', query: 'orly' })?.controllers).toHaveLength(1);
    expect(filterAirport(LFPG, { type: 'all', query: 'lfpg' })?.controllers).toHaveLength(2);
    expect(filterAirport(LFPG, { type: 'all', query: 'heathrow' })).toBeNull();
  });

  it('keeps a named airport with nobody online, for All only', () => {
    const empty = { ...LFPO, controllers: [], atis: [] };
    expect(filterAirport(empty, { type: 'all', query: 'LFPO' })).not.toBeNull();
    expect(filterAirport(empty, { type: 'TWR', query: 'LFPO' })).toBeNull();
  });

  it('matches single stations by callsign or frequency', () => {
    const gnd = filterAirport(LFPG, { type: 'all', query: '121.8' });
    expect(gnd?.controllers.map((c) => c.callsign)).toEqual(['LFPG_GND']);
    expect(gnd?.atis).toEqual([]);
    expect(filterAirport(LFPG, { type: 'all', query: 'D_ATIS' })?.atis).toHaveLength(1);
  });

  it('filters en-route sectors by radar type and sector name', () => {
    expect(filterEnroute(STATIONS.enroute, { type: 'radar', query: 'paris' })).toHaveLength(1);
    expect(filterEnroute(STATIONS.enroute, { type: 'radar', query: 'london' })).toEqual([]);
    expect(filterEnroute(STATIONS.enroute, { type: 'TWR', query: '' })).toEqual([]);
  });
});

describe('ATC view', () => {
  it('lists the flight airports, then staffed airports nearby, unfiltered', () => {
    const all = view(NO_FILTER);
    expect(all.ours.map((a) => a.icao)).toEqual(['LFPG']);
    expect(all.nearby.map((a) => a.icao)).toEqual(['LFPO']);
    expect(all.enroute).toHaveLength(1);
    expect(all.enrouteTotal).toBe(1);
  });

  it('shows an unstaffed flight airport only when not filtering', () => {
    expect(view(NO_FILTER, ['EGLL']).ours.map((a) => a.icao)).toEqual(['EGLL']);
    expect(view({ type: 'TWR', query: '' }, ['EGLL']).ours).toEqual([]);
  });

  it('searches beyond the nearby radius', () => {
    const far = { ...LFPO, icao: 'KJFK', name: 'Kennedy', distanceNm: 3000 };
    const input = {
      airports: [LFPG, far],
      enroute: [],
      flight: [],
      hasPosition: true,
      allEnroute: false,
    };
    expect(atcView({ ...input, filter: NO_FILTER }).nearby.map((a) => a.icao)).toEqual(['LFPG']);
    expect(
      atcView({ ...input, filter: { type: 'all', query: 'kennedy' } }).nearby.map((a) => a.icao),
    ).toEqual(['KJFK']);
  });

  it('lists ATIS-only airports nearby for the ATIS type', () => {
    expect(view({ type: 'atis', query: '' }, []).nearby.map((a) => a.icao)).toEqual(['LFPG']);
  });

  it('lists nothing nearby without a position', () => {
    const none = atcView({
      airports: STATIONS.airports,
      enroute: [],
      flight: [],
      hasPosition: false,
      filter: NO_FILTER,
      allEnroute: false,
    });
    expect(none.nearby).toEqual([]);
  });
});
