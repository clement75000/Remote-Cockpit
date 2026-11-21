import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  makeStyles,
  mergeClasses,
} from '@fluentui/react-components';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import type { GuardRequest } from '../hooks/use-flight-deck-commands';

const useStyles = makeStyles({
  title: { letterSpacing: '0.06em' },
  caution: { color: aviationVars.avCaution },
  warning: { color: aviationVars.avWarning },
  action: { minHeight: touchTarget.flightControl, minWidth: '140px' },
});

export interface GuardDialogProps {
  readonly request: GuardRequest | null;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/**
 * The lifted guard (docs/architecture/09-design-system.md `GuardedAction`): a guarded command is
 * sent only after this explicit second action. Cancel comes first, so it takes the
 * initial focus.
 */
export function GuardDialog({ request, onConfirm, onCancel }: GuardDialogProps) {
  const styles = useStyles();
  const guard = request?.guard;
  return (
    <Dialog
      open={request !== null}
      modalType="alert"
      onOpenChange={(_event, data) => {
        if (!data.open) onCancel();
      }}
    >
      <DialogSurface>
        <DialogBody>
          <DialogTitle
            className={mergeClasses(
              styles.title,
              guard?.severity === 'warning' ? styles.warning : styles.caution,
            )}
          >
            {guard?.title}
          </DialogTitle>
          <DialogContent>{guard?.detail}</DialogContent>
          <DialogActions>
            <Button className={styles.action} size="large" onClick={onCancel}>
              Cancel
            </Button>
            <Button className={styles.action} size="large" appearance="primary" onClick={onConfirm}>
              Confirm
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
