import { makeStyles, tokens } from '@fluentui/react-components';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import type { AlertSeverity } from '../models/alert-log';

/** Colour is never the only signal: every severity has its glyph and a worded text. */
export const SEVERITY_GLYPH: Readonly<Record<AlertSeverity, string>> = {
  warning: '✕',
  caution: '⚠',
  advisory: 'ⓘ',
};

export const SEVERITY_WORD: Readonly<Record<AlertSeverity, string>> = {
  warning: 'Warning',
  caution: 'Caution',
  advisory: 'Advisory',
};

export const useAlertStyles = makeStyles({
  row: {
    display: 'grid',
    gridTemplateColumns: 'auto minmax(0, 1fr) auto',
    alignItems: 'center',
    columnGap: tokens.spacingHorizontalS,
    minHeight: touchTarget.standard,
    paddingInline: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusMedium,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
    borderLeftWidth: '6px',
    backgroundColor: tokens.colorNeutralBackground2,
    color: tokens.colorNeutralForeground1,
  },
  warning: { borderLeftColor: aviationVars.avWarning },
  caution: { borderLeftColor: aviationVars.avCaution },
  advisory: { borderLeftColor: aviationVars.avAdvisory },
  glyph: { fontWeight: tokens.fontWeightBold, fontSize: tokens.fontSizeBase400 },
  glyphWarning: { color: aviationVars.avWarning },
  glyphCaution: { color: aviationVars.avCaution },
  glyphAdvisory: { color: aviationVars.avAdvisory },
  text: {
    display: 'flex',
    flexDirection: 'column',
    minWidth: 0,
    paddingBlock: tokens.spacingVerticalXS,
    color: 'inherit',
    textDecorationLine: 'none',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
  title: {
    fontFamily: tokens.fontFamilyMonospace,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.03em',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  detail: { color: tokens.colorNeutralForeground2, fontSize: tokens.fontSizeBase200 },
  detailCompact: {
    '@media (max-width: 599px)': {
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap',
    },
  },
  time: {
    color: tokens.colorNeutralForeground3,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
  },
  close: { minWidth: touchTarget.minimum, minHeight: touchTarget.minimum },
});

export const GLYPH_CLASS = {
  warning: 'glyphWarning',
  caution: 'glyphCaution',
  advisory: 'glyphAdvisory',
} as const satisfies Record<AlertSeverity, string>;

/** "14:32Z". */
export const zulu = (at: number): string => {
  const date = new Date(at);
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}Z`;
};
