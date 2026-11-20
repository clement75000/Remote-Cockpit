import type { GeoPoint } from '@remote-cockpit/domain';
import {
  buildTaxiGraph,
  parseTaxiInstruction,
  resolveTaxiRoute,
  type Airport,
  type AirportDataError,
  type Icao,
  type TaxiGraph,
  type TaxiParseError,
  type TaxiRoute,
  type TaxiRouteError,
} from '@remote-cockpit/maps';
import { err, ok, type Result } from '@remote-cockpit/shared';
import type { AirportMapService } from '../services/airport-map-service';

export type ResolveTaxiRouteError =
  | { readonly kind: 'airport'; readonly error: AirportDataError }
  | { readonly kind: 'instruction'; readonly error: TaxiParseError }
  | { readonly kind: 'route'; readonly error: TaxiRouteError };

export type ResolveTaxiRoute = (
  icao: Icao,
  instruction: string,
  from: GeoPoint,
) => Promise<Result<TaxiRoute, ResolveTaxiRouteError>>;

/**
 * Taxi assistant use case (FR-NAV-05/06): clearance text + aircraft position → cleared route.
 * The taxi graph is built once per airport object and reused for every request.
 */
export function createResolveTaxiRoute(deps: {
  readonly airports: Pick<AirportMapService, 'getAirport'>;
}): ResolveTaxiRoute {
  const graphs = new WeakMap<Airport, TaxiGraph>();
  return async (icao, text, from) => {
    const instruction = parseTaxiInstruction(text);
    if (!instruction.ok) return err({ kind: 'instruction', error: instruction.error });
    const airport = await deps.airports.getAirport(icao);
    if (!airport.ok) return err({ kind: 'airport', error: airport.error });
    const layout = airport.value.airport;
    let graph = graphs.get(layout);
    if (!graph) {
      graph = buildTaxiGraph(layout.taxiways, layout.runways);
      graphs.set(layout, graph);
    }
    const route = resolveTaxiRoute(layout, graph, instruction.value, from);
    return route.ok ? ok(route.value) : err({ kind: 'route', error: route.error });
  };
}
