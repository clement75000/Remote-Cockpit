import { Button, makeStyles } from '@fluentui/react-components';
import { Navigation24Regular } from '@fluentui/react-icons';
import { touchTarget } from '@remote-cockpit/ui';
import { useLayoutStore } from '../../shared/state/layout-store';
import { SECTION_NAV_ID } from './SectionNav';

const useStyles = makeStyles({
  button: { minWidth: touchTarget.minimum, minHeight: touchTarget.minimum, flexShrink: 0 },
});

/** Status strip › menu key: shows or hides the section rail, to give a phone's page the width. */
export function NavToggle() {
  const styles = useStyles();
  const hidden = useLayoutStore((state) => state.navHidden);
  const toggleNav = useLayoutStore((state) => state.toggleNav);
  return (
    <Button
      className={styles.button}
      appearance="subtle"
      icon={<Navigation24Regular />}
      aria-label="Section menu"
      aria-expanded={!hidden}
      aria-controls={hidden ? undefined : SECTION_NAV_ID}
      onClick={toggleNav}
    />
  );
}
