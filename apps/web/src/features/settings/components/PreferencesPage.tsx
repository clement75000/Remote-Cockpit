import { Body1, Card, Subtitle2, Title2, makeStyles, tokens } from '@fluentui/react-components';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { useResolvedTheme } from '../../../shared/theme/use-theme';
import { accessibilitySummary } from '../models/appearance';
import { CustomThemeEditor } from './CustomThemeEditor';
import { DisplayCard } from './DisplayCard';
import { ThemePresetPicker } from './ThemePresetPicker';
import { IconHeading } from '../../../shared/components/IconHeading';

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

/** Settings › Preferences: appearance, then display and accessibility. */
export function PreferencesPage() {
  const styles = useStyles();
  const selection = usePreferencesStore((state) => state.theme);
  const setTheme = usePreferencesStore((state) => state.setTheme);
  const built = useResolvedTheme();

  return (
    <section className={styles.root} aria-labelledby="settings-title">
      <Title2 as="h2" id="settings-title">
        Preferences
      </Title2>
      <Card className={styles.card}>
        <IconHeading icon="appearance" as="h3" variant="subtitle">
          Appearance
        </IconHeading>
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
        <Subtitle2 as="h4">Custom theme</Subtitle2>
        <CustomThemeEditor
          selection={selection}
          onApply={(draft) => {
            setTheme({ kind: 'custom', accent: draft.accent, mode: draft.mode });
          }}
          summary={selection.kind === 'custom' ? accessibilitySummary(built) : null}
        />
      </Card>
      <DisplayCard />
    </section>
  );
}
