import { makeStyles, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';

/** Shared look of the Weight & Balance page: panels, readouts and limit status. */
export const useWeightBalanceStyles = makeStyles({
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
  panelTitle: {
    margin: 0,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.08em',
    color: tokens.colorNeutralForeground2,
  },
  /** Panel title with its unit switch on the right. */
  header: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS },
  mono: { fontFamily: tokens.fontFamilyMonospace, fontVariantNumeric: 'tabular-nums' },
  /** Within limits: the status is also written ("OK"), never colour alone. */
  ok: { color: aviationVars.avNormal, fontWeight: tokens.fontWeightBold },
  exceeded: { color: aviationVars.avWarning, fontWeight: tokens.fontWeightBold },
  muted: { color: tokens.colorNeutralForeground3 },
});
