import { useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { BRIGHTNESS_STEP, DISPLAYS, EFIS_SIDES, brightnessAfter } from '../models/efis';
import { StepControl } from './StepControl';
import { CommandStatus } from './CommandStatus';
import { ControlPanel } from './ControlPanel';
import { ControlsUnavailable } from './ControlsUnavailable';
import { EfisPanel } from './EfisPanel';
import { useControlStyles } from './control-styles';

/** Flight Deck › EFIS: both EFIS control panels and the display brightness knobs. */
export function EfisPage() {
  const control = useControlStyles();
  const systems = useSystems().data;
  const commands = useFlightDeckCommands();
  if (!systems) return <ControlsUnavailable />;

  return (
    <div className={control.panels}>
      {EFIS_SIDES.map(({ id, label, name }) => (
        <EfisPanel
          key={id}
          side={id}
          title={label}
          owner={name}
          efis={systems.efis[id]}
          commands={commands}
        />
      ))}
      <ControlPanel title="DISPLAY BRIGHTNESS" id="brightness-title">
        {DISPLAYS.map(({ id, label, name }) => {
          const value = systems.displays[id];
          const turn = (delta: number) => {
            commands.send({
              type: 'display.brightness',
              display: id,
              brightness: brightnessAfter(value, delta),
            });
          };
          return (
            <StepControl
              key={id}
              label={label}
              name={name}
              value={`${String(Math.round(value))}%`}
              onDecrease={
                value <= 0
                  ? null
                  : () => {
                      turn(-BRIGHTNESS_STEP);
                    }
              }
              onIncrease={
                value >= 100
                  ? null
                  : () => {
                      turn(BRIGHTNESS_STEP);
                    }
              }
            />
          );
        })}
        <CommandStatus
          lifecycle={commands.lifecycle(DISPLAYS.map(({ id }) => `display.${id}`))}
          control="Brightness"
        />
      </ControlPanel>
    </div>
  );
}
