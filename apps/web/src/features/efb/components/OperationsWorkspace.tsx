import { Title3, makeStyles, tokens } from '@fluentui/react-components';
import { Navigate, Route, Routes } from 'react-router';
import { PageTabs } from '../../../shared/components/PageTabs';
import { WorkspaceOverview } from '../../../shared/components/WorkspaceOverview';
import { ChecklistsPage } from '../../checklist';
import { MODULES } from '../models/modules';

/** Absolute on purpose: the workspace is mounted under the splat route `operations/*`. */
const BASE = '/operations';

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
 * Operations workspace (airline-style EFB), one task per page: CHECKLISTS (landing page), then the
 * modules still to come.
 */
export function OperationsWorkspace() {
  const styles = useStyles();
  return (
    <section className={styles.root} aria-labelledby="workspace-title">
      <Title3 as="h1" id="workspace-title" className={styles.srOnly}>
        Operations
      </Title3>
      <PageTabs
        label="Operations pages"
        tabs={[
          {
            to: `${BASE}/checklists`,
            label: 'CHECKLISTS',
            title: 'Normal checklists',
            alsoActiveAt: BASE,
          },
          { to: `${BASE}/modules`, label: 'MORE', title: 'Modules to come' },
        ]}
      />
      <div className={styles.page}>
        <Routes>
          {/* Rendered, not redirected (see the Flight Deck workspace). */}
          <Route index element={<ChecklistsPage />} />
          <Route path="checklists" element={<ChecklistsPage />} />
          <Route path="checklists/:checklistId" element={<ChecklistsPage />} />
          <Route
            path="modules"
            element={
              <WorkspaceOverview
                title="Operations modules"
                purpose="Preparation, legality and procedures: delivered phase by phase."
                modules={MODULES}
              />
            }
          />
          <Route path="*" element={<Navigate to={`${BASE}/checklists`} replace />} />
        </Routes>
      </div>
    </section>
  );
}
