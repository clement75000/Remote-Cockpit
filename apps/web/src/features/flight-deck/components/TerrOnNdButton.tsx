import type { EfisSide } from '@remote-cockpit/domain';
import { AnnunciatorButton } from '@remote-cockpit/ui';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { annunciator } from '../models/command-lifecycle';

export interface TerrOnNdButtonProps {
  readonly side: EfisSide;
  /** "Captain" or "First officer", for spoken names. */
  readonly owner: string;
  readonly on: boolean;
  readonly commands: FlightDeckCommands;
}

/** TERR ON ND pushbutton: shows terrain on that side's navigation display. */
export function TerrOnNdButton({ side, owner, on, commands }: TerrOnNdButtonProps) {
  const shown = annunciator(on, commands.lifecycle([`efis.${side}.terrOnNd`]));
  return (
    <AnnunciatorButton
      label="TERR ON ND"
      accessibleName={`${owner} terrain on ND`}
      state={shown.state}
      lit={shown.lit}
      onPress={() => {
        commands.send({ type: 'efis.terrOnNd', side, on: !on });
      }}
    />
  );
}
