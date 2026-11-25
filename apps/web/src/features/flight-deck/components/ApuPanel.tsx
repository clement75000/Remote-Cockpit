import { makeStyles, tokens } from '@fluentui/react-components';
import type { SystemsDto } from '@remote-cockpit/shared';
import { AnnunciatorButton } from '@remote-cockpit/ui';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { annunciator } from '../models/command-lifecycle';
import { CommandStatus } from './CommandStatus';
import { ControlPanel } from './ControlPanel';

const useStyles = makeStyles({
  /** MASTER SW above START, as on the overhead. */
  stack: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: tokens.spacingVerticalS,
  },
});

export interface ApuPanelProps {
  readonly apu: NonNullable<SystemsDto>['apu'];
  readonly commands: FlightDeckCommands;
}

/** Overhead APU panel: MASTER SW and START (AVAIL once running). APU BLEED is in AIR COND. */
export function ApuPanel({ apu, commands }: ApuPanelProps) {
  const styles = useStyles();
  const master = annunciator(apu.master, commands.lifecycle(['apu.master']));
  const start = annunciator(apu.startPushed || apu.available, commands.lifecycle(['apu.start']));
  return (
    <ControlPanel title="APU" id="ovhd-apu-title">
      <div className={styles.stack}>
        <AnnunciatorButton
          label="MASTER SW"
          accessibleName="APU master switch"
          state={master.state}
          lit={master.lit}
          onPress={() => {
            commands.send({ type: 'apu.master', on: !apu.master });
          }}
        />
        <AnnunciatorButton
          label={apu.available ? 'AVAIL' : 'START'}
          accessibleName="APU start"
          state={start.state}
          lit={start.lit}
          onPress={() => {
            commands.send({ type: 'apu.start' });
          }}
        />
        <CommandStatus lifecycle={commands.lifecycle(['apu.master', 'apu.start'])} control="APU" />
      </div>
    </ControlPanel>
  );
}
