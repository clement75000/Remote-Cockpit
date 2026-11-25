import { AnnunciatorButton } from '@remote-cockpit/ui';
import { useCapability, useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { annunciator } from '../models/command-lifecycle';
import { CALLS } from '../models/overhead';
import { CABIN_SIGNS, lightOptions } from '../models/panels';
import { CREW_SUPPLY_PB } from '../models/pushbuttons';
import { CommandStatus } from './CommandStatus';
import { ControlPanel } from './ControlPanel';
import { ControlsUnavailable } from './ControlsUnavailable';
import { PushbuttonControl } from './PushbuttonControl';
import { PushbuttonGroup } from './PushbuttonGroup';
import { SwitchControl } from './SwitchControl';
import { useControlStyles } from './control-styles';

/** Cabin cards on the Lights page: signs, calls to the cabin crew and the crew oxygen supply. */
export function CabinPanels({ className }: { readonly className?: string }) {
  const control = useControlStyles();
  const systems = useSystems().data;
  const can = useCapability();
  const commands = useFlightDeckCommands();
  if (!systems) return <ControlsUnavailable />;
  const { overhead } = systems;

  return (
    <div className={className ?? control.panels}>
      {can('lighting') ? (
        <ControlPanel title="SIGNS · INT LT" id="signs-title">
          {CABIN_SIGNS.map(({ light, label, accessibleLabel }) => (
            <SwitchControl
              key={light}
              label={label}
              accessibleLabel={accessibleLabel}
              options={lightOptions(light)}
              value={systems.lighting[light]}
              lifecycle={commands.lifecycle([`lighting.${light}`])}
              onSelect={(position) => {
                commands.send({ type: 'lighting.set', light, position });
              }}
            />
          ))}
        </ControlPanel>
      ) : null}
      {can('overhead') ? (
        <ControlPanel title="CALLS" id="calls-title">
          <div className={control.row}>
            {CALLS.map(({ id, label, name }) => {
              const shown = annunciator(overhead.calls[id], commands.lifecycle([`calls.${id}`]));
              return (
                <AnnunciatorButton
                  key={id}
                  label={label}
                  accessibleName={name}
                  state={shown.state}
                  lit={shown.lit}
                  onPress={() => {
                    commands.send({ type: 'calls.press', call: id });
                  }}
                />
              );
            })}
          </div>
          <CommandStatus
            lifecycle={commands.lifecycle(CALLS.map(({ id }) => `calls.${id}`))}
            control="Call"
          />
        </ControlPanel>
      ) : null}
      {can('overhead') ? (
        <ControlPanel title="OXYGEN" id="oxygen-title">
          <PushbuttonGroup title={['CREW', 'SUPPLY']}>
            <PushbuttonControl
              label="CREW SUPPLY"
              accessibleLabel="Crew oxygen supply"
              spec={CREW_SUPPLY_PB}
              hideLabel
              framed
              on={overhead.crewOxygen}
              lights={overhead.lights.crewOxygen}
              lifecycle={commands.lifecycle(['oxygen.crewSupply'])}
              onToggle={(on) => {
                commands.send({ type: 'oxygen.crewSupply', on });
              }}
            />
          </PushbuttonGroup>
        </ControlPanel>
      ) : null}
    </div>
  );
}
