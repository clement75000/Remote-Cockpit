import { useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import {
  BRIGHTNESS_STEP,
  DISPLAYS,
  EFIS_SIDES,
  MAIN_PANEL_LIGHTS,
  brightnessAfter,
} from '../models/efis';
import { PanelLightKnobs } from './PanelLightKnobs';
import { StepControl } from './StepControl';
import { CommandStatus } from './CommandStatus';
import { ControlPanel } from './ControlPanel';
import { ControlsUnavailable } from './ControlsUnavailable';
import { BaroPanel } from './BaroPanel';
import { EcamPanel } from './EcamPanel';
import { EfisPanel } from './EfisPanel';
import { RadarPanel } from './RadarPanel';
import { useControlStyles } from './control-styles';

/** Flight Deck › EFIS: both EFIS control panels with their baro cards, weather radar, the ECAM control panel, display brightness and panel lighting knobs. */
export function EfisPage() {
  const control = useControlStyles();
  const systems = useSystems().data;
  const commands = useFlightDeckCommands();
  if (!systems) return <ControlsUnavailable />;

  return (
    <div className={control.efisRow}>
      {EFIS_SIDES.map(({ id, label, name }) => (
        <div key={id} className={control.columnStack}>
          <EfisPanel
            side={id}
            title={label}
            owner={name}
            efis={systems.efis[id]}
            commands={commands}
          />
          <BaroPanel
            side={id}
            title={`${label} BARO`}
            owner={name}
            efis={systems.efis[id]}
            commands={commands}
          />
        </div>
      ))}
      <div className={control.columnStack}>
        <RadarPanel radar={systems.radar} commands={commands} />
        <ControlPanel title="PANEL LIGHTING" id="panel-lighting-title">
          <PanelLightKnobs
            lights={MAIN_PANEL_LIGHTS}
            values={systems.panelLights}
            commands={commands}
          />
        </ControlPanel>
      </div>
      <div className={control.columnStack}>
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
              <div key={id} className={control.stepRow}>
                <StepControl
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
              </div>
            );
          })}
          <div className={control.fill}>
            <CommandStatus
              lifecycle={commands.lifecycle(DISPLAYS.map(({ id }) => `display.${id}`))}
              control="Brightness"
            />
          </div>
        </ControlPanel>
        <EcamPanel commands={commands} />
      </div>
    </div>
  );
}
