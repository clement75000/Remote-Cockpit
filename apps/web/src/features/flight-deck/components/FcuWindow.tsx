import { mergeClasses } from '@fluentui/react-components';
import { useId, type KeyboardEvent } from 'react';
import { StepKey, useSettleFlash } from '@remote-cockpit/ui';
import { useKnobTurn } from '../hooks/use-knob-turn';
import type { ControlLifecycle } from '../models/command-lifecycle';
import { fcuSegmentText, splitSteps, type FcuWindowView } from '../models/fcu';
import { detentStep, turnText } from '../models/knob-turn';
import { useFcuStyles } from './fcu-styles';
import { SegmentDisplay } from './SegmentDisplay';

export interface FcuWindowProps {
  readonly view: FcuWindowView;
  readonly lifecycle: ControlLifecycle;
  readonly disabled: boolean;
  /** `accelerated`: the key is held for a while; the caller may switch to coarse steps. */
  readonly onStep: (delta: number, accelerated: boolean) => void;
  readonly onPush: () => void;
  readonly onPull: () => void;
  readonly haptics?: boolean;
}

/** Border state from the command lifecycle: pending pulses cyan, a failure stays amber. */
export function lifecycleBorder(
  styles: ReturnType<typeof useFcuStyles>,
  lifecycle: ControlLifecycle,
): string | undefined {
  if (lifecycle.status === 'pending') return styles.pending;
  if (lifecycle.status === 'failed' || lifecycle.status === 'rejected') return styles.failed;
  return undefined;
}

/**
 * Keyboard model of a focused window (docs/architecture/17 §8.2.1): ↑/↓ fine step, PgUp/PgDn
 * coarse step, Enter push, Shift+Enter pull.
 */
export function windowKey(
  event: Pick<KeyboardEvent, 'key' | 'shiftKey'>,
  view: FcuWindowView,
): { readonly kind: 'step'; readonly delta: number } | { readonly kind: 'push' | 'pull' } | null {
  const { coarse, fine } = splitSteps(view.steps);
  const up = (list: typeof fine) => list.find((s) => s.delta > 0)?.delta ?? null;
  const down = (list: typeof fine) => list.find((s) => s.delta < 0)?.delta ?? null;
  const delta =
    event.key === 'ArrowUp'
      ? up(fine)
      : event.key === 'ArrowDown'
        ? down(fine)
        : event.key === 'PageUp'
          ? up(coarse)
          : event.key === 'PageDown'
            ? down(coarse)
            : null;
  if (delta !== null) return { kind: 'step', delta };
  if (event.key === 'Enter') return { kind: event.shiftKey ? 'pull' : 'push' };
  return null;
}

/** One FCU window, glareshield style: mode legends, the target, the actual value, the knob. */
export function FcuWindow(props: FcuWindowProps) {
  const { view, lifecycle, disabled, onStep, onPush, onPull, haptics = false } = props;
  const styles = useFcuStyles();
  const titleId = useId();
  const failed = lifecycle.status === 'failed' || lifecycle.status === 'rejected';
  const flash = useSettleFlash(lifecycle.status === 'pending', failed);
  const { coarse, fine } = splitSteps(view.steps);
  const turn = useKnobTurn(
    (detents) => {
      onStep(detents * detentStep(view), false);
    },
    disabled,
    haptics,
  );
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const action = windowKey(event, view);
    if (!action) return;
    event.preventDefault();
    if (action.kind === 'step') onStep(action.delta, false);
    else if (action.kind === 'push') onPush();
    else onPull();
  };
  const keys = (list: typeof fine) => (
    <div className={styles.stepRow}>
      {list.map((step) => (
        <StepKey
          key={step.label}
          accessibleLabel={`${view.accessibleLabel}: ${step.accessibleLabel}`}
          disabled={disabled}
          haptics={haptics}
          onStep={(accelerated) => {
            onStep(step.delta, accelerated);
          }}
        >
          {step.label}
        </StepKey>
      ))}
    </div>
  );

  return (
    <div
      role="group"
      aria-labelledby={titleId}
      className={mergeClasses(styles.window, lifecycleBorder(styles, lifecycle), flash)}
    >
      {/* The LCD is the knob for a finger: a vertical drag on it turns the knob (one command on lift). */}
      <div
        className={mergeClasses(styles.well, !disabled && styles.turnable)}
        title={disabled ? undefined : 'Drag up or down to turn the knob'}
        {...turn.handlers}
      >
        {/* The LCD: legends printed above the digits, the mode not in use unlit. */}
        <h2 id={titleId} className={styles.legends}>
          {view.legends.map((legend) => (
            <span
              key={legend.label}
              className={legend.active ? undefined : styles.legendUnlit}
              aria-hidden={!legend.active}
            >
              {legend.label}
            </span>
          ))}
        </h2>
        {/* The window is the knob for the keyboard: a spin button (↑/↓, PgUp/PgDn, Enter). */}
        <div
          role="spinbutton"
          tabIndex={disabled ? -1 : 0}
          aria-label={`${view.accessibleLabel}: ${view.accessibleValue}`}
          aria-valuetext={view.accessibleValue}
          {...(view.value === null ? {} : { 'aria-valuenow': view.value })}
          className={mergeClasses(styles.readout, styles.readoutFluid)}
          onKeyDown={onKeyDown}
        >
          <SegmentDisplay variant="fcu" text={fcuSegmentText(view)} />
          {view.managed ? <span className={styles.dot} aria-hidden="true" /> : null}
        </div>
      </div>
      <span className={styles.actual}>
        {turn.detents !== 0
          ? `TURN ${turnText(view, turn.detents)}`
          : view.actual
            ? `actual ${view.actual}`
            : ' '}
      </span>
      {keys(coarse)}
      {keys(fine)}
      <div className={styles.stepRow}>
        <button
          type="button"
          className={styles.knob}
          disabled={disabled}
          aria-label={`Push ${view.label} knob`}
          onClick={onPush}
        >
          PUSH<span className={styles.hint}>{view.pushHint}</span>
        </button>
        <button
          type="button"
          className={styles.knob}
          disabled={disabled}
          aria-label={`Pull ${view.label} knob`}
          onClick={onPull}
        >
          PULL<span className={styles.hint}>{view.pullHint}</span>
        </button>
      </div>
    </div>
  );
}
