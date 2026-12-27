import { describe, expect, it } from 'vitest';
import {
  RAMP_STEPS,
  contrastRatio,
  ensureContrast,
  generateRamp,
  hexToOklch,
  oklchToHex,
  parseHex,
  relativeLuminance,
  toHex,
} from './color';
import { AVIATION_TOKEN_KEYS } from './aviation-tokens';
import { CONTRAST_REQUIREMENTS } from './contrast-requirements';
import { PRESETS, PRESET_IDS, customDefinition, isPresetId } from './definitions';
import { buildTheme, getTheme, resolveTheme } from './build-theme';

describe('color maths', () => {
  it('parses and formats hex colours', () => {
    expect(toHex(parseHex('#abc'))).toBe('#AABBCC');
    expect(toHex(parseHex('1a5eaf'))).toBe('#1A5EAF');
    expect(() => parseHex('blue')).toThrow(RangeError);
  });

  it('computes WCAG luminance and contrast', () => {
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#FFFFFF')).toBeCloseTo(1, 6);
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 6);
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
    expect(contrastRatio('#123456', '#123456')).toBe(1);
  });

  it('round-trips through OKLCH', () => {
    for (const hex of ['#1A5EAF', '#FF4D4D', '#3DDC84', '#808080', '#000000', '#FFFFFF']) {
      expect(oklchToHex(hexToOklch(hex))).toBe(hex);
    }
  });

  it('maps out-of-gamut colours by reducing chroma', () => {
    const hex = oklchToHex({ l: 0.9, c: 0.4, h: 260 });
    expect(hex).toMatch(/^#[0-9A-F]{6}$/);
    expect(hexToOklch(hex).l).toBeCloseTo(0.9, 2);
  });

  it('ensureContrast keeps passing colours and fixes failing ones minimally', () => {
    expect(ensureContrast('#FFFFFF', '#000000', 4.5)).toBe('#FFFFFF');
    const fixed = ensureContrast('#FFB020', '#FFFFFF', 4.5);
    expect(contrastRatio(fixed, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(Math.abs(hexToOklch(fixed).h - hexToOklch('#FFB020').h)).toBeLessThan(15);
    const lifted = ensureContrast('#202020', '#000000', 4.5);
    expect(contrastRatio(lifted, '#000000')).toBeGreaterThanOrEqual(4.5);
    expect(ensureContrast('#777777', '#777777', 21)).toMatch(/#000000|#FFFFFF/);
  });

  it('generates a 16-step ramp with strictly increasing lightness', () => {
    const ramp = generateRamp('#BF5A17');
    const lightness = RAMP_STEPS.map((step) => hexToOklch(ramp[step]).l);
    expect(lightness).toHaveLength(16);
    for (let i = 1; i < lightness.length; i++) {
      expect(lightness[i]).toBeGreaterThan(lightness[i - 1] ?? 0);
    }
  });
});

describe('presets', () => {
  it.each(PRESET_IDS)('%s meets every contrast requirement', (id) => {
    const { report, theme } = resolveTheme({ kind: 'preset', id });
    const failures = report.checks.filter((check) => !check.passes);
    expect(failures).toEqual([]);
    for (const key of AVIATION_TOKEN_KEYS) expect(theme[key]).toMatch(/^#[0-9A-F]{6}$/i);
  });

  it('keeps Night dark-adapted and Day light', () => {
    expect(getTheme('night').colorNeutralBackground1).toBe('#0A0605');
    expect(relativeLuminance(getTheme('day').colorNeutralBackground1)).toBeGreaterThan(0.8);
  });

  it('tones the base map for each theme', () => {
    expect(resolveTheme({ kind: 'preset', id: 'day' }).map.brightnessMax).toBe(1);
    expect(resolveTheme({ kind: 'preset', id: 'dark' }).map.brightnessMax).toBeLessThan(1);
    const night = resolveTheme({ kind: 'preset', id: 'night' }).map;
    expect(night.brightnessMax).toBeLessThan(0.5);
    expect(night.saturation).toBeLessThan(-0.5);
    expect(resolveTheme({ kind: 'custom', accent: '#00FF00', mode: 'dark' }).map).toEqual(
      resolveTheme({ kind: 'preset', id: 'dark' }).map,
    );
  });

  it('shades terrain in greys only: a tint could be read as a terrain warning', () => {
    for (const id of PRESET_IDS) {
      const { relief } = resolveTheme({ kind: 'preset', id }).map;
      for (const hex of [relief.light, relief.shade]) {
        const rgb = parseHex(hex);
        expect(Math.max(...rgb) - Math.min(...rgb)).toBeLessThan(0.06);
      }
    }
  });

  it('recognises preset ids', () => {
    expect(isPresetId('glass')).toBe(true);
    expect(isPresetId('toString')).toBe(false);
    expect(isPresetId(3)).toBe(false);
  });

  it('caches built themes', () => {
    expect(resolveTheme({ kind: 'preset', id: 'dark' })).toBe(
      resolveTheme({ kind: 'preset', id: 'dark' }),
    );
  });
});

describe('custom themes', () => {
  // Deliberately hostile accents: neon, pastel, near-white, near-black, grey, every hue.
  const ACCENTS = [
    '#FFFF00',
    '#00FF00',
    '#00FFFF',
    '#FF00FF',
    '#FF0000',
    '#0000FF',
    '#FFC0CB',
    '#F5F5DC',
    '#FAFAFA',
    '#050505',
    '#808080',
    '#7F3FBF',
    '#BF7F3F',
    '#3FBF7F',
    '#1E90FF',
    '#8B0000',
  ];

  it.each(
    ACCENTS.flatMap(
      (accent) =>
        [
          [accent, 'light'],
          [accent, 'dark'],
        ] as const,
    ),
  )('accent %s on a %s base is accessible', (accent, mode) => {
    const { report } = resolveTheme({ kind: 'custom', accent, mode });
    expect(report.checks.filter((check) => !check.passes)).toEqual([]);
  });

  it('reports what it adjusted', () => {
    const { report } = buildTheme(customDefinition('#FFFF00', 'light'));
    expect(report.passes).toBe(true);
    for (const adjustment of report.adjustments) expect(adjustment.from).not.toBe(adjustment.to);
  });

  it('falls back to the default accent for an invalid colour', () => {
    const { definition, report } = buildTheme(customDefinition('not-a-colour', 'dark'));
    expect(definition.accent).toBe('#1A5EAF');
    expect(report.passes).toBe(true);
  });

  it('takes the accent hue into the brand colours', () => {
    const green = resolveTheme({ kind: 'custom', accent: '#2E7D32', mode: 'dark' }).theme;
    const hue = hexToOklch(green.colorBrandBackground).h;
    expect(Math.abs(hue - hexToOklch('#2E7D32').h)).toBeLessThan(10);
  });
});

describe('contrast requirements', () => {
  it('cover text, brand buttons, aviation colours and control borders', () => {
    const purposes = new Set(CONTRAST_REQUIREMENTS.map((r) => r.purpose));
    expect(purposes).toContain('Text on primary buttons');
    expect(purposes).toContain('Input and control borders');
    expect(CONTRAST_REQUIREMENTS.length).toBeGreaterThan(30);
    expect(Object.keys(PRESETS)).toEqual(PRESET_IDS);
  });
});

describe('colour-blind safe preset', () => {
  // Viénot, Brettel & Mollon (1999) dichromat simulation on linear sRGB.
  const MATRICES = {
    deuteranopia: [
      [0.29275, 0.70725, 0],
      [0.29275, 0.70725, 0],
      [-0.02234, 0.02234, 1],
    ],
    protanopia: [
      [0.11238, 0.88762, 0],
      [0.11238, 0.88762, 0],
      [0.00401, -0.00401, 1],
    ],
  } as const;
  const linear = (hex: string): number[] =>
    [1, 3, 5].map((i) => {
      const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
  const simulate = (hex: string, matrix: readonly (readonly number[])[]) => {
    const rgb = linear(hex);
    return matrix.map((row) => row.reduce((sum, k, i) => sum + k * (rgb[i] ?? 0), 0));
  };
  const distance = (a: number[], b: number[]) =>
    Math.hypot(...a.map((value, i) => value - (b[i] ?? 0)));

  it.each(Object.entries(MATRICES))('keeps the semantic pairs apart under %s', (_, matrix) => {
    const { theme } = resolveTheme({ kind: 'preset', id: 'cvd' });
    const pairs = [
      ['avNormal', 'avWarning'],
      ['avNormal', 'avCaution'],
      ['avSelected', 'avManaged'],
      ['avSelected', 'avNormal'],
    ] as const;
    for (const [a, b] of pairs)
      expect(distance(simulate(theme[a], matrix), simulate(theme[b], matrix))).toBeGreaterThan(0.1);
  });
});
