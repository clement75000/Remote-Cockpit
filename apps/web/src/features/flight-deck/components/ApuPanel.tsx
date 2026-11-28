import { makeStyles, tokens } from '@fluentui/react-components';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import type { PushbuttonSpec } from '../models/pushbuttons';
import { ControlPanel } from './ControlPanel';
import { PushbuttonControl } from './PushbuttonControl';
import { PushbuttonGroup } from './PushbuttonGroup';

/** MASTER SW: amber FAULT, blue ON. */
const MASTER_PB: PushbuttonSpec = {
  upper: { text: 'FAULT', tone: 'amber' },
  lower: { text: 'ON', tone: 'blue' },
  onDescription: 'on',
};

/** START: green AVAIL once the APU runs, blue ON while starting. */
const START_PB: PushbuttonSpec = {
  upper: { text: 'AVAIL', tone: 'green' },
  lower: { text: 'ON', tone: 'blue' },
  onDescription: 'pushed',
};

const useStyles = makeStyles({
  /**
   * MASTER SW beside START when the card is wide; above it in its own column of the overhead
   * layout (PRESS/LT sets that through `data-apu-keys`).
   */
  stack: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'center',
    columnGap: tokens.spacingHorizontalXXL,
    rowGap: tokens.spacingVerticalS,
  },
});

export interface ApuPanelProps {
  readonly apu: NonNullable<SystemsDto>['apu'];
  readonly commands: FlightDeckCommands;
}

/**
 * Overhead APU panel: MASTER SW and START lighted pushbuttons. Their legends follow the APU's
 * read-back (master, start, AVAIL); APU BLEED is in AIR COND.
 */
export function ApuPanel({ apu, commands }: ApuPanelProps) {
  const styles = useStyles();
  return (
    <ControlPanel title="APU" id="ovhd-apu-title">
      <div className={styles.stack} data-apu-keys="">
        <PushbuttonGroup title={['MASTER SW']} oneLine>
          <PushbuttonControl
            label="MASTER SW"
            accessibleLabel="APU master switch"
            spec={MASTER_PB}
            hideLabel
            framed
            on={apu.master}
            lights={{ upper: false, lower: apu.master }}
            lifecycle={commands.lifecycle(['apu.master'])}
            onToggle={(on) => {
              commands.send({ type: 'apu.master', on });
            }}
          />
        </PushbuttonGroup>
        <PushbuttonGroup title={['START']} oneLine>
          <PushbuttonControl
            label="START"
            accessibleLabel="APU start"
            spec={START_PB}
            hideLabel
            framed
            on={apu.startPushed || apu.available}
            lights={{ upper: apu.available, lower: apu.startPushed && !apu.available }}
            lifecycle={commands.lifecycle(['apu.start'])}
            onToggle={() => {
              commands.send({ type: 'apu.start' });
            }}
          />
        </PushbuttonGroup>
      </div>
    </ControlPanel>
  );
}
