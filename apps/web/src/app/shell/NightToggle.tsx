import { ToggleButton, makeStyles } from '@fluentui/react-components';
import { WeatherMoon24Regular } from '@fluentui/react-icons';
import { useRef } from 'react';
import { touchTarget, type ThemeSelection } from '@remote-cockpit/ui';
import { usePreferencesStore } from '../../shared/state/preferences-store';

const useStyles = makeStyles({
  button: {
    minWidth: touchTarget.standard,
    minHeight: touchTarget.standard,
    ['@media (max-width: 767px), (max-height: 499px)']: {
      minWidth: touchTarget.minimum,
      minHeight: touchTarget.minimum,
    },
  },
});

const NIGHT: ThemeSelection = { kind: 'preset', id: 'night' };
const DARK: ThemeSelection = { kind: 'preset', id: 'dark' };

/**
 * One touch between Night and the pilot's other theme: the only theme change made in flight
 * (docs/architecture/17 §6.2). Every theme is in Settings › Preferences.
 */
export function NightToggle() {
  const styles = useStyles();
  const theme = usePreferencesStore((state) => state.theme);
  const setTheme = usePreferencesStore((state) => state.setTheme);
  const before = useRef<ThemeSelection>(DARK);
  const night = theme.kind === 'preset' && theme.id === 'night';
  return (
    <ToggleButton
      className={styles.button}
      appearance="subtle"
      icon={<WeatherMoon24Regular />}
      aria-label="Night theme"
      checked={night}
      onClick={() => {
        if (night) {
          setTheme(before.current);
        } else {
          before.current = theme;
          setTheme(NIGHT);
        }
      }}
    />
  );
}
