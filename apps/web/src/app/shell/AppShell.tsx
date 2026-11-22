import { makeStyles, tokens } from '@fluentui/react-components';
import { Outlet } from 'react-router';
import { AlertStack, useAlertSources } from '../../features/alerts';
import { useCheckNextShortcut } from '../../features/checklist';
import { useWakeLock } from '../../shared/hooks/use-wake-lock';
import { useGlobalShortcuts } from './use-global-shortcuts';
import { InstrumentBar } from './InstrumentBar';
import { SecondaryPane } from './SecondaryPane';
import { SectionNav } from './SectionNav';
import { StatusStrip } from './StatusStrip';

/** Rail from landscape tablets up, bottom bar below (docs/architecture/17-pilot-ux-redesign.md §7). */
const RAIL = '@media (min-width: 1024px) and (orientation: landscape), (min-width: 1280px)';

const useStyles = makeStyles({
  // A fixed-height frame: the strip, the section keys and the page keys never scroll away; each
  // page owns its scroll regions (docs §7). `dvh` avoids the iOS address-bar jump.
  root: {
    display: 'grid',
    height: '100dvh',
    gridTemplateRows: 'auto minmax(0, 1fr) auto auto',
    gridTemplateColumns: 'minmax(0, 1fr)',
    gridTemplateAreas: '"status" "main" "nav" "bar"',
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorNeutralForeground1,
    overflow: 'hidden',
    [RAIL]: {
      gridTemplateRows: 'auto minmax(0, 1fr) auto',
      gridTemplateColumns: 'auto minmax(0, 1fr)',
      gridTemplateAreas: '"status status" "nav main" "bar bar"',
    },
  },
  main: {
    gridArea: 'main',
    display: 'flex',
    gap: tokens.spacingHorizontalL,
    minWidth: 0,
    minHeight: 0,
    overflow: 'hidden',
    padding: tokens.spacingHorizontalM,
    paddingRight: `max(${tokens.spacingHorizontalM}, env(safe-area-inset-right))`,
    '@media (min-width: 768px)': { padding: tokens.spacingHorizontalL },
  },
  primary: { flexGrow: 1, flexBasis: 0, minWidth: 0, minHeight: 0 },
});

export function AppShell() {
  const styles = useStyles();
  useAlertSources();
  useGlobalShortcuts();
  useCheckNextShortcut();
  useWakeLock();
  return (
    <div className={styles.root}>
      <StatusStrip />
      <SectionNav />
      <main className={styles.main}>
        <div className={styles.primary}>
          <Outlet />
        </div>
        <SecondaryPane />
      </main>
      <InstrumentBar />
      <AlertStack />
    </div>
  );
}
