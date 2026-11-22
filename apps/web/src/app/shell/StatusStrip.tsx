import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { AlertCounter } from '../../features/alerts';
import { NextChecklistIndicator } from '../../features/checklist';
import { ComReadout } from '../../features/flight-deck';
import { PhaseChip } from '../../features/phase';
import { VatsimIndicator } from '../../features/vatsim';
import { AircraftIndicator } from './AircraftIndicator';
import { ConnectionIndicator } from './ConnectionIndicator';
import { NightToggle } from './NightToggle';
import { QuickKeys } from './QuickKeys';
import { SettingsLink } from './SettingsLink';
import { useUtcClock } from './use-utc-clock';

const useStyles = makeStyles({
  root: {
    gridArea: 'status',
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    minHeight: '56px',
    minWidth: 0,
    paddingInline: `max(${tokens.spacingHorizontalM}, env(safe-area-inset-left))`,
    paddingTop: 'env(safe-area-inset-top)',
    borderBottom: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground2,
    overflow: 'hidden',
    '@media (min-width: 768px)': { gap: tokens.spacingHorizontalM },
  },
  clock: { fontFamily: tokens.fontFamilyMonospace, fontVariantNumeric: 'tabular-nums' },
  spacer: { flexGrow: 1 },
  /** Below 768 px the strip keeps link, phase, alerts and checklist (docs/architecture/17 §8.1.1). */
  wideOnly: { '@media (max-width: 767px)': { display: 'none' } },
});

/**
 * Persistent status strip: each element opens its page (connection → Diagnostics, phase → Home,
 * alerts → the alert list, MAP / THR quick keys, COM1 → RADIO, checklist → the checklist due).
 */
export function StatusStrip() {
  const styles = useStyles();
  const utc = useUtcClock();
  return (
    <header className={styles.root}>
      <ConnectionIndicator />
      <AircraftIndicator />
      <PhaseChip />
      <AlertCounter />
      <span className={styles.spacer} />
      <QuickKeys />
      <ComReadout className={styles.wideOnly} />
      <span className={styles.wideOnly}>
        <VatsimIndicator />
      </span>
      <NextChecklistIndicator />
      <time className={mergeClasses(styles.clock, styles.wideOnly)} aria-label="UTC time">
        {utc}
      </time>
      <NightToggle />
      <SettingsLink />
    </header>
  );
}
