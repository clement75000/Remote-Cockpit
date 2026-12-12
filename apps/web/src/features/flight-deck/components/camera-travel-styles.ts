import { makeStyles, tokens } from '@fluentui/react-components';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import type { CSSProperties } from 'react';

/** Space between two travel keys, and between two groups on one row: one column grid. */
const GAP_PX = 8;

/**
 * Narrowest panel for each column count, from three up (two below). Keys stay 156 px or wider
 * ("Taxiway roadside · 14 s" on two lines), and the steps are picked for the tablets: four
 * columns on an iPad portrait (GROUND's eight plans on two rows), five on landscape, keys about
 * 200 px wide there so a reason fits under the name.
 */
const COLUMNS_FROM_PX: readonly (readonly [cols: number, px: number])[] = [
  [3, 500],
  [4, 640],
  [5, 840],
  [6, 1040],
  [7, 1220],
  [8, 1400],
  [9, 1580],
  [10, 1760],
];

/**
 * Column count by the panel's width. Each rule sets `--rc-travel-cols`, which `--rc-travel-tile`
 * turns into one key's width. The ranges don't overlap: Griffel orders `@container` rules by
 * their text, not by width.
 */
const COLUMN_RULES = Object.fromEntries(
  COLUMNS_FROM_PX.map(([cols, from], i) => {
    const to = COLUMNS_FROM_PX[i + 1]?.[1];
    const query =
      to === undefined
        ? `@container (min-width: ${String(from)}px)`
        : `@container (${String(from)}px <= width < ${String(to)}px)`;
    return [query, { '--rc-travel-cols': String(cols) }];
  }),
);

const TILE = 'var(--rc-travel-tile)';

/**
 * From five columns (a tablet landscape) each group's legend stands left of its keys instead of on
 * a row above them: three rows of height won back, so the page fits an iPad landscape.
 */
const LEGEND_BESIDE = '@container (min-width: 840px)';
const LEGEND_WIDTH = '7.5rem';
/** The legend column and its gap, taken from the keys' width (0 while the legend sits above). */
const LEGEND_SPACE = 'var(--rc-travel-legend)';

export const useTravelStyles = makeStyles({
  /** Measured by the column rules. */
  body: { width: '100%', containerType: 'inline-size' },
  /**
   * The groups side by side when they fit (short ones on a wide panel), else one under the other. Every
   * group is a whole number of keys wide, so the keys of all groups share one column grid.
   */
  groups: {
    display: 'flex',
    flexWrap: 'wrap',
    columnGap: `${String(GAP_PX)}px`,
    rowGap: tokens.spacingVerticalM,
    '--rc-travel-cols': '2',
    '--rc-travel-legend': '0px',
    '--rc-travel-tile': `calc((100cqi - ${LEGEND_SPACE} - (var(--rc-travel-cols) - 1) * ${String(GAP_PX)}px) / var(--rc-travel-cols))`,
    ...COLUMN_RULES,
    // Legends beside the keys: one gap between groups, the keys' own.
    [LEGEND_BESIDE]: {
      '--rc-travel-legend': `calc(${LEGEND_WIDTH} + ${String(GAP_PX)}px)`,
      rowGap: `${String(GAP_PX)}px`,
    },
  },
  /** `--rc-travel-keys` keys wide (the half pixel keeps two groups on a row they exactly fill). */
  group: {
    display: 'flex',
    flexDirection: 'column',
    // The legend sits on its keys: closer than one key to the next.
    gap: tokens.spacingVerticalXS,
    minWidth: 0,
    width: `min(100%, calc(${LEGEND_SPACE} + var(--rc-travel-keys) * ${TILE} + (var(--rc-travel-keys) - 1) * ${String(GAP_PX)}px - 0.5px))`,
    [LEGEND_BESIDE]: { flexDirection: 'row', gap: `${String(GAP_PX)}px` },
  },
  legend: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: tokens.spacingHorizontalM,
    // Beside the keys: the legend over its shared reason, level with the first row of keys.
    [LEGEND_BESIDE]: {
      flexDirection: 'column',
      alignItems: 'flex-start',
      justifyContent: 'center',
      flexShrink: 0,
      width: LEGEND_WIDTH,
      minHeight: touchTarget.standard,
      alignSelf: 'flex-start',
    },
  },
  legendText: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.08em',
    color: aviationVars.avPanelLegend,
  },
  /** Why a plan can't play, or what it does (ABOUT): quieter than the keys, never under 13 px. */
  note: {
    fontSize: tokens.fontSizeBase300,
    lineHeight: tokens.lineHeightBase300,
    color: tokens.colorNeutralForeground3,
  },
  keys: {
    display: 'grid',
    // 1fr soaks up sub-pixel rounding, so a row never drops its last key.
    gridTemplateColumns: `repeat(auto-fill, minmax(calc(${TILE} - 1px), 1fr))`,
    gap: `${String(GAP_PX)}px`,
    flexGrow: 1,
    minWidth: 0,
  },
  tile: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS, minWidth: 0 },
  // A camera move is not a flight control: the standard key height (two lines fit).
  key: {
    minHeight: touchTarget.standard,
    flexDirection: 'column',
    alignItems: 'flex-start',
    justifyContent: 'center',
    textAlign: 'start',
    fontWeight: tokens.fontWeightSemibold,
    userSelect: 'none',
  },
  /** "14 s" never breaks: a narrow key wraps the name instead. */
  duration: { whiteSpace: 'nowrap' },
  /** Why this plan alone can't play, inside its greyed key: every key keeps one height. */
  keyReason: { fontWeight: tokens.fontWeightRegular, lineHeight: tokens.lineHeightBase200 },
  /** The header's keys: hold time (a way to PREFS › Cameras) and ABOUT. */
  actions: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: touchTarget.gap },
  headerKey: { minHeight: touchTarget.minimum, userSelect: 'none' },
  /** A link drawn as a key, the whole key its target. */
  linkKey: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalXS,
    minHeight: touchTarget.minimum,
    paddingInline: tokens.spacingHorizontalM,
    boxSizing: 'border-box',
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorNeutralForeground1,
    fontWeight: tokens.fontWeightSemibold,
    textDecorationLine: 'none',
    userSelect: 'none',
    ':active': { backgroundColor: tokens.colorNeutralBackground1Pressed },
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
});

/** A group's width in keys, for `group`. */
export function groupWidth(keys: number): CSSProperties {
  const style: CSSProperties & Record<'--rc-travel-keys', string> = {
    '--rc-travel-keys': String(keys),
  };
  return style;
}
