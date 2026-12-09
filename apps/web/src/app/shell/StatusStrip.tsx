import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { AlertCounter } from '../../features/alerts';
import { NextChecklistIndicator } from '../../features/checklist';
import { RecordingIndicator } from '../../features/diagnostics';
import { ComReadout } from '../../features/flight-deck';
import { VatsimIndicator } from '../../features/vatsim';
import { AircraftIndicator } from './AircraftIndicator';
import { NavToggle } from './NavToggle';
import { PhaseKey } from './PhaseKey';
import { ConnectionIndicator } from './ConnectionIndicator';
import { FullscreenToggle } from './FullscreenToggle';
import { NightToggle } from './NightToggle';
import { QuickKeys } from './QuickKeys';
import { SettingsLink } from './SettingsLink';
import { useUtcClock } from './use-utc-clock';

/**
 * Phone portrait: one row. The middle group (quick keys, COM, VATSIM, checklist, clock) gave the
 * strip a second row, a tenth of the screen above every page; its matters are a key away in the
 * bottom section row (FLT, APT, the OPS checklist diamond).
 */
const NARROW = '@media (max-width: 599px)';

const useStyles = makeStyles({
  root: {
    gridArea: 'status',
    display: 'flex',
    alignItems: 'center',
    columnGap: tokens.spacingHorizontalXS,
    minHeight: '56px',
    minWidth: 0,
    paddingInline: `max(${tokens.spacingHorizontalS}, env(safe-area-inset-left))`,
    paddingTop: 'env(safe-area-inset-top)',
    borderBottom: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground2,
    overflow: 'hidden',
    '@media (min-width: 768px)': {
      columnGap: tokens.spacingHorizontalM,
      paddingInline: `max(${tokens.spacingHorizontalM}, env(safe-area-inset-left))`,
    },
    '@media (max-height: 499px)': { minHeight: '48px' },
  },
  // Never shrunk: the link, the phase and the alerts are always on screen.
  fixed: { display: 'flex', alignItems: 'center', gap: 'inherit', flexShrink: 0, minWidth: 0 },
  // Quick keys, COM, VATSIM, checklist and clock. A size container: as it narrows, its items
  // drop their labels in stages (`@container` rules in each item) instead of being clipped;
  // only past the last stage does it scroll sideways, never pushing Night and Settings away.
  middle: {
    containerType: 'inline-size',
    display: 'flex',
    alignItems: 'center',
    gap: 'inherit',
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
    overflowX: 'auto',
    scrollbarWidth: 'none',
    [NARROW]: { display: 'none' },
  },
  // Pushes the group to the right while it fits; collapses to 0 when it scrolls.
  push: { marginInlineStart: 'auto' },
  clock: {
    fontFamily: tokens.fontFamilyMonospace,
    fontVariantNumeric: 'tabular-nums',
    flexShrink: 0,
    // Last stage before scrolling: the clock gives way to the links.
    '@container (max-width: 479px)': { display: 'none' },
  },
  end: { marginInlineStart: 'auto' },
});

/**
 * Persistent status strip: each element opens its page (connection → Diagnostics, phase → Home,
 * alerts → the alert list, MAP / EFIS quick keys, COM1 → RADIO, checklist → the checklist due).
 * The menu key shows or hides the section rail.
 */
export function StatusStrip() {
  const styles = useStyles();
  const utc = useUtcClock();
  return (
    <header className={styles.root}>
      <div className={styles.fixed}>
        <NavToggle />
        <ConnectionIndicator />
        <AircraftIndicator />
        <PhaseKey />
        <AlertCounter />
        <RecordingIndicator />
      </div>
      <div className={styles.middle}>
        <span className={styles.push} />
        <QuickKeys />
        <ComReadout />
        <VatsimIndicator />
        <NextChecklistIndicator />
        <time className={styles.clock} aria-label="UTC time">
          {utc}
        </time>
      </div>
      <div className={mergeClasses(styles.fixed, styles.end)}>
        <NightToggle />
        <FullscreenToggle />
        <SettingsLink />
      </div>
    </header>
  );
}
