import type { PanelLightId } from '@remote-cockpit/domain';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { BRIGHTNESS_STEP, brightnessAfter } from '../models/efis';
import type { Labelled } from '../models/overhead';
import { CommandStatus } from './CommandStatus';
import { StepControl } from './StepControl';
import { useControlStyles } from './control-styles';

export interface PanelLightKnobsProps {
  readonly lights: readonly Labelled<PanelLightId>[];
  readonly values: NonNullable<SystemsDto>['panelLights'];
  readonly commands: FlightDeckCommands;
}

/** Panel lighting potentiometers, turned in 10 % steps, each with its own read-back status. */
export function PanelLightKnobs({ lights, values, commands }: PanelLightKnobsProps) {
  const control = useControlStyles();
  return (
    <>
      {lights.map(({ id, label, name }) => {
        const value = values[id];
        const turn = (delta: number) => () => {
          commands.send({
            type: 'panelLight.brightness',
            light: id,
            brightness: brightnessAfter(value, delta),
          });
        };
        return (
          <CommandStatus
            key={id}
            className={control.stepRow}
            lifecycle={commands.lifecycle([`panelLight.${id}`])}
            control={name}
          >
            <StepControl
              label={label}
              name={name}
              value={`${String(Math.round(value))}%`}
              onDecrease={value <= 0 ? null : turn(-BRIGHTNESS_STEP)}
              onIncrease={value >= 100 ? null : turn(BRIGHTNESS_STEP)}
            />
          </CommandStatus>
        );
      })}
    </>
  );
}
