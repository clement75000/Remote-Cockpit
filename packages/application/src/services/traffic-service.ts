import type { TrafficTarget } from '@remote-cockpit/domain';
import type { EventBus } from '../events/event-bus';

/**
 * Latest traffic picture (aircraft around the user). Cleared when the simulator disconnects, so
 * stale traffic is never shown.
 */
export class TrafficService {
  private targets: readonly TrafficTarget[] = [];
  private readonly unsubscribes: (() => void)[];

  constructor(eventBus: EventBus) {
    this.unsubscribes = [
      eventBus.subscribe('traffic.updated', (event) => {
        this.targets = event.targets;
      }),
      eventBus.subscribe('simulator.connectionChanged', (event) => {
        if (event.status === 'disconnected') this.targets = [];
      }),
    ];
  }

  current(): readonly TrafficTarget[] {
    return this.targets;
  }

  dispose(): void {
    for (const unsubscribe of this.unsubscribes) unsubscribe();
  }
}
