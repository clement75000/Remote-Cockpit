import { Title3, makeStyles, tokens } from '@fluentui/react-components';
import { Navigate, Route, Routes } from 'react-router';
import { PageTabs } from '../../../shared/components/PageTabs';
import { AtcAssistantPage } from './AtcAssistantPage';
import { AtisPage } from './AtisPage';
import { ControllersPage } from './ControllersPage';
import { NetworkTrafficPage } from './NetworkTrafficPage';
import { PilotPage } from './PilotPage';

/** Absolute on purpose: the workspace is mounted under the splat route `online/*`. */
const BASE = '/online';

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM, height: '100%' },
  page: { flexGrow: 1, minHeight: 0 },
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
 * Online Flying (VATSIM companion, Phase 9), one task per page. Visual awareness only: never
 * transmits or automates ATC communication (FR-NET-07).
 */
export function OnlineWorkspace() {
  const styles = useStyles();
  return (
    <section className={styles.root} aria-labelledby="workspace-title">
      <Title3 as="h1" id="workspace-title" className={styles.srOnly}>
        Online Flying
      </Title3>
      <PageTabs
        label="Online pages"
        tabs={[
          {
            to: `${BASE}/pilot`,
            label: 'PILOT',
            title: 'Your VATSIM connection',
            alsoActiveAt: BASE,
          },
          { to: `${BASE}/controllers`, label: 'ATC', title: 'Online controllers and frequencies' },
          { to: `${BASE}/atis`, label: 'ATIS', title: 'ATIS and METAR of your airports' },
          { to: `${BASE}/traffic`, label: 'TRAFFIC', title: 'Network traffic nearby' },
          { to: `${BASE}/atc-assistant`, label: 'ASSIST', title: 'ATC assistant: your clearance' },
        ]}
      />
      <div className={styles.page}>
        <Routes>
          {/* Rendered, not redirected (see the Flight Deck workspace). */}
          <Route index element={<PilotPage />} />
          <Route path="pilot" element={<PilotPage />} />
          <Route path="controllers" element={<ControllersPage />} />
          <Route path="atis" element={<AtisPage />} />
          <Route path="traffic" element={<NetworkTrafficPage />} />
          <Route path="atc-assistant" element={<AtcAssistantPage />} />
          <Route path="*" element={<Navigate to={`${BASE}/pilot`} replace />} />
        </Routes>
      </div>
    </section>
  );
}
