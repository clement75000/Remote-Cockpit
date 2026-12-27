import { useCallback, useEffect, useMemo, useState } from 'react';
import { STALE_AFTER_MS, feet, feetToMeters } from '@remote-cockpit/domain';
import type { MapTileSourceDto } from '@remote-cockpit/shared';
import { useMapSources, useMapTerrain } from '../../../shared/api/use-map-sources';
import { useNow } from '../../../shared/hooks/use-now';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { useResolvedTheme } from '../../../shared/theme/use-theme';
import { deviationView, useVnav } from '../../vnav';
import { createPath3dScene } from '../map/path-3d-scene';
import { ALL_LAYERS_VISIBLE } from '../models/map-layers';
import { buildPath3d } from '../models/path-3d';
import type { VnavMark } from '../models/path-3d-picture';
import type { Exaggeration } from '../models/vertical-exaggeration';
import type { View3d } from '../models/view-3d';
import { useMapViewStore, type MapCamera } from '../state/map-view-store';
import { useFlightPlan, useFlightPlanProgress } from './use-flight-plan';
import { useOwnshipSample } from './use-ownship-sample';

const NO_SOURCES: readonly MapTileSourceDto[] = [];

/** The status in the scene's terms; `null` without a live one for this plan. */
function useVnavMark(): {
  readonly profile: ReturnType<typeof useVnav>['profile'];
  readonly mark: VnavMark | null;
} {
  const { profile, status, stale } = useVnav();
  const live = stale ? null : status;
  const mark = useMemo(() => {
    if (!live) return null;
    const { text, unit, tone } = deviationView(live.verticalDeviationFt);
    return {
      pathAltitude: feetToMeters(feet(live.profileAltitudeFt)),
      distanceNm: live.distanceFromOriginNm,
      label: `${text} ${unit}`,
      caution: tone === 'caution',
    };
  }, [live]);
  return { profile, mark };
}

/** Everything the 3D vertical path needs; VerticalPathMap stays presentational. */
export function useVerticalPathMap() {
  const sources = useMapSources();
  const built = useResolvedTheme();
  const sample = useOwnshipSample();
  const basemap = usePreferencesStore((s) => s.mapLayers.basemap);
  const follow = useMapViewStore((s) => s.views.vnav.follow);
  const dispatchFollow = useMapViewStore((s) => s.dispatchFollow);
  const saveViewCamera = useMapViewStore((s) => s.saveCamera);
  const view = useMapViewStore((s) => s.view3d);
  const setView3d = useMapViewStore((s) => s.setView3d);
  const now = useNow(1_000);

  const plan = useFlightPlan().data ?? null;
  const progress = useFlightPlanProgress();
  const activeLegIndex = plan && progress?.planId === plan.id ? progress.activeLegIndex : null;
  const { profile, mark } = useVnavMark();
  // A new plan and its profile arrive one after the other: never one with the other's distances.
  const path = useMemo(
    () => (plan && profile?.planId === plan.id ? buildPath3d(plan, profile) : null),
    [plan, profile],
  );
  const flightPlan = useMemo(
    () => (plan ? { plan, activeLegIndex, idents: false } : null),
    [plan, activeLegIndex],
  );
  // Altitudes in the air, the route and the base map on the ground, nothing else.
  const visibility = useMemo(() => ({ ...ALL_LAYERS_VISIBLE, basemap }), [basemap]);

  // Read once, as the map does (see `useMovingMap`).
  const [initialCamera] = useState(() => useMapViewStore.getState().views.vnav.camera);
  const [exaggeration, setExaggeration] = useState<Exaggeration | null>(null);
  const [scene] = useState(() =>
    createPath3dScene({
      view,
      restored: initialCamera !== null,
      lookAt: feetToMeters(sample?.altitudeFt ?? feet(0)),
      onExaggeration: setExaggeration,
    }),
  );
  const offered = useMapTerrain().data ?? null;
  const terrainOn = usePreferencesStore((s) => s.vnavTerrain);
  const setVnavTerrain = usePreferencesStore((s) => s.setVnavTerrain);
  const terrain = useMemo(
    () => (offered && terrainOn ? { source: offered, exaggeration: scene.exaggeration } : null),
    [offered, terrainOn, scene],
  );
  useEffect(() => {
    scene.setPath(path, built);
  }, [scene, path, built]);
  useEffect(() => {
    scene.setVnav(path ? mark : null);
  }, [scene, path, mark]);

  const saveCamera = useCallback(
    (camera: MapCamera) => {
      saveViewCamera('vnav', camera);
    },
    [saveViewCamera],
  );
  return {
    scene,
    exaggeration,
    sources: sources.data ?? NO_SOURCES,
    sourcesLoaded: sources.isSuccess || sources.isError,
    built,
    flightPlan,
    visibility,
    terrain,
    /** `null` when the server offers no terrain: there is nothing to switch. */
    terrainOn: offered ? terrainOn : null,
    toggleTerrain: () => {
      setVnavTerrain(!terrainOn);
    },
    sample,
    stale: sample !== null && now - sample.receivedAt > STALE_AFTER_MS,
    follow,
    initialCamera,
    saveCamera,
    view,
    /** Also returns to the aircraft: a view is a way to look at it. */
    selectView: (next: View3d) => {
      setView3d(next);
      dispatchFollow('vnav', { type: 'recenter' });
      scene.setView(next);
    },
    onUserMoved: () => {
      dispatchFollow('vnav', { type: 'userMoved' });
    },
    recenter: () => {
      dispatchFollow('vnav', { type: 'recenter' });
    },
  };
}
