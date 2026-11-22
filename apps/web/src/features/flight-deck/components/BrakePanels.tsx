import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { AUTOBRAKE_OPTIONS } from '../models/overhead';
import { ON_OFF_OPTIONS, onOff } from '../models/panels';
import { ControlPanel } from './ControlPanel';
import { SwitchControl } from './SwitchControl';

export interface BrakePanelsProps {
  readonly ground: NonNullable<SystemsDto>['ground'];
  readonly commands: FlightDeckCommands;
}

/** Parking brake, autobrake and anti-skid: one card each, on the flight controls page. */
export function BrakePanels({ ground, commands }: BrakePanelsProps) {
  return (
    <>
      <ControlPanel title="PARKING BRAKE" id="parking-brake-title">
        <SwitchControl
          label="PARKING BRAKE"
          accessibleLabel="Parking brake"
          hideLabel
          options={ON_OFF_OPTIONS}
          value={onOff(ground.parkingBrake)}
          lifecycle={commands.lifecycle(['ground.parkingBrake'])}
          onSelect={(position) => {
            commands.send({ type: 'ground.parkingBrake', on: position === 'on' });
          }}
        />
      </ControlPanel>
      <ControlPanel title="AUTO BRK" id="autobrake-title">
        <SwitchControl
          label="AUTO BRK"
          accessibleLabel="Autobrake"
          hideLabel
          options={AUTOBRAKE_OPTIONS}
          value={ground.autobrake}
          lifecycle={commands.lifecycle(['brakes.autobrake'])}
          onSelect={(mode) => {
            commands.send({ type: 'brakes.autobrake', mode });
          }}
        />
      </ControlPanel>
      <ControlPanel title="A/SKID & N/W STRG" id="antiskid-title">
        <SwitchControl
          label="A/SKID & N/W STRG"
          accessibleLabel="Anti-skid and nose wheel steering"
          hideLabel
          options={ON_OFF_OPTIONS}
          value={onOff(ground.antiskid)}
          lifecycle={commands.lifecycle(['brakes.antiskid'])}
          onSelect={(position) => {
            commands.send({ type: 'brakes.antiskid', on: position === 'on' });
          }}
        />
      </ControlPanel>
    </>
  );
}
