import { makeStyles, tokens } from '@fluentui/react-components';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { BATTERIES } from '../models/overhead';
import { BATTERY_PB, EXT_PWR_PB } from '../models/pushbuttons';
import { ControlPanel } from './ControlPanel';
import { PushbuttonControl } from './PushbuttonControl';
import { PushbuttonGroup } from './PushbuttonGroup';
import { PushbuttonPair } from './PushbuttonPair';
import { Voltmeter } from './Voltmeter';

const useStyles = makeStyles({
  layout: {
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
  },
  /** BAT 1 voltmeter, BAT 1/2 pushbuttons, BAT 2 voltmeter, as on the aircraft. */
  batRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.spacingHorizontalM,
  },
  /** EXT PWR sits at the lower right of the ELEC panel. */
  extRow: { display: 'flex', justifyContent: 'flex-end' },
});

export interface ElecPanelProps {
  readonly overhead: NonNullable<SystemsDto>['overhead'];
  readonly commands: FlightDeckCommands;
}

/** Overhead ELEC panel: batteries with their voltmeters, and external power. */
export function ElecPanel({ overhead, commands }: ElecPanelProps) {
  const styles = useStyles();
  return (
    <ControlPanel title="ELEC" id="elec-title">
      <div className={styles.layout}>
        <div className={styles.batRow}>
          <Voltmeter label="BAT 1" name="Battery 1" value={overhead.batteryVoltage.bat1} />
          <PushbuttonPair title="BAT" numbers={['1', '2']}>
            {BATTERIES.map(({ id, label, name }) => (
              <PushbuttonControl
                key={id}
                label={label}
                accessibleLabel={name}
                spec={BATTERY_PB}
                hideLabel
                on={overhead.batteries[id]}
                lights={overhead.lights.batteries[id]}
                lifecycle={commands.lifecycle([`elec.${id}`])}
                onToggle={(on) => {
                  commands.send({ type: 'elec.battery', battery: id, on });
                }}
              />
            ))}
          </PushbuttonPair>
          <Voltmeter label="BAT 2" name="Battery 2" value={overhead.batteryVoltage.bat2} />
        </div>
        <div className={styles.extRow}>
          <PushbuttonGroup title={['EXT PWR']}>
            <PushbuttonControl
              label="EXT PWR"
              accessibleLabel="External power"
              spec={EXT_PWR_PB}
              hideLabel
              framed
              on={overhead.externalPower.on}
              lights={overhead.lights.externalPower}
              lifecycle={commands.lifecycle(['elec.externalPower'])}
              onToggle={(on) => {
                commands.send({ type: 'elec.externalPower', on });
              }}
            />
          </PushbuttonGroup>
        </div>
      </div>
    </ControlPanel>
  );
}
