import { Slider, makeStyles, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';
import { useId } from 'react';
import { useSliderDraft } from '../hooks/use-slider-draft';
import type { ControlLifecycle } from '../models/command-lifecycle';
import { TUG_FACTOR_STEP, TUG_SEND_INTERVAL_MS, tugFactor } from '../models/pushback';
import { CommandStatus } from './CommandStatus';

const useStyles = makeStyles({
  // A full row of the card, whatever sits beside it.
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    flex: '1 1 100%',
    minWidth: 0,
  },
  head: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' },
  label: {
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.06em',
    color: tokens.colorNeutralForeground2,
  },
  value: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase400,
    fontWeight: tokens.fontWeightSemibold,
    color: aviationVars.avPanelLegend,
  },
  /** The end legends under the rail, so the rail takes the card's whole width. */
  ends: {
    display: 'flex',
    justifyContent: 'space-between',
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    color: tokens.colorNeutralForeground3,
  },
  /** A plain rail: the 200 step marks of a 0.01 step only blur it. */
  rail: { '::before': { backgroundImage: 'none' } },
  // The card's full width and a finger-sized thumb: dragged by touch on a tablet.
  slider: {
    width: '100%',
    minWidth: 0,
    minHeight: '44px',
    '--fui-Slider__thumb--size': '32px',
    '--fui-Slider__rail--size': '8px',
  },
});

export interface TugSliderProps {
  /** Legend, e.g. "SPEED". */
  readonly label: string;
  /** Spoken name, e.g. "Tug speed". */
  readonly accessibleLabel: string;
  /** Printed at the -1 and +1 ends, e.g. "BACK" and "FWD". */
  readonly low: string;
  readonly high: string;
  /** Read-back factor, -1 … 1. */
  readonly value: number;
  /** Text for a factor, e.g. "BACK 40 %". */
  readonly format: (factor: number) => string;
  readonly disabled: boolean;
  readonly lifecycle: ControlLifecycle;
  readonly onSet: (factor: number) => void;
}

/** A -1 … 1 tug factor, as the flyPad's sliders: it commands the tug while it is dragged. */
export function TugSlider(props: TugSliderProps) {
  const styles = useStyles();
  const id = useId();
  const { value, move } = useSliderDraft(props.value, props.onSet, TUG_SEND_INTERVAL_MS);
  const text = props.format(value);
  return (
    <div className={styles.root}>
      <div className={styles.head}>
        <label className={styles.label} htmlFor={id}>
          {props.label}
        </label>
        <span className={styles.value} aria-hidden="true">
          {text}
        </span>
      </div>
      <CommandStatus lifecycle={props.lifecycle} control={props.accessibleLabel}>
        <Slider
          id={id}
          className={styles.slider}
          size="medium"
          min={-1}
          max={1}
          step={TUG_FACTOR_STEP}
          rail={{ className: styles.rail }}
          value={value}
          disabled={props.disabled}
          aria-valuetext={text}
          aria-label={props.accessibleLabel}
          onChange={(_, data) => {
            move(tugFactor(data.value));
          }}
        />
        <div className={styles.ends} aria-hidden="true">
          <span>{props.low}</span>
          <span>{props.high}</span>
        </div>
      </CommandStatus>
    </div>
  );
}
