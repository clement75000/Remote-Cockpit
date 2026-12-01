import { Caption1, Spinner, mergeClasses } from '@fluentui/react-components';
import { Suspense, lazy, useRef, useState } from 'react';
import { ValueReadout } from '@remote-cockpit/ui';
import { formatHeading, formatSpeed } from '../../../shared/format/aviation-format';
import { useMovingMap } from '../hooks/use-moving-map';
import { useTaxiAlertSync } from '../hooks/use-taxi-alert-sync';
import { taxiTooFast } from '../models/map-camera';
import type { MapViewHandle } from '../map/MapView';
import type { MapViewId } from '../state/map-view-store';
import { MapControls } from './MapControls';
import { TaxiAlerts } from './TaxiAlerts';
import { useMovingMapStyles } from './moving-map-styles';

const NO_ALERTS: readonly [] = [];

// MapLibre is large: load it only when the moving map is shown (NFR-08).
const MapView = lazy(() => import('../map/MapView').then((m) => ({ default: m.MapView })));

/** Moving map (FR-NAV-01/02): own-ship, track vector, GS/TRK, north-up/track-up, auto-centre. */
/** `className` lets a page size the map (e.g. full height); otherwise ~62 % of the viewport. */
/** `viewId`: which page's remembered view (camera, follow) this map restores and updates. */
export function MovingMap({
  className,
  viewId = 'map',
}: { readonly className?: string; readonly viewId?: MapViewId } = {}) {
  const styles = useMovingMapStyles();
  const map = useMovingMap(viewId);
  useTaxiAlertSync(map.stale ? NO_ALERTS : map.alerts);
  const handle = useRef<MapViewHandle>(null);
  const [baseMapError, setBaseMapError] = useState(false);
  const centrelineOffset = map.location?.offsetM ?? null;
  const notice = !map.sample
    ? 'Waiting for aircraft position…'
    : map.stale
      ? 'Position not updating'
      : baseMapError
        ? 'Base map unavailable (offline?)'
        : null;

  return (
    <section className={mergeClasses(styles.frame, className)} aria-label="Moving map">
      {map.sourcesLoaded ? (
        <Suspense fallback={<Spinner className={styles.loading} label="Loading map…" />}>
          <MapView
            ref={handle}
            sources={map.sources}
            built={map.built}
            airport={map.airport}
            route={map.route}
            flightPlan={map.flightPlan}
            coverage={map.coverage}
            visibility={map.layers}
            traffic={map.traffic}
            sample={map.sample}
            orientation={map.orientation}
            follow={map.follow}
            initialCamera={map.initialCamera}
            onCameraChange={map.saveCamera}
            onUserMoved={map.onUserMoved}
            onBaseMapError={() => {
              setBaseMapError(true);
            }}
          />
        </Suspense>
      ) : (
        <Spinner className={styles.loading} label="Loading map…" />
      )}
      <div className={styles.topBar}>
        <div className={styles.data}>
          <ValueReadout
            dense
            label="GS"
            accessibleLabel="Ground speed"
            value={map.sample ? formatSpeed(map.sample.groundSpeed) : null}
            unit="kt"
            accessibleUnit="knots"
            stale={map.stale}
            caution={map.sample ? taxiTooFast(map.sample.onGround, map.sample.groundSpeed) : false}
          />
          <ValueReadout
            dense
            label="TRK"
            accessibleLabel="Track true"
            value={map.sample ? formatHeading(map.sample.track) : null}
            unit="°T"
            accessibleUnit="degrees true"
            stale={map.stale}
          />
          {map.airport ? (
            <>
              <ValueReadout
                dense
                label="POS"
                accessibleLabel="Position on airport"
                value={map.location?.short ?? 'OFF AIRPORT'}
                stale={map.stale}
              />
              {centrelineOffset !== null ? (
                <ValueReadout
                  dense
                  label="CL"
                  accessibleLabel="Distance from centreline"
                  value={centrelineOffset.toFixed(1)}
                  unit="m"
                  accessibleUnit="metres"
                  stale={map.stale}
                />
              ) : null}
            </>
          ) : null}
          {!map.progress && map.planProgress && map.nextWaypoint ? (
            <>
              <ValueReadout
                dense
                label="WPT"
                accessibleLabel="Next waypoint"
                value={map.nextWaypoint}
                stale={map.stale}
              />
              <ValueReadout
                dense
                label="DIST"
                accessibleLabel="Distance to next waypoint"
                value={map.planProgress.distanceToNextNm.toFixed(1)}
                unit="NM"
                accessibleUnit="nautical miles"
                stale={map.stale}
              />
            </>
          ) : null}
          {map.progress ? (
            <>
              <ValueReadout
                dense
                label="RMN"
                accessibleLabel="Remaining taxi distance"
                value={String(map.progress.remainingM)}
                unit="m"
                accessibleUnit="metres"
                stale={map.stale}
              />
              <ValueReadout
                dense
                label="NEXT"
                accessibleLabel="Next taxiway"
                value={
                  map.progress.nextLeg ?? (map.route?.limit.kind === 'stand' ? 'STAND' : 'HOLD')
                }
                stale={map.stale}
              />
            </>
          ) : null}
        </div>
        <div className={styles.overlayTop}>
          {notice ? (
            <Caption1 className={styles.notice} role="status">
              {notice}
            </Caption1>
          ) : null}
          <TaxiAlerts alerts={map.stale ? [] : map.alerts} />
        </div>
      </div>
      <MapControls
        orientation={map.orientation}
        onToggleOrientation={map.toggleOrientation}
        follow={map.follow}
        onRecenter={map.recenter}
        onZoomIn={() => handle.current?.zoomIn()}
        onZoomOut={() => handle.current?.zoomOut()}
        onZoomTo={(zoom) => handle.current?.zoomTo(zoom)}
        presets={map.airport !== null}
        layers={map.layers}
        onLayerChange={map.setLayerVisible}
      />
    </section>
  );
}
