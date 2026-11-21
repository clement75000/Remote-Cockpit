import { makeStyles, mergeClasses, shorthands, tokens } from '@fluentui/react-components';
import { NavLink, useLocation } from 'react-router';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';

export interface PageTab {
  /** Absolute URL: workspaces are mounted under splat routes, where relative links nest. */
  readonly to: string;
  readonly label: string;
  readonly title: string;
  /** Another exact path showing this page, e.g. the workspace root for its landing page. */
  readonly alsoActiveAt?: string;
}

const useStyles = makeStyles({
  // Equal keys on one row when they fit (72px each), else as many even rows as needed.
  tabs: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(72px, 1fr))',
    gap: tokens.spacingHorizontalXS,
  },
  tab: {
    display: 'grid',
    placeItems: 'center',
    minHeight: touchTarget.standard,
    paddingInline: tokens.spacingHorizontalS,
    borderRadius: tokens.borderRadiusMedium,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    color: tokens.colorNeutralForeground2,
    backgroundColor: tokens.colorNeutralBackground2,
    fontFamily: tokens.fontFamilyMonospace,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.06em',
    textDecorationLine: 'none',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
  active: {
    color: tokens.colorNeutralForeground1,
    backgroundColor: tokens.colorNeutralBackground3,
    ...shorthands.borderColor(aviationVars.avSelected),
  },
});

/** One-touch page switcher inside a workspace (MCDU-style page keys). */
export function PageTabs({
  label,
  tabs,
}: {
  readonly label: string;
  readonly tabs: readonly PageTab[];
}) {
  const styles = useStyles();
  const { pathname } = useLocation();
  return (
    <nav className={styles.tabs} aria-label={label}>
      {tabs.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          title={tab.title}
          className={({ isActive }) =>
            mergeClasses(styles.tab, (isActive || pathname === tab.alsoActiveAt) && styles.active)
          }
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  );
}
