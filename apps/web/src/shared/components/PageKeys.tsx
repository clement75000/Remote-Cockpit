import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { NavLink, useLocation } from 'react-router';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { ICONS, type IconName } from '../icons';

export interface PageKey {
  /** Absolute URL: sections are mounted under splat routes, where relative links nest. */
  readonly to: string;
  readonly label: string;
  readonly title: string;
  /** Other exact paths showing this page, e.g. the section root for its landing page. */
  readonly alsoActiveAt?: readonly string[];
  /** Shown above the legend: the same icon as the page's cards (docs/architecture/17 §6). */
  readonly icon?: IconName;
}

const useStyles = makeStyles({
  // One row, never wrapped (docs/architecture/17 §4.1): a section holds at most six pages, so
  // the keys share the width equally and shrink to their label on a 360 px phone.
  keys: {
    display: 'grid',
    gridAutoFlow: 'column',
    gridAutoColumns: 'minmax(0, 1fr)',
    gap: tokens.spacingHorizontalXS,
    flexShrink: 0,
  },
  key: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '2px',
    minWidth: 0,
    minHeight: touchTarget.standard,
    paddingInline: tokens.spacingHorizontalXS,
    borderRadius: tokens.borderRadiusMedium,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    borderBottomWidth: '3px',
    color: tokens.colorNeutralForeground2,
    backgroundColor: tokens.colorNeutralBackground2,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.04em',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    textDecorationLine: 'none',
    touchAction: 'manipulation',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
    '@media (min-width: 600px)': { fontSize: tokens.fontSizeBase400 },
    '@media (max-width: 599px), (max-height: 499px)': {
      minHeight: touchTarget.minimum,
      fontSize: tokens.fontSizeBase200,
      letterSpacing: 0,
    },
  },
  // Short screens: the legend alone, the page gets the height.
  icon: { display: 'flex', flexShrink: 0, '@media (max-height: 499px)': { display: 'none' } },
  label: { maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' },
  // Two cues: a raised fill and the cyan underline.
  active: {
    color: tokens.colorNeutralForeground1,
    backgroundColor: tokens.colorNeutralBackground4,
    borderBottomColor: aviationVars.avSelected,
  },
});

function KeyIcon({ name, className }: { readonly name: IconName; readonly className: string }) {
  const Icon = ICONS[name];
  return (
    <span className={className} aria-hidden="true">
      <Icon />
    </span>
  );
}

/** One-touch page keys inside a section (MCDU-style). */
export function PageKeys({
  label,
  keys,
}: {
  readonly label: string;
  readonly keys: readonly PageKey[];
}) {
  const styles = useStyles();
  const { pathname } = useLocation();
  return (
    <nav className={styles.keys} aria-label={label}>
      {keys.map((key) => (
        <NavLink
          key={key.to}
          to={key.to}
          title={key.title}
          className={({ isActive }) =>
            mergeClasses(
              styles.key,
              (isActive || (key.alsoActiveAt?.includes(pathname) ?? false)) && styles.active,
            )
          }
        >
          {key.icon ? <KeyIcon name={key.icon} className={styles.icon} /> : null}
          <span className={styles.label}>{key.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
