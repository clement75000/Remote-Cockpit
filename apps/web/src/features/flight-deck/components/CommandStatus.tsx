import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { aviationVars, useSettleFlash } from '@remote-cockpit/ui';
import { useEffect, useState, type ReactNode } from 'react';
import { lifecycleText, type ControlLifecycle } from '../models/command-lifecycle';

/** How long a failure or refusal stays written under its control. */
export const PROBLEM_VISIBLE_MS = 6_000;

/**
 * Shows the problem bubble for each new failure or refusal, then hides it after
 * `PROBLEM_VISIBLE_MS`. A new command (pending in between) shows the next one again.
 */
function useProblemVisible(failed: boolean, key: string): boolean {
  const [hidden, setHidden] = useState<string | null>(null);
  const [wasFailed, setWasFailed] = useState(failed);
  // A new command is on its way (the failure cleared): its own failure, even an identical one,
  // shows again. Adjusted during render, as React recommends for state derived from a change.
  if (wasFailed !== failed) {
    setWasFailed(failed);
    if (!failed) setHidden(null);
  }
  useEffect(() => {
    if (!failed) return undefined;
    const timer = setTimeout(() => {
      setHidden(key);
    }, PROBLEM_VISIBLE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [failed, key]);
  return failed && hidden !== key;
}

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
  /** Zero-height anchor under the control: the bubble below never takes layout space. */
  anchor: { position: 'relative', display: 'block', height: 0, width: '100%' },
  /**
   * Why a command failed or was refused, floating just under the control above the layout, so a
   * message never moves or reflows anything. Taps pass through it.
   */
  problem: {
    position: 'absolute',
    top: tokens.spacingVerticalXXS,
    left: '50%',
    transform: 'translateX(-50%)',
    zIndex: 2,
    width: 'max-content',
    maxWidth: 'min(18rem, 80vw)',
    padding: `${tokens.spacingVerticalXXS} ${tokens.spacingHorizontalS}`,
    border: `${tokens.strokeWidthThin} solid ${aviationVars.avCaution}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground1,
    boxShadow: tokens.shadow8,
    pointerEvents: 'none',
    textAlign: 'center',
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
 * read why, in a bubble over the layout that never moves anything either. Every step is announced to screen readers.
 */
export function CommandStatus({ lifecycle, control, children, className }: CommandStatusProps) {
  const styles = useStyles();
  const pending = lifecycle.status === 'pending';
  const failed = lifecycle.status === 'failed' || lifecycle.status === 'rejected';
  const flash = useSettleFlash(pending, failed);
  const text = lifecycleText(lifecycle);
  const showProblem = useProblemVisible(failed, text);
  const spoken = text === '' ? undefined : `${control}: ${text}`;
  const status = (
    <>
      <span role="status" aria-label={spoken} className={styles.spoken}>
        {spoken}
      </span>
      {showProblem ? (
        <span className={styles.anchor} aria-hidden="true">
          <span className={styles.problem}>{text}</span>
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
