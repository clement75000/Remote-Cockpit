import { makeStyles, tokens } from '@fluentui/react-components';
import { Navigate, Route, Routes } from 'react-router';
import { PageKeys } from '../../../shared/components/PageKeys';
import { LandingPage } from './LandingPage';
import { TakeoffPage } from './TakeoffPage';
import { TWO_COLUMNS } from './styles';

/** Absolute on purpose: mounted under the splat route `ops/performance/*`. */
const BASE = '/ops/performance';

const useStyles = makeStyles({
  // The page fills the section's region, so its keys never scroll away (docs/architecture/17 §7).
  // The pages lay out on its size (container `perf-page`), not the screen's: a size container,
  // as its height comes from the region, never from its content.
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    height: '100%',
    minHeight: 0,
    containerType: 'size',
    containerName: 'perf-page',
  },
  /**
   * One column: the one scroll region, under the keys (the speed strip sticks to its top). Beside
   * each other, the columns scroll on their own (`usePerformanceStyles().column`) and this does not.
   * Positioned: the containing block of visually hidden labels, so they never escape the region.
   */
  body: {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    flexGrow: 1,
    minHeight: 0,
    overflowY: 'auto',
    overflowX: 'hidden',
    [TWO_COLUMNS]: { overflowY: 'hidden' },
  },
});

/** Operations › Performance: TAKEOFF and LANDING, one task per page (ADR-0018). */
export function PerformancePage() {
  const styles = useStyles();
  return (
    <div className={styles.root}>
      <PageKeys
        label="Performance pages"
        keys={[
          {
            to: `${BASE}/takeoff`,
            label: 'TAKEOFF',
            title: 'FLEX, V1/VR/V2',
            icon: 'takeoff',
            alsoActiveAt: [BASE, `${BASE}/`],
          },
          {
            to: `${BASE}/landing`,
            label: 'LANDING',
            title: 'VLS, VAPP, landing distance',
            icon: 'landing',
          },
        ]}
      />
      <div className={styles.body}>
        <Routes>
          <Route index element={<TakeoffPage />} />
          <Route path="takeoff" element={<TakeoffPage />} />
          <Route path="landing" element={<LandingPage />} />
          <Route path="*" element={<Navigate to={`${BASE}/takeoff`} replace />} />
        </Routes>
      </div>
    </div>
  );
}
