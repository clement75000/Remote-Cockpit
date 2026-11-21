import { makeStyles, tokens } from '@fluentui/react-components';
import { AnnunciatorButton } from '@remote-cockpit/ui';
import { useAircraftState } from '../../../shared/api/use-telemetry-queries';
import { useAutoflight, useCapability, useCommandLog } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { annunciator } from '../models/command-lifecycle';
import { AUTOFLIGHT_BUTTONS, buttonLit, fcuWindows, stepCommand } from '../models/fcu';
import { CommandStatus } from './CommandStatus';
import { ControlsUnavailable } from './ControlsUnavailable';
import { FcuWindow } from './FcuWindow';
import { GuardDialog } from './GuardDialog';
import { useControlStyles } from './control-styles';

const useStyles = makeStyles({
  windows: {
    display: 'grid',
    gap: tokens.spacingHorizontalM,
    // Wide enough for four 64px step buttons (`+1000` is wider), their gaps and the card padding
    // on one row: narrower cards pushed the last button out of the card (now: wrapped).
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 330px), 1fr))',
  },
});

const AUTOFLIGHT_TARGETS = [
  ...AUTOFLIGHT_BUTTONS.map(({ button }) => `autoflight.${button}`),
  'fcu.speedUnit',
];

/** Flight Deck › FCU (FR-FD-01/02, wireframe W-2): the glareshield, left to right. */
export function FcuPage() {
  const styles = useStyles();
  const control = useControlStyles();
  const autoflight = useAutoflight().data;
  const position = useAircraftState().data?.position;
  const log = useCommandLog().data;
  const can = useCapability();
  const commands = useFlightDeckCommands();
  if (!autoflight) return <ControlsUnavailable />;

  const fcu = can('fcu');
  const autopilot = can('autopilot');
  const toggleUnit = annunciator(false, commands.lifecycle(['fcu.speedUnit']));
  return (
    <div className={control.page}>
      {fcu ? (
        <div className={styles.windows}>
          {fcuWindows(autoflight, position).map((view) => (
            <FcuWindow
              key={view.knob}
              view={view}
              lifecycle={commands.lifecycle(view.targets)}
              disabled={false}
              onStep={(delta) => {
                commands.send(stepCommand(view.knob, delta, autoflight, position, log));
              }}
              onPush={() => {
                commands.send({ type: 'fcu.push', knob: view.knob });
              }}
              onPull={() => {
                commands.send({ type: 'fcu.pull', knob: view.knob });
              }}
            />
          ))}
        </div>
      ) : null}
      {autopilot ? (
        <section className={control.panel} aria-labelledby="fcu-buttons-title">
          <h2 id="fcu-buttons-title" className={control.panelTitle}>
            AUTOFLIGHT
          </h2>
          <div className={control.row}>
            {AUTOFLIGHT_BUTTONS.map(({ button, label, accessibleName }) => {
              const lit = buttonLit(autoflight, button);
              const shown = annunciator(lit, commands.lifecycle([`autoflight.${button}`]));
              return (
                <AnnunciatorButton
                  key={button}
                  label={label}
                  accessibleName={accessibleName}
                  state={shown.state}
                  lit={shown.lit}
                  onPress={() => {
                    commands.send({ type: 'autoflight.set', button, on: !lit });
                  }}
                />
              );
            })}
            {fcu ? (
              <AnnunciatorButton
                label="SPD/MACH"
                accessibleName={`Speed or Mach, now ${autoflight.speedUnit === 'mach' ? 'Mach' : 'knots'}`}
                state={toggleUnit.state}
                lit={false}
                onPress={() => {
                  commands.send({
                    type: 'fcu.setSpeedUnit',
                    unit: autoflight.speedUnit === 'mach' ? 'kt' : 'mach',
                  });
                }}
              />
            ) : null}
          </div>
          <CommandStatus lifecycle={commands.lifecycle(AUTOFLIGHT_TARGETS)} control="Autoflight" />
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
