import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { aviationVars, useSettleFlash } from '@remote-cockpit/ui';
import { useEffect, useState, type ReactNode } from 'react';
import { lifecycleText, type ControlLifecycle } from '../models/command-lifecycle';

/** How long a failure or refusal stays written under its control. */
export const PROBLEM_VISIBLE_MS = 4_000;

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
  /**
   * A small caution pill over the bottom of the control: ⚠ and the reason on one line, tinted with the
   * caution colour. It fades in, holds, and fades out before it is removed.
   */
  problem: {
    // Over the lower edge of its own control, so the card never clips it.
    position: 'absolute',
    bottom: '4px',
    left: '50%',
    transform: 'translateX(-50%)',
    zIndex: 2,
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalXS,
    width: 'max-content',
    maxWidth: 'min(18rem, 80vw)',
    padding: `${tokens.spacingVerticalXXS} ${tokens.spacingHorizontalS}`,
    border: `${tokens.strokeWidthThin} solid ${aviationVars.avCaution}`,
    borderRadius: tokens.borderRadiusCircular,
    backgroundColor: `color-mix(in srgb, ${aviationVars.avCaution} 14%, ${tokens.colorNeutralBackground1})`,
    boxShadow: tokens.shadow8,
    pointerEvents: 'none',
    fontSize: tokens.fontSizeBase100,
    lineHeight: tokens.lineHeightBase100,
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.02em',
    color: aviationVars.avCaution,
    '@media (prefers-reduced-motion: no-preference)': {
      animationName: {
        '0%': { opacity: 0, transform: 'translate(-50%, 4px)' },
        '5%': { opacity: 1, transform: 'translate(-50%, 0)' },
        '88%': { opacity: 1, transform: 'translate(-50%, 0)' },
        '100%': { opacity: 0, transform: 'translate(-50%, 0)' },
      },
      animationDuration: `${String(PROBLEM_VISIBLE_MS)}ms`,
      animationFillMode: 'forwards',
    },
  },
  problemIcon: { flexShrink: 0, fontSize: tokens.fontSizeBase200 },
  problemText: { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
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
          <span className={styles.problem}>
            <span className={styles.problemIcon}>⚠</span>
            <span className={styles.problemText}>{text}</span>
          </span>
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
