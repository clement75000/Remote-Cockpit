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
  /** A position indicator with its IN TRANSIT badge on the same line. */
  indicatorRow: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalM,
    width: '100%',
    maxWidth: '312px',
  },
  /** A switch with its live indicator to its right, wrapping under it when narrow. */
  inlineIndicator: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    columnGap: tokens.spacingHorizontalL,
    rowGap: tokens.spacingVerticalXS,
  },
  /**
   * Keeps the indicator to the right of its switch at any width. On a narrow card the switch
   * wraps its keys onto a second row (each key keeps its legend); the drawing gives way first.
   */
  indicatorRight: {
    flexWrap: 'nowrap',
    alignItems: 'center',
    '& > :first-child': { flex: '1 1 auto', minWidth: 0 },
    // 120px, not 150: at 150 a 477px FLAPS row left the five keys exactly their 312px, and
    // sub-pixel rounding wrapped FULL. Shrinks ~100× faster than the switch, so it gives way first.
    '& > svg': { flex: '0 100 120px', minWidth: '56px' },
  },
  /** F/CTL: tighter spacing; the gear & brakes row sits beside the quadrant, under the other cards. */
  quadrantSpan3: {
    // One spacing between every card, across and down (a little closer than the other pages,
    // so the whole pedestal fits a 820px tablet), the nested blocks included.
    gap: tokens.spacingHorizontalM,
    '& > :nth-child(2), & > :nth-child(3)': { gap: tokens.spacingHorizontalM },
    // Slightly tighter cards, so the whole page fits a laptop screen.
    '& section': {
      gap: tokens.spacingVerticalS,
      paddingTop: tokens.spacingVerticalS,
      paddingBottom: tokens.spacingVerticalS,
    },
    // The blocks beside the quadrant fill their rows, so every column ends on one bottom line.
    '@media (min-width: 1024px)': {
      '& > :nth-child(2), & > :nth-child(3)': {
        gap: tokens.spacingHorizontalM,
        alignSelf: 'stretch',
      },
    },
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
  /** The two EFIS panels: wide enough for baro and ND controls side by side in each. */
  efisPanels: {
    display: 'grid',
    gap: tokens.spacingHorizontalL,
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 460px), 1fr))',
  },
  /** Overhead: slightly tighter cards and columns, so the page fits a laptop screen. */
  compactCards: {
    gap: tokens.spacingHorizontalM,
    '& > div': { gap: tokens.spacingVerticalM },
    '& section': {
      gap: tokens.spacingVerticalS,
      paddingTop: tokens.spacingVerticalS,
      // As the sides (M), not S: the bottom lenses of ELEC sat 8px off the border, tighter than
      // the card's 12px sides. The header row gives the top its own room.
      paddingBottom: tokens.spacingVerticalM,
    },
  },
  /**
   * One OVHD page: its cards side by side while each keeps 30rem (ADIRS's three 10rem dials), else
   * stacked. Groups are sized to fill one tablet screen; only phones scroll, inside this region.
   */
  overheadGroup: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 30rem), 1fr))',
    alignItems: 'start',
    alignContent: 'start',
    // No scroll region of its own: the section's page region already scrolls (when a group
    // can't fit), and two nested scrollers fight over the finger.
    // Size container, so a group can lay its cards out by the room it really has.
    containerType: 'inline-size',
  },
  /**
   * OVHD ELEC/AIR: ELEC above AIR COND across the full width; side by side from 125rem (2000 px)
   * of group width, where each card is near its natural width rather than spread over the screen.
   */
  elecAir: {
    gridColumn: '1 / -1',
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr)',
    gap: tokens.spacingHorizontalM,
    alignItems: 'start',
    '@container (min-width: 125rem)': { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
  },
  /**
   * The overhead's upper part as on the aircraft: a narrow left column (ADIRS) and a wide right
   * one (FIRE, HYD, FUEL stacked). One column on narrow screens.
   */
  overheadMain: {
    gridColumn: '1 / -1',
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr)',
    gap: tokens.spacingHorizontalM,
    alignItems: 'start',
    minWidth: 0,
    // By the group's width, not the viewport's: FitHeight's zoom widens the group, so a laptop
    // that zooms the page down also gets the shorter two-column layouts (the stack is 1250 px).
    // FIRE keeps its one row from 840 px, FUEL from 610 px. Mid widths: FIRE across the top, then
    // ADIRS beside HYD over FUEL, bottoms level.
    '@container (66rem <= width < 80.5rem)': {
      gridTemplateColumns: '27rem minmax(0, 1fr)',
      gridTemplateAreas: '"fire fire" "adirs hyd" "adirs fuel"',
      gridTemplateRows: 'auto auto 1fr',
      '& > :first-child': { gridArea: 'adirs', alignSelf: 'stretch' },
      '& > :first-child > section': { flexGrow: 1 },
      '& > :last-child': { display: 'contents' },
      '& section[aria-labelledby="fire-title"]': { gridArea: 'fire' },
      '& section[aria-labelledby="hyd-title"]': { gridArea: 'hyd' },
      '& section[aria-labelledby="fuel-title"]': { gridArea: 'fuel', alignSelf: 'stretch' },
    },
    // Side by side once FIRE keeps its one row beside ADIRS's three knobs (27rem + 840 px).
    '@container (min-width: 80.5rem)': { gridTemplateColumns: '27rem minmax(0, 1fr)' },
  },
  /**
   * The overhead's lower part: cards side by side on one row as on the aircraft (ANTI ICE | CABIN
   * PRESS, then EXT LT | APU | INT LT), wrapping when narrow.
   */
  overheadRow: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'stretch',
    gap: tokens.spacingHorizontalM,
    minWidth: 0,
    '& > *': { flex: '1 1 18rem', minWidth: 0 },
  },
  /** PRESS/LT right column: the container the lights grid lays itself out by. */
  lightsColumn: {
    display: 'flex',
    flexDirection: 'column',
    minWidth: 0,
    containerType: 'inline-size',
  },
  /**
   * PRESS/LT: ANTI ICE · SIGNS | CABIN PRESS over EXT LT | APU | INT LT. From 60rem the two
   * rows share one column grid, so the gutters line up (were 6 px apart). The column minimums keep
   * EXT LT's four switch columns (4 × 6.5rem + gaps + padding, with slack for zoom rounding: else a third row of switches made
   * the page too tall for a 700 px screen) and INT LT's two. Narrower, each row wraps on its own.
   */
  lightsGrid: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingHorizontalM,
    flexGrow: 1,
    '& > :last-child': { flexGrow: 1 },
    '@container (min-width: 60rem)': {
      display: 'grid',
      gridTemplateColumns: 'minmax(30.25rem, 1.15fr) auto minmax(21.25rem, 1fr)',
      gridTemplateRows: 'auto 1fr',
    },
  },
  /** The rows of `lightsGrid`: their cards become its cells when it is a grid. */
  lightsRow: {
    '@container (min-width: 60rem)': {
      display: 'contents',
      // ANTI ICE & SIGNS over EXT LT; CABIN PRESS over APU and INT LT.
      '& > :first-child': { gridColumn: '1' },
      '& > :nth-child(2):last-child': { gridColumn: '2 / -1' },
    },
  },
  /** The overhead's lower part: OXYGEN, CALLS and WIPER on the left of the wide panels. */
  overheadLower: {
    gridColumn: '1 / -1',
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr)',
    gap: tokens.spacingHorizontalM,
    alignItems: 'start',
    minWidth: 0,
    // By the group's width, not the viewport's (was 1100px): FitHeight's zoom widens the group,
    // so a 1024px tablet that zooms the page down gets the two columns instead of a 1400px stack.
    '@container (min-width: 60rem)': {
      gridTemplateColumns: '18rem minmax(0, 1fr)',
      // Both columns end on one line: the last card of each (WIPERS, the lights row) grows.
      alignItems: 'stretch',
      '& > div > :last-child': { flexGrow: 1 },
    },
  },
  /** In an `overheadRow`: a card that takes its own width only (APU). */
  rowNarrow: { flex: '0 0 auto', display: 'flex', gridColumn: '2', '& > *': { flexGrow: 1 } },
  /** In an `overheadRow`: the widest card (EXT LT: its three-position switches need room). */
  rowWidest: {
    flex: '3 1 28rem',
    display: 'flex',
    gridColumn: '1',
    minWidth: 0,
    '& > *': { flexGrow: 1 },
  },
  /** In an `overheadRow`: a card that takes the larger share (EXT LT, INT LT). */
  rowWide: {
    flex: '2 1 24rem',
    display: 'flex',
    gridColumn: '3',
    minWidth: 0,
    '& > *': { flexGrow: 1 },
  },
  /** A card of an OVHD group across every column (FIRE keeps its one row). */
  groupFull: { gridColumn: '1 / -1', minWidth: 0 },
  /** Several small cards sharing one column of an OVHD group. */
  groupStack: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    minWidth: 0,
  },
  /** A `groupStack` whose last card takes the spare height, ending level with the card beside it. */
  fillLast: { '& > :last-child': { flexGrow: 1 } },
  /** Rotary knobs side by side (ADIRS 1, 3, 2), wrapping when the card is narrow. */
  rotaryRow: {
    // Full card width: in a shrink-to-fit card body an auto-fit grid collapses to one column.
    width: '100%',
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(10rem, 1fr))',
    gap: tokens.spacingHorizontalS,
    justifyItems: 'center',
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
      // F/CTL: one column of rows (SPEED BRAKE, then the `fctlRow`s), each row sharing its own
      // width, so FLAPS and PITCH TRIM aren't held to the width of the cards in other rows.
      '&[data-fctl]': { gridTemplateColumns: 'minmax(0, 1fr)' },
    },
  },
  /**
   * F/CTL row beside the quadrant: the lead card (FLAPS, PITCH TRIM) takes what the cards after it
   * leave, those only as wide as their keys; wraps when narrow.
   */
  fctlRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: tokens.spacingHorizontalM,
    // Cards keep their own height: stretched to a taller neighbour they showed an empty bottom.
    alignItems: 'flex-start',
    '& > *': { flex: '0 1 auto', minWidth: 0 },
    '& > :first-child': { flex: '1 1 20rem' },
  },
  /**
   * SPEED BRAKE: HANDLE and GND SPLR side by side, keys bottom-aligned on one baseline, the
   * spoiler drawing after them; the drawing wraps below first, the switches only on a phone.
   */
  speedbrakeLine: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    columnGap: tokens.spacingHorizontalL,
    rowGap: tokens.spacingVerticalXS,
    '& > svg': { flex: '1 100 120px', minWidth: '56px', maxWidth: '150px' },
  },
  /** An `fctlRow` whose cards share one height (SPEED BRAKE and AUTO BRK end on one line). */
  fctlRowEven: { alignItems: 'stretch' },
  /**
   * The SPEED BRAKE, FLAPS and PITCH TRIM rows: the card after the lead one (AUTO BRK, PARK BRK,
   * RUDDER TRIM + A/SKID) has one fixed width, RUDDER TRIM's L · value · R · RESET, so the three
   * lead cards share one width and right edge.
   */
  // A fixed column, never wider than a phone's content area.
  fctlPair: {
    // border-box: the brake cards' padding and border count in the 20rem, as in the RUDDER TRIM
    // column (no padding); content-box made them 26px wider and broke the shared edge.
    '& > :nth-child(2)': {
      flex: '0 0 min(20rem, 100%)',
      minWidth: 0,
      maxWidth: '100%',
      boxSizing: 'border-box',
    },
  },
  /** F/CTL cards sharing one cell of the block beside the quadrant (RUDDER TRIM, A/SKID). */
  fctlStack: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingHorizontalM,
    minWidth: 0,
  },
  /**
   * An `fctlStack` whose last card (ENGINES) takes the column's spare height, so the column ends
   * level with the one beside it instead of leaving a hole under the card above.
   */
  fctlFill: { '& > :last-child': { flexGrow: 1 } },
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
  tall: {
    gridRow: 'span 2',
    // The controls take the stretched height too, so a quadrant can fill the card.
    '@media (min-width: 1024px)': { alignSelf: 'stretch', '& > :last-child': { flexGrow: 1 } },
  },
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
  /** Card legend on the left, its camera views on the right. */
  panelHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: tokens.spacingHorizontalS,
  },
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
  /** Digit height of a stand-alone segment window (ATC squawk), level with a flight-control key. */
  segmentWindow: { fontSize: tokens.fontSizeHero800 },
  caption: {
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.06em',
    color: tokens.colorNeutralForeground3,
  },
  /** A sentence about the panel: on its own line, also inside `switches`. */
  notice: { margin: 0, flexBasis: '100%', color: tokens.colorNeutralForeground2 },
});
