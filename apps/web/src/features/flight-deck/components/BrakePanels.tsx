import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { AUTOBRAKE_OPTIONS } from '../models/overhead';
import { ON_OFF_OPTIONS, onOff } from '../models/panels';
import { ControlPanel } from './ControlPanel';
import { useControlStyles } from './control-styles';
import { SwitchControl } from './SwitchControl';

export interface BrakePanelsProps {
  readonly ground: NonNullable<SystemsDto>['ground'];
  readonly commands: FlightDeckCommands;
}

/**
 * Parking brake, autobrake and anti-skid, each in its own card so the page grid lays them
 * out under the pedestal: parking brake, then AUTO BRK stacked over A/SKID.
 */
export function BrakePanels({ ground, commands }: BrakePanelsProps) {
  const control = useControlStyles();
  return (
    <>
      <ControlPanel title="PARKING BRAKE" id="parking-brake-title">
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
      </ControlPanel>
      {/* AUTO BRK over A/SKID, one column: both cards share one width and left edge. */}
      <div className={control.brakeStack}>
        <ControlPanel title="AUTO BRK" id="autobrake-title">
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
        </ControlPanel>
        <ControlPanel title="A/SKID & N/W STRG" id="antiskid-title">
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
      </div>
    </>
  );
}
