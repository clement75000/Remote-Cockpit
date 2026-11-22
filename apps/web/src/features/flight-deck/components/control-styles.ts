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
    // Each card is as tall as its controls: no empty box under a short card in a tall row.
    alignItems: 'start',
  },
  /** Three columns from tablet landscape up; each card as tall as its controls. */
  grid3: {
    display: 'grid',
    gap: tokens.spacingHorizontalL,
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
    gridAutoFlow: 'row dense',
    alignItems: 'start',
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
    // 260px keeps three positions (RETRACT / OFF / ON) on one row.
    gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))',
    // One-switch cards all the same height, whichever row they are on and whether or not
    // a command status shows under the switch.
    gridAutoRows: '1fr',
    alignItems: 'stretch',
  },
  /** EFIS page: one row of columns, all as tall as the tallest, from tablet landscape up. */
  efisRow: {
    display: 'grid',
    gap: tokens.spacingHorizontalL,
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
    alignItems: 'stretch',
  },
  /** Cards stacked in one column of `efisRow`, sharing its height. */
  columnStack: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingHorizontalL,
    '& > *': { flexGrow: 1 },
  },
  /**
   * Masonry: cards of different heights packed in as many 300px columns as fit, each card
   * directly under the one above, so no row is padded to its tallest card.
   */
  masonry: {
    columnWidth: '300px',
    columnGap: tokens.spacingHorizontalL,
    '& > *': {
      breakInside: 'avoid',
      marginBottom: tokens.spacingVerticalL,
      width: '100%',
      boxSizing: 'border-box',
    },
  },
  /**
   * Beside a tall card on `grid3`: the next cards in a nested grid of their own, so their rows
   * are not stretched to the tall card's height. Below 1024px the cards stack in one column.
   */
  besideTall: {
    // Narrow: one column of cards beside (or under) the tall card.
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr)',
    gap: tokens.spacingHorizontalL,
    alignItems: 'start',
    '@media (min-width: 1024px)': {
      gridColumn: 'span 2',
      // Same rows as the tall card, so both end on one line.
      gridRow: 'span 2',
      // Two columns; a card row (the brakes) after the first four takes the whole width.
      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
      gap: tokens.spacingHorizontalL,
      // Cards side by side share one height: no hole under the shorter one.
      alignItems: 'stretch',
      '& > :nth-child(n+5)': { gridColumn: '1 / -1' },
    },
  },
  /** Cards side by side, each as wide as its controls, sharing the leftover width; wraps when narrow. */
  cardRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: tokens.spacingHorizontalL,
    '& > *': { flex: '1 1 auto' },
  },
  /**
   * Spans two rows; from 1024px it fills them, ending level with the block beside it (narrower,
   * the column beside it is a long stack and the card keeps its own height).
   */
  tall: { gridRow: 'span 2', '@media (min-width: 1024px)': { alignSelf: 'stretch' } },
  wide: { gridColumn: '1 / -1' },
  /** A knob line (StepControl) with its command status underneath; two per row when wide. */
  stepRow: { flex: '1 1 260px', display: 'flex', flexDirection: 'column', minWidth: 0 },
  /** A switch legend outside SwitchSelector (momentary keys), matching its look. */
  legend: {
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.06em',
    color: tokens.colorNeutralForeground2,
  },
  column: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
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
