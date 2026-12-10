import { makeStyles } from '@fluentui/react-components';
import type { SystemsDto } from '@remote-cockpit/shared';
import { AnnunciatorButton, touchTarget } from '@remote-cockpit/ui';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { annunciator } from '../models/command-lifecycle';
import { MASTER_LIGHT_KEYS, masterLens, masterTarget } from '../models/master-lights';

const useStyles = makeStyles({
  root: { display: 'flex', gap: touchTarget.gap },
});

export interface MasterLightsProps {
  readonly lights: NonNullable<SystemsDto>['masterLights'];
  readonly commands: FlightDeckCommands;
}

/**
 * Glareshield attention getters (FCOM DSC-31-15): MASTER WARN lit red and MASTER CAUT lit amber as
 * the FWS lights them. A press puts the light out and silences the warning.
 */
export function MasterLights({ lights, commands }: MasterLightsProps) {
  const styles = useStyles();
  return (
    <section className={styles.root} aria-label="Attention getters">
      {MASTER_LIGHT_KEYS.map((key) => {
        const shown = annunciator(lights[key.id], commands.lifecycle([masterTarget(key.id)]));
        return (
          <AnnunciatorButton
            key={key.id}
            label={`MASTER ${key.legend}`}
            accessibleName={key.name}
            state={shown.state}
            lit={shown.lit}
            lights={masterLens(key, shown.lit)}
            hideLabel
            lensKind="attention"
            litDescription="lit"
            onPress={() => {
              commands.send({ type: 'master.press', light: key.id });
            }}
          />
        );
      })}
    </section>
  );
}
