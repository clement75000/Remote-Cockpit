import type { EfisSide } from '@remote-cockpit/domain';
import { AnnunciatorButton } from '@remote-cockpit/ui';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { annunciator } from '../models/command-lifecycle';

export interface LsButtonProps {
  readonly side: EfisSide;
  /** "Captain" or "First officer", for spoken names. */
  readonly owner: string;
  /** The aircraft's LS light (A32NX_FCU_EFIS_x_LS_LIGHT_ON), not a position worked out here. */
  readonly on: boolean;
  readonly commands: FlightDeckCommands;
}

/** EFIS LS pushbutton: its green bar is the aircraft's LS light. */
export function LsButton({ side, owner, on, commands }: LsButtonProps) {
  const shown = annunciator(on, commands.lifecycle([`efis.${side}.ls`]));
  return (
    <AnnunciatorButton
      label="LS"
      accessibleName={`${owner} LS`}
      state={shown.state}
      lit={shown.lit}
      onPress={() => {
        commands.send({ type: 'efis.ls', side, on: !on });
      }}
    />
  );
}
