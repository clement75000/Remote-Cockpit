import { StatusLight } from '@remote-cockpit/ui';
import { useHealth } from '../../shared/api/use-health';
import { toConnectionViewModel, type HealthQueryState } from './connection-view-model';

export function ConnectionIndicator() {
  const health = useHealth();
  const state: HealthQueryState = health.isError
    ? { kind: 'error' }
    : health.data
      ? { kind: 'ready', health: health.data }
      : { kind: 'loading' };
  const { tone, label } = toConnectionViewModel(state);
  return <StatusLight tone={tone} label={label} />;
}
