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
import { LineCell, SchematicBox, SchematicGrid, SchematicItem } from './PanelSchematic';

/**
 * Eight columns: COMMERCIAL over GALY & CAB over IDG 1, GEN 1 under the bus 1 boxes, BAT 1 over
 * APU GEN, the BAT pair over BUS TIE, BAT 2 over EXT PWR, AC ESS FEED, GEN 2 under the bus 2
 * boxes, IDG 2.
 */
const COLUMNS = 'repeat(8, minmax(max-content, 1fr))';

export interface ElecPanelProps {
  readonly overhead: NonNullable<SystemsDto>['overhead'];
  readonly commands: FlightDeckCommands;
}

/**
 * Overhead ELEC panel, placed as on the A320 with its printed network: each AC bus feeds its DC
 * bus, AC BUS 1 and AC ESS FEED feed the AC ESS bus, the bus tie line runs from the GEN 1 side
 * into BUS TIE, and APU GEN and EXT PWR join BUS TIE from below.
 */
export function ElecPanel({ overhead, commands }: ElecPanelProps) {
  const button = (id: Parameters<typeof OverheadButton>[0]['id']) => (
    <OverheadButton id={id} overhead={overhead} commands={commands} />
  );
  return (
    <ControlPanel title="ELEC" sideTitle id="elec-title">
      <SchematicGrid columns={COLUMNS} wide>
        {/* COMMERCIAL over GALY & CAB over IDG 1, as on the panel. */}
        <SchematicItem column={1} row={1}>
          {button('commercial')}
        </SchematicItem>
        <SchematicItem column={1} row={2} rows={2}>
          {button('galyCab')}
        </SchematicItem>
        <SchematicBox column={2} row={1} align="end">
          DC BUS 1
        </SchematicBox>
        <SchematicItem column={3} row={1}>
          <Voltmeter label="BAT 1" name="Battery 1" value={overhead.batteryVoltage.bat1} />
        </SchematicItem>
        <SchematicItem column={4} row={1}>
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
        </SchematicItem>
        <SchematicItem column={5} row={1}>
          <Voltmeter label="BAT 2" name="Battery 2" value={overhead.batteryVoltage.bat2} />
        </SchematicItem>

        <SchematicBox column={7} row={1} align="end">
          DC BUS 2
        </SchematicBox>
        {/* AC BUS 1 → AC ESS BUS ← AC ESS FEED; each AC bus feeds its DC bus above. */}
        <LineCell column={2} row={2} across="right" up="arrow" down="line" tall />
        <LineCell column={3} row={2} across="full" />
        <LineCell column={4} row={2} across="full" />
        {/* AC ESS FEED feeds AC ESS BUS: the line runs from the bus to the key, which sits on its end. */}
        <LineCell column={5} row={2} across="full" />
        <LineCell column={6} row={2} across="left" clear />
        <SchematicItem column={6} row={2}>
          {button('acEssFeed')}
        </SchematicItem>
        <LineCell column={7} row={2} up="arrow" down="line" tall />
        <SchematicBox column={2} row={2}>
          AC BUS 1
        </SchematicBox>
        <SchematicBox column={4} row={2} arrows={{ left: 'in', right: 'in' }}>
          AC ESS BUS
        </SchematicBox>
        <SchematicBox column={7} row={2}>
          AC BUS 2
        </SchematicBox>
        {/* The bus tie line, from the GEN 1 side into BUS TIE's left side near its top (BUS TIE
            sits up on it, as on the panel); GEN 2 hangs from AC BUS 2 alone. */}
        <LineCell column={2} row={3} across="right" up="line" down="line" />
        <LineCell column={3} row={3} across="full" />
        <LineCell column={4} row={3} across="left" clear />
        <LineCell column={7} row={3} up="line" down="line" />
        {/* APU GEN and EXT PWR run low under BUS TIE and turn up into its bottom edge. */}
        <LineCell column={3} row={4} across="right" clear low />
        <LineCell column={4} row={4} legs />
        <LineCell column={5} row={4} across="left" clear low />
        {/* Each IDG drives its generator. */}
        <LineCell column={1} row={4} across="right" clear />
        <LineCell column={2} row={4} across="left" clear />
        <LineCell column={7} row={4} across="right" clear />
        <LineCell column={8} row={4} across="left" clear />
        <SchematicItem column={1} row={4}>
          <OverheadIndicator id="idg1" overhead={overhead} commands={commands} />
        </SchematicItem>
        <SchematicItem column={2} row={4} bracket>
          {button('gen1')}
        </SchematicItem>
        <SchematicItem column={3} row={4}>
          {button('apuGen')}
        </SchematicItem>
        <SchematicItem column={4} row={3} rows={2} raised>
          {button('busTie')}
        </SchematicItem>
        <SchematicItem column={5} row={4}>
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
        </SchematicItem>
        <SchematicItem column={7} row={4} bracket>
          {button('gen2')}
        </SchematicItem>
        <SchematicItem column={8} row={4}>
          <OverheadIndicator id="idg2" overhead={overhead} commands={commands} />
        </SchematicItem>
      </SchematicGrid>
    </ControlPanel>
  );
}
