import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { percent, type Percent } from '@remote-cockpit/domain';
import { aviationVars, type SwitchOption } from '@remote-cockpit/ui';
import type { ControlLifecycle } from '../models/command-lifecycle';
import { BRIGHTNESS_STEP } from '../models/efis';
import { RotaryControl } from './RotaryControl';

/** OFF to BRT in 10 % detents; only the ends are printed, as on the panel. */
const BRIGHTNESS_OPTIONS: readonly SwitchOption<string>[] = Array.from(
  { length: 100 / BRIGHTNESS_STEP + 1 },
  (_, i) => {
    const value = i * BRIGHTNESS_STEP;
    return { value: String(value), label: value === 0 ? 'OFF' : value === 100 ? 'BRT' : '' };
  },
);

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 0 },
  /** Printed above the knob: a title and the panel it lights, each on its own line. */
  legend: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'flex-end',
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase300,
    lineHeight: tokens.lineHeightBase300,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.06em',
    color: aviationVars.avPanelLegend,
    textAlign: 'center',
  },
  /** Room for a two-line legend, so knobs side by side keep one dial line. */
  twoLines: { minHeight: `calc(${tokens.lineHeightBase300} * 2)` },
  /** Only the ends are printed: the dial's empty top (no legends there) tucks under the legend. */
  dial: { marginTop: '-14px' },
  sub: { fontWeight: tokens.fontWeightSemibold, letterSpacing: 0 },
  value: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightSemibold,
    color: tokens.colorNeutralForeground1,
  },
});

export interface BrightnessKnobProps {
  /** Printed above the knob, e.g. "FLOOD LT" or "PFD". */
  readonly title: string;
  /** Printed under the title, e.g. "MAIN PNL". */
  readonly subtitle?: string;
  /** Spoken name, e.g. "Captain's PFD brightness". */
  readonly name: string;
  /** Current setting, 0-100 %. */
  readonly value: number;
  readonly lifecycle: ControlLifecycle;
  readonly onSelect: (brightness: Percent) => void;
  /** `skirt`: the overhead's grey skirt knob (OVHD INTEG LT); default: the dark round knob. */
  readonly knob?: 'round' | 'skirt';
}

/**
 * A potentiometer knob, OFF to BRT, turned in 10 % detents, with its setting read under it
 * (display brightness, panel lighting).
 */
export function BrightnessKnob(props: BrightnessKnobProps) {
  const { title, subtitle, name, value, lifecycle, onSelect } = props;
  const styles = useStyles();
  const current = Math.round(value);
  const detent = String(Math.round(current / BRIGHTNESS_STEP) * BRIGHTNESS_STEP);
  return (
    <div className={styles.root}>
      <span
        className={mergeClasses(styles.legend, subtitle !== undefined && styles.twoLines)}
        aria-hidden="true"
      >
        <span>{title}</span>
        {subtitle === undefined ? null : <span className={styles.sub}>{subtitle}</span>}
      </span>
      <div className={styles.dial}>
        <RotaryControl
          label={title}
          hideLabel
          accessibleLabel={name}
          options={BRIGHTNESS_OPTIONS}
          value={detent}
          mini
          sweep={240}
          {...(props.knob ? { knob: props.knob } : {})}
          lifecycle={lifecycle}
          onSelect={(next) => {
            onSelect(percent(Number(next)));
          }}
        />
      </div>
      <output className={styles.value} aria-label={`${name} ${String(current)}%`}>
        {current}%
      </output>
    </div>
  );
}
