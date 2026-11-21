import { describe, expect, it } from 'vitest';
import type { DomainEvent } from '@remote-cockpit/domain';
import { err } from '@remote-cockpit/shared';
import { EventBus } from '../events/event-bus';
import { ManualClock, ManualScheduler } from '../testing/fakes';
import {
  FakeAirspaceSource,
  FakeMemberSource,
  FakeNetworkFeed,
  SAMPLE_CID,
  sampleNetworkSnapshot,
} from '../testing/network-fakes';
import { NETWORK_IDLE_AFTER_MS, OnlineNetworkService } from './online-network-service';

const LFPG = { lat: 49.0097, lon: 2.5479 };

function setup(
  options: {
    feed?: FakeNetworkFeed;
    airspace?: FakeAirspaceSource | null;
    members?: FakeMemberSource | null;
  } = {},
) {
  const clock = new ManualClock(10_000);
  const scheduler = new ManualScheduler(clock);
  const eventBus = new EventBus();
  const events: DomainEvent[] = [];
  eventBus.subscribeAll((event) => events.push(event));
  const feed = options.feed ?? new FakeNetworkFeed(sampleNetworkSnapshot(10_000));
  const airspace = options.airspace === undefined ? new FakeAirspaceSource() : options.airspace;
  const members = options.members === undefined ? new FakeMemberSource() : options.members;
  const errors: string[] = [];
  const service = new OnlineNetworkService({
    feed,
    airspace,
    members,
    eventBus,
    clock,
    scheduler,
    onError: (_error, what) => errors.push(what),
  });
  return { service, clock, scheduler, feed, airspace, members, events, errors };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('OnlineNetworkService', () => {
  it('fetches nothing until a client asks', async () => {
    const { service, scheduler, feed } = setup();
    service.start();
    scheduler.advance(60_000);
    await flush();
    expect(feed.calls).toBe(0);
    expect(service.status().state).toBe('idle');
  });

  it('fetches on demand, then polls every 15 s while in use and stops when idle', async () => {
    const { service, scheduler, feed, events } = setup();
    service.start();
    expect(await service.current()).not.toBeNull();
    expect(feed.calls).toBe(1);
    expect(events.some((e) => e.type === 'network.snapshotUpdated')).toBe(true);

    // A second request within the poll interval reuses the picture.
    await service.current();
    expect(feed.calls).toBe(1);

    scheduler.advance(15_000);
    await flush();
    expect(feed.calls).toBe(2);

    scheduler.advance(NETWORK_IDLE_AFTER_MS);
    await flush();
    const calls = feed.calls;
    scheduler.advance(60_000);
    await flush();
    expect(feed.calls).toBe(calls);
    service.dispose();
  });

  it('shares one fetch between concurrent requests', async () => {
    const { service, feed } = setup();
    await Promise.all([service.current(), service.stations(null), service.traffic(LFPG, 50)]);
    expect(feed.calls).toBe(1);
  });

  it('groups stations nearest first, with the sector overhead first', async () => {
    const { service } = setup();
    const view = await service.stations(LFPG);
    expect(view?.airports.map((a) => [a.icao, a.distanceNm !== null && a.distanceNm < 1])).toEqual([
      ['LFPG', true],
    ]);
    expect(view?.airports[0]?.controllers.map((c) => c.facility)).toEqual(['GND', 'TWR', 'APP']);
    expect(view?.airports[0]?.atis.map((a) => a.code)).toEqual(['K']);
    expect(view?.enroute.map((e) => [e.controller.callsign, e.sector?.name, e.overhead])).toEqual([
      ['LFFF_CTR', 'Paris', true],
    ]);
    const far = await service.stations({ lat: 30, lon: -40 });
    expect(far?.enroute[0]?.overhead).toBe(false);
  });

  it('lists stations without reference data, unlocated', async () => {
    const { service } = setup({ airspace: null });
    const view = await service.stations(LFPG);
    expect(view?.airports[0]).toMatchObject({ icao: 'LFPG', name: null, distanceNm: null });
    expect(service.status().airspace).toBe('unavailable');
    expect((await service.coverage())?.areas).toEqual([]);
  });

  it('retries the reference data only after a pause when it fails', async () => {
    const airspace = new FakeAirspaceSource(err({ kind: 'unavailable', reason: 'offline' }));
    const { service, clock, errors } = setup({ airspace });
    await service.stations(null);
    await service.stations(null);
    expect(airspace.calls).toBe(1);
    expect(errors).toContain('airspace');
    expect(service.status().airspace).toBe('unavailable');
    clock.advance(11 * 60_000);
    await service.stations(null);
    expect(airspace.calls).toBe(2);
  });

  it('draws sector coverage and approach circles', async () => {
    const { service } = setup();
    const coverage = await service.coverage();
    expect(coverage?.areas.map((a) => [a.id, a.kind, a.callsigns, a.facility])).toEqual([
      ['LFFF', 'sector', ['LFFF_CTR'], 'CTR'],
      ['LFPG-approach', 'approach', ['LFPG_APP'], 'APP'],
    ]);
    expect(coverage?.areas[1]?.rings[0]?.length).toBe(49);
  });

  it('merges stations sharing a sector into one area', async () => {
    const snapshot = sampleNetworkSnapshot(10_000);
    const feed = new FakeNetworkFeed({
      ...snapshot,
      controllers: [
        ...snapshot.controllers,
        { ...snapshot.controllers[3]!, callsign: 'LFFF_U_CTR' },
      ].filter((c) => c.callsign !== 'LFPG_APP'),
    });
    const { service } = setup({ feed });
    const areas = (await service.coverage())?.areas ?? [];
    expect(areas).toHaveLength(1);
    expect(areas[0]?.callsigns).toEqual(['LFFF_CTR', 'LFFF_U_CTR']);
  });

  it('serves network traffic within a radius', async () => {
    const { service } = setup();
    expect((await service.traffic(LFPG, 10))?.map((t) => t.callsign)).toEqual(['AFR1234']);
    expect((await service.traffic(LFPG, 50))?.map((t) => t.callsign)).toEqual([
      'AFR1234',
      'BAW307',
    ]);
  });

  it('tracks a member and caches the profile', async () => {
    const { service, members } = setup();
    const view = await service.member(SAMPLE_CID);
    expect(view?.session.status).toBe('flying');
    expect(view?.session.pilot?.callsign).toBe('AFR1234');
    expect(view?.member?.pilotRating).toBe('PPL');
    await service.member(SAMPLE_CID);
    expect(members?.calls).toBe(1);
    expect((await service.member(42))?.session.status).toBe('offline');
  });

  it('keeps the session when the profile cannot be read', async () => {
    const members = new FakeMemberSource();
    members.next = err({ kind: 'unavailable', reason: 'api down' });
    const { service, errors } = setup({ members });
    const view = await service.member(SAMPLE_CID);
    expect(view?.member).toBeNull();
    expect(view?.session.status).toBe('flying');
    expect(errors).toContain('member');
    // Retried, since the failure was transient.
    await service.member(SAMPLE_CID);
    expect(members.calls).toBe(2);
    // An unknown member is cached as such.
    members.next = err({ kind: 'notFound' });
    await service.member(7);
    await service.member(7);
    expect(members.calls).toBe(3);
    const noProfiles = setup({ members: null });
    expect((await noProfiles.service.member(SAMPLE_CID))?.member).toBeNull();
  });

  it('reports a failed feed, then serves the last picture as stale', async () => {
    const feed = new FakeNetworkFeed(sampleNetworkSnapshot(10_000));
    feed.fail('HTTP 503');
    const { service, clock, errors } = setup({ feed });
    expect(await service.stations(null)).toBeNull();
    expect(await service.coverage()).toBeNull();
    expect(await service.traffic(LFPG, 10)).toBeNull();
    expect(await service.member(SAMPLE_CID)).toBeNull();
    expect(service.status()).toMatchObject({ state: 'unavailable', error: 'HTTP 503' });
    expect(errors).toContain('feed');

    feed.next = new FakeNetworkFeed(sampleNetworkSnapshot(10_000)).next;
    clock.advance(15_000);
    await service.current();
    expect(service.status()).toMatchObject({ state: 'ok', error: null, pilots: 2, controllers: 4 });

    feed.fail('timeout');
    clock.advance(15_000);
    await service.current();
    expect(service.status()).toMatchObject({ state: 'stale', error: 'timeout' });
    expect(await service.stations(null)).not.toBeNull();
  });

  it('marks an old picture as stale', async () => {
    const { service, clock } = setup();
    await service.current();
    clock.advance(3 * 60_000);
    expect(service.status().state).toBe('stale');
  });
});
