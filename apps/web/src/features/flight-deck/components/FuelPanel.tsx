import { makeStyles, tokens } from '@fluentui/react-components';
import type { FuelPumpId } from '@remote-cockpit/domain';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { FUEL_PUMPS } from '../models/overhead';
import { FUEL_PUMP_PB, X_FEED_PB } from '../models/pushbuttons';
import { ControlPanel } from './ControlPanel';
import { OverheadButton } from './OverheadButton';
import { PushbuttonControl } from './PushbuttonControl';
import { PushbuttonGroup } from './PushbuttonGroup';

const useStyles = makeStyles({
  /** X FEED centred above the pumps row, as on the overhead. */
  layout: {
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: tokens.spacingVerticalS,
  },
  xfeed: { display: 'flex', justifyContent: 'center' },
  /** Left tank, centre tank transfers, right tank: left to right as in the aircraft. */
  pumps: {
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: tokens.spacingHorizontalL,
  },
  centre: { display: 'flex', gap: tokens.spacingHorizontalL, alignItems: 'flex-end' },
});

const pumpName = (id: FuelPumpId) => FUEL_PUMPS.find((pump) => pump.id === id)?.name ?? id;

export interface FuelPanelProps {
  readonly overhead: NonNullable<SystemsDto>['overhead'];
  readonly commands: FlightDeckCommands;
}

/** Overhead FUEL panel: X FEED on top; L TK PUMPS, CTR TK XFR and R TK PUMPS below. */
export function FuelPanel({ overhead, commands }: FuelPanelProps) {
  const styles = useStyles();
  const pump = (id: FuelPumpId, caption?: string) => (
    <PushbuttonControl
      key={id}
      label={id.toUpperCase()}
      accessibleLabel={pumpName(id)}
      spec={FUEL_PUMP_PB}
      hideLabel
      framed
      {...(caption ? { caption } : {})}
      on={overhead.fuelPumps[id]}
      lights={overhead.lights.fuelPumps[id]}
      lifecycle={commands.lifecycle([`fuel.${id}`])}
      onToggle={(on) => {
        commands.send({ type: 'fuel.pump', pump: id, on });
      }}
    />
  );
  return (
    <ControlPanel title="FUEL" id="fuel-title">
      <div className={styles.layout}>
        <div className={styles.xfeed}>
          <PushbuttonGroup title={['X FEED']}>
            <PushbuttonControl
              label="X FEED"
              accessibleLabel="Fuel crossfeed"
              spec={X_FEED_PB}
              hideLabel
              framed
              on={overhead.fuelCrossfeed}
              lights={overhead.lights.crossfeed}
              lifecycle={commands.lifecycle(['fuel.crossfeed'])}
              onToggle={(on) => {
                commands.send({ type: 'fuel.crossfeed', on });
              }}
            />
          </PushbuttonGroup>
        </div>
        <div className={styles.pumps}>
          <PushbuttonGroup title={['L TK PUMPS']}>
            {pump('l1', '1')}
            {pump('l2', '2')}
          </PushbuttonGroup>
          <div className={styles.centre}>
            <PushbuttonGroup title={['CTR TK', 'L XFR']}>{pump('c1')}</PushbuttonGroup>
            <OverheadButton id="fuelModeSel" overhead={overhead} commands={commands} />
            <PushbuttonGroup title={['CTR TK', 'R XFR']}>{pump('c2')}</PushbuttonGroup>
          </div>
          <PushbuttonGroup title={['R TK PUMPS']}>
            {pump('r1', '1')}
            {pump('r2', '2')}
          </PushbuttonGroup>
        </div>
      </div>
    </ControlPanel>
  );
}
