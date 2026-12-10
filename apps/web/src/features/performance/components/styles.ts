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

/** Shared look of the performance pages: panels, primary readouts and limit status. */
export const usePerformanceStyles = makeStyles({
  /** Entries, then the result; side by side once the page is wide enough (container query). */
  page: {
    display: 'grid',
    gap: tokens.spacingHorizontalM,
    gridTemplateColumns: 'minmax(0, 1fr)',
    alignItems: 'start',
    // Bounded above: an open-ended rule here won over the wide one below and left the result
    // and the runway a quarter of the width each, wrapping every value.
    '@container perf-page (660px <= width < 1180px)': {
      gridTemplateColumns: 'minmax(0, 3fr) minmax(280px, 2fr)',
    },
    // Wide: the runway diagram takes a third column beside the result (see `result`). The three
    // cards then share one top and one bottom edge: each stretches to the tallest.
    '@container perf-page (min-width: 1180px)': {
      gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 4fr)',
      alignItems: 'stretch',
    },
  },
  column: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    minWidth: 0,
    '@container perf-page (min-width: 1180px)': { '& > *': { flexGrow: 1 } },
  },
  /**
   * Beside the entries the result stays in view while the entries scroll (screens too short for
   * both), so the V-speeds follow every change.
   */
  result: {
    '@container perf-page (min-width: 660px)': { position: 'sticky', top: 0 },
    // The result and the runway diagram side by side; below this, the diagram under the result.
    '@container perf-page (min-width: 1180px)': {
      display: 'grid',
      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
      alignItems: 'stretch',
      // Stretched to the entries' height, sticking would have nothing to do.
      position: 'static',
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
  /** FR-OPS-06: on every result. */
  simOnly: {
    margin: 0,
    padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalS}`,
    borderRadius: tokens.borderRadiusMedium,
    border: `${tokens.strokeWidthThick} solid ${aviationVars.avCaution}`,
    color: aviationVars.avCaution,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.06em',
    fontSize: tokens.fontSizeBase300,
    textAlign: 'center',
  },
});
