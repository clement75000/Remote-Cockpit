import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { aviationVars, useSettleFlash } from '@remote-cockpit/ui';
import type { ReactNode } from 'react';
import { lifecycleText, type ControlLifecycle } from '../models/command-lifecycle';

const useStyles = makeStyles({
  // Screen readers hear every step (SENDING…, CONFIRMED); the eye gets the control's own glow.
  spoken: {
    position: 'absolute',
    width: '1px',
    height: '1px',
    overflow: 'hidden',
    clipPath: 'inset(50%)',
    whiteSpace: 'nowrap',
  },
  problem: {
    display: 'block',
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.04em',
    color: aviationVars.avCaution,
  },
  frame: { borderRadius: tokens.borderRadiusMedium },
  pending: { boxShadow: `0 0 0 2px ${aviationVars.avSelected}` },
  failed: { outline: `2px solid ${aviationVars.avCaution}` },
});

export interface CommandStatusProps {
  readonly lifecycle: ControlLifecycle;
  /** Spoken prefix, e.g. "Altitude": the status is announced as "Altitude: CONFIRMED". */
  readonly control: string;
  /**
   * The control the command acts on, when it is not an annunciator, selector or FCU window (those
   * glow by themselves): it is framed cyan while pending, glows green once when confirmed and is
   * outlined amber after a failure. The frame never takes layout space.
   */
  readonly children?: ReactNode;
  /** Layout of the frame around `children`, e.g. a step row. */
  readonly className?: string;
}

/**
 * Fate of the last command to a control. Success is shown on the control, never as text, so
 * nothing on the page moves; only a failure or refusal is written out, because the pilot must
 * read why. Every step is announced to screen readers.
 */
export function CommandStatus({ lifecycle, control, children, className }: CommandStatusProps) {
  const styles = useStyles();
  const pending = lifecycle.status === 'pending';
  const failed = lifecycle.status === 'failed' || lifecycle.status === 'rejected';
  const flash = useSettleFlash(pending, failed);
  const text = lifecycleText(lifecycle);
  const spoken = text === '' ? undefined : `${control}: ${text}`;
  const status = (
    <>
      <span role="status" aria-label={spoken} className={styles.spoken}>
        {spoken}
      </span>
      {failed ? (
        <span className={styles.problem} aria-hidden="true">
          {text}
        </span>
      ) : null}
    </>
  );
  if (children === undefined) return status;
  return (
    <div
      className={mergeClasses(
        styles.frame,
        className,
        pending && styles.pending,
        failed && styles.failed,
        flash,
      )}
    >
      {children}
      {status}
    </div>
  );
}
