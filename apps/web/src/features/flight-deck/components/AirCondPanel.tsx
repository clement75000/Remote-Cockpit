import type { SystemsDto } from '@remote-cockpit/shared';
import { useSystems } from '../hooks/use-cockpit';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { PACKS } from '../models/overhead';
import { OVERHEAD_BUTTONS } from '../models/overhead-pushbuttons';
import { PACK_PB } from '../models/pushbuttons';
import { PackFlowKnob, XBleedKnob, ZoneTempKnob } from './AirCondKnobs';
import { ControlPanel } from './ControlPanel';
import { OverheadButton } from './OverheadButton';
import { PushbuttonControl } from './PushbuttonControl';
import { PushbuttonGroup } from './PushbuttonGroup';
import { LineCell, SchematicBox, SchematicGrid, SchematicItem } from './PanelSchematic';

/**
 * Seven columns: PACK FLOW over PACK 1, ENG 1 BLEED under the PACK 1 box, COCKPIT over RAM AIR,
 * FWD CABIN over APU BLEED, AFT CABIN over X BLEED, ENG 2 BLEED under the PACK 2 box, HOT AIR
 * over PACK 2.
 */
const COLUMNS = 'repeat(7, minmax(max-content, 1fr))';

export interface AirCondPanelProps {
  readonly overhead: NonNullable<SystemsDto>['overhead'];
  readonly commands: FlightDeckCommands;
}

/**
 * Overhead AIR COND panel, lit as the aircraft lights it, with its printed ducts: the packs feed
 * the zones (RAM AIR too, crossing the bleed line), the engine and APU bleeds feed the bleed line
 * and the packs, X BLEED a valve on it.
 */
export function AirCondPanel({ overhead, commands }: AirCondPanelProps) {
  // APU BLEED is worked through the APU state.
  const apuBleed = useSystems().data?.apu.bleed ?? false;
  const knobs = { airCond: overhead.airCond, commands };
  const pack = (index: 0 | 1) => {
    const info = PACKS[index];
    if (!info) return null;
    const { id, label, name } = info;
    return (
      <PushbuttonGroup title={[label]}>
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
    );
  };
  const apu = OVERHEAD_BUTTONS.apuBleed;
  return (
    <ControlPanel title="AIR COND" sideTitle id="aircond-title">
      <SchematicGrid columns={COLUMNS} wide>
        <SchematicItem column={1} row={1}>
          <PackFlowKnob {...knobs} />
        </SchematicItem>
        <SchematicItem column={3} row={1}>
          <ZoneTempKnob {...knobs} zone="cockpit" />
        </SchematicItem>
        <SchematicItem column={4} row={1}>
          <ZoneTempKnob {...knobs} zone="fwdCabin" />
        </SchematicItem>
        <SchematicItem column={5} row={1}>
          <ZoneTempKnob {...knobs} zone="aftCabin" />
        </SchematicItem>
        <SchematicItem column={7} row={1}>
          <OverheadButton id="hotAir" overhead={overhead} commands={commands} />
        </SchematicItem>
        {/* The packs' duct to the three zones. */}
        <LineCell column={2} row={2} across="right" down="line" />
        <LineCell column={3} row={2} across="full" up="arrow" down="line" tall />
        <LineCell column={4} row={2} across="full" up="arrow" />
        <LineCell column={5} row={2} across="full" up="arrow" />
        <LineCell column={6} row={2} across="left" down="line" />
        <LineCell column={2} row={3} up="line" down="line" />
        <LineCell column={3} row={3} up="line" down="line" />
        <LineCell column={6} row={3} up="line" down="line" />
        <SchematicBox column={2} row={3}>
          PACK 1
        </SchematicBox>
        <SchematicBox column={6} row={3}>
          PACK 2
        </SchematicBox>
        {/* The bleed line: engine and APU bleeds, X BLEED on it; RAM AIR crosses it. */}
        <LineCell column={2} row={4} across="right" up="line" down="line" />
        <LineCell column={3} row={4} across="full" up="line" down="line" hop />
        <LineCell column={4} row={4} across="full" down="line" />
        <LineCell column={5} row={4} across="full" down="line" valve />
        <LineCell column={6} row={4} across="left" up="line" down="line" />
        <SchematicItem column={1} row={5}>
          {pack(0)}
        </SchematicItem>
        <SchematicItem column={2} row={5} bracket>
          <OverheadButton id="engBleed1" overhead={overhead} commands={commands} />
        </SchematicItem>
        <SchematicItem column={3} row={5} bracket>
          <OverheadButton id="ramAir" overhead={overhead} commands={commands} guard="black" />
        </SchematicItem>
        <SchematicItem column={4} row={5} bracket>
          <PushbuttonGroup title={apu.title}>
            <PushbuttonControl
              label={apu.title.join(' ')}
              accessibleLabel={apu.name}
              spec={apu.spec}
              hideLabel
              framed
              on={apuBleed}
              lights={overhead.lights.pushbuttons.apuBleed}
              lifecycle={commands.lifecycle(['apu.bleed'])}
              onToggle={(on) => {
                commands.send({ type: 'apu.bleed', on });
              }}
            />
          </PushbuttonGroup>
        </SchematicItem>
        <SchematicItem column={5} row={5}>
          <XBleedKnob {...knobs} />
        </SchematicItem>
        <SchematicItem column={6} row={5} bracket>
          <OverheadButton id="engBleed2" overhead={overhead} commands={commands} />
        </SchematicItem>
        <SchematicItem column={7} row={5}>
          {pack(1)}
        </SchematicItem>
      </SchematicGrid>
    </ControlPanel>
  );
}
