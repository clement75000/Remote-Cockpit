import { makeStyles } from '@fluentui/react-components';
import { useState } from 'react';
import type { EfisSide, NdFilter } from '@remote-cockpit/domain';
import { AnnunciatorButton, touchTarget, type AnnunciatorState } from '@remote-cockpit/ui';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { annunciator } from '../models/command-lifecycle';
import { ND_FILTER_BUTTONS, ndFilterAfter } from '../models/efis';

const useStyles = makeStyles({
  // Five equal columns so CSTR … ARPT stay on one line; buttons shrink below their default minimum.
  row: {
    display: 'grid',
    gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
    gap: touchTarget.gap,
    '& > *': { minWidth: 0 },
  },
});

export interface NdFilterButtonsProps {
  readonly side: EfisSide;
  /** "Captain" or "First officer", for spoken names. */
  readonly owner: string;
  readonly filter: NdFilter;
  readonly arpt: boolean;
  readonly commands: FlightDeckCommands;
}

/** CSTR / WPT / VOR.D / NDB (at most one lit) and ARPT (on its own): ND overlay pushbuttons. */
export function NdFilterButtons({ side, owner, filter, arpt, commands }: NdFilterButtonsProps) {
  const styles = useStyles();
  const lifecycle = commands.lifecycle([`efis.${side}.ndFilter`]);
  // The four keys share one command: only the key pressed last shows its fate.
  const [pressed, setPressed] = useState<NdFilter | null>(null);
  const airports = annunciator(arpt, commands.lifecycle([`efis.${side}.arpt`]));
  return (
    <div className={styles.row} role="group" aria-label={`${owner} ND overlays`}>
      {ND_FILTER_BUTTONS.map(({ id, label, name }) => {
        const lit = filter === id;
        const idle: AnnunciatorState = lit ? 'on' : 'off';
        const shown = pressed === id ? annunciator(lit, lifecycle) : { state: idle, lit };
        return (
          <AnnunciatorButton
            key={id}
            label={label}
            accessibleName={`${owner} ND ${name}`}
            state={shown.state}
            lit={shown.lit}
            // Three lines over the legend, lit green when the filter is on, as on the EFIS panel.
            indicator="lines"
            lineTone="green"
            onPress={() => {
              setPressed(id);
              commands.send({ type: 'efis.ndFilter', side, filter: ndFilterAfter(filter, id) });
            }}
          />
        );
      })}
      <AnnunciatorButton
        label="ARPT"
        accessibleName={`${owner} ND airports`}
        state={airports.state}
        lit={airports.lit}
        indicator="lines"
        lineTone="green"
        onPress={() => {
          commands.send({ type: 'efis.arpt', side, on: !arpt });
        }}
      />
    </div>
  );
}
