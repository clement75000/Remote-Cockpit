import { makeStyles, tokens } from '@fluentui/react-components';
import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router';
import { useLayoutStore } from '../../shared/state/layout-store';
import { isWorkspaceId } from '../../shared/workspaces';
import { StatusStrip } from './StatusStrip';
import { WorkspaceNav } from './WorkspaceNav';

const useStyles = makeStyles({
  root: {
    display: 'grid',
    height: '100%',
    gridTemplateRows: 'auto 1fr auto',
    gridTemplateColumns: '1fr',
    gridTemplateAreas: '"status" "main" "nav"',
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorNeutralForeground1,
    '@media (min-width: 1024px)': {
      gridTemplateRows: 'auto 1fr',
      gridTemplateColumns: 'auto 1fr',
      gridTemplateAreas: '"status status" "nav main"',
    },
  },
  main: { gridArea: 'main', overflow: 'auto', padding: tokens.spacingHorizontalL, minWidth: 0 },
});

/** Remembers the active workspace so the app reopens where the pilot left it. */
function useRememberWorkspace(): void {
  const { pathname } = useLocation();
  const setLastWorkspace = useLayoutStore((state) => state.setLastWorkspace);
  useEffect(() => {
    const segment = pathname.split('/')[1];
    if (isWorkspaceId(segment)) setLastWorkspace(segment);
  }, [pathname, setLastWorkspace]);
}

export function AppShell() {
  const styles = useStyles();
  useRememberWorkspace();
  return (
    <div className={styles.root}>
      <StatusStrip />
      <WorkspaceNav />
      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  );
}
