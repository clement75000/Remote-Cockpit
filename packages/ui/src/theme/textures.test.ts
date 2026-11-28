import { describe, expect, it } from 'vitest';
import { AVIATION_TOKEN_KEYS } from './aviation-tokens';
import { buildTheme } from './build-theme';
import { contrastRatio } from './color';
import { NON_TEXT_CONTRAST, TEXT_CONTRAST } from './contrast-requirements';
import { PRESET_IDS, PRESETS, customDefinition } from './definitions';
import { CARD_TEXTURES, cardTextures, panelMaterialVars, panelPalette } from './textures';

const themes = [
  ...PRESET_IDS.map((id) => buildTheme(PRESETS[id])),
  buildTheme(customDefinition('#1A5EAF', 'light')),
  buildTheme(customDefinition('#1A5EAF', 'dark')),
];

const LIGHTING = [null, 0, 35, 100] as const;

const cases = themes.flatMap((built) =>
  LIGHTING.map((integral) => [built.definition.id, integral, built] as const),
);

describe.each(CARD_TEXTURES)('%s panel material', (texture) => {
  it.each(cases)(
    'is readable under %s with the integral lighting at %s',
    (_id, integral, built) => {
      const palette = panelPalette(built, texture, { integral });
      const vars = panelMaterialVars(built, texture, { integral });
      expect(contrastRatio(palette.legend, palette.panel)).toBeGreaterThanOrEqual(TEXT_CONTRAST);
      expect(contrastRatio(palette.legendDim, palette.panel)).toBeGreaterThanOrEqual(TEXT_CONTRAST);
      expect(contrastRatio(palette.legend, palette.face)).toBeGreaterThanOrEqual(TEXT_CONTRAST);
      expect(contrastRatio(palette.legendDim, palette.face)).toBeGreaterThanOrEqual(TEXT_CONTRAST);
      expect(contrastRatio(palette.line, palette.panel)).toBeGreaterThanOrEqual(NON_TEXT_CONTRAST);
      for (const key of AVIATION_TOKEN_KEYS) {
        const colour = vars[`--${key}`];
        expect(colour, key).toBeDefined();
        if (colour === undefined) continue;
        expect(contrastRatio(colour, palette.face), key).toBeGreaterThanOrEqual(TEXT_CONTRAST);
        expect(contrastRatio(colour, palette.panel), key).toBeGreaterThanOrEqual(NON_TEXT_CONTRAST);
      }
    },
  );
});

describe('night integral lighting', () => {
  const night = buildTheme(PRESETS.night);
  const day = buildTheme(PRESETS.day);

  it('brightens the lettering as the knob turns up', () => {
    const off = panelPalette(night, 'a320', { integral: 0 }).legend;
    const brt = panelPalette(night, 'a320', { integral: 100 }).legend;
    const panel = panelPalette(night, 'a320').panel;
    expect(contrastRatio(brt, panel)).toBeGreaterThan(contrastRatio(off, panel));
  });

  it('glows only when lit, and only at night', () => {
    expect(panelMaterialVars(night, 'a320', { integral: 0 })['--rc-legend-shadow']).not.toContain(
      'color-mix',
    );
    expect(panelMaterialVars(night, 'a320', { integral: 80 })['--rc-legend-shadow']).toContain(
      'color-mix',
    );
    expect(panelMaterialVars(day, 'a320', { integral: 80 })).toEqual(
      panelMaterialVars(day, 'a320', { integral: 0 }),
    );
  });

  it('places all four fasteners the same distance from both edges', () => {
    const corners = cardTextures.a320.backgroundPosition.split(', ').slice(0, 4);
    expect(corners).toEqual([
      'left 5px top 5px',
      'right 5px top 5px',
      'left 5px bottom 5px',
      'right 5px bottom 5px',
    ]);
  });
});
