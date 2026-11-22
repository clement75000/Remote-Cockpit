import { makeStyles } from '@fluentui/react-components';
import type { EfisSide, NdFilter } from '@remote-cockpit/domain';
import { AnnunciatorButton, touchTarget } from '@remote-cockpit/ui';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { annunciator } from '../models/command-lifecycle';
import { ND_FILTER_BUTTONS, ndFilterAfter } from '../models/efis';

const useStyles = makeStyles({
  row: { display: 'flex', flexWrap: 'wrap', gap: touchTarget.gap },
});

export interface NdFilterButtonsProps {
  readonly side: EfisSide;
  /** "Captain" or "First officer", for spoken names. */
  readonly owner: string;
  readonly filter: NdFilter;
  readonly commands: FlightDeckCommands;
}

/** CSTR / WPT / VOR.D / NDB / ARPT: ND overlay pushbuttons, at most one lit. */
export function NdFilterButtons({ side, owner, filter, commands }: NdFilterButtonsProps) {
  const styles = useStyles();
  const lifecycle = commands.lifecycle([`efis.${side}.ndFilter`]);
  return (
    <div className={styles.row} role="group" aria-label={`${owner} ND overlays`}>
      {ND_FILTER_BUTTONS.map(({ id, label, name }) => {
        const shown = annunciator(filter === id, lifecycle);
        return (
          <AnnunciatorButton
            key={id}
            label={label}
            accessibleName={`${owner} ND ${name}`}
            state={shown.state}
            lit={shown.lit}
            onPress={() => {
              commands.send({ type: 'efis.ndFilter', side, filter: ndFilterAfter(filter, id) });
            }}
          />
        );
      })}
    </div>
  );
}
