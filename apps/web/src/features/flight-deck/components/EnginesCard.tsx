import { makeStyles, tokens } from '@fluentui/react-components';
import type { EngineNumber } from '@remote-cockpit/domain';
import type { SystemsDto } from '@remote-cockpit/shared';
import { useCardCameraFollow } from '../hooks/use-camera';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { ENGINE_MODE_OPTIONS, ENGINE_STATE_LABELS } from '../models/panels';
import { ENG_FIRE_FAULT_LIGHT } from '../models/pushbuttons';
import { CardHeading } from './CardHeading';
import { EngMasterSwitch } from './EngMasterSwitch';
import { PushbuttonControl } from './PushbuttonControl';
import { RotaryControl } from './RotaryControl';
import { useControlStyles } from './control-styles';

/**
 * The pedestal ENG panel as on the A320: MASTER 1 and MASTER 2 on top, outward, their FIRE /
 * FAULT lights under them, and the ENG MODE knob in the middle. On a phone the parts wrap.
 */
const useStyles = makeStyles({
  engPanel: {
    flexGrow: 1,
    display: 'grid',
    gridTemplateColumns: 'auto minmax(0, 1fr) auto',
    gridTemplateAreas: '"m1 mode m2" "l1 mode l2"',
    alignItems: 'center',
    justifyItems: 'center',
    columnGap: tokens.spacingHorizontalM,
    rowGap: tokens.spacingVerticalM,
    '@container (max-width: 26rem)': {
      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
      gridTemplateAreas: '"m1 m2" "l1 l2" "mode mode"',
    },
  },
  fit: { containerType: 'inline-size', display: 'flex', flexGrow: 1 },
  m1: { gridArea: 'm1' },
  m2: { gridArea: 'm2' },
  l1: { gridArea: 'l1' },
  l2: { gridArea: 'l2' },
  mode: { gridArea: 'mode' },
  /** A FIRE / FAULT light with the engine's state under it. */
  light: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: tokens.spacingVerticalXS,
  },
});

export interface EnginesCardProps {
  readonly engines: NonNullable<SystemsDto>['engines'];
  /** Engine fire, from the aircraft: lights the FIRE legend. */
  readonly fire: NonNullable<SystemsDto>['fire'];
  readonly commands: FlightDeckCommands;
}

/** ENGINES (FR-FD-05): ENG MASTER 1/2 (guarded) and ENG MODE, by the landing gear on F/CTL. */
export function EnginesCard({ engines, fire, commands }: EnginesCardProps) {
  const styles = useStyles();
  const control = useControlStyles();
  const followEng = useCardCameraFollow('eng-title');
  const master = (engine: EngineNumber) => (
    <EngMasterSwitch
      engine={engine}
      on={(engine === 1 ? engines.engine1 : engines.engine2).master}
      legends={engine === 1 ? 'left' : 'right'}
      lifecycle={commands.lifecycle([`engine${String(engine)}.master`])}
      onSelect={(on) => {
        commands.send({ type: 'engine.master', engine, on });
      }}
    />
  );
  const light = (engine: EngineNumber) => {
    const state = engine === 1 ? engines.engine1 : engines.engine2;
    return (
      <div className={styles.light}>
        {/* FIRE lit from the aircraft; FAULT stays dark until the API sends start faults. */}
        <PushbuttonControl
          label={`ENG ${String(engine)} FIRE FAULT`}
          accessibleLabel={`Engine ${String(engine)} fire and fault light`}
          spec={ENG_FIRE_FAULT_LIGHT}
          hideLabel
          readOnly
          on={false}
          lights={{ upper: engine === 1 ? fire.eng1 : fire.eng2, lower: false }}
          lifecycle={commands.lifecycle([])}
          onToggle={() => undefined}
        />
        <span className={control.caption} role="status">
          {`ENG ${String(engine)} ${ENGINE_STATE_LABELS[state.state]}`}
        </span>
      </div>
    );
  };
  return (
    <section className={control.panel} aria-labelledby="eng-title" onClickCapture={followEng}>
      <CardHeading icon="engines" id="eng-title" title="ENGINES">
        ENGINES
      </CardHeading>
      <div className={styles.fit}>
        {/* Reading order: MASTER 1, MASTER 2, MODE, then the lights. */}
        <div className={styles.engPanel}>
          <div className={styles.m1}>{master(1)}</div>
          <div className={styles.m2}>{master(2)}</div>
          <div className={styles.mode}>
            <RotaryControl
              protectFirst
              label="MODE"
              accessibleLabel="Engine mode selector"
              options={ENGINE_MODE_OPTIONS}
              value={engines.mode}
              lifecycle={commands.lifecycle(['engine.mode'])}
              onSelect={(mode) => {
                commands.send({ type: 'engine.mode', mode });
              }}
            />
          </div>
          <div className={styles.l1}>{light(1)}</div>
          <div className={styles.l2}>{light(2)}</div>
        </div>
      </div>
    </section>
  );
}
