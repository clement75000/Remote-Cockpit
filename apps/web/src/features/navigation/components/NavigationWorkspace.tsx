import { Title3, makeStyles, mergeClasses, shorthands, tokens } from '@fluentui/react-components';
import { NavLink, Navigate, Route, Routes } from 'react-router';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { VnavPage } from '../../vnav';
import { useFlightPlan } from '../hooks/use-flight-plan';
import { AirportPanel } from './AirportPanel';
import { FlightPlanPanel } from './FlightPlanPanel';
import { MovingMap } from './MovingMap';
import { TaxiPanel } from './TaxiPanel';

/**
 * Navigation workspace, organised for flying: each task has its own page, reachable with one
 * touch, instead of panels stacked on one scrolling page.
 * - MAP: the moving map, full height (default, what the pilot watches in flight);
 * - TAXI: airport and clearance beside the map, to prepare and follow a taxi;
 * - F-PLN: the flight plan, like the MCDU F-PLN page;
 * - VNAV: the computed vertical profile and descent advisor (advisory).
 */
export const NAVIGATION_PAGES = [
  { path: 'map', label: 'MAP', title: 'Moving map' },
  { path: 'taxi', label: 'TAXI', title: 'Taxi: airport and clearance' },
  { path: 'plan', label: 'F-PLN', title: 'Flight plan' },
  { path: 'vnav', label: 'VNAV', title: 'Vertical profile and descent advisor (advisory)' },
] as const;

/**
 * Absolute on purpose: this workspace is mounted under the splat route `navigation/*`, where
 * relative paths resolve against the whole URL (splat included). A relative `to="taxi"` from
 * `/navigation/map` led to `/navigation/map/taxi`, and the catch-all redirect then appended `map`
 * forever, freezing the browser.
 */
const BASE = '/navigation';
const pageUrl = (path: string) => `${BASE}/${path}`;

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS, height: '100%' },
  header: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: tokens.spacingHorizontalL,
  },
  tabs: { display: 'flex', gap: tokens.spacingHorizontalXS },
  tab: {
    display: 'grid',
    placeItems: 'center',
    minWidth: '88px',
    minHeight: touchTarget.standard,
    paddingInline: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusMedium,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    color: tokens.colorNeutralForeground2,
    backgroundColor: tokens.colorNeutralBackground2,
    fontFamily: tokens.fontFamilyMonospace,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.06em',
    textDecorationLine: 'none',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
  active: {
    color: tokens.colorNeutralForeground1,
    backgroundColor: tokens.colorNeutralBackground3,
    ...shorthands.borderColor(aviationVars.avSelected),
  },
  page: { flexGrow: 1, minHeight: 0 },
  /** Map page: the map fills everything below the header. */
  fill: { height: '100%', minHeight: '320px' },
  /** Taxi page: controls beside the map on landscape, below a large map on portrait. */
  taxi: {
    display: 'grid',
    gap: tokens.spacingHorizontalM,
    height: '100%',
    gridTemplateRows: 'minmax(320px, 58vh) auto',
    '@media (min-width: 1100px)': {
      gridTemplateRows: '100%',
      gridTemplateColumns: 'minmax(320px, 420px) 1fr',
    },
  },
  taxiSide: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    minHeight: 0,
    overflowY: 'auto',
    '@media (min-width: 1100px)': { order: -1 },
  },
});

function MapPage() {
  const styles = useStyles();
  return <MovingMap className={styles.fill} />;
}

function TaxiPage() {
  const styles = useStyles();
  return (
    <div className={styles.taxi}>
      <MovingMap className={styles.fill} />
      <div className={styles.taxiSide}>
        <TaxiPanel />
        <AirportPanel />
      </div>
    </div>
  );
}

function VnavRoutePage() {
  const plan = useFlightPlan().data ?? null;
  return <VnavPage hasPlan={plan !== null} />;
}

export function NavigationWorkspace() {
  const styles = useStyles();
  return (
    <section className={styles.root} aria-labelledby="workspace-title">
      <div className={styles.header}>
        <Title3 as="h1" id="workspace-title">
          Navigation
        </Title3>
        <nav className={styles.tabs} aria-label="Navigation pages">
          {NAVIGATION_PAGES.map((page) => (
            <NavLink
              key={page.path}
              to={pageUrl(page.path)}
              title={page.title}
              className={({ isActive }) => mergeClasses(styles.tab, isActive && styles.active)}
            >
              {page.label}
            </NavLink>
          ))}
        </nav>
      </div>
      <div className={styles.page}>
        <Routes>
          <Route index element={<Navigate to={pageUrl('map')} replace />} />
          <Route path="map" element={<MapPage />} />
          <Route path="taxi" element={<TaxiPage />} />
          <Route path="plan" element={<FlightPlanPanel fill />} />
          <Route path="vnav" element={<VnavRoutePage />} />
          <Route path="*" element={<Navigate to={pageUrl('map')} replace />} />
        </Routes>
      </div>
    </section>
  );
}
