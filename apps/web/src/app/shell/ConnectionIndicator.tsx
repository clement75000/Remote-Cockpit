import { Tooltip, makeStyles, tokens } from '@fluentui/react-components';
import { Link } from 'react-router';
import { StatusLight, aviationVars, touchTarget } from '@remote-cockpit/ui';
import { useSimulatorConnection } from '../../shared/api/use-telemetry-queries';
import { toConnectionViewModel, type ConnectionQueryState } from './connection-view-model';

const useStyles = makeStyles({
  link: {
    display: 'inline-flex',
    alignItems: 'center',
    minHeight: touchTarget.minimum,
    paddingInline: tokens.spacingHorizontalXS,
    color: tokens.colorNeutralForeground1,
    textDecorationLine: 'none',
    whiteSpace: 'nowrap',
    ':focus-visible': { outline: `3px solid ${aviationVars.avSelected}`, outlineOffset: '2px' },
  },
});

/** Simulator link pill; one touch to Settings › Diagnostics. */
export function ConnectionIndicator() {
  const styles = useStyles();
  const connection = useSimulatorConnection();
  const state: ConnectionQueryState = connection.isError
    ? { kind: 'error' }
    : connection.data
      ? { kind: 'ready', simulator: connection.data }
      : { kind: 'loading' };
  const { tone, label, detail } = toConnectionViewModel(state);
  return (
    <Tooltip content={detail} relationship="description">
      <Link className={styles.link} to="/settings/diagnostics">
        <StatusLight tone={tone} label={label} />
      </Link>
    </Tooltip>
  );
}
