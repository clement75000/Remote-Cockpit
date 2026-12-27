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
  { sources, built, airport, route, flightPlan, coverage, visibility }: MapStyleInputs,
): void {
  const appliedStyle = useRef({ sources, built, airport, route, flightPlan, coverage, visibility });
  useEffect(() => {
    const applied = appliedStyle.current;
    if (
      applied.sources === sources &&
      applied.built === built &&
      applied.airport === airport &&
      applied.route === route &&
      applied.flightPlan === flightPlan &&
      applied.coverage === coverage &&
      applied.visibility === visibility
    )
      return;
    appliedStyle.current = { sources, built, airport, route, flightPlan, coverage, visibility };
    const { traffic } = latest.current;
    mapRef.current?.setStyle(
      buildMapStyle(sources, built, { airport, route, flightPlan, coverage, visibility, traffic }),
    );
  }, [mapRef, latest, sources, built, airport, route, flightPlan, coverage, visibility]);
}
