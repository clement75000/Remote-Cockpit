import { useAutoflight, useSystems } from '../hooks/use-cockpit';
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
import { EcamPanel } from './EcamPanel';
import { EfisPanel } from './EfisPanel';
import { RadarPanel } from './RadarPanel';
import { useControlStyles } from './control-styles';

/** Flight Deck › EFIS: both EFIS control panels (baro, FD / LS, ND keys and mode knob), weather radar, the ECAM control panel, display brightness and panel lighting knobs. */
export function EfisPage() {
  const control = useControlStyles();
  const systems = useSystems().data;
  const flightDirector = useAutoflight().data?.flightDirector ?? null;
  const commands = useFlightDeckCommands();
  if (!systems) return <ControlsUnavailable />;

  return (
    <div className={control.columnStack}>
      <div className={control.efisPanels}>
        {EFIS_SIDES.map(({ id, label, name }) => (
          <EfisPanel
            key={id}
            side={id}
            title={label}
            owner={name}
            efis={systems.efis[id]}
            flightDirector={flightDirector}
            commands={commands}
          />
        ))}
      </div>
      <div className={control.efisRow}>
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
                <CommandStatus
                  key={id}
                  className={control.stepRow}
                  lifecycle={commands.lifecycle([`display.${id}`])}
                  control={name}
                >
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
                </CommandStatus>
              );
            })}
          </ControlPanel>
          <EcamPanel commands={commands} />
        </div>
      </div>
    </div>
  );
}
