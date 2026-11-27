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
