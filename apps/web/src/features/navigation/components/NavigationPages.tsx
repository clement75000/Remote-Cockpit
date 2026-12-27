import { Suspense, lazy } from 'react';
import { Spinner, makeStyles, tokens } from '@fluentui/react-components';
import { BottomSheet } from '@remote-cockpit/ui';
import { MEDIA, useMediaQuery } from '../../../shared/hooks/use-media-query';
import { useTaxiRouteStore } from '../state/taxi-route-store';
import { VnavPage } from '../../vnav';
import { useFlightPlan } from '../hooks/use-flight-plan';
import { AirportPanel } from './AirportPanel';
import { FlightPlanPanel } from './FlightPlanPanel';
import { MovingMap } from './MovingMap';
import { TaxiPanel } from './TaxiPanel';

// With MapLibre: loaded only when the pilot opens the 3D view (NFR-08).
const VerticalPathMap = lazy(() =>
  import('./VerticalPathMap').then((m) => ({ default: m.VerticalPathMap })),
);

/**
 * Navigation pages, each one touch away in its section (docs/architecture/17 §3): MAP, F-PLN and
 * VNAV in Flight (the in-flight loop with the FCU), TAXI and INFO in Airport.
 */
const useStyles = makeStyles({
  /** Map page: the map fills the page. */
  // A landscape phone leaves ~230 px under the strip: the floor stays below that.
  fill: { height: '100%', minHeight: '200px' },
  /** Taxi page: controls beside the map on landscape, below a large map on portrait. */
  taxi: {
    display: 'grid',
    gap: tokens.spacingHorizontalM,
    height: '100%',
    gridTemplateRows: 'minmax(240px, 58dvh) auto',
    gridTemplateColumns: 'minmax(0, 1fr)',
    '@media (min-width: 1100px)': {
      gridTemplateRows: '100%',
      gridTemplateColumns: 'minmax(320px, 400px) minmax(0, 1fr)',
    },
    // Landscape phones: side by side, the map keeps the full (short) height.
    '@media (max-height: 499px) and (orientation: landscape)': {
      gridTemplateRows: '100%',
      gridTemplateColumns: 'minmax(240px, 300px) minmax(0, 1fr)',
    },
  },
  taxiSide: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    minHeight: 0,
    overflowY: 'auto',
    '@media (min-width: 1100px), (max-height: 499px) and (orientation: landscape)': { order: -1 },
  },
  info: { maxWidth: '720px' },
  // The sheet's peek row is 96 px: the map keys sit above it.
  phone: { position: 'relative', height: '100%', '--rc-map-bottom': '112px' },
});

/** Flight › MAP: the moving map, full height (what the pilot watches in flight). */
export function MapPage() {
  const styles = useStyles();
  return <MovingMap className={styles.fill} viewId="map" />;
}

/** Flight › F-PLN: the flight plan, like the MCDU F-PLN page. */
export function PlanPage() {
  return <FlightPlanPanel fill />;
}

/** Flight › VNAV: the computed vertical profile and descent advisor (advisory). */
export function VnavRoutePage() {
  const plan = useFlightPlan().data ?? null;
  return (
    <VnavPage
      hasPlan={plan !== null}
      renderPath3d={(slot) => (
        <Suspense fallback={<Spinner label="Loading map…" />}>
          <VerticalPathMap {...slot} />
        </Suspense>
      )}
    />
  );
}

/**
 * Airport › TAXI: the airport map with the clearance and the route. On phones the map fills the
 * screen and the clearance lives in a bottom sheet (docs/architecture/17 §8.4.3).
 */
export function TaxiPage() {
  const styles = useStyles();
  const phone = useMediaQuery(MEDIA.phone);
  const route = useTaxiRouteStore((s) => s.active?.route ?? null);
  if (phone)
    return (
      <div className={styles.phone}>
        <MovingMap className={styles.fill} viewId="taxi" />
        <BottomSheet
          title="TAXI"
          summary={
            route ? `${route.readback} · ${(route.lengthM / 1000).toFixed(1)} km` : 'No clearance'
          }
        >
          <TaxiPanel />
          <AirportPanel />
        </BottomSheet>
      </div>
    );
  return (
    <div className={styles.taxi}>
      <MovingMap className={styles.fill} viewId="taxi" />
      <div className={styles.taxiSide}>
        <TaxiPanel />
        <AirportPanel />
      </div>
    </div>
  );
}

/** Airport › INFO: which airport, its runways and facts, without the map. */
export function AirportInfoPage() {
  const styles = useStyles();
  return (
    <div className={styles.info}>
      <AirportPanel />
    </div>
  );
}
