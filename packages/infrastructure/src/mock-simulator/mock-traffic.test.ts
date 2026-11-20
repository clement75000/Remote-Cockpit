import { describe, expect, it } from 'vitest';
import type { ProviderEvent } from '@remote-cockpit/application';
import { ManualClock, ManualScheduler } from '@remote-cockpit/application/testing';
import { MockSimulatorProvider } from './mock-simulator-provider';
import { mockTraffic } from './mock-traffic';

describe('mock traffic', () => {
  it('flies an arrival, a holding aircraft and a taxiing one around CDG', () => {
    const [arrival, holding, taxi] = mockTraffic(30);
    expect(arrival).toMatchObject({ callsign: 'AFR1234', onGround: false, verticalSpeedFpm: -800 });
    expect(arrival?.altitudeFt).toBeGreaterThan(392);
    expect(holding).toMatchObject({ callsign: 'BAW317', altitudeFt: 6000 });
    expect(taxi).toMatchObject({ callsign: 'F-GKXA', onGround: true });
    expect(mockTraffic(60)[1]?.position).not.toEqual(holding?.position); // moving
  });

  it('is published every 2 s by the Mock provider', async () => {
    const clock = new ManualClock();
    const scheduler = new ManualScheduler(clock);
    const provider = new MockSimulatorProvider({ scheduler, clock, sampleRateHz: 10 });
    const updates: number[] = [];
    provider.onEvent((event: ProviderEvent) => {
      if (event.type === 'traffic.updated') updates.push(event.targets.length);
    });
    await provider.connect();
    scheduler.advance(6_000);
    expect(updates).toEqual([3, 3, 3]);
  });
});
