import { makeStyles, mergeClasses } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import type { FlightDeckCommands } from '../hooks/use-flight-deck-commands';

const useStyles = makeStyles({
  title: { letterSpacing: '0.06em' },
  caution: { color: aviationVars.avCaution },
  warning: { color: aviationVars.avWarning },
});

/**
 * The lifted guard (docs/architecture/09-design-system.md `GuardedAction`): a guarded command is
 * sent only after this explicit second action.
 */
export function GuardDialog({
  commands,
}: {
  readonly commands: Pick<FlightDeckCommands, 'guardRequest' | 'confirmGuard' | 'cancelGuard'>;
}) {
  const styles = useStyles();
  const guard = commands.guardRequest?.guard;
  return (
    <ConfirmDialog
      open={commands.guardRequest !== null}
      title={guard?.title}
      detail={guard?.detail}
      confirmLabel="Confirm"
      titleClassName={mergeClasses(
        styles.title,
        guard?.severity === 'warning' ? styles.warning : styles.caution,
      )}
      onConfirm={commands.confirmGuard}
      onCancel={commands.cancelGuard}
    />
  );
}
