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

/**
 * Parking brake, autobrake and anti-skid in one BRAKES card, side by side when it is wide
 * enough: one short row under the pedestal, so the whole page fits a tablet screen.
 */
export function BrakePanels({ ground, commands }: BrakePanelsProps) {
  return (
    <ControlPanel title="BRAKES" id="brakes-title">
      <SwitchControl
        label="PARKING BRAKE"
        accessibleLabel="Parking brake"
        options={ON_OFF_OPTIONS}
        value={onOff(ground.parkingBrake)}
        lifecycle={commands.lifecycle(['ground.parkingBrake'])}
        onSelect={(position) => {
          commands.send({ type: 'ground.parkingBrake', on: position === 'on' });
        }}
      />
      <SwitchControl
        label="AUTO BRK"
        accessibleLabel="Autobrake"
        options={AUTOBRAKE_OPTIONS}
        value={ground.autobrake}
        lifecycle={commands.lifecycle(['brakes.autobrake'])}
        onSelect={(mode) => {
          commands.send({ type: 'brakes.autobrake', mode });
        }}
      />
      <SwitchControl
        label="A/SKID & N/W STRG"
        accessibleLabel="Anti-skid and nose wheel steering"
        options={ON_OFF_OPTIONS}
        value={onOff(ground.antiskid)}
        lifecycle={commands.lifecycle(['brakes.antiskid'])}
        onSelect={(position) => {
          commands.send({ type: 'brakes.antiskid', on: position === 'on' });
        }}
      />
    </ControlPanel>
  );
}
