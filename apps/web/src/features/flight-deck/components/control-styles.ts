import { makeStyles, tokens } from '@fluentui/react-components';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';

/** Shared look of the Flight Deck pages: panels and large, glove-friendly buttons. */
export const useControlStyles = makeStyles({
  page: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
  panels: {
    display: 'grid',
    gap: tokens.spacingHorizontalL,
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
    gridAutoFlow: 'row dense',
    alignItems: 'stretch',
  },
  /** Three columns from tablet landscape up, cards of a row the same height. */
  grid3: {
    display: 'grid',
    gap: tokens.spacingHorizontalL,
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
    gridAutoFlow: 'row dense',
    alignItems: 'stretch',
    '@media (min-width: 1024px)': { gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' },
  },
  panel: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    padding: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusLarge,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground2,
  },
  /** Small one-switch cards (one per exterior light): more of them per row. */
  compactPanels: {
    display: 'grid',
    gap: tokens.spacingHorizontalL,
    gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 240px), 1fr))',
    alignItems: 'stretch',
  },
  tall: { gridRow: 'span 2' },
  fill: { width: '100%' },
  panelTitle: {
    margin: 0,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.08em',
    color: tokens.colorNeutralForeground2,
  },
  row: { display: 'flex', flexWrap: 'wrap', gap: touchTarget.gap, alignItems: 'center' },
  /**
   * The controls of a panel side by side, wrapping to the card width, so a page fits on one
   * screen instead of stacking one switch per line.
   */
  switches: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    columnGap: tokens.spacingHorizontalXL,
    rowGap: tokens.spacingVerticalM,
  },
  button: {
    minWidth: touchTarget.flightControl,
    minHeight: touchTarget.flightControl,
    paddingInline: tokens.spacingHorizontalM,
    border: `${tokens.strokeWidthThick} solid ${tokens.colorNeutralStroke1}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground3,
    color: tokens.colorNeutralForeground1,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase400,
    fontWeight: tokens.fontWeightBold,
    cursor: 'pointer',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
    ':disabled': { cursor: 'not-allowed', opacity: 0.5 },
  },
  readout: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeHero800,
    fontWeight: tokens.fontWeightSemibold,
    fontVariantNumeric: 'tabular-nums',
    color: tokens.colorNeutralForeground1,
    lineHeight: tokens.lineHeightHero800,
  },
  caption: {
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.06em',
    color: tokens.colorNeutralForeground3,
  },
  /** A sentence about the panel: on its own line, also inside `switches`. */
  notice: { margin: 0, flexBasis: '100%', color: tokens.colorNeutralForeground2 },
});
