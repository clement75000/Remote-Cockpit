import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { aviationVars } from '../theme/themes';

export interface ValueReadoutProps {
  /** Short panel label, e.g. "ALT". */
  readonly label: string;
  /** Formatted value, or `null` when no valid data exists. */
  readonly value: string | null;
  readonly unit?: string;
  /** Spoken label and unit, e.g. "Altitude" / "feet". Default to `label` / `unit`. */
  readonly accessibleLabel?: string;
  readonly accessibleUnit?: string;
  /** Data older than the staleness threshold (NFR-04): shown as amber dashes. */
  readonly stale?: boolean;
  /** A valid value beyond an advisory limit (e.g. taxi too fast): amber, and said so. */
  readonly caution?: boolean;
  /** Map overlay: smaller still on small screens, so it covers less of the map. */
  readonly dense?: boolean;
}

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS, minWidth: 0 },
  label: {
    color: tokens.colorNeutralForeground3,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.06em',
  },
  valueRow: { display: 'flex', alignItems: 'baseline', gap: tokens.spacingHorizontalXS },
  value: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeHero700,
    lineHeight: tokens.lineHeightHero700,
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap',
    '@media (max-width: 599px), (max-height: 499px)': {
      fontSize: tokens.fontSizeBase600,
      lineHeight: tokens.lineHeightBase600,
    },
  },
  denseRoot: { '@media (max-width: 767px), (max-height: 499px)': { gap: 0 } },
  denseLabel: {
    '@media (max-width: 767px), (max-height: 499px)': {
      fontSize: tokens.fontSizeBase100,
      lineHeight: tokens.lineHeightBase100,
    },
  },
  denseValue: {
    '@media (max-width: 767px), (max-height: 499px)': {
      fontSize: tokens.fontSizeBase400,
      lineHeight: tokens.lineHeightBase400,
    },
  },
  denseUnit: {
    '@media (max-width: 767px), (max-height: 499px)': { fontSize: tokens.fontSizeBase100 },
  },
  invalid: { color: aviationVars.avCaution },
  unit: { color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase300 },
});

const INVALID = '---';

/**
 * Label + large tabular value + unit (docs/architecture/09-design-system.md §12.4). Missing or
 * stale data never shows a last-known number: it shows amber dashes, as on the flight deck.
 */
export function ValueReadout(props: ValueReadoutProps) {
  const { label, value, unit, stale = false, caution = false, dense = false } = props;
  const styles = useStyles();
  const valid = value !== null && !stale;
  const spokenValue = valid
    ? [value, props.accessibleUnit ?? unit].filter(Boolean).join(' ')
    : 'not available';
  const spoken = valid && caution ? `${spokenValue}, caution` : spokenValue;

  return (
    <div
      className={mergeClasses(styles.root, dense && styles.denseRoot)}
      role="group"
      aria-label={`${props.accessibleLabel ?? label}, ${spoken}`}
    >
      <span className={mergeClasses(styles.label, dense && styles.denseLabel)} aria-hidden="true">
        {label}
      </span>
      <span className={styles.valueRow} aria-hidden="true">
        <span
          className={mergeClasses(
            styles.value,
            dense && styles.denseValue,
            (!valid || caution) && styles.invalid,
          )}
        >
          {valid ? value : INVALID}
          {valid && caution ? ' ⚠' : ''}
        </span>
        {unit && valid ? (
          <span className={mergeClasses(styles.unit, dense && styles.denseUnit)}>{unit}</span>
        ) : null}
      </span>
    </div>
  );
}
