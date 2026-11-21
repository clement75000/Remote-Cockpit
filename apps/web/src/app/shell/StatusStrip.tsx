import { makeStyles, tokens } from '@fluentui/react-components';
import { NextChecklistIndicator } from '../../features/checklist';
import { VatsimIndicator } from '../../features/vatsim';
import { AircraftIndicator } from './AircraftIndicator';
import { ConnectionIndicator } from './ConnectionIndicator';
import { SettingsLink } from './SettingsLink';
import { ThemeSwitcher } from './ThemeSwitcher';
import { useUtcClock } from './use-utc-clock';

const useStyles = makeStyles({
  root: {
    gridArea: 'status',
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalM,
    minHeight: '48px',
    paddingInline: tokens.spacingHorizontalM,
    borderBottom: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground2,
  },
  brand: {
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.08em',
    whiteSpace: 'nowrap',
    '@media (max-width: 767px)': { display: 'none' },
  },
  clock: { fontFamily: tokens.fontFamilyMonospace, fontVariantNumeric: 'tabular-nums' },
  spacer: { flexGrow: 1 },
});

/** Persistent status strip (docs/architecture/06-information-architecture.md §8). */
export function StatusStrip() {
  const styles = useStyles();
  const utc = useUtcClock();
  return (
    <header className={styles.root}>
      <span className={styles.brand}>REMOTE COCKPIT</span>
      <ConnectionIndicator />
      <AircraftIndicator />
      <span className={styles.spacer} />
      <VatsimIndicator />
      <NextChecklistIndicator />
      <time className={styles.clock} aria-label="UTC time">
        {utc}
      </time>
      <ThemeSwitcher />
      <SettingsLink />
    </header>
  );
}
