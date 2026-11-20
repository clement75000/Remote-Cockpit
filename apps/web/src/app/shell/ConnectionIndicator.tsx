import { Tooltip } from '@fluentui/react-components';
import { StatusLight } from '@remote-cockpit/ui';
import { useSimulatorConnection } from '../../shared/api/use-telemetry-queries';
import { toConnectionViewModel, type ConnectionQueryState } from './connection-view-model';

export function ConnectionIndicator() {
  const connection = useSimulatorConnection();
  const state: ConnectionQueryState = connection.isError
    ? { kind: 'error' }
    : connection.data
      ? { kind: 'ready', simulator: connection.data }
      : { kind: 'loading' };
  const { tone, label, detail } = toConnectionViewModel(state);
  return (
    <Tooltip content={detail} relationship="description">
      <span>
        <StatusLight tone={tone} label={label} />
      </span>
    </Tooltip>
  );
}
