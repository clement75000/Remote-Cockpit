import { makeStyles, mergeClasses, shorthands, tokens } from '@fluentui/react-components';
import { Link } from 'react-router';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { ICONS } from '../../../shared/icons';
import type { ShortcutKeyView } from '../models/dashboard-view';

const useStyles = makeStyles({
  row: {
    display: 'grid',
    gridAutoFlow: 'column',
    gridAutoColumns: 'minmax(0, 1fr)',
    gap: tokens.spacingHorizontalS,
  },
  key: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '2px',
    minWidth: 0,
    minHeight: touchTarget.critical,
    paddingInline: tokens.spacingHorizontalXS,
    borderRadius: tokens.borderRadiusMedium,
    border: `${tokens.strokeWidthThick} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground3,
    color: tokens.colorNeutralForeground1,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase400,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.04em',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    textDecorationLine: 'none',
    touchAction: 'manipulation',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
  label: { maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' },
  resume: { ...shorthands.borderColor(aviationVars.avSelected) },
});

function ShortcutIcon({ icon }: { readonly icon: ShortcutKeyView['icon'] }) {
  const Icon = ICONS[icon];
  return <Icon aria-hidden="true" fontSize={24} />;
}

/** Home shortcut keys, in the thumb zone: the phase's four pages, then RESUME. */
export function ShortcutRow({ keys }: { readonly keys: readonly ShortcutKeyView[] }) {
  const styles = useStyles();
  return (
    <nav className={styles.row} aria-label="Shortcuts">
      {keys.map((key, index) => (
        <Link
          key={key.to}
          to={key.to}
          className={mergeClasses(styles.key, index === 4 && styles.resume)}
        >
          <ShortcutIcon icon={key.icon} />
          <span className={styles.label}>{key.label}</span>
        </Link>
      ))}
    </nav>
  );
}
