import type { FuelPumpId } from '@remote-cockpit/domain';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { FUEL_PUMPS } from '../models/overhead';
import { FUEL_PUMP_PB, X_FEED_PB } from '../models/pushbuttons';
import { ControlPanel } from './ControlPanel';
import { OverheadButton } from './OverheadButton';
import { PushbuttonControl } from './PushbuttonControl';
import { PushbuttonGroup } from './PushbuttonGroup';
import {
  LineCell,
  SchematicBox,
  SchematicGrid,
  SchematicItem,
  SchematicLabel,
} from './PanelSchematic';

const pumpName = (id: FuelPumpId) => FUEL_PUMPS.find((pump) => pump.id === id)?.name ?? id;

export interface FuelPanelProps {
  readonly overhead: NonNullable<SystemsDto>['overhead'];
  readonly commands: FlightDeckCommands;
}

/** Left tank (two pumps), centre tank pump 1, X FEED over MODE SEL, centre tank pump 2, right tank. */
const COLUMNS =
  'minmax(max-content, 2fr) repeat(3, minmax(max-content, 1fr)) minmax(max-content, 2fr)';

/**
 * Overhead FUEL panel, with its printed feed lines: the tank pumps feed one line from ENG 1 to
 * ENG 2 (and the APU), X FEED sitting on it; MODE SEL under X FEED.
 */
export function FuelPanel({ overhead, commands }: FuelPanelProps) {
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
    <ControlPanel title="FUEL" sideTitle id="fuel-title">
      <SchematicGrid columns={COLUMNS}>
        <SchematicBox column={1} row={1}>
          ENG 1
        </SchematicBox>
        <SchematicBox column={2} row={1}>
          APU
        </SchematicBox>
        <SchematicBox column={5} row={1}>
          ENG 2
        </SchematicBox>
        <LineCell column={1} row={2} across="right" up="arrow" down="line" />
        <LineCell column={2} row={2} across="full" up="arrow" down="line" />
        <LineCell column={3} row={2} across="full" />
        <LineCell column={4} row={2} across="full" down="line" />
        <LineCell column={5} row={2} across="left" up="arrow" down="line" />
        <SchematicLabel column={3} row={1}>
          X FEED
        </SchematicLabel>
        <SchematicItem column={3} row={2} onLine>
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
        </SchematicItem>
        <SchematicItem column={1} row={3} bracket>
          <PushbuttonGroup title={['L TK PUMPS']}>
            {pump('l1', '1')}
            {pump('l2', '2')}
          </PushbuttonGroup>
        </SchematicItem>
        <SchematicItem column={2} row={3} bracket bracketLabel={{ text: 'CTR TK', side: 'end' }}>
          <PushbuttonGroup title={['PUMP 1']}>{pump('c1')}</PushbuttonGroup>
        </SchematicItem>
        <SchematicItem column={3} row={3}>
          <OverheadButton id="fuelModeSel" overhead={overhead} commands={commands} />
        </SchematicItem>
        <SchematicItem column={4} row={3} bracket bracketLabel={{ text: 'CTR TK', side: 'start' }}>
          <PushbuttonGroup title={['PUMP 2']}>{pump('c2')}</PushbuttonGroup>
        </SchematicItem>
        <SchematicItem column={5} row={3} bracket>
          <PushbuttonGroup title={['R TK PUMPS']}>
            {pump('r1', '1')}
            {pump('r2', '2')}
          </PushbuttonGroup>
        </SchematicItem>
      </SchematicGrid>
    </ControlPanel>
  );
}
