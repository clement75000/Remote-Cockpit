import { makeStyles, tokens } from '@fluentui/react-components';
import type { EngineNumber } from '@remote-cockpit/domain';
import { useCardCameraFollow } from '../hooks/use-camera';
import { useCapability, useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { ENGINE_MODE_OPTIONS, ENGINE_STATE_LABELS, ON_OFF_OPTIONS, onOff } from '../models/panels';
import { CardHeading } from './CardHeading';
import { ControlsUnavailable } from './ControlsUnavailable';
import { GuardDialog } from './GuardDialog';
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
});

/** Flight Deck › Engines (FR-FD-05): ENG MODE and the ENG MASTERs (guarded); APU and FIRE are on the overhead. */
export function EnginesPage() {
  const styles = useStyles();
  const control = useControlStyles();
  const systems = useSystems().data;
  const can = useCapability();
  const commands = useFlightDeckCommands();
  const followEng = useCardCameraFollow('eng-title');
  if (!systems) return <ControlsUnavailable />;
  const { engines } = systems;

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
    <div className={control.panels}>
      {can('engines') ? (
        <section className={control.panel} aria-labelledby="eng-title" onClickCapture={followEng}>
          <CardHeading icon="engines" id="eng-title" title="ENGINES">
            ENGINES
          </CardHeading>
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
        </section>
      ) : null}
      <GuardDialog
        request={commands.guardRequest}
        onConfirm={commands.confirmGuard}
        onCancel={commands.cancelGuard}
      />
    </div>
  );
}
