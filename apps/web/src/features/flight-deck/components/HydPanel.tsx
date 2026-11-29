import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { ControlPanel } from './ControlPanel';
import { OverheadButton } from './OverheadButton';
import { LineCell, SchematicBox, SchematicGrid, SchematicItem } from './PanelSchematic';

/** ENG 1 PUMP (green), ELEC PUMP (blue), PTU, ENG 2 PUMP and ELEC PUMP (yellow). */
const COLUMNS = 'repeat(5, minmax(max-content, 1fr))';

export interface HydPanelProps {
  readonly overhead: NonNullable<SystemsDto>['overhead'];
  readonly commands: FlightDeckCommands;
}

/**
 * Overhead HYD panel, with its printed network: each pump feeds its system's box (GREEN, BLUE,
 * YELLOW; names, not status colours), and the PTU's line joins green and yellow both ways,
 * crossing blue's line without joining it.
 */
export function HydPanel({ overhead, commands }: HydPanelProps) {
  return (
    <ControlPanel title="HYD" sideTitle id="hyd-title">
      <SchematicGrid columns={COLUMNS}>
        <SchematicBox column={1} row={1}>
          GREEN
        </SchematicBox>
        <SchematicBox column={2} row={1}>
          BLUE
        </SchematicBox>
        <SchematicBox column={4} row={1}>
          YELLOW
        </SchematicBox>
        {/* The PTU line, green to yellow, the PTU on it. */}
        <LineCell
          column={1}
          row={2}
          across="right"
          up="arrow"
          down="line"
          tall
          flows={[{ left: 'calc(50% + 6px)', to: 'left' }]}
        />
        <LineCell column={2} row={2} across="full" up="arrow" down="line" hop />
        <LineCell column={3} row={2} across="full" />
        <LineCell column={4} row={2} across="left" up="arrow" down="line" />
        <SchematicBox column={3} row={2} arrows={{ left: 'out', right: 'out' }}>
          PTU
        </SchematicBox>
        {/* The yellow electric pump joins the yellow line. */}
        <LineCell column={1} row={3} up="line" down="line" />
        <LineCell column={2} row={3} up="line" down="line" />
        <LineCell
          column={4}
          row={3}
          across="right"
          up="line"
          down="line"
          flows={[{ left: 'calc(50% + 6px)', to: 'left' }]}
        />
        <LineCell column={5} row={3} across="left" down="line" />
        <SchematicItem column={1} row={4} bracket>
          <OverheadButton id="hydEng1Pump" overhead={overhead} commands={commands} />
        </SchematicItem>
        <SchematicItem column={2} row={4} bracket>
          <OverheadButton id="hydBlueElecPump" overhead={overhead} commands={commands} />
        </SchematicItem>
        <SchematicItem column={3} row={4}>
          <OverheadButton id="hydPtu" overhead={overhead} commands={commands} />
        </SchematicItem>
        <SchematicItem column={4} row={4} bracket>
          <OverheadButton id="hydEng2Pump" overhead={overhead} commands={commands} />
        </SchematicItem>
        <SchematicItem column={5} row={4} bracket>
          <OverheadButton id="hydYellowElecPump" overhead={overhead} commands={commands} />
        </SchematicItem>
      </SchematicGrid>
    </ControlPanel>
  );
}
