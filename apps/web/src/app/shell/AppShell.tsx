import { makeStyles, tokens } from '@fluentui/react-components';
import { Outlet } from 'react-router';
import { AlertStack, useAlertSources } from '../../features/alerts';
import { useCheckNextShortcut } from '../../features/checklist';
import { useClientCapture } from '../../features/diagnostics';
import { useWakeLock } from '../../shared/hooks/use-wake-lock';
import { useViewportLock } from './use-viewport-lock';
import { useGlobalShortcuts } from './use-global-shortcuts';
import { InstrumentBar } from './InstrumentBar';
import { PHONE_PORTRAIT } from './layout-queries';
import { SecondaryPane } from './SecondaryPane';
import { SectionNav } from './SectionNav';
import { StatusStrip } from './StatusStrip';

const useStyles = makeStyles({
  // A fixed-height frame: the strip, the section rail and the page keys never scroll away; each
  // page owns its scroll regions (docs §7). It fills #root, fixed to the viewport (index.html), so
  // iOS browsers can't scroll it under their bars. The rail is on the left, except in phone
  // portrait where it becomes a bottom row (a bottom row ate a phone's height in landscape). Both
  // can be hidden.
  root: {
    display: 'grid',
    height: '100%',
    width: '100%',
    gridTemplateRows: 'auto minmax(0, 1fr) auto',
    gridTemplateColumns: 'auto minmax(0, 1fr)',
    gridTemplateAreas: '"status status" "nav main" "bar bar"',
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorNeutralForeground1,
    overflow: 'hidden',
    // The section keys as a bottom row, the instrument bar below them on the safe area.
    [PHONE_PORTRAIT]: {
      gridTemplateRows: 'auto minmax(0, 1fr) auto auto',
      gridTemplateColumns: 'minmax(0, 1fr)',
      gridTemplateAreas: '"status" "main" "nav" "bar"',
    },
  },
  main: {
    gridArea: 'main',
    display: 'flex',
    gap: tokens.spacingHorizontalL,
    minWidth: 0,
    minHeight: 0,
    overflow: 'hidden',
    padding: tokens.spacingHorizontalS,
    paddingRight: `max(${tokens.spacingHorizontalS}, env(safe-area-inset-right))`,
    '@media (min-width: 768px) and (min-height: 500px)': {
      padding: tokens.spacingHorizontalL,
      paddingRight: `max(${tokens.spacingHorizontalL}, env(safe-area-inset-right))`,
    },
  },
  primary: { flexGrow: 1, flexBasis: 0, minWidth: 0, minHeight: 0 },
});

export function AppShell() {
  const styles = useStyles();
  useAlertSources();
  useGlobalShortcuts();
  useCheckNextShortcut();
  useWakeLock();
  useViewportLock();
  useClientCapture();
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
