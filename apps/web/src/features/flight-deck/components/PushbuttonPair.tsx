import { makeStyles, tokens } from '@fluentui/react-components';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import type { ReactNode } from 'react';

const useStyles = makeStyles({
  root: { display: 'inline-flex', flexDirection: 'column', alignItems: 'stretch' },
  /** Printed just above the frame, the numbers over their buttons. */
  caption: {
    display: 'grid',
    gridTemplateColumns: '1fr auto 1fr',
    justifyItems: 'center',
    // Two printed lines' room, less the frame's padding, text at the bottom: the pair's lenses
    // (BAT 1 / 2) then sit on the same line as a PushbuttonGroup's lenses (measured equal).
    alignItems: 'end',
    lineHeight: tokens.lineHeightBase200,
    minHeight: `calc(${tokens.lineHeightBase200} * 2 - ${tokens.spacingVerticalXS})`,
    marginBottom: tokens.spacingVerticalXXS,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.08em',
    color: aviationVars.avPanelLegend,
  },
  /** The frame printed around the buttons only. */
  buttons: {
    display: 'flex',
    gap: touchTarget.gap,
    padding: tokens.spacingVerticalXS,
    border: `${tokens.strokeWidthThick} solid ${aviationVars.avPanelLegend}`,
    borderRadius: tokens.borderRadiusLarge,
  },
});

export interface PushbuttonPairProps {
  /** Panel legend printed between the numbers, e.g. "BAT". */
  readonly title: string;
  readonly numbers: readonly [string, string];
  readonly children: ReactNode;
}

/** Two numbered pushbuttons under one printed legend, e.g. "1 BAT 2". Decorative: each button names itself. */
export function PushbuttonPair({ title, numbers, children }: PushbuttonPairProps) {
  const styles = useStyles();
  return (
    <div className={styles.root}>
      <div className={styles.caption} aria-hidden="true">
        <span>{numbers[0]}</span>
        <span>{title}</span>
        <span>{numbers[1]}</span>
      </div>
      <div className={styles.buttons}>{children}</div>
    </div>
  );
}
