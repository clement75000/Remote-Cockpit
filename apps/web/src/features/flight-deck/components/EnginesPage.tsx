import { makeStyles, tokens } from '@fluentui/react-components';
import { AnnunciatorButton } from '@remote-cockpit/ui';
import type { EngineNumber, FireZone } from '@remote-cockpit/domain';
import { useCardCameraFollow } from '../hooks/use-camera';
import { useCapability, useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { annunciator } from '../models/command-lifecycle';
import { ENGINE_MODE_OPTIONS, ENGINE_STATE_LABELS, ON_OFF_OPTIONS, onOff } from '../models/panels';
import { CardHeading } from './CardHeading';
import { CommandStatus } from './CommandStatus';
import { ControlsUnavailable } from './ControlsUnavailable';
import { GuardDialog } from './GuardDialog';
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

const FIRE_BUTTONS: readonly { zone: FireZone; label: string; name: string }[] = [
  { zone: 'eng1', label: 'ENG 1 FIRE', name: 'Engine 1 fire pushbutton' },
  { zone: 'apu', label: 'APU FIRE', name: 'APU fire pushbutton' },
  { zone: 'eng2', label: 'ENG 2 FIRE', name: 'Engine 2 fire pushbutton' },
];

/** Flight Deck › Engines (FR-FD-05): ENG MODE, ENG MASTERs (guarded), APU, fire pushbuttons. */
export function EnginesPage() {
  const styles = useStyles();
  const control = useControlStyles();
  const systems = useSystems().data;
  const can = useCapability();
  const commands = useFlightDeckCommands();
  const followEng = useCardCameraFollow('eng-title');
  const followApu = useCardCameraFollow('apu-title');
  const followFire = useCardCameraFollow('fire-title');
  if (!systems) return <ControlsUnavailable />;
  const { engines, apu, fire } = systems;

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
  const pushbutton = (
    target: string,
    label: string,
    name: string,
    lit: boolean,
    press: () => void,
  ) => {
    const shown = annunciator(lit, commands.lifecycle([target]));
    return (
      <AnnunciatorButton
        key={target}
        label={label}
        accessibleName={name}
        state={shown.state}
        lit={shown.lit}
        onPress={press}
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
              <SwitchControl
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
      {can('apu') ? (
        <section className={control.panel} aria-labelledby="apu-title" onClickCapture={followApu}>
          <CardHeading icon="apu" id="apu-title" title="APU">
            APU
          </CardHeading>
          <div className={control.row}>
            {pushbutton('apu.master', 'MASTER SW', 'APU master switch', apu.master, () => {
              commands.send({ type: 'apu.master', on: !apu.master });
            })}
            {pushbutton(
              'apu.start',
              apu.available ? 'AVAIL' : 'START',
              'APU start',
              apu.startPushed || apu.available,
              () => {
                commands.send({ type: 'apu.start' });
              },
            )}
            {pushbutton('apu.bleed', 'APU BLEED', 'APU bleed', apu.bleed, () => {
              commands.send({ type: 'apu.bleed', on: !apu.bleed });
            })}
          </div>
          <CommandStatus
            lifecycle={commands.lifecycle(['apu.master', 'apu.start', 'apu.bleed'])}
            control="APU"
          />
        </section>
      ) : null}
      <section className={control.panel} aria-labelledby="fire-title" onClickCapture={followFire}>
        <CardHeading icon="fire" id="fire-title" title="FIRE">
          FIRE
        </CardHeading>
        <div className={control.row}>
          {FIRE_BUTTONS.filter(({ zone }) => can(zone === 'apu' ? 'apu' : 'engines')).map(
            ({ zone, label, name }) =>
              pushbutton(`fire.${zone}`, label, name, fire[zone], () => {
                commands.send({ type: 'fire.pushButton', zone, released: !fire[zone] });
              }),
          )}
        </div>
        <CommandStatus
          lifecycle={commands.lifecycle(FIRE_BUTTONS.map(({ zone }) => `fire.${zone}`))}
          control="Fire"
        />
      </section>
      <GuardDialog
        request={commands.guardRequest}
        onConfirm={commands.confirmGuard}
        onCancel={commands.cancelGuard}
      />
    </div>
  );
}
