import { makeStyles, tokens } from '@fluentui/react-components';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import type { ReactNode } from 'react';

const useStyles = makeStyles({
  root: { display: 'inline-flex', flexDirection: 'column', alignItems: 'center' },
  legend: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    // Two printed lines' room, text at the bottom: one-line titles (MODE SEL) put their lens on
    // the same line as two-line ones (CREW SUPPLY, PROBE/WINDOW HEAT), across cards too.
    justifyContent: 'flex-end',
    minHeight: `calc(${tokens.lineHeightBase200} * 2)`,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    lineHeight: tokens.lineHeightBase200,
    letterSpacing: '0.08em',
    whiteSpace: 'nowrap',
    color: aviationVars.avPanelLegend,
  },
  buttons: { display: 'flex', gap: touchTarget.gap, alignItems: 'flex-start' },
});

export interface PushbuttonGroupProps {
  /** Panel legend, one entry per printed line, e.g. ["CTR TK", "L XFR"]. */
  readonly title: readonly string[];
  readonly children: ReactNode;
}

/** Pushbuttons under their printed panel legend, e.g. "L TK PUMPS". Decorative: each button names itself. */
export function PushbuttonGroup({ title, children }: PushbuttonGroupProps) {
  const styles = useStyles();
  return (
    <div className={styles.root}>
      <div className={styles.legend} aria-hidden="true">
        {title.map((line) => (
          <span key={line}>{line}</span>
        ))}
      </div>
      <div className={styles.buttons}>{children}</div>
    </div>
  );
}
