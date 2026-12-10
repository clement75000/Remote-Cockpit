import { Button, makeStyles } from '@fluentui/react-components';
import { touchTarget } from '@remote-cockpit/ui';
import {
  CommandStatus,
  GuardDialog,
  useCapability,
  useFlightDeckCommands,
} from '../../flight-deck';
import type { FlapsThs } from '../models/flaps-ths';

/** The FLAPS lever and the pitch trim: both lifecycles show on the one button. */
const TARGETS = ['flaps', 'trim.pitch'] as const;

const useStyles = makeStyles({ button: { minHeight: touchTarget.standard } });

export interface SetFlapsThsButtonProps {
  readonly flapsThs: FlapsThs;
}

/** Sets the FLAPS lever and the pitch trim to FLAPS/THS in the aircraft. Container. */
export function SetFlapsThsButton({ flapsThs }: SetFlapsThsButtonProps) {
  const styles = useStyles();
  const commands = useFlightDeckCommands();
  const can = useCapability();
  const lifecycle = commands.lifecycle(TARGETS);
  const disabled =
    flapsThs.commands.length === 0 || !can('flightControls') || lifecycle.status === 'pending';
  return (
    <>
      <CommandStatus lifecycle={lifecycle} control="Flaps and takeoff trim">
        <Button
          className={styles.button}
          appearance="primary"
          disabled={disabled}
          onClick={() => {
            for (const command of flapsThs.commands) commands.send(command);
          }}
        >
          SET FLAPS/THS
        </Button>
      </CommandStatus>
      <GuardDialog commands={commands} />
    </>
  );
}
