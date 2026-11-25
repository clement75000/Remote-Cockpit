import { makeStyles, tokens } from '@fluentui/react-components';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { BATTERIES } from '../models/overhead';
import { BATTERY_PB, EXT_PWR_PB } from '../models/pushbuttons';
import { ControlPanel } from './ControlPanel';
import { OverheadButton, OverheadIndicator } from './OverheadButton';
import { PushbuttonControl } from './PushbuttonControl';
import { PushbuttonGroup } from './PushbuttonGroup';
import { PushbuttonPair } from './PushbuttonPair';
import { Voltmeter } from './Voltmeter';

const useStyles = makeStyles({
  layout: {
    width: '100%',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    // Size container: from 40rem the rows share seven columns (below, they wrap as before).
    containerType: 'inline-size',
  },
  /** Upper half: COMMERCIAL / GALY & CAB, the batteries, AC ESS FEED. */
  upper: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalM,
    // Seven columns, as the lower row: COMMERCIAL over IDG 1, the BAT pair over BUS TIE, AC ESS
    // FEED over IDG 2. The wrappers dissolve so their items take the columns.
    '@container (min-width: 40rem)': {
      display: 'grid',
      gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
      justifyItems: 'center',
      alignItems: 'start',
      '& > :nth-child(1), & > :nth-child(2)': { display: 'contents' },
      '& > :nth-child(2) > :nth-child(odd)': { alignSelf: 'center' },
      '& > :last-child': { gridColumn: '7' },
    },
  },
  /** COMMERCIAL and GALY & CAB side by side, within the BAT row's height. */
  stack: { display: 'flex', gap: tokens.spacingHorizontalS, alignItems: 'flex-end' },
  batRow: {
    display: 'flex',
    // Phones: voltmeters wrap under the BAT pair instead of crossing the card edge.
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.spacingHorizontalM,
  },
  /** Lower row, left to right: IDG 1, GEN 1, APU GEN, BUS TIE, EXT PWR, GEN 2, IDG 2. */
  lower: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalS,
    // Seven equal columns: even spacing, and each button centred under the one above it.
    '@container (min-width: 40rem)': {
      display: 'grid',
      gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
      justifyItems: 'center',
      alignItems: 'start',
    },
  },
});

export interface ElecPanelProps {
  readonly overhead: NonNullable<SystemsDto>['overhead'];
  readonly commands: FlightDeckCommands;
}

/** Overhead ELEC panel, placed as on the A320. */
export function ElecPanel({ overhead, commands }: ElecPanelProps) {
  const styles = useStyles();
  const button = (id: Parameters<typeof OverheadButton>[0]['id']) => (
    <OverheadButton id={id} overhead={overhead} commands={commands} />
  );
  return (
    <ControlPanel title="ELEC" id="elec-title">
      <div className={styles.layout}>
        <div className={styles.upper}>
          <div className={styles.stack}>
            {button('commercial')}
            {button('galyCab')}
          </div>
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
          {button('acEssFeed')}
        </div>
        <div className={styles.lower}>
          <OverheadIndicator id="idg1" overhead={overhead} commands={commands} />
          {button('gen1')}
          {button('apuGen')}
          {button('busTie')}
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
          {button('gen2')}
          <OverheadIndicator id="idg2" overhead={overhead} commands={commands} />
        </div>
      </div>
    </ControlPanel>
  );
}
