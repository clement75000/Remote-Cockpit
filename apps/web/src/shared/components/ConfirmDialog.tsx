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

export interface ConfirmDialogProps {
  readonly open: boolean;
  readonly title: string | undefined;
  readonly detail: string | undefined;
  readonly confirmLabel: string | undefined;
  readonly titleClassName?: string;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/**
 * An explicit second action before something hard to undo (a guarded command, a reset). Cancel
 * comes first, so it takes the initial focus.
 */
export function ConfirmDialog(props: ConfirmDialogProps) {
  const styles = useStyles();
  return (
    <Dialog
      open={props.open}
      modalType="alert"
      onOpenChange={(_event, data) => {
        if (!data.open) props.onCancel();
      }}
    >
      <DialogSurface>
        <DialogBody>
          <DialogTitle className={props.titleClassName}>{props.title}</DialogTitle>
          <DialogContent>{props.detail}</DialogContent>
          <DialogActions>
            <Button className={styles.action} size="large" onClick={props.onCancel}>
              Cancel
            </Button>
            <Button
              className={styles.action}
              size="large"
              appearance="primary"
              onClick={props.onConfirm}
            >
              {props.confirmLabel}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
