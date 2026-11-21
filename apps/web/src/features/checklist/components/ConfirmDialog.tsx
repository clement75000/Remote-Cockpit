import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  makeStyles,
} from '@fluentui/react-components';
import { touchTarget } from '@remote-cockpit/ui';

const useStyles = makeStyles({
  action: { minHeight: touchTarget.flightControl, minWidth: '140px' },
});

export interface ConfirmRequest {
  readonly title: string;
  readonly detail: string;
  readonly confirmLabel: string;
  readonly onConfirm: () => void;
}

/** Confirmation before wiping progress (UF-5 "reset (confirm)"). Cancel takes the focus. */
export function ConfirmDialog({
  request,
  onClose,
}: {
  readonly request: ConfirmRequest | null;
  readonly onClose: () => void;
}) {
  const styles = useStyles();
  return (
    <Dialog
      open={request !== null}
      modalType="alert"
      onOpenChange={(_event, data) => {
        if (!data.open) onClose();
      }}
    >
      <DialogSurface>
        <DialogBody>
          <DialogTitle>{request?.title}</DialogTitle>
          <DialogContent>{request?.detail}</DialogContent>
          <DialogActions>
            <Button className={styles.action} size="large" onClick={onClose}>
              Cancel
            </Button>
            <Button
              className={styles.action}
              size="large"
              appearance="primary"
              onClick={() => {
                request?.onConfirm();
                onClose();
              }}
            >
              {request?.confirmLabel}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
