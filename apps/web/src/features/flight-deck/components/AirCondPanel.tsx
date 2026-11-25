import { makeStyles, tokens } from '@fluentui/react-components';
import type { SystemsDto } from '@remote-cockpit/shared';
import { useSystems } from '../hooks/use-cockpit';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { PACKS } from '../models/overhead';
import { OVERHEAD_BUTTONS } from '../models/overhead-pushbuttons';
import { PACK_PB } from '../models/pushbuttons';
import { PackFlowKnob, XBleedKnob, ZoneTempKnobs } from './AirCondKnobs';
import { ControlPanel } from './ControlPanel';
import { OverheadButton } from './OverheadButton';
import { PushbuttonControl } from './PushbuttonControl';
import { PushbuttonGroup } from './PushbuttonGroup';

const useStyles = makeStyles({
  layout: { width: '100%', display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
  /**
   * Rows as on the overhead: PACK FLOW | the three zone knobs | HOT AIR, then PACK 1 | the bleed
   * row | PACK 2. When the card is too narrow, the middle part wraps under the outer ones.
   */
  row: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: tokens.spacingHorizontalL,
  },
  /** ENG 1 BLEED, RAM AIR, APU BLEED, X BLEED, ENG 2 BLEED. */
  bleeds: {
    flexGrow: 1,
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    gap: tokens.spacingHorizontalS,
  },
});

export interface AirCondPanelProps {
  readonly overhead: NonNullable<SystemsDto>['overhead'];
  readonly commands: FlightDeckCommands;
}

/** Overhead AIR COND panel, lit as the aircraft lights it. */
export function AirCondPanel({ overhead, commands }: AirCondPanelProps) {
  const styles = useStyles();
  // APU BLEED is worked through the APU state.
  const apuBleed = useSystems().data?.apu.bleed ?? false;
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
    <ControlPanel title="AIR COND" id="aircond-title">
      <div className={styles.layout}>
        <div className={styles.row}>
          <PackFlowKnob airCond={overhead.airCond} commands={commands} />
          <ZoneTempKnobs airCond={overhead.airCond} commands={commands} />
          <OverheadButton id="hotAir" overhead={overhead} commands={commands} />
        </div>
        <div className={styles.row}>
          {pack(0)}
          <div className={styles.bleeds}>
            <OverheadButton id="engBleed1" overhead={overhead} commands={commands} />
            <OverheadButton id="ramAir" overhead={overhead} commands={commands} />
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
            <XBleedKnob airCond={overhead.airCond} commands={commands} />
            <OverheadButton id="engBleed2" overhead={overhead} commands={commands} />
          </div>
          {pack(1)}
        </div>
      </div>
    </ControlPanel>
  );
}
