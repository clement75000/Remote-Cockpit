import { Body1, Card, Subtitle2, Title2, makeStyles, tokens } from '@fluentui/react-components';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { useResolvedTheme } from '../../../shared/theme/use-theme';
import { accessibilitySummary } from '../models/appearance';
import { CustomThemeEditor } from './CustomThemeEditor';
import { ThemePresetPicker } from './ThemePresetPicker';

const useStyles = makeStyles({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalL,
    maxWidth: '960px',
  },
  card: {
    padding: tokens.spacingHorizontalL,
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
  },
});

/** `/settings`: Appearance for now; pairing and providers join it in later phases. */
export function SettingsPage() {
  const styles = useStyles();
  const selection = usePreferencesStore((state) => state.theme);
  const setTheme = usePreferencesStore((state) => state.setTheme);
  const built = useResolvedTheme();

  return (
    <section className={styles.root} aria-labelledby="settings-title">
      <Title2 as="h1" id="settings-title">
        Settings
      </Title2>
      <Card className={styles.card}>
        <Subtitle2 as="h2">Appearance</Subtitle2>
        <Body1 as="p">
          Every theme is checked against WCAG AA contrast. Warning, caution and status colours keep
          their meaning in every theme.
        </Body1>
        <ThemePresetPicker
          selected={selection.kind === 'preset' ? selection.id : null}
          onSelect={(id) => {
            setTheme({ kind: 'preset', id });
          }}
        />
        <Subtitle2 as="h3">Custom theme</Subtitle2>
        <CustomThemeEditor
          selection={selection}
          onApply={(draft) => {
            setTheme({ kind: 'custom', accent: draft.accent, mode: draft.mode });
          }}
          summary={selection.kind === 'custom' ? accessibilitySummary(built) : null}
        />
      </Card>
    </section>
  );
}
