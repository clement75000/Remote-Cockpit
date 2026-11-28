import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { CALLS } from '../models/overhead';
import { CREW_SUPPLY_PB } from '../models/pushbuttons';
import { CommandStatus } from './CommandStatus';
import { ControlPanel } from './ControlPanel';
import { PushbuttonControl } from './PushbuttonControl';
import { PushbuttonGroup } from './PushbuttonGroup';
import { RoundKey } from './RoundKey';
import { useControlStyles } from './control-styles';

type Overhead = NonNullable<SystemsDto>['overhead'];

export interface OverheadCardProps {
  readonly overhead: Overhead;
  readonly commands: FlightDeckCommands;
}

/** Overhead OXYGEN panel: CREW SUPPLY, lit as the aircraft lights it. */
export function OxygenPanel({ overhead, commands }: OverheadCardProps) {
  return (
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
  );
}

/** Overhead CALLS panel: MECH, ALL, FWD, AFT, round momentary push buttons as on the overhead. */
export function CallsPanel({ overhead, commands }: OverheadCardProps) {
  const control = useControlStyles();
  return (
    <ControlPanel title="CALLS" id="calls-title">
      <div className={control.row}>
        {CALLS.map(({ id, label, name }) => (
          <RoundKey
            key={id}
            legend={label}
            name={name}
            size="large"
            held={overhead.calls[id]}
            onPress={() => {
              commands.send({ type: 'calls.press', call: id });
            }}
          />
        ))}
      </div>
      <CommandStatus
        lifecycle={commands.lifecycle(CALLS.map(({ id }) => `calls.${id}`))}
        control="Call"
      />
    </ControlPanel>
  );
}
