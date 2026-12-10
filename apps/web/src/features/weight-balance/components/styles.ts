import { makeStyles, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';

/** Shared look of the Weight & Balance page: panels, readouts and limit status. */
export const useWeightBalanceStyles = makeStyles({
  mono: { fontFamily: tokens.fontFamilyMonospace, fontVariantNumeric: 'tabular-nums' },
  /** Within limits: the status is also written ("OK"), never colour alone. */
  ok: { color: aviationVars.avNormal, fontWeight: tokens.fontWeightBold },
  exceeded: { color: aviationVars.avWarning, fontWeight: tokens.fontWeightBold },
  muted: { color: tokens.colorNeutralForeground3 },
});

/** The page's tables (LOADSHEET, AIRCRAFT): one look, numbers right-aligned under their heads. */
export const useWeightTableStyles = makeStyles({
  table: {
    borderCollapse: 'collapse',
    width: '100%',
    fontSize: tokens.fontSizeBase400,
    '@media (max-width: 599px)': { fontSize: tokens.fontSizeBase300 },
  },
  cell: {
    textAlign: 'right',
    whiteSpace: 'nowrap',
    padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalS}`,
    '@media (max-width: 599px)': { paddingInline: tokens.spacingHorizontalXS },
    borderBottom: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
  },
  /** The cells' own side padding, so heads and values share one edge. */
  head: {
    textAlign: 'right',
    paddingInline: tokens.spacingHorizontalS,
    '@media (max-width: 599px)': { paddingInline: tokens.spacingHorizontalXS },
    color: tokens.colorNeutralForeground3,
    fontWeight: tokens.fontWeightRegular,
  },
  first: { textAlign: 'left' },
});
