import { Title3, makeStyles, tokens } from '@fluentui/react-components';
import { Navigate, Route, Routes } from 'react-router';
import { PageTabs } from '../../../shared/components/PageTabs';
import { useCapability } from '../hooks/use-cockpit';
import { visiblePages } from '../models/pages';
import { EnginesPage } from './EnginesPage';
import { FcuPage } from './FcuPage';
import { GroundPage } from './GroundPage';
import { LightingPage } from './LightingPage';
import { RadiosPage } from './RadiosPage';
import { StatusPage } from './StatusPage';

/** Absolute on purpose: the workspace is mounted under the splat route `flight-deck/*`. */
const BASE = '/flight-deck';
const pageUrl = (path: string) => `${BASE}/${path}`;

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  header: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: tokens.spacingHorizontalL,
  },
});

/**
 * Flight Deck workspace: the aircraft's controls, one task per page (FCU, engines, lights,
 * radios, ground), each one touch away. Every control shows the aircraft's read-back and the
 * fate of the last command sent to it (ADR-0007).
 */
export function FlightDeckWorkspace() {
  const styles = useStyles();
  const can = useCapability();
  const pages = visiblePages(can);
  return (
    <section className={styles.root} aria-labelledby="workspace-title">
      <div className={styles.header}>
        <Title3 as="h1" id="workspace-title">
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
      </div>
      <Routes>
        {/* The FCU is the landing page. Rendered, not redirected: a redirect runs after paint,
            and a tap on another workspace in between would be undone by it. */}
        <Route index element={<FcuPage />} />
        <Route path="fcu" element={<FcuPage />} />
        <Route path="engines" element={<EnginesPage />} />
        <Route path="lighting" element={<LightingPage />} />
        <Route path="radios" element={<RadiosPage />} />
        <Route path="ground" element={<GroundPage />} />
        <Route path="status" element={<StatusPage />} />
        <Route path="*" element={<Navigate to={pageUrl('fcu')} replace />} />
      </Routes>
    </section>
  );
}
