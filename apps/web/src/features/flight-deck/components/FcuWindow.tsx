import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';
import { useId } from 'react';
import type { ControlLifecycle } from '../models/command-lifecycle';
import type { FcuWindowView } from '../models/fcu';
import { CommandStatus } from './CommandStatus';
import { useControlStyles } from './control-styles';

const useStyles = makeStyles({
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  window: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.spacingHorizontalS,
    minHeight: '72px',
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground1,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
  },
  dot: {
    width: '14px',
    height: '14px',
    borderRadius: tokens.borderRadiusCircular,
    backgroundColor: aviationVars.avManaged,
  },
  managed: { color: aviationVars.avManaged, fontSize: tokens.fontSizeBase200 },
  // Wraps rather than overflow when a card is too narrow for the four buttons in a row; the
  // buttons never shrink below their touch-target size or their label.
  steps: { display: 'flex', flexWrap: 'wrap', gap: tokens.spacingHorizontalS },
  step: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
  knob: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: tokens.spacingHorizontalS },
});

export interface FcuWindowProps {
  readonly view: FcuWindowView;
  readonly lifecycle: ControlLifecycle;
  readonly disabled: boolean;
  readonly onStep: (delta: number) => void;
  readonly onPush: () => void;
  readonly onPull: () => void;
}

/** One FCU window: the read-back value, its managed dot, the knob turns and push/pull. */
export function FcuWindow({ view, lifecycle, disabled, onStep, onPush, onPull }: FcuWindowProps) {
  const styles = useStyles();
  const control = useControlStyles();
  const titleId = useId();
  return (
    <div role="group" aria-labelledby={titleId} className={control.panel}>
      <div className={styles.header}>
        <h2 id={titleId} className={control.panelTitle}>
          {view.label}
        </h2>
        {view.managed ? <span className={styles.managed}>MANAGED</span> : null}
        {view.actual ? <span className={control.caption}>{view.actual}</span> : null}
      </div>
      <div className={styles.window}>
        <output
          className={control.readout}
          aria-label={`${view.accessibleLabel}: ${view.accessibleValue}`}
        >
          {view.display}
        </output>
        {view.managed ? <span className={styles.dot} aria-hidden="true" /> : null}
      </div>
      <div className={styles.steps}>
        {view.steps.map((step) => (
          <button
            key={step.label}
            type="button"
            className={mergeClasses(control.button, styles.step)}
            disabled={disabled}
            aria-label={`${view.accessibleLabel}: ${step.accessibleLabel}`}
            onClick={() => {
              onStep(step.delta);
            }}
          >
            {step.label}
          </button>
        ))}
      </div>
      <div className={styles.knob}>
        <button
          type="button"
          className={control.button}
          disabled={disabled}
          aria-label={`Push ${view.label} knob`}
          onClick={onPush}
        >
          PUSH
        </button>
        <button
          type="button"
          className={control.button}
          disabled={disabled}
          aria-label={`Pull ${view.label} knob`}
          onClick={onPull}
        >
          PULL
        </button>
      </div>
      <CommandStatus lifecycle={lifecycle} control={view.accessibleLabel} />
    </div>
  );
}
