import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import {
  Airplane24Regular,
  ClipboardTaskListLtr24Regular,
  Globe24Regular,
  Map24Regular,
} from '@fluentui/react-icons';
import type { ReactElement } from 'react';
import { NavLink } from 'react-router';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { WORKSPACES, type WorkspaceId } from '../../shared/workspaces';

const ICONS: Readonly<Record<WorkspaceId, ReactElement>> = {
  'flight-deck': <Airplane24Regular />,
  navigation: <Map24Regular />,
  operations: <ClipboardTaskListLtr24Regular />,
  online: <Globe24Regular />,
};

const useStyles = makeStyles({
  root: {
    gridArea: 'nav',
    display: 'flex',
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: tokens.colorNeutralBackground2,
    borderTop: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    '@media (min-width: 1024px)': {
      flexDirection: 'column',
      justifyContent: 'flex-start',
      borderTop: 'none',
      borderRight: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    },
  },
  link: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.spacingVerticalXXS,
    minWidth: '72px',
    minHeight: touchTarget.flightControl,
    color: tokens.colorNeutralForeground2,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.06em',
    textDecorationLine: 'none',
    borderInlineStartWidth: '3px',
    borderInlineStartStyle: 'solid',
    borderInlineStartColor: 'transparent',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '-3px' },
  },
  active: {
    color: tokens.colorNeutralForeground1,
    backgroundColor: tokens.colorNeutralBackground3,
    borderInlineStartColor: aviationVars.avSelected,
  },
});

/** Workspace bar: bottom bar on portrait/phone, left rail from tablet landscape up. */
export function WorkspaceNav() {
  const styles = useStyles();
  return (
    <nav className={styles.root} aria-label="Workspaces">
      {WORKSPACES.map((workspace) => (
        <NavLink
          key={workspace.id}
          to={`/${workspace.id}`}
          title={workspace.label}
          className={({ isActive }) => mergeClasses(styles.link, isActive && styles.active)}
        >
          {ICONS[workspace.id]}
          <span>{workspace.shortLabel}</span>
        </NavLink>
      ))}
    </nav>
  );
}
