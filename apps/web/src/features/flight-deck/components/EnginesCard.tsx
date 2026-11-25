import { makeStyles, tokens } from '@fluentui/react-components';
import type { EngineNumber } from '@remote-cockpit/domain';
import type { SystemsDto } from '@remote-cockpit/shared';
import { useCardCameraFollow } from '../hooks/use-camera';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { ENGINE_MODE_OPTIONS, ENGINE_STATE_LABELS, ON_OFF_OPTIONS, onOff } from '../models/panels';
import { CardHeading } from './CardHeading';
import { RotaryControl } from './RotaryControl';
import { SwitchControl } from './SwitchControl';
import { useControlStyles } from './control-styles';

/** The pedestal ENG panel: MASTER 1 and MASTER 2 side by side, the MODE selector between, below. */
const useStyles = makeStyles({
  engPanel: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    columnGap: tokens.spacingHorizontalXL,
    rowGap: tokens.spacingVerticalL,
  },
  master1: { justifySelf: 'start' },
  master2: { justifySelf: 'end', textAlign: 'end' },
  mode: { gridColumn: '1 / -1', justifySelf: 'center' },
  /** Size container: the panel goes to one row once the card is wide enough. */
  fit: {
    containerType: 'inline-size',
    // One row, MASTER 1 · MODE · MASTER 2, as on the pedestal: about half the card's height,
    // which F/CTL needs to fit one screen beside the landing gear.
    '@container (min-width: 26rem)': {
      '& > div': { gridTemplateColumns: 'auto auto auto', justifyContent: 'space-between' },
      '& > div > :nth-child(2)': { order: 3 },
      '& > div > :nth-child(3)': { gridColumn: 'auto', order: 2 },
    },
  },
});

export interface EnginesCardProps {
  readonly engines: NonNullable<SystemsDto>['engines'];
  readonly commands: FlightDeckCommands;
}

/** ENGINES (FR-FD-05): ENG MASTER 1/2 (guarded) and ENG MODE, by the landing gear on F/CTL. */
export function EnginesCard({ engines, commands }: EnginesCardProps) {
  const styles = useStyles();
  const control = useControlStyles();
  const followEng = useCardCameraFollow('eng-title');
  const master = (engine: EngineNumber) => {
    const state = engine === 1 ? engines.engine1 : engines.engine2;
    return (
      <SwitchControl
        key={engine}
        label={`ENG ${String(engine)} MASTER`}
        accessibleLabel={`Engine ${String(engine)} master`}
        options={ON_OFF_OPTIONS}
        value={onOff(state.master)}
        note={`ENG ${String(engine)} ${ENGINE_STATE_LABELS[state.state]}`}
        lifecycle={commands.lifecycle([`engine${String(engine)}.master`])}
        onSelect={(position) => {
          commands.send({ type: 'engine.master', engine, on: position === 'on' });
        }}
      />
    );
  };
  return (
    <section className={control.panel} aria-labelledby="eng-title" onClickCapture={followEng}>
      <CardHeading icon="engines" id="eng-title" title="ENGINES">
        ENGINES
      </CardHeading>
      <div className={styles.fit}>
        <div className={styles.engPanel}>
          <div className={styles.master1}>{master(1)}</div>
          <div className={styles.master2}>{master(2)}</div>
          <div className={styles.mode}>
            <RotaryControl
              protectFirst
              label="ENG MODE"
              accessibleLabel="Engine mode selector"
              options={ENGINE_MODE_OPTIONS}
              value={engines.mode}
              lifecycle={commands.lifecycle(['engine.mode'])}
              onSelect={(mode) => {
                commands.send({ type: 'engine.mode', mode });
              }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
