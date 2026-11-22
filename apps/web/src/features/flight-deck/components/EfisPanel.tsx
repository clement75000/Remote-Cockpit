import type { EfisSide } from '@remote-cockpit/domain';
import type { SystemsDto } from '@remote-cockpit/shared';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { ND_MODE_OPTIONS } from '../models/efis';
import { ON_OFF_OPTIONS, onOff } from '../models/panels';
import { ControlPanel } from './ControlPanel';
import { NdFilterButtons } from './NdFilterButtons';
import { TerrOnNdButton } from './TerrOnNdButton';
import { SwitchControl } from './SwitchControl';

export interface EfisPanelProps {
  readonly side: EfisSide;
  readonly title: string;
  /** "Captain" or "First officer", for spoken names. */
  readonly owner: string;
  readonly efis: NonNullable<SystemsDto>['efis'][EfisSide];
  readonly commands: FlightDeckCommands;
}

/** One EFIS control panel on the glareshield: ND overlay keys, LS and ND mode (the baro reference has its own card). */
export function EfisPanel({ side, title, owner, efis, commands }: EfisPanelProps) {
  const target = (name: string) => `efis.${side}.${name}`;
  return (
    <ControlPanel title={title} id={`efis-${side}-title`}>
      <NdFilterButtons
        side={side}
        owner={owner}
        filter={efis.ndFilter}
        arpt={efis.arpt}
        commands={commands}
      />
      <SwitchControl
        label="LS"
        accessibleLabel={`${owner} LS`}
        options={ON_OFF_OPTIONS}
        value={onOff(efis.ls)}
        lifecycle={commands.lifecycle([target('ls')])}
        onSelect={(position) => {
          commands.send({ type: 'efis.ls', side, on: position === 'on' });
        }}
      />
      <SwitchControl
        label="ND MODE"
        accessibleLabel={`${owner} ND mode`}
        options={ND_MODE_OPTIONS}
        value={efis.ndMode}
        lifecycle={commands.lifecycle([target('ndMode')])}
        onSelect={(mode) => {
          commands.send({ type: 'efis.ndMode', side, mode });
        }}
      />
      <TerrOnNdButton side={side} owner={owner} on={efis.terrOnNd} commands={commands} />
    </ControlPanel>
  );
}
