import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { Link } from 'react-router';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { useCapability, useSystems } from '../hooks/use-cockpit';
import { formatFrequency } from '../models/radio';

const useStyles = makeStyles({
  link: {
    display: 'inline-flex',
    alignItems: 'center',
    minHeight: touchTarget.minimum,
    paddingInline: tokens.spacingHorizontalS,
    color: tokens.colorNeutralForeground1,
    fontFamily: tokens.fontFamilyMonospace,
    fontVariantNumeric: 'tabular-nums',
    fontWeight: tokens.fontWeightBold,
    whiteSpace: 'nowrap',
    textDecorationLine: 'none',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
  row: { display: 'inline-flex', alignItems: 'baseline', gap: tokens.spacingHorizontalXS },
  label: {
    color: tokens.colorNeutralForeground3,
    fontSize: tokens.fontSizeBase200,
    // Status strip running short (third stage): the frequency alone.
    '@container (max-width: 559px)': { display: 'none' },
  },
  value: { color: aviationVars.avNormal },
});

/** Status strip: the COM 1 active frequency, one touch to the RADIO page (docs/architecture/17 §8.1.1). */
export function ComReadout({ className }: { readonly className?: string }) {
  const styles = useStyles();
  const systems = useSystems().data;
  const can = useCapability();
  if (!systems || !can('radios')) return null;
  const active = formatFrequency('com1', systems.radios.com1.active);
  return (
    <Link
      className={mergeClasses(styles.link, className)}
      to="/flight/radio"
      aria-label={`COM 1 active ${active}, open radios`}
    >
      <span className={styles.row}>
        <span className={styles.label}>COM1</span>
        <span className={styles.value}>{active}</span>
      </span>
    </Link>
  );
}
