import { makeStyles, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';

/** Shared look of the performance pages: panels, primary readouts and limit status. */
export const usePerformanceStyles = makeStyles({
  page: {
    display: 'grid',
    gap: tokens.spacingHorizontalM,
    gridTemplateColumns: 'minmax(0, 1fr)',
    alignItems: 'start',
    '@media (min-width: 900px)': { gridTemplateColumns: 'minmax(0, 6fr) minmax(0, 5fr)' },
  },
  column: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM, minWidth: 0 },
  panel: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    padding: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusLarge,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    backgroundColor: tokens.colorNeutralBackground2,
    minWidth: 0,
  },
  /** Panel title with its unit switches on the right. */
  header: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    flexWrap: 'wrap',
  },
  switches: { display: 'flex', gap: tokens.spacingHorizontalS, marginInlineStart: 'auto' },
  panelTitle: {
    margin: 0,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.08em',
    color: tokens.colorNeutralForeground2,
  },
  choices: { display: 'flex', flexWrap: 'wrap', gap: tokens.spacingHorizontalL },
  mono: { fontFamily: tokens.fontFamilyMonospace, fontVariantNumeric: 'tabular-nums' },
  /** The status is always written too ("OK", "TOO SHORT"), never colour alone. */
  ok: { color: aviationVars.avNormal, fontWeight: tokens.fontWeightBold },
  exceeded: { color: aviationVars.avWarning, fontWeight: tokens.fontWeightBold },
  caution: { color: aviationVars.avCaution, fontWeight: tokens.fontWeightBold },
  muted: { color: tokens.colorNeutralForeground3 },
  label: {
    fontSize: tokens.fontSizeBase200,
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
    fontSize: tokens.fontSizeBase200,
    textAlign: 'center',
  },
});
