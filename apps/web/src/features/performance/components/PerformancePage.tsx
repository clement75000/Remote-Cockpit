import { makeStyles, tokens } from '@fluentui/react-components';
import { Navigate, Route, Routes } from 'react-router';
import { PageKeys } from '../../../shared/components/PageKeys';
import { LandingPage } from './LandingPage';
import { TakeoffPage } from './TakeoffPage';

/** Absolute on purpose: mounted under the splat route `ops/performance/*`. */
const BASE = '/ops/performance';

const useStyles = makeStyles({
  // The pages lay out on this width (container `perf-page`), not the screen's.
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    containerType: 'inline-size',
    containerName: 'perf-page',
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
      <Routes>
        <Route index element={<TakeoffPage />} />
        <Route path="takeoff" element={<TakeoffPage />} />
        <Route path="landing" element={<LandingPage />} />
        <Route path="*" element={<Navigate to={`${BASE}/takeoff`} replace />} />
      </Routes>
    </div>
  );
}
