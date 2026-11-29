import { makeStyles, tokens } from '@fluentui/react-components';
import type { EfisSide } from '@remote-cockpit/domain';
import type { SystemsDto } from '@remote-cockpit/shared';
import { AnnunciatorButton, touchTarget } from '@remote-cockpit/ui';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { annunciator } from '../models/command-lifecycle';
import { ControlPanel } from './ControlPanel';
import { EfisBaro } from './EfisBaro';
import { LsButton } from './LsButton';
import { NdControls } from './NdControls';
import { NdFilterButtons } from './NdFilterButtons';

const useStyles = makeStyles({
  full: { flexBasis: '100%', minWidth: 0 },
  body: { flexBasis: '100%', minWidth: 0, containerType: 'inline-size' },
  /** Baro on the left, ND controls on the right, as on the glareshield; stacked when narrow. */
  layout: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr)',
    gap: tokens.spacingHorizontalL,
    alignItems: 'start',
    '@container (min-width: 30rem)': {
      gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.15fr)',
    },
  },
  column: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM, minWidth: 0 },
  /** FD and LS under the baro knob, side by side. */
  pair: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gap: touchTarget.gap,
  },
});

export interface EfisPanelProps {
  readonly side: EfisSide;
  readonly title: string;
  /** "Captain" or "First officer", for spoken names. */
  readonly owner: string;
  readonly efis: NonNullable<SystemsDto>['efis'][EfisSide];
  /** The simulator's sea-level pressure (hPa), for the SIM QNH key; `null` while unknown. */
  readonly simQnh: number | null;
  /** Flight directors on, as read back; `null` while unknown (the FD key is then left out). */
  readonly flightDirector: boolean | null;
  readonly commands: FlightDeckCommands;
}

/**
 * One EFIS control panel, laid out as on the glareshield: the baro window and knob with FD / LS
 * under it, the ND overlay keys across the top, the ND mode and range knobs with the ADF / VOR switches,
 * and TERR ON ND.
 */
export function EfisPanel(props: EfisPanelProps) {
  const { side, title, owner, efis, simQnh, flightDirector, commands } = props;
  const styles = useStyles();
  const fd =
    flightDirector === null
      ? null
      : annunciator(flightDirector, commands.lifecycle(['autoflight.fd']));
  return (
    <ControlPanel title={title} id={`efis-${side}-title`}>
      <div className={styles.full}>
        <NdFilterButtons
          side={side}
          owner={owner}
          filter={efis.ndFilter}
          arpt={efis.arpt}
          commands={commands}
        />
      </div>
      <div className={styles.body}>
        <div className={styles.layout}>
          <div className={styles.column}>
            <EfisBaro side={side} owner={owner} efis={efis} simQnh={simQnh} commands={commands} />
            <div className={styles.pair}>
              {fd === null || flightDirector === null ? null : (
                <AnnunciatorButton
                  label="FD"
                  accessibleName={`${owner} FD`}
                  state={fd.state}
                  lit={fd.lit}
                  onPress={() => {
                    commands.send({ type: 'autoflight.set', button: 'fd', on: !flightDirector });
                  }}
                />
              )}
              <LsButton side={side} owner={owner} on={efis.ls} commands={commands} />
            </div>
          </div>
          <div className={styles.column}>
            <NdControls side={side} owner={owner} efis={efis} commands={commands} />
          </div>
        </div>
      </div>
    </ControlPanel>
  );
}
