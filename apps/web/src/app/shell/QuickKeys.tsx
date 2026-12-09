import { makeStyles, shorthands, tokens } from '@fluentui/react-components';
import { NavLink } from 'react-router';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { ICONS, type IconName } from '../../shared/icons';

/** One-tap keys in the status strip, on every page. Add an entry to add a key. */
export const QUICK_KEYS: readonly {
  readonly to: string;
  readonly label: string;
  readonly name: string;
  readonly icon: IconName;
}[] = [
  { to: '/flight/fcu', label: 'FCU', name: 'Flight control unit', icon: 'fcu' },
  { to: '/flight/map', label: 'MAP', name: 'Moving map', icon: 'map' },
  { to: '/flight/efis', label: 'EFIS', name: 'EFIS control panel', icon: 'efis' },
  { to: '/airport/taxi', label: 'TAXI', name: 'Taxi map', icon: 'taxi' },
];

const useStyles = makeStyles({
  row: { display: 'flex', gap: tokens.spacingHorizontalXS },
  // Icon over a small label, like the section keys: the label costs height, not width, so it
  // stays when the strip runs short (the icon alone was a guess).
  key: {
    display: 'inline-flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 0,
    flexShrink: 0,
    minWidth: touchTarget.standard,
    minHeight: touchTarget.standard,
    ['@media (max-width: 767px), (max-height: 499px)']: {
      minWidth: touchTarget.minimum,
      minHeight: touchTarget.minimum,
    },
    // Status strip running out of width: narrower keys, still a full touch target.
    '@container (max-width: 679px)': { minWidth: touchTarget.minimum },
    paddingInline: tokens.spacingHorizontalS,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    borderRadius: tokens.borderRadiusMedium,
    color: tokens.colorNeutralForeground2,
    fontFamily: tokens.fontFamilyMonospace,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.06em',
    textDecorationLine: 'none',
    touchAction: 'manipulation',
    ':hover': { backgroundColor: tokens.colorNeutralBackground3 },
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '-3px' },
    '&[aria-current="page"]': {
      ...shorthands.borderColor(aviationVars.avSelected),
      color: tokens.colorNeutralForeground1,
    },
  },
  // Short screens (landscape phone, 48 px strip): the icon alone; the accessible name stays.
  label: {
    fontSize: tokens.fontSizeBase100,
    lineHeight: tokens.lineHeightBase100,
    letterSpacing: '0.04em',
    '@media (max-height: 499px)': { display: 'none' },
  },
});

/** Status strip › quick keys: FCU, moving map, EFIS and taxi map, one tap from anywhere. */
export function QuickKeys() {
  const styles = useStyles();
  return (
    <nav className={styles.row} aria-label="Quick access">
      {QUICK_KEYS.map(({ to, label, name, icon }) => {
        const Icon = ICONS[icon];
        return (
          <NavLink key={to} to={to} className={styles.key} aria-label={name} title={name}>
            <Icon aria-hidden="true" />
            <span className={styles.label} aria-hidden="true">
              {label}
            </span>
          </NavLink>
        );
      })}
    </nav>
  );
}
