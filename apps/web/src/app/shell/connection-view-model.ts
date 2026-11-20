import type { HealthResponse } from '@remote-cockpit/shared';
import type { StatusTone } from '@remote-cockpit/ui';

export interface ConnectionViewModel {
  readonly tone: StatusTone;
  readonly label: string;
}

export type HealthQueryState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'error' }
  | { readonly kind: 'ready'; readonly health: HealthResponse };

/** Maps backend health to the status-strip indicator. Pure: unit-tested without React. */
export function toConnectionViewModel(state: HealthQueryState): ConnectionViewModel {
  switch (state.kind) {
    case 'loading':
      return { tone: 'neutral', label: 'API …' };
    case 'error':
      return { tone: 'warning', label: 'API offline' };
    case 'ready':
      return fromSimulator(state.health.simulator);
  }
}

function fromSimulator(simulator: HealthResponse['simulator']): ConnectionViewModel {
  if (simulator.provider === 'none') return { tone: 'neutral', label: 'No sim provider' };
  switch (simulator.connection) {
    case 'connected':
      return { tone: 'normal', label: 'Sim connected' };
    case 'connecting':
      return { tone: 'caution', label: 'Sim connecting' };
    case 'degraded':
      return { tone: 'caution', label: 'Sim degraded' };
    case 'disconnected':
      return { tone: 'warning', label: 'Sim disconnected' };
  }
}
