import { makeStyles, tokens } from '@fluentui/react-components';
import { Settings24Regular } from '@fluentui/react-icons';
import { NavLink } from 'react-router';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';

const useStyles = makeStyles({
  link: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: touchTarget.standard,
    minHeight: touchTarget.standard,
    ['@media (max-width: 767px), (max-height: 499px)']: {
      minWidth: touchTarget.minimum,
      minHeight: touchTarget.minimum,
    },
    borderRadius: tokens.borderRadiusMedium,
    color: tokens.colorNeutralForeground2,
    ':hover': { backgroundColor: tokens.colorNeutralBackground3 },
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '-3px' },
  },
});

export function SettingsLink() {
  const styles = useStyles();
  return (
    <NavLink
      to="/settings/preferences"
      className={styles.link}
      aria-label="Settings"
      title="Settings"
    >
      <Settings24Regular />
    </NavLink>
  );
}
