import { Radio, RadioGroup, makeStyles, tokens } from '@fluentui/react-components';
import { THEME_OPTIONS, type ThemeOption } from '../models/appearance';
import type { PresetId } from '@remote-cockpit/ui';

const useStyles = makeStyles({
  group: {
    display: 'grid',
    gap: tokens.spacingHorizontalM,
    gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
  },
  swatch: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    padding: tokens.spacingHorizontalS,
    borderRadius: tokens.borderRadiusMedium,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    fontSize: tokens.fontSizeBase200,
  },
  chip: { width: '14px', height: '14px', borderRadius: tokens.borderRadiusCircular },
});

/** Live miniature of a theme. Colours come from the built theme, never from literals. */
function Swatch({ option }: { readonly option: ThemeOption }) {
  const styles = useStyles();
  const { surface, text, accent, caution } = option.swatch;
  return (
    <span
      className={styles.swatch}
      style={{ backgroundColor: surface, color: text }}
      aria-hidden="true"
    >
      <span className={styles.chip} style={{ backgroundColor: accent }} />
      <span className={styles.chip} style={{ backgroundColor: caution }} />
      Aa 250 kt
    </span>
  );
}

export interface ThemePresetPickerProps {
  readonly selected: PresetId | null;
  readonly onSelect: (id: PresetId) => void;
}

export function ThemePresetPicker({ selected, onSelect }: ThemePresetPickerProps) {
  const styles = useStyles();
  return (
    <RadioGroup
      className={styles.group}
      aria-label="Theme presets"
      value={selected ?? ''}
      onChange={(_, data) => {
        const option = THEME_OPTIONS.find((o) => o.id === data.value);
        if (option) onSelect(option.id);
      }}
    >
      {THEME_OPTIONS.map((option) => (
        <Radio
          key={option.id}
          value={option.id}
          label={
            <span>
              <strong>{option.name}</strong>
              <br />
              <span>{option.description}</span>
              <br />
              <Swatch option={option} />
            </span>
          }
        />
      ))}
    </RadioGroup>
  );
}
