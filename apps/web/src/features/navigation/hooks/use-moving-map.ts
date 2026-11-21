import { useQuery } from '@tanstack/react-query';
import { useMemo, useReducer } from 'react';
import type { TrafficTarget } from '@remote-cockpit/domain';
import type { MapTileSourceDto } from '@remote-cockpit/shared';
import { queryKeys } from '../../../shared/api/query-keys';
import { STALE_AFTER_MS } from '@remote-cockpit/domain';
import { locateOnAirport, trackTaxiProgress } from '@remote-cockpit/maps';
import { useAircraftState } from '../../../shared/api/use-telemetry-queries';
import { useMapSources } from '../../../shared/api/use-map-sources';
import { useNow } from '../../../shared/hooks/use-now';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { useResolvedTheme } from '../../../shared/theme/use-theme';
import type { MapSample } from '../map/MapView';
import { describeLocation } from '../models/airport-location';
import { describeTaxiAlert } from '../models/taxi-alerts';
import { useTaxiRouteStore } from '../state/taxi-route-store';
import { followReducer } from '../models/map-camera';
import { useAirportMap } from './use-airport-map';
import { useFlightPlan, useFlightPlanProgress } from './use-flight-plan';
import { useVnavMapMarkers } from '../../vnav';

const NO_SOURCES: readonly MapTileSourceDto[] = [];

/** Everything the moving map needs; MovingMap stays purely presentational. */
export function useMovingMap() {
  const state = useAircraftState();
  const sources = useMapSources();
  const built = useResolvedTheme();
  const orientation = usePreferencesStore((s) => s.mapOrientation);
  const setOrientation = usePreferencesStore((s) => s.setMapOrientation);
  const layers = usePreferencesStore((s) => s.mapLayers);
  const setLayerVisible = usePreferencesStore((s) => s.setMapLayerVisible);
  const [follow, dispatch] = useReducer(followReducer, true);
  const now = useNow(1_000);

  const p = state.data?.position;
  const receivedAt = state.dataUpdatedAt;
  const sample = useMemo<MapSample | null>(
    () =>
      p
        ? {
            position: { lat: p.lat, lon: p.lon },
            heading: p.heading,
            track: p.track,
            groundSpeed: p.groundSpeed,
            onGround: p.onGround,
            receivedAt,
          }
        : null,
    [p, receivedAt],
  );

  const fix = useMemo(() => (p ? { lat: p.lat, lon: p.lon, onGround: p.onGround } : null), [p]);
  const airportMap = useAirportMap(fix);
  const airport = airportMap.airport;
  const location = useMemo(
    () =>
      airport && sample
        ? describeLocation(locateOnAirport(airport, sample.position, sample.heading))
        : null,
    [airport, sample],
  );

  // The cleared taxi route applies only while its airport is the one shown.
  const active = useTaxiRouteStore((s) => s.active);
  const route = airport && active?.icao === airport.icao ? active.route : null;
  const progress = useMemo(
    () =>
      route && airport && sample
        ? trackTaxiProgress(route, airport, sample.position, sample.heading)
        : null,
    [route, airport, sample],
  );
  const alerts = useMemo(
    () => (progress ? progress.alerts.map(describeTaxiAlert) : []),
    [progress],
  );

  // Flight plan, with the server's sequencing (only when it refers to this plan).
  const plan = useFlightPlan().data ?? null;
  const planProgress = useFlightPlanProgress();
  const progressForPlan = plan && planProgress?.planId === plan.id ? planProgress : null;
  const activeLegIndex = progressForPlan?.activeLegIndex ?? null;
  // Computed TOC/TOD/BOD of this plan (advisory), beside the FMS T/C and T/D.
  const profileMarkers = useVnavMapMarkers(plan?.id ?? null);
  const flightPlan = useMemo(
    () => (plan ? { plan, activeLegIndex, profileMarkers } : null),
    [plan, activeLegIndex, profileMarkers],
  );
  const nextWaypoint =
    plan && activeLegIndex !== null ? (plan.legs[activeLegIndex]?.to.ident ?? null) : null;

  // Traffic is pushed over the WebSocket only (no REST bootstrap).
  const targets = useQuery({
    queryKey: queryKeys.traffic(),
    queryFn: (): readonly TrafficTarget[] => [],
    staleTime: Infinity,
  }).data;
  const ownAltitudeFt = p ? p.altitudeMsl : null;
  const traffic = useMemo(
    () => (targets && targets.length > 0 ? { targets, ownAltitudeFt } : null),
    [targets, ownAltitudeFt],
  );

  return {
    traffic,
    layers,
    setLayerVisible,
    sample,
    airport,
    location,
    flightPlan,
    planProgress: progressForPlan,
    nextWaypoint,
    route,
    progress,
    alerts,
    stale: sample !== null && now - sample.receivedAt > STALE_AFTER_MS,
    // A stable fallback: a new array on every render would restyle the map at telemetry rate.
    sources: sources.data ?? NO_SOURCES,
    sourcesLoaded: sources.isSuccess || sources.isError,
    built,
    orientation,
    toggleOrientation: () => {
      setOrientation(orientation === 'northUp' ? 'trackUp' : 'northUp');
    },
    follow,
    onUserMoved: () => {
      dispatch({ type: 'userMoved' });
    },
    recenter: () => {
      dispatch({ type: 'recenter' });
    },
  };
}
