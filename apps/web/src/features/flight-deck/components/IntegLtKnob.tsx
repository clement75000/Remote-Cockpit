import { makeStyles, tokens } from '@fluentui/react-components';
import { percent } from '@remote-cockpit/domain';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { SwitchOption } from '@remote-cockpit/ui';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { BRIGHTNESS_STEP } from '../models/efis';
import { RotaryControl } from './RotaryControl';

/** OFF to BRT in 10 % detents; only the ends are printed, as on the panel. */
const INTEG_LT_OPTIONS: readonly SwitchOption<string>[] = Array.from(
  { length: 100 / BRIGHTNESS_STEP + 1 },
  (_, i) => {
    const value = i * BRIGHTNESS_STEP;
    return { value: String(value), label: value === 0 ? 'OFF' : value === 100 ? 'BRT' : '' };
  },
);

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', alignItems: 'center' },
  value: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold,
    color: tokens.colorNeutralForeground1,
  },
});

export interface IntegLtKnobProps {
  readonly panelLights: NonNullable<SystemsDto>['panelLights'];
  readonly commands: FlightDeckCommands;
}

/** OVHD INTEG LT: a potentiometer knob, OFF to BRT, its setting read under it. */
export function IntegLtKnob({ panelLights, commands }: IntegLtKnobProps) {
  const styles = useStyles();
  const current = Math.round(panelLights.ovhdInteg);
  const detent = String(Math.round(current / BRIGHTNESS_STEP) * BRIGHTNESS_STEP);
  return (
    <div className={styles.root}>
      <RotaryControl
        label="OVHD INTEG LT"
        accessibleLabel="Overhead integral lighting"
        options={INTEG_LT_OPTIONS}
        value={detent}
        compact
        sweep={240}
        lifecycle={commands.lifecycle(['panelLight.ovhdInteg'])}
        onSelect={(value) => {
          commands.send({
            type: 'panelLight.brightness',
            light: 'ovhdInteg',
            brightness: percent(Number(value)),
          });
        }}
      />
      <output
        className={styles.value}
        aria-label={`Overhead integral lighting ${String(current)}%`}
      >
        {current}%
      </output>
    </div>
  );
}
