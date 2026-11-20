import {
  PRESETS,
  PRESET_IDS,
  resolveTheme,
  type BuiltTheme,
  type PresetId,
  type ThemeMode,
  type ThemeSelection,
} from '@remote-cockpit/ui';

export interface ThemeOption {
  readonly id: PresetId;
  readonly name: string;
  readonly description: string;
  /** Resolved colours for the preview swatch. */
  readonly swatch: {
    readonly surface: string;
    readonly text: string;
    readonly accent: string;
    readonly caution: string;
  };
}

const swatchOf = ({ theme }: BuiltTheme): ThemeOption['swatch'] => ({
  surface: theme.colorNeutralBackground1,
  text: theme.colorNeutralForeground1,
  accent: theme.colorBrandBackground,
  caution: theme.avCaution,
});

export const THEME_OPTIONS: readonly ThemeOption[] = PRESET_IDS.map((id) => ({
  id,
  name: PRESETS[id].name,
  description: PRESETS[id].description,
  swatch: swatchOf(resolveTheme({ kind: 'preset', id })),
}));

export interface CustomThemeDraft {
  readonly accent: string;
  readonly mode: ThemeMode;
}

/** Starting point for the custom editor: the current custom theme, or the current preset's base. */
export function customDraftFor(selection: ThemeSelection): CustomThemeDraft {
  if (selection.kind === 'custom') return { accent: selection.accent, mode: selection.mode };
  const preset = PRESETS[selection.id];
  return { accent: preset.accent, mode: preset.mode };
}

export interface AccessibilitySummary {
  readonly passes: boolean;
  readonly checked: number;
  readonly adjusted: number;
  readonly message: string;
}

/** Plain-language result of the theme's contrast audit, shown under the editor. */
export function accessibilitySummary({ report }: BuiltTheme): AccessibilitySummary {
  const adjusted = new Set(report.adjustments.map((a) => a.token)).size;
  const checked = report.checks.length;
  if (!report.passes) {
    return {
      passes: false,
      checked,
      adjusted,
      message: 'Some colour pairs are below WCAG AA contrast.',
    };
  }
  return {
    passes: true,
    checked,
    adjusted,
    message:
      adjusted === 0
        ? `All ${String(checked)} colour pairs meet WCAG AA contrast.`
        : `All ${String(checked)} colour pairs meet WCAG AA contrast. ${String(adjusted)} colours were adjusted for readability.`,
  };
}
