import { Caption1, Spinner, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { Suspense, lazy, useRef, useState } from 'react';
import { ValueReadout } from '@remote-cockpit/ui';
import { formatHeading, formatSpeed } from '../../../shared/format/aviation-format';
import { useMovingMap } from '../hooks/use-moving-map';
import type { MapViewHandle } from '../map/MapView';
import { MapControls } from './MapControls';
import { TaxiAlerts } from './TaxiAlerts';

// MapLibre is large: load it only when the moving map is shown (NFR-08).
const MapView = lazy(() => import('../map/MapView').then((m) => ({ default: m.MapView })));

const useStyles = makeStyles({
  frame: {
    position: 'relative',
    height: 'clamp(320px, 62vh, 900px)',
    boxSizing: 'border-box',
    borderRadius: tokens.borderRadiusLarge,
    overflow: 'hidden',
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground1,
  },
  data: {
    position: 'absolute',
    left: tokens.spacingHorizontalM,
    bottom: tokens.spacingVerticalXXL,
    maxWidth: `calc(100% - 2 * ${tokens.spacingHorizontalM} - 64px)`,
    display: 'flex',
    flexWrap: 'wrap',
    columnGap: tokens.spacingHorizontalL,
    rowGap: tokens.spacingVerticalS,
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground2,
    boxShadow: tokens.shadow8,
  },
  overlayTop: {
    position: 'absolute',
    top: tokens.spacingVerticalM,
    left: tokens.spacingHorizontalM,
    // Leave room for the map controls on the right.
    maxWidth: 'calc(100% - 96px)',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: tokens.spacingVerticalXS,
  },
  notice: {
    padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalS}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground2,
  },
  loading: { width: '100%', height: '100%', display: 'grid', placeItems: 'center' },
});

/** Moving map (FR-NAV-01/02): own-ship, track vector, GS/TRK, north-up/track-up, auto-centre. */
/** `className` lets a page size the map (e.g. full height); otherwise ~62 % of the viewport. */
export function MovingMap({ className }: { readonly className?: string } = {}) {
  const styles = useStyles();
  const map = useMovingMap();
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
            onUserMoved={map.onUserMoved}
            onBaseMapError={() => {
              setBaseMapError(true);
            }}
          />
        </Suspense>
      ) : (
        <Spinner className={styles.loading} label="Loading map…" />
      )}
      <div className={styles.overlayTop}>
        {notice ? (
          <Caption1 className={styles.notice} role="status">
            {notice}
          </Caption1>
        ) : null}
        <TaxiAlerts alerts={map.stale ? [] : map.alerts} />
      </div>
      <div className={styles.data}>
        <ValueReadout
          label="GS"
          accessibleLabel="Ground speed"
          value={map.sample ? formatSpeed(map.sample.groundSpeed) : null}
          unit="kt"
          accessibleUnit="knots"
          stale={map.stale}
        />
        <ValueReadout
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
              label="POS"
              accessibleLabel="Position on airport"
              value={map.location?.short ?? 'OFF AIRPORT'}
              stale={map.stale}
            />
            {centrelineOffset !== null ? (
              <ValueReadout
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
              label="WPT"
              accessibleLabel="Next waypoint"
              value={map.nextWaypoint}
              stale={map.stale}
            />
            <ValueReadout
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
              label="RMN"
              accessibleLabel="Remaining taxi distance"
              value={String(map.progress.remainingM)}
              unit="m"
              accessibleUnit="metres"
              stale={map.stale}
            />
            <ValueReadout
              label="NEXT"
              accessibleLabel="Next taxiway"
              value={map.progress.nextLeg ?? (map.route?.limit.kind === 'stand' ? 'STAND' : 'HOLD')}
              stale={map.stale}
            />
          </>
        ) : null}
      </div>
      <MapControls
        orientation={map.orientation}
        onToggleOrientation={map.toggleOrientation}
        follow={map.follow}
        onRecenter={map.recenter}
        onZoomIn={() => handle.current?.zoomIn()}
        onZoomOut={() => handle.current?.zoomOut()}
        layers={map.layers}
        onLayerChange={map.setLayerVisible}
      />
    </section>
  );
}
