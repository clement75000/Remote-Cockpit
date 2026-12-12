import { makeStyles, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';

/**
 * Where an entry panel (container `perf-fields`, see EntriesPanel) puts the label beside the
 * stepper, each entry one row of the group's shared grid (subgrid), so labels, keys and fields
 * line up: wide panels (RUNWAY beside WEATHER), and panels one field wide but not two, where a row
 * is shorter than a label stacked over its stepper.
 */
export const ROW_LAYOUT =
  '@container perf-fields (min-width: 740px) or ((min-width: 340px) and (max-width: 423px))';

/**
 * The page's own size (container `perf-page`, PerformancePage), not the screen's: entries and
 * result side by side from 660 px wide, when the page is also tall enough for a card header and
 * the readouts under it. A short page (a phone in landscape) keeps one column under the speed
 * strip, which then shows the V-speeds.
 */
const SIDE = '(min-width: 660px) and (min-height: 400px)';
export const TWO_COLUMNS = `@container perf-page ${SIDE}`;
export const ONE_COLUMN = '@container perf-page (max-width: 659.98px) or (max-height: 399.98px)';
const MEDIUM = `@container perf-page (660px <= width < 1180px) and (min-height: 400px)`;
const WIDE = `@container perf-page (min-width: 1180px) and (min-height: 400px)`;

/** Shared look of the performance pages: panels, primary readouts and limit status. */
export const usePerformanceStyles = makeStyles({
  /**
   * Entries, then the result; side by side once the page is wide enough (container query), each
   * column then scrolling on its own in the page's height: typing in the last entry never scrolls
   * the V-speeds away, and the page keys stay put.
   */
  page: {
    display: 'grid',
    gap: tokens.spacingHorizontalM,
    gridTemplateColumns: 'minmax(0, 1fr)',
    alignItems: 'start',
    // Bounded above: an open-ended rule here won over the wide one below and left the result
    // and the runway a quarter of the width each, wrapping every value. The result keeps 328 px:
    // its four readouts abreast.
    [MEDIUM]: {
      gridTemplateColumns: 'minmax(0, 3fr) minmax(328px, 2fr)',
    },
    // Wide: the runway diagram takes a third column beside the result (see `result`).
    [WIDE]: {
      gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 4fr)',
    },
    [TWO_COLUMNS]: {
      height: '100%',
      gridTemplateRows: 'minmax(0, 1fr)',
      alignItems: 'stretch',
    },
  },
  column: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    minWidth: 0,
    [TWO_COLUMNS]: {
      // Positioned: visually hidden labels stay inside the region that clips them.
      position: 'relative',
      minHeight: 0,
      overflowY: 'auto',
      overflowX: 'hidden',
      overscrollBehavior: 'contain',
    },
    // Three cards abreast share one bottom edge, when they fit.
    [WIDE]: { '& > *': { flexGrow: 1 } },
  },
  /**
   * Wide: the result and the runway diagram side by side, the result the wider (its four
   * readouts abreast), the drawing no wider than it reads well. Both share the top and bottom
   * edges of the entries' column. Below this, the diagram under the result.
   */
  result: {
    [WIDE]: {
      display: 'grid',
      gridTemplateColumns: 'minmax(0, 4fr) minmax(0, 3fr)',
      alignItems: 'stretch',
    },
  },
  choices: { display: 'flex', flexWrap: 'wrap', gap: tokens.spacingHorizontalL },
  mono: { fontFamily: tokens.fontFamilyMonospace, fontVariantNumeric: 'tabular-nums' },
  /** The status is always written too ("OK", "TOO SHORT"), never colour alone. */
  ok: { color: aviationVars.avNormal, fontWeight: tokens.fontWeightBold },
  exceeded: { color: aviationVars.avWarning, fontWeight: tokens.fontWeightBold },
  caution: { color: aviationVars.avCaution, fontWeight: tokens.fontWeightBold },
  muted: { color: tokens.colorNeutralForeground3 },
  label: {
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.06em',
    color: tokens.colorNeutralForeground2,
  },
  /** The verdict on the left, the advisory tag on the right: one line, wrapping when narrow. */
  statusLine: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: tokens.spacingHorizontalM,
    rowGap: tokens.spacingVerticalXS,
    '& > p': { margin: 0 },
  },
  /**
   * FR-OPS-06: on every result. Violet, computed/advisory (docs/architecture/17 §6.1): amber
   * would say caution on a result that is fine.
   */
  simOnly: {
    padding: `${tokens.spacingVerticalXXS} ${tokens.spacingHorizontalS}`,
    borderRadius: tokens.borderRadiusMedium,
    border: `${tokens.strokeWidthThin} solid ${aviationVars.avAdvisory}`,
    color: aviationVars.avAdvisory,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.06em',
    fontSize: tokens.fontSizeBase300,
    lineHeight: tokens.lineHeightBase300,
  },
});
