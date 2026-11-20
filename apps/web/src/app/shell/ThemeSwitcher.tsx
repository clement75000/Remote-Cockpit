import { ToggleButton, Toolbar, makeStyles } from '@fluentui/react-components';
import {
  DarkTheme20Regular,
  WeatherMoon20Regular,
  WeatherSunny20Regular,
} from '@fluentui/react-icons';
import type { ReactElement } from 'react';
import { touchTarget, type PresetId } from '@remote-cockpit/ui';
import { usePreferencesStore } from '../../shared/state/preferences-store';

const OPTIONS: readonly {
  readonly id: PresetId;
  readonly label: string;
  readonly icon: ReactElement;
}[] = [
  { id: 'day', label: 'Day theme', icon: <WeatherSunny20Regular /> },
  { id: 'dark', label: 'Dark theme', icon: <DarkTheme20Regular /> },
  { id: 'night', label: 'Night theme', icon: <WeatherMoon20Regular /> },
];

const useStyles = makeStyles({
  button: { minWidth: touchTarget.standard, minHeight: touchTarget.standard },
});

/** One tap to the day/dark/night presets (FR-PLT-05). All themes: Settings › Appearance. */
export function ThemeSwitcher() {
  const styles = useStyles();
  const theme = usePreferencesStore((state) => state.theme);
  const setTheme = usePreferencesStore((state) => state.setTheme);

  return (
    <Toolbar aria-label="Display theme" size="small">
      {OPTIONS.map((option) => (
        <ToggleButton
          key={option.id}
          className={styles.button}
          appearance="subtle"
          icon={option.icon}
          aria-label={option.label}
          checked={theme.kind === 'preset' && theme.id === option.id}
          onClick={() => {
            setTheme({ kind: 'preset', id: option.id });
          }}
        />
      ))}
    </Toolbar>
  );
}
