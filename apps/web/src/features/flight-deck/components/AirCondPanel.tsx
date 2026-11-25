import { makeStyles } from '@fluentui/react-components';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { PACKS } from '../models/overhead';
import { PACK_PB } from '../models/pushbuttons';
import { ControlPanel } from './ControlPanel';
import { PushbuttonControl } from './PushbuttonControl';
import { PushbuttonGroup } from './PushbuttonGroup';

const useStyles = makeStyles({
  /** PACK 1 on the left, PACK 2 on the right of the AIR COND panel. */
  packs: { width: '100%', display: 'flex', justifyContent: 'space-between' },
});

export interface AirCondPanelProps {
  readonly overhead: NonNullable<SystemsDto>['overhead'];
  readonly commands: FlightDeckCommands;
}

/** Overhead AIR COND panel: the two pack pushbuttons. */
export function AirCondPanel({ overhead, commands }: AirCondPanelProps) {
  const styles = useStyles();
  return (
    <ControlPanel title="AIR COND" id="aircond-title">
      <div className={styles.packs}>
        {PACKS.map(({ id, label, name }) => (
          <PushbuttonGroup key={id} title={[label]}>
            <PushbuttonControl
              label={label}
              accessibleLabel={name}
              spec={PACK_PB}
              hideLabel
              framed
              on={overhead.packs[id]}
              lights={overhead.lights.packs[id]}
              lifecycle={commands.lifecycle([`aircond.${id}`])}
              onToggle={(on) => {
                commands.send({ type: 'aircond.pack', pack: id, on });
              }}
            />
          </PushbuttonGroup>
        ))}
      </div>
    </ControlPanel>
  );
}
