import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { AUTOBRAKE_OPTIONS } from '../models/overhead';
import { ON_OFF_OPTIONS, onOff } from '../models/panels';
import { ControlPanel } from './ControlPanel';
import { SwitchControl } from './SwitchControl';
import { makeStyles, mergeClasses } from '@fluentui/react-components';
import { useControlStyles } from './control-styles';

// Widths from the switches, not the legends: two-position cards start at 150px (their legend
// wraps if it must), AUTO BRK at 290px for its four positions, so all three share one row.
const useStyles = makeStyles({
  row: {
    '& > *': { flex: '1 1 150px', minWidth: 0 },
    '& > :nth-child(2)': { flex: '2 1 290px' },
  },
});

export interface BrakePanelsProps {
  readonly ground: NonNullable<SystemsDto>['ground'];
  readonly commands: FlightDeckCommands;
}

/** Parking brake, autobrake and anti-skid: one card each, side by side on one row when they fit. */
export function BrakePanels({ ground, commands }: BrakePanelsProps) {
  const control = useControlStyles();
  const styles = useStyles();
  return (
    <div className={mergeClasses(control.cardRow, styles.row)}>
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
    </div>
  );
}
