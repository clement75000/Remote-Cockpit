import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import type { PushbuttonSpec } from '../models/pushbuttons';
import { ControlPanel } from './ControlPanel';
import { OverheadButton } from './OverheadButton';
import { LineCell, SchematicBox, SchematicGrid, SchematicItem } from './PanelSchematic';
import { PushbuttonControl } from './PushbuttonControl';
import { PushbuttonGroup } from './PushbuttonGroup';

/**
 * ENG 1 PUMP (green), RAT MAN ON, ELEC PUMP (blue), PTU, ENG 2 PUMP and ELEC PUMP (yellow), as
 * on the overhead.
 */
const COLUMNS = 'repeat(6, minmax(max-content, 1fr))';

/** RAT MAN ON: a momentary key with a blank lens. */
const RAT_MAN_ON: PushbuttonSpec = { onDescription: 'on' };
const UNLIT = { upper: false, lower: false } as const;
/** Past the end of the printed RAT MAN ON: where its ] stands. */
const RAT_STUB = 'calc(50% + 50px)';

export interface HydPanelProps {
  readonly overhead: NonNullable<SystemsDto>['overhead'];
  readonly commands: FlightDeckCommands;
}

/**
 * Overhead HYD panel, with its printed network: each pump feeds its system's box (GREEN, BLUE,
 * YELLOW; names, not status colours), the PTU's line joins green and yellow both ways, crossing
 * blue's line without joining it, the PTU key under its box, and RAT MAN ON feeds blue.
 */
export function HydPanel({ overhead, commands }: HydPanelProps) {
  return (
    <ControlPanel title="HYD" sideTitle id="hyd-title">
      <SchematicGrid columns={COLUMNS}>
        <SchematicBox column={1} row={1}>
          GREEN
        </SchematicBox>
        <SchematicBox column={3} row={1}>
          BLUE
        </SchematicBox>
        <SchematicBox column={5} row={1}>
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
        <LineCell column={2} row={2} across="full" />
        <LineCell column={3} row={2} across="full" up="arrow" down="line" hop />
        <LineCell column={4} row={2} across="full" />
        <LineCell column={5} row={2} across="left" up="arrow" down="line" />
        <SchematicBox column={4} row={2} arrows={{ left: 'out', right: 'out' }}>
          PTU
        </SchematicBox>
        {/* RAT MAN ON feeds the blue line; the yellow electric pump joins the yellow line. */}
        <LineCell column={1} row={3} up="line" down="line" />
        <LineCell column={2} row={3} stub={RAT_STUB} />
        <LineCell
          column={3}
          row={3}
          across="left"
          up="line"
          down="line"
          flows={[{ left: 'calc(50% - 6px)', to: 'right' }]}
        />
        <LineCell
          column={5}
          row={3}
          across="right"
          up="line"
          down="line"
          flows={[{ left: 'calc(50% + 6px)', to: 'left' }]}
        />
        <LineCell column={6} row={3} across="left" down="line" />
        <SchematicItem column={1} row={4} bracket>
          <OverheadButton id="hydEng1Pump" overhead={overhead} commands={commands} />
        </SchematicItem>
        <SchematicItem column={2} row={3} rows={2} top>
          <RatManOn commands={commands} />
        </SchematicItem>
        <SchematicItem column={3} row={4} bracket>
          <OverheadButton id="hydBlueElecPump" overhead={overhead} commands={commands} />
        </SchematicItem>
        <SchematicItem column={4} row={3} rows={2} boxed>
          <OverheadButton id="hydPtu" overhead={overhead} commands={commands} />
        </SchematicItem>
        <SchematicItem column={5} row={4} bracket>
          <OverheadButton id="hydEng2Pump" overhead={overhead} commands={commands} />
        </SchematicItem>
        <SchematicItem column={6} row={4} bracket>
          <OverheadButton id="hydYellowElecPump" overhead={overhead} commands={commands} />
        </SchematicItem>
      </SchematicGrid>
    </ControlPanel>
  );
}

/**
 * RAT MAN ON under its closed red guard. Shown, never pressed from here: the RAT cannot be
 * stowed in flight, and the A32NX profile has no command for it.
 */
function RatManOn({ commands }: { readonly commands: FlightDeckCommands }) {
  return (
    <PushbuttonGroup title={['RAT MAN ON']} oneLine>
      <PushbuttonControl
        label="RAT MAN ON"
        accessibleLabel="RAT manual on (guarded, from the aircraft only)"
        spec={RAT_MAN_ON}
        hideLabel
        framed
        readOnly
        guarded
        on={false}
        lights={UNLIT}
        lifecycle={commands.lifecycle([])}
        onToggle={() => undefined}
      />
    </PushbuttonGroup>
  );
}
