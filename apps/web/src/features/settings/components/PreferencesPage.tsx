import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  Body1,
  Subtitle2,
  Title2,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import { useEffect, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { CameraSettings } from '../../flight-deck';
import { IconTile } from '../../../shared/components/IconHeading';
import type { IconName } from '../../../shared/icons';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { useResolvedTheme } from '../../../shared/theme/use-theme';
import { accessibilitySummary } from '../models/appearance';
import { CustomThemeEditor } from './CustomThemeEditor';
import { DisplayCard } from './DisplayCard';
import { PilotIdentityCard } from './PilotIdentityCard';
import { ThemePresetPicker } from './ThemePresetPicker';

const useStyles = makeStyles({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalL,
    maxWidth: '960px',
  },
  item: {
    borderRadius: tokens.borderRadiusLarge,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground2,
  },
  header: { fontWeight: tokens.fontWeightSemibold },
  body: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    paddingBottom: tokens.spacingVerticalL,
  },
  accordion: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
});

/** One preferences section: a collapsed accordion item, opened by its header key. */
function Section({
  value,
  title,
  icon,
  children,
}: {
  readonly value: string;
  readonly title: string;
  readonly icon: IconName;
  readonly children: ReactNode;
}) {
  const styles = useStyles();
  return (
    <AccordionItem value={value} className={styles.item} id={`preferences-${value}`}>
      <AccordionHeader
        as="h3"
        size="large"
        icon={<IconTile icon={icon} />}
        className={styles.header}
      >
        {title}
      </AccordionHeader>
      <AccordionPanel className={styles.body}>{children}</AccordionPanel>
    </AccordionItem>
  );
}

/** Settings › Preferences: pilot identity, appearance, display and accessibility, cameras, each collapsed. */
export function PreferencesPage() {
  const styles = useStyles();
  const selection = usePreferencesStore((state) => state.theme);
  const setTheme = usePreferencesStore((state) => state.setTheme);
  const built = useResolvedTheme();
  // A link to `/settings/preferences#cameras` (CAM › VIEWS) opens that section and shows it.
  const section = useLocation().hash.slice(1);
  useEffect(() => {
    const item = section ? document.getElementById(`preferences-${section}`) : null;
    if (item && 'scrollIntoView' in item) item.scrollIntoView({ block: 'start' });
  }, [section]);

  return (
    <section className={styles.root} aria-labelledby="settings-title">
      <Title2 as="h2" id="settings-title">
        Preferences
      </Title2>
      <Accordion
        multiple
        collapsible
        defaultOpenItems={section ? [section] : []}
        className={styles.accordion}
      >
        <Section value="appearance" title="Appearance" icon="appearance">
          <Body1 as="p">
            Every theme is checked against WCAG AA contrast. Warning, caution and status colours
            keep their meaning in every theme.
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
        </Section>
        <Section value="identity" title="Pilot identity" icon="pilot">
          <PilotIdentityCard />
        </Section>
        <Section value="display" title="Display and accessibility" icon="display">
          <DisplayCard />
        </Section>
        <Section value="cameras" title="Cameras" icon="camera">
          <CameraSettings />
        </Section>
      </Accordion>
    </section>
  );
}
