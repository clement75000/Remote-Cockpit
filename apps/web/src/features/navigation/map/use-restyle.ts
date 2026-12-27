import { useEffect, useRef, type RefObject } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { buildMapStyle } from '../models/map-style';
import type { LatestProps, MapStyleInputs } from './map-view-props';

/**
 * Theme, tile source or airport changed: restyle in place (MapLibre diffs the style against the
 * live map). The map was created with the initial style, so only later changes are applied.
 * The traffic is drawn by the frame loop; the style carries what it shows now, so the diff
 * leaves it untouched instead of blanking it.
 */
export function useRestyle(
  mapRef: RefObject<MapLibreMap | null>,
  latest: LatestProps,
  inputs: MapStyleInputs,
): void {
  const { sources, built, airport, route, flightPlan, coverage, visibility } = inputs;
  const terrain = inputs.terrain ?? null;
  const appliedStyle = useRef({
    sources,
    built,
    airport,
    route,
    flightPlan,
    coverage,
    terrain,
    visibility,
  });
  useEffect(() => {
    const applied = appliedStyle.current;
    if (
      applied.sources === sources &&
      applied.built === built &&
      applied.airport === airport &&
      applied.route === route &&
      applied.flightPlan === flightPlan &&
      applied.coverage === coverage &&
      applied.terrain === terrain &&
      applied.visibility === visibility
    )
      return;
    const content = { airport, route, flightPlan, coverage, terrain, visibility };
    appliedStyle.current = { sources, built, ...content };
    const { traffic } = latest.current;
    mapRef.current?.setStyle(buildMapStyle(sources, built, { ...content, traffic }));
  }, [mapRef, latest, sources, built, airport, route, flightPlan, coverage, terrain, visibility]);
}
