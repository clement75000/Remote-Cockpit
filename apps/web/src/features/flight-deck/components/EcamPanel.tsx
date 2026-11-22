import { AnnunciatorButton } from '@remote-cockpit/ui';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { annunciator } from '../models/command-lifecycle';
import { ECAM_KEYS, ECAM_KEY_ROWS } from '../models/efis';
import { CommandStatus } from './CommandStatus';
import { ControlPanel } from './ControlPanel';
import { useControlStyles } from './control-styles';

interface EcamPanelProps {
  readonly commands: FlightDeckCommands;
}

/** ECAM control panel: SD page keys, CLR, RCL, STS, T.O CONFIG and EMER CANC. */
export function EcamPanel({ commands }: EcamPanelProps) {
  const control = useControlStyles();
  return (
    <ControlPanel title="ECAM CONTROL" id="ecam-title">
      {ECAM_KEY_ROWS.map((row) => (
        <div key={row.map(({ id }) => id).join('-')} className={control.row}>
          {row.map(({ id, label, name }) => {
            const shown = annunciator(false, commands.lifecycle([`ecam.${id}`]));
            return (
              <AnnunciatorButton
                key={id}
                label={label}
                accessibleName={name}
                state={shown.state}
                lit={shown.lit}
                onPress={() => {
                  commands.send({ type: 'ecam.press', button: id });
                }}
              />
            );
          })}
        </div>
      ))}
      <CommandStatus
        lifecycle={commands.lifecycle(ECAM_KEYS.map(({ id }) => `ecam.${id}`))}
        control="ECAM key"
      />
    </ControlPanel>
  );
}
