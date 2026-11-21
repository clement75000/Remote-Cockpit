import { Title3, makeStyles, tokens } from '@fluentui/react-components';
import { Navigate, Route, Routes } from 'react-router';
import { PageTabs } from '../../../shared/components/PageTabs';
import { useCapability } from '../hooks/use-cockpit';
import { visiblePages } from '../models/pages';
import { CabinPage } from './CabinPage';
import { EfisPage } from './EfisPage';
import { EnginesPage } from './EnginesPage';
import { FlightControlsPage } from './FlightControlsPage';
import { FcuPage } from './FcuPage';
import { GroundPage } from './GroundPage';
import { LightingPage } from './LightingPage';
import { OverheadPage } from './OverheadPage';
import { RadiosPage } from './RadiosPage';
import { StatusPage } from './StatusPage';

/** Absolute on purpose: the workspace is mounted under the splat route `flight-deck/*`. */
const BASE = '/flight-deck';
const pageUrl = (path: string) => `${BASE}/${path}`;

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  // The rail already says FLIGHT DECK: the heading is for screen readers, the row for the keys.
  srOnly: {
    position: 'absolute',
    width: '1px',
    height: '1px',
    overflow: 'hidden',
    clipPath: 'inset(50%)',
    whiteSpace: 'nowrap',
  },
});

/**
 * Flight Deck workspace: the aircraft's controls, one task per page (FCU, EFIS, flight controls, overhead,
 * engines, lights, cabin, radios, ground), each one touch away. Every control shows the aircraft's read-back and the
 * fate of the last command sent to it (ADR-0007).
 */
export function FlightDeckWorkspace() {
  const styles = useStyles();
  const can = useCapability();
  const pages = visiblePages(can);
  return (
    <section className={styles.root} aria-labelledby="workspace-title">
      <Title3 as="h1" id="workspace-title" className={styles.srOnly}>
        Flight Deck
      </Title3>
      <PageTabs
        label="Flight Deck pages"
        tabs={pages.map((page) => ({
          to: pageUrl(page.path),
          label: page.label,
          title: page.title,
          ...(page.path === 'fcu' ? { alsoActiveAt: BASE } : {}),
        }))}
      />
      <Routes>
        {/* The FCU is the landing page. Rendered, not redirected: a redirect runs after paint,
            and a tap on another workspace in between would be undone by it. */}
        <Route index element={<FcuPage />} />
        <Route path="fcu" element={<FcuPage />} />
        <Route path="efis" element={<EfisPage />} />
        <Route path="controls" element={<FlightControlsPage />} />
        <Route path="overhead" element={<OverheadPage />} />
        <Route path="engines" element={<EnginesPage />} />
        <Route path="lighting" element={<LightingPage />} />
        <Route path="cabin" element={<CabinPage />} />
        <Route path="radios" element={<RadiosPage />} />
        <Route path="ground" element={<GroundPage />} />
        <Route path="status" element={<StatusPage />} />
        <Route path="*" element={<Navigate to={pageUrl('fcu')} replace />} />
      </Routes>
    </section>
  );
}
