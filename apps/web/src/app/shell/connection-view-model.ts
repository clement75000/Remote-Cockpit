import type { SimulatorConnectionDto } from '@remote-cockpit/shared';
import type { StatusTone } from '@remote-cockpit/ui';

export interface ConnectionViewModel {
  readonly tone: StatusTone;
  readonly label: string;
  /** Extra detail for the tooltip, e.g. which transport is missing. */
  readonly detail: string;
}

export type ConnectionQueryState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'error' }
  | { readonly kind: 'ready'; readonly simulator: SimulatorConnectionDto };

const VERSION_LABELS: Readonly<
  Record<NonNullable<SimulatorConnectionDto['simulatorVersion']>, string>
> = {
  msfs2020: 'MSFS 2020',
  msfs2024: 'MSFS 2024',
  unknown: 'simulator',
};

/** Maps the simulator link status to the status-strip indicator. Pure: tested without React. */
export function toConnectionViewModel(state: ConnectionQueryState): ConnectionViewModel {
  switch (state.kind) {
    case 'loading':
      return { tone: 'neutral', label: 'API …', detail: 'Contacting the Remote Cockpit server' };
    case 'error':
      return {
        tone: 'warning',
        label: 'API offline',
        detail: 'The Remote Cockpit server is not reachable',
      };
    case 'ready':
      return fromSimulator(state.simulator);
  }
}

function fromSimulator(simulator: SimulatorConnectionDto): ConnectionViewModel {
  if (simulator.provider === 'none') {
    return { tone: 'neutral', label: 'No sim provider', detail: 'RC_SIM_PROVIDER=none' };
  }
  const product = simulator.simulatorVersion
    ? VERSION_LABELS[simulator.simulatorVersion]
    : 'simulator';
  const mock = simulator.provider === 'mock' ? ' (mock)' : '';
  switch (simulator.connection) {
    case 'connected':
      return { tone: 'normal', label: `Sim connected${mock}`, detail: `Connected to ${product}` };
    case 'connecting':
      return { tone: 'caution', label: 'Sim connecting', detail: 'Connecting to the simulator' };
    case 'degraded':
      return {
        tone: 'caution',
        label: 'Sim degraded',
        detail:
          simulator.transports.simbridge === 'connected'
            ? 'Some simulator services are unavailable'
            : 'SimBridge not running: MCDU and SimBrief features unavailable',
      };
    case 'disconnected':
      return { tone: 'warning', label: 'Sim disconnected', detail: 'Waiting for the simulator' };
  }
}
