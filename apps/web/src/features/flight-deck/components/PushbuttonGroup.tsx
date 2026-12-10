import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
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
  oneLine: { minHeight: 0 },
  buttons: { display: 'flex', gap: touchTarget.gap, alignItems: 'flex-start' },
});

export interface PushbuttonGroupProps {
  /** Panel legend, one entry per printed line, e.g. ["CREW", "SUPPLY"]. */
  readonly title: readonly string[];
  readonly children: ReactNode;
  /**
   * Title on one line's room instead of two: for a column of one-line titles (APU MASTER SW,
   * START) sharing its title line with other cards' knob and switch titles.
   */
  readonly oneLine?: boolean;
}

/** Pushbuttons under their printed panel legend, e.g. "L TK PUMPS". Decorative: each button names itself. */
export function PushbuttonGroup({ title, children, oneLine = false }: PushbuttonGroupProps) {
  const styles = useStyles();
  return (
    <div className={styles.root}>
      <div
        className={mergeClasses(styles.legend, oneLine && styles.oneLine)}
        aria-hidden="true"
        data-legend=""
      >
        {title.map((line) => (
          <span key={line}>{line}</span>
        ))}
      </div>
      <div className={styles.buttons}>{children}</div>
    </div>
  );
}
