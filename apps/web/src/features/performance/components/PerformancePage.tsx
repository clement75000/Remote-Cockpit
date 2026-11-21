import { makeStyles, tokens } from '@fluentui/react-components';
import { Navigate, Route, Routes } from 'react-router';
import { PageTabs } from '../../../shared/components/PageTabs';
import { LandingPage } from './LandingPage';
import { TakeoffPage } from './TakeoffPage';

/** Absolute on purpose: mounted under the splat route `operations/performance/*`. */
const BASE = '/operations/performance';

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
});

/** Operations › Performance: TAKEOFF and LANDING, one task per page (ADR-0018). */
export function PerformancePage() {
  const styles = useStyles();
  return (
    <div className={styles.root}>
      <PageTabs
        label="Performance pages"
        tabs={[
          { to: `${BASE}/takeoff`, label: 'TAKEOFF', title: 'FLEX, V1/VR/V2', alsoActiveAt: BASE },
          { to: `${BASE}/landing`, label: 'LANDING', title: 'VLS, VAPP, landing distance' },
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
