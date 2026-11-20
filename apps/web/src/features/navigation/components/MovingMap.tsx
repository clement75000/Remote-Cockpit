import { Caption1, Spinner, makeStyles, tokens } from '@fluentui/react-components';
import { Suspense, lazy, useRef, useState } from 'react';
import { ValueReadout } from '@remote-cockpit/ui';
import { formatHeading, formatSpeed } from '../../../shared/format/aviation-format';
import { useMovingMap } from '../hooks/use-moving-map';
import type { MapViewHandle } from '../map/MapView';
import { MapControls } from './MapControls';

// MapLibre is large: load it only when the moving map is shown (NFR-08).
const MapView = lazy(() => import('../map/MapView').then((m) => ({ default: m.MapView })));

const useStyles = makeStyles({
  frame: {
    position: 'relative',
    height: 'clamp(320px, 62vh, 900px)',
    borderRadius: tokens.borderRadiusLarge,
    overflow: 'hidden',
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground1,
  },
  data: {
    position: 'absolute',
    left: tokens.spacingHorizontalM,
    bottom: tokens.spacingVerticalXXL,
    display: 'flex',
    gap: tokens.spacingHorizontalL,
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground2,
    boxShadow: tokens.shadow8,
  },
  notice: {
    position: 'absolute',
    top: tokens.spacingVerticalM,
    left: tokens.spacingHorizontalM,
    padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalS}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground2,
  },
  loading: { width: '100%', height: '100%', display: 'grid', placeItems: 'center' },
});

/** Moving map (FR-NAV-01/02): own-ship, track vector, GS/TRK, north-up/track-up, auto-centre. */
export function MovingMap() {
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
    <section className={styles.frame} aria-label="Moving map">
      {map.sourcesLoaded ? (
        <Suspense fallback={<Spinner className={styles.loading} label="Loading map…" />}>
          <MapView
            ref={handle}
            sources={map.sources}
            built={map.built}
            airport={map.airport}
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
      {notice ? (
        <Caption1 className={styles.notice} role="status">
          {notice}
        </Caption1>
      ) : null}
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
      </div>
      <MapControls
        orientation={map.orientation}
        onToggleOrientation={map.toggleOrientation}
        follow={map.follow}
        onRecenter={map.recenter}
        onZoomIn={() => handle.current?.zoomIn()}
        onZoomOut={() => handle.current?.zoomOut()}
      />
    </section>
  );
}
