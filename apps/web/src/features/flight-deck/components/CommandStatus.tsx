import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';
import { lifecycleText, type ControlLifecycle } from '../models/command-lifecycle';

const useStyles = makeStyles({
  root: {
    minHeight: tokens.lineHeightBase300,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.04em',
    color: tokens.colorNeutralForeground3,
  },
  pending: { color: aviationVars.avSelected },
  confirmed: { color: aviationVars.avNormal },
  problem: { color: aviationVars.avCaution },
});

export interface CommandStatusProps {
  readonly lifecycle: ControlLifecycle;
  /** Spoken prefix, e.g. "Altitude": the status is announced as "Altitude: CONFIRMED". */
  readonly control: string;
}

/** Where the last command to a control stands: SENDING… / CONFIRMED / NOT CONFIRMED / REFUSED. */
export function CommandStatus({ lifecycle, control }: CommandStatusProps) {
  const styles = useStyles();
  const text = lifecycleText(lifecycle);
  return (
    <span
      role="status"
      aria-label={text === '' ? undefined : `${control}: ${text}`}
      className={mergeClasses(
        styles.root,
        lifecycle.status === 'pending' && styles.pending,
        lifecycle.status === 'confirmed' && styles.confirmed,
        (lifecycle.status === 'failed' || lifecycle.status === 'rejected') && styles.problem,
      )}
    >
      {text}
    </span>
  );
}
