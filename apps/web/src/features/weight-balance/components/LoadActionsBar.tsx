import { Button, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { touchTarget } from '@remote-cockpit/ui';
import type { ReactNode } from 'react';
import { SimBriefLoadButton, useSimBriefError } from '../../navigation';
import { useWeightBalanceStyles } from './styles';

const useStyles = makeStyles({
  /** Above the LOAD entries it fills, at the head of the page. */
  bar: { display: 'flex', flexDirection: 'column', minWidth: 0 },
  /**
   * One line, in workflow order: fill the load (SimBrief, then the OFP figures, or CLEAR), then
   * SEND, the widest, at the far end apart from CLEAR. Every key one height; a legend wraps inside
   * its key rather than the row wrapping. The status, when there is one, goes under the keys.
   */
  keys: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, minmax(0, 1fr)) minmax(0, 1.6fr)',
    gridTemplateAreas:
      '"simbrief ofp clear send" "status status status status" "alert alert alert alert"',
    alignItems: 'stretch',
    columnGap: touchTarget.gap,
  },
  key: {
    minHeight: touchTarget.standard,
    minWidth: 0,
    paddingInline: tokens.spacingHorizontalS,
    whiteSpace: 'normal',
    textAlign: 'center',
  },
  simbrief: { gridArea: 'simbrief' },
  ofp: { gridArea: 'ofp' },
  clear: { gridArea: 'clear' },
  sendCell: { gridArea: 'send', display: 'flex', flexDirection: 'column', minWidth: 0 },
  send: { flexGrow: 1, fontWeight: tokens.fontWeightBold },
  /** Why SEND is off, or what the aircraft is doing; right under SEND, where the eye is. */
  status: {
    gridArea: 'status',
    minWidth: 0,
    marginTop: tokens.spacingVerticalXS,
    textAlign: 'end',
    ':empty': { display: 'none' },
  },
  alert: { gridArea: 'alert', minWidth: 0, marginTop: tokens.spacingVerticalXS, textAlign: 'end' },
});

export interface LoadActionsBarProps {
  /** `null` when the active plan has no OFP load figures. */
  readonly onFromOfp: (() => void) | null;
  readonly onClear: () => void;
  /** `null`: this aircraft cannot be loaded from the app. */
  readonly onSend: (() => void) | null;
  readonly sendDisabledReason: string | null;
  /** Boarding or refuelling in progress, `null` when idle. */
  readonly activity: string | null;
  /** Lifecycle of the last loadsheet sent. */
  readonly commandStatus: ReactNode;
  /** Placement in the page's grid. */
  readonly className?: string | undefined;
}

/** Every action of the Weight & Balance page in one row, in the order they are used (W-5). */
export function LoadActionsBar(props: LoadActionsBarProps) {
  const { onFromOfp, onClear, onSend, sendDisabledReason, activity, commandStatus, className } =
    props;
  const styles = useStyles();
  const wb = useWeightBalanceStyles();
  const simBriefError = useSimBriefError();
  return (
    <section className={mergeClasses(styles.bar, className)} aria-label="Loadsheet actions">
      <div className={styles.keys}>
        <SimBriefLoadButton
          className={mergeClasses(styles.key, styles.simbrief)}
          label="SIMBRIEF"
          setupLink
        />
        <Button
          className={mergeClasses(styles.key, styles.ofp)}
          size="large"
          disabled={onFromOfp === null}
          onClick={onFromOfp ?? undefined}
        >
          FROM OFP
        </Button>
        <Button
          className={mergeClasses(styles.key, styles.clear)}
          size="large"
          appearance="subtle"
          onClick={onClear}
        >
          CLEAR
        </Button>
        <span className={mergeClasses(styles.status, wb.muted)} role="status">
          {sendDisabledReason ?? activity ?? ''}
        </span>
        {simBriefError && (
          <span className={mergeClasses(styles.alert, wb.exceeded)} role="alert">
            SimBrief: {simBriefError}
          </span>
        )}
        {onSend && (
          <div className={styles.sendCell}>
            <Button
              className={mergeClasses(styles.key, styles.send)}
              appearance="primary"
              size="large"
              disabled={sendDisabledReason !== null}
              onClick={onSend}
            >
              SEND TO AIRCRAFT
            </Button>
            {commandStatus}
          </div>
        )}
      </div>
    </section>
  );
}
