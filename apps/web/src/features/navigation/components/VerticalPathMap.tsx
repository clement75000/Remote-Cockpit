import { useId, useRef, useState } from 'react';
import { Caption1, Spinner, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { aviationVars, visuallyHidden } from '@remote-cockpit/ui';
import type { Path3dSlot } from '../../vnav';
import { useVerticalPathMap } from '../hooks/use-vertical-path-map';
import { MapView, type MapViewHandle } from '../map/MapView';
import { MAX_PITCH_3D } from '../models/map-camera';
import { PATH_3D_KEY_WIDTH, Path3dControls } from './Path3dControls';
import { useMovingMapStyles } from './moving-map-styles';

const useStyles = makeStyles({
  // Out of the flow: the page sizes the frame, and the map needs a definite height.
  root: { position: 'absolute', inset: 0, '--rc-map-keys': PATH_3D_KEY_WIDTH },
  top: {
    position: 'absolute',
    top: tokens.spacingVerticalS,
    left: tokens.spacingHorizontalS,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: tokens.spacingVerticalXS,
    pointerEvents: 'none',
  },
  scale: {
    display: 'flex',
    gap: tokens.spacingHorizontalS,
    padding: `${tokens.spacingVerticalXXS} ${tokens.spacingHorizontalS}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground2,
    fontFamily: tokens.fontFamilyMonospace,
    fontWeight: tokens.fontWeightBold,
    fontSize: tokens.fontSizeBase200,
  },
  advisory: { color: aviationVars.avAdvisory },
  srOnly: visuallyHidden,
});

/** The computed vertical path over the map, in 3D (FR-NAV-13, ADR-0025). */
export function VerticalPathMap({ description, onUnavailable }: Path3dSlot) {
  const styles = useStyles();
  const mapStyles = useMovingMapStyles();
  const map = useVerticalPathMap();
  const handle = useRef<MapViewHandle>(null);
  const descriptionId = useId();
  const [baseMapError, setBaseMapError] = useState(false);
  const notice = !map.sample
    ? 'Waiting for aircraft position…'
    : map.stale
      ? 'Position not updating'
      : baseMapError
        ? 'Base map unavailable (offline?)'
        : null;
  return (
    <section
      className={styles.root}
      aria-label="Vertical path in 3D"
      aria-describedby={descriptionId}
    >
      <p id={descriptionId} className={styles.srOnly}>
        {description}
      </p>
      {map.sourcesLoaded ? (
        <MapView
          ref={handle}
          sources={map.sources}
          built={map.built}
          airport={null}
          route={null}
          flightPlan={map.flightPlan}
          coverage={null}
          terrain={map.terrain}
          visibility={map.visibility}
          traffic={null}
          sample={map.sample}
          // The scene turns the map itself; north up would have MapView turn it back.
          orientation="trackUp"
          follow={map.follow}
          initialCamera={map.initialCamera}
          maxPitch={MAX_PITCH_3D}
          extend={map.scene.extend}
          onCameraChange={map.saveCamera}
          onUserMoved={map.onUserMoved}
          onUnsupported={onUnavailable}
          onBaseMapError={() => {
            setBaseMapError(true);
          }}
        />
      ) : (
        <Spinner className={mapStyles.loading} label="Loading map…" />
      )}
      <div className={styles.top}>
        <div className={styles.scale}>
          {map.exaggeration === null ? null : (
            <span>
              <span aria-hidden>VERT ×{map.exaggeration}</span>
              <span className={styles.srOnly}>Vertical scale times {map.exaggeration}</span>
            </span>
          )}
          <span className={styles.advisory}>ADVISORY</span>
        </div>
        {map.terrain ? (
          <Caption1 className={mergeClasses(styles.scale, styles.advisory)}>
            TERRAIN NOT FOR CLEARANCE
          </Caption1>
        ) : null}
        {notice ? (
          <Caption1 className={mapStyles.notice} role="status">
            {notice}
          </Caption1>
        ) : null}
      </div>
      <Path3dControls
        view={map.view}
        onSelectView={map.selectView}
        terrain={map.terrainOn}
        onToggleTerrain={map.toggleTerrain}
        follow={map.follow}
        onRecenter={map.recenter}
        onZoomIn={() => handle.current?.zoomIn()}
        onZoomOut={() => handle.current?.zoomOut()}
      />
    </section>
  );
}
