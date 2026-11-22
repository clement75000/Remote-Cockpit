import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react';
import { aviationVars } from '../theme/themes';
import { touchTarget } from '../theme/sizing';

/** Long press: first repeat after this delay, then one step per `REPEAT_MS`. */
export const REPEAT_DELAY_MS = 400;
export const REPEAT_MS = 120;
/** Held this long, the key reports `accelerated` (the caller switches to coarse steps). */
export const ACCELERATE_AFTER_MS = 2_000;

export interface StepKeyProps {
  readonly children: ReactNode;
  /** Spoken, e.g. "Selected heading: increase by 10". */
  readonly accessibleLabel: string;
  /** Called once per press, then on every repeat while held. */
  readonly onStep: (accelerated: boolean) => void;
  readonly disabled?: boolean;
  readonly className?: string;
  /** A short vibration on each press, where the device supports it. */
  readonly haptics?: boolean;
}

const useStyles = makeStyles({
  key: {
    minWidth: touchTarget.flightControl,
    minHeight: touchTarget.flightControl,
    paddingInline: tokens.spacingHorizontalS,
    border: `${tokens.strokeWidthThick} solid ${tokens.colorNeutralStroke1}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground3,
    color: tokens.colorNeutralForeground1,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase400,
    fontWeight: tokens.fontWeightBold,
    cursor: 'pointer',
    touchAction: 'manipulation',
    userSelect: 'none',
    ':active': { backgroundColor: tokens.colorNeutralBackground4 },
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
    ':disabled': { cursor: 'not-allowed', opacity: 0.5 },
  },
});

/**
 * A knob detent as a key (docs/architecture/17 §8.2): one step per tap, auto-repeat while held
 * (pointer events, so touch and mouse behave alike), and the keyboard through `click`. The click
 * that follows a pointer press is swallowed, so a tap never steps twice.
 */
export function StepKey({
  children,
  accessibleLabel,
  onStep,
  disabled = false,
  className,
  haptics = false,
}: StepKeyProps) {
  const styles = useStyles();
  const timer = useRef<number | null>(null);
  const pressedAt = useRef(0);
  const fromPointer = useRef(false);
  const step = useRef(onStep);
  useEffect(() => {
    step.current = onStep;
  }, [onStep]);

  const stop = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);

  const fire = () => {
    if (haptics && typeof navigator.vibrate === 'function') navigator.vibrate(10);
    step.current(Date.now() - pressedAt.current >= ACCELERATE_AFTER_MS);
  };
  const repeat = (delay: number) => {
    timer.current = window.setTimeout(() => {
      fire();
      repeat(REPEAT_MS);
    }, delay);
  };

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (disabled || event.button !== 0) return;
    fromPointer.current = true;
    pressedAt.current = Date.now();
    try {
      // Keeps the repeat running when the finger slides off the key; not in every engine.
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // No pointer capture: pointerup on the key still stops the repeat.
    }
    fire();
    repeat(REPEAT_DELAY_MS);
  };

  return (
    <button
      type="button"
      className={mergeClasses(styles.key, className)}
      aria-label={accessibleLabel}
      disabled={disabled}
      onPointerDown={onPointerDown}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onClick={() => {
        if (fromPointer.current) {
          fromPointer.current = false;
          return;
        }
        pressedAt.current = Date.now();
        fire();
      }}
    >
      {children}
    </button>
  );
}
