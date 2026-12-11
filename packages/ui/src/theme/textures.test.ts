import { describe, expect, it } from 'vitest';
import { AVIATION_TOKEN_KEYS } from './aviation-tokens';
import { buildTheme } from './build-theme';
import { contrastRatio } from './color';
import { NON_TEXT_CONTRAST, TEXT_CONTRAST } from './contrast-requirements';
import { PRESET_IDS, PRESETS, customDefinition } from './definitions';
import {
  CARD_TEXTURES,
  cardTextures,
  clearEdgeSpot,
  EDGE_FASTENER_SPOTS,
  edgeFasteners,
  edgeFastenerX,
  idealEdgeSpot,
  edgeFastenerStyles,
  fastenerVars,
  panelFlood,
  panelMaterialVars,
  panelPalette,
  underFlood,
  type DomeLight,
} from './textures';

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

const DOME: readonly (DomeLight | null)[] = [null, 'off', 'dim', 'brt'];
const ENDS = ['light', 'shade'] as const;

const floodCases = themes.flatMap((built) =>
  DOME.flatMap((dome) => ENDS.map((end) => [built.definition.id, dome, end, built] as const)),
);

describe.each(CARD_TEXTURES)('%s paint under the overhead flood', (texture) => {
  // The flood lights the paint only: what is printed on it must stay readable at both ends.
  it.each(floodCases)(
    'stays readable under %s, DOME %s, where the flood is at its %s',
    (_id, dome, end, built) => {
      const lighting = { integral: 50, dome };
      const palette = panelPalette(built, texture, lighting);
      const vars = panelMaterialVars(built, texture, lighting);
      const panel = underFlood(palette.panel, panelFlood(built, lighting), end);
      expect(contrastRatio(palette.legend, panel)).toBeGreaterThanOrEqual(TEXT_CONTRAST);
      expect(contrastRatio(palette.legendDim, panel)).toBeGreaterThanOrEqual(TEXT_CONTRAST);
      expect(contrastRatio(palette.line, panel)).toBeGreaterThanOrEqual(NON_TEXT_CONTRAST);
      for (const key of AVIATION_TOKEN_KEYS) {
        const colour = vars[`--${key}`];
        if (colour === undefined) continue;
        expect(contrastRatio(colour, panel), key).toBeGreaterThanOrEqual(NON_TEXT_CONTRAST);
      }
    },
  );
});

describe('overhead flood', () => {
  const night = buildTheme(PRESETS.night);
  const day = buildTheme(PRESETS.day);

  it('is daylight in every theme but Night, whatever the DOME switch', () => {
    expect(panelFlood(day, { integral: null, dome: 'off' })).toEqual(panelFlood(day));
  });

  it('follows the DOME switch at night: brighter pool and less shade as it turns up', () => {
    const off = panelFlood(night, { integral: null, dome: 'off' });
    const dim = panelFlood(night, { integral: null, dome: 'dim' });
    const brt = panelFlood(night, { integral: null, dome: 'brt' });
    expect(off.light).toBe(0);
    expect(dim.light).toBeGreaterThan(off.light);
    expect(brt.light).toBeGreaterThan(dim.light);
    expect(brt.shade).toBeLessThan(dim.shade);
    expect(dim.shade).toBeLessThan(off.shade);
  });

  it('assumes DIM when the aircraft does not say', () => {
    expect(panelFlood(night)).toEqual(panelFlood(night, { integral: null, dome: 'dim' }));
  });

  it('leaves black and white as they are', () => {
    const flood = panelFlood(day);
    for (const end of ENDS) {
      expect(underFlood('#000000', flood, end)).toBe('#000000');
      expect(underFlood('#FFFFFF', flood, end)).toBe('#FFFFFF');
    }
    expect(underFlood('#4E5D68', flood, 'light')).not.toBe('#4E5D68');
  });

  it('is drawn as CSS on the material', () => {
    const vars = panelMaterialVars(night, 'a320', { integral: 0, dome: 'brt' });
    expect(vars['--rc-flood-pool']).toContain('radial-gradient');
    expect(vars['--rc-flood-shade']).toContain('radial-gradient');
    expect(vars['--rc-panel-frame']).toMatch(/^#/);
  });
});

describe('fasteners', () => {
  it("locks each panel's fasteners at the same angles every render", () => {
    expect(fastenerVars('hyd-title')).toEqual(fastenerVars('hyd-title'));
  });

  it('varies the slots from panel to panel and within one panel', () => {
    const ids = ['fire-title', 'hyd-title', 'fuel-title', 'elec-title', 'adirs-title'];
    const corners = ids.map((id) => fastenerVars(id)['--rc-fastener-tl']);
    expect(new Set(corners).size).toBeGreaterThan(1);
    const own = Object.values(fastenerVars('elec-title'));
    expect(own).toHaveLength(8);
    expect(new Set(own).size).toBeGreaterThan(1);
  });

  it('holds long panels along their edges: the middle, then the thirds', () => {
    expect(edgeFasteners(420)).toBe(2);
    expect(edgeFasteners(560)).toBe(3);
    expect(edgeFasteners(899)).toBe(3);
    expect(edgeFasteners(900)).toBe(4);
  });

  it('keeps an edge fastener where it belongs on bare paint', () => {
    expect(clearEdgeSpot(300, 900, [])).toBe(300);
    expect(clearEdgeSpot(300, 900, [{ left: 100, right: 200 }])).toBe(300);
  });

  it('moves an edge fastener off a legend to the nearest clear side', () => {
    // AFT CABIN ending just short of the fastener: it moves right, past the clearance.
    expect(clearEdgeSpot(300, 900, [{ left: 240, right: 298 }])).toBe(304);
    // A button starting just after it: it moves left.
    expect(clearEdgeSpot(300, 900, [{ left: 312, right: 400 }])).toBe(297);
  });

  it('leaves an edge fastener where it belongs when nothing clear is in reach', () => {
    expect(clearEdgeSpot(300, 900, [{ left: 150, right: 450 }])).toBe(300);
  });

  it('places edge fasteners at the middle or the thirds before moving them clear', () => {
    expect(EDGE_FASTENER_SPOTS[2]).toEqual([]);
    expect(EDGE_FASTENER_SPOTS[3].map((s) => s.spot)).toEqual(['bottom-a']);
    expect(EDGE_FASTENER_SPOTS[4]).toHaveLength(4);
    expect(idealEdgeSpot(909, 1 / 3)).toBeCloseTo(300);
    expect(edgeFastenerX('top-a')).toBe('--rc-edge-top-a-x');
    expect(cardTextures.a320.backgroundPosition).toContain('var(--rc-edge-top-a-x');
  });

  it('draws one fastener mid-bottom, or two at the thirds of both edges', () => {
    const middle = edgeFastenerStyles['&[data-rc-edge-fasteners="3"]'];
    const thirds = edgeFastenerStyles['&[data-rc-edge-fasteners="4"]'];
    expect(middle).toMatchObject({
      '--rc-edge-a': '50%',
      '--rc-edge-top-a': 'none',
      '--rc-edge-top-b': 'none',
      '--rc-edge-bottom-b': 'none',
    });
    expect(middle?.['--rc-edge-bottom-a']).toContain('--rc-fastener-bottom-a');
    expect(thirds).toMatchObject({ '--rc-edge-a': '33.333%', '--rc-edge-b': '66.667%' });
    expect(thirds?.['--rc-edge-top-b']).toContain('--rc-fastener-top-b');
  });
});
