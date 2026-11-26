import { makeStyles, tokens } from '@fluentui/react-components';
import type { EfisSide } from '@remote-cockpit/domain';
import { AnnunciatorButton, aviationVars } from '@remote-cockpit/ui';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { annunciator } from '../models/command-lifecycle';

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' },
  /** Printed under the lens, as on the panel. */
  name: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.08em',
    color: aviationVars.avPanelLegend,
  },
});

export interface TerrOnNdButtonProps {
  readonly side: EfisSide;
  /** "Captain" or "First officer", for spoken names. */
  readonly owner: string;
  readonly on: boolean;
  readonly commands: FlightDeckCommands;
}

/** TERR ON ND: a square lensed pushbutton whose green ON lights with terrain on that side's ND. */
export function TerrOnNdButton({ side, owner, on, commands }: TerrOnNdButtonProps) {
  const styles = useStyles();
  const shown = annunciator(on, commands.lifecycle([`efis.${side}.terrOnNd`]));
  return (
    <div className={styles.root}>
      <AnnunciatorButton
        label="TERR ON ND"
        hideLabel
        accessibleName={`${owner} terrain on ND`}
        state={shown.state}
        lit={shown.lit}
        litDescription="on"
        lights={{ lower: { text: 'ON', tone: 'green', lit: shown.lit } }}
        onPress={() => {
          commands.send({ type: 'efis.terrOnNd', side, on: !on });
        }}
      />
      <span className={styles.name} aria-hidden="true">
        TERR ON ND
      </span>
    </div>
  );
}
