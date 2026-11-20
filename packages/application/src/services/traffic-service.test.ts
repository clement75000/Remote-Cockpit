import { describe, expect, it } from 'vitest';
import type { TrafficTarget } from '@remote-cockpit/domain';
import { EventBus } from '../events/event-bus';
import { TrafficService } from './traffic-service';

describe('TrafficService', () => {
  it('keeps the latest picture and clears it when the simulator disconnects', () => {
    const bus = new EventBus();
    const service = new TrafficService(bus);
    const target = { id: 'sim-1', callsign: 'AFR1' } as TrafficTarget;
    bus.publish({ type: 'traffic.updated', targets: [target] });
    expect(service.current()).toEqual([target]);
    bus.publish({ type: 'simulator.connectionChanged', status: 'connected' });
    expect(service.current()).toHaveLength(1);
    bus.publish({ type: 'simulator.connectionChanged', status: 'disconnected' });
    expect(service.current()).toEqual([]);
    service.dispose();
    bus.publish({ type: 'traffic.updated', targets: [target] });
    expect(service.current()).toEqual([]);
  });
});
