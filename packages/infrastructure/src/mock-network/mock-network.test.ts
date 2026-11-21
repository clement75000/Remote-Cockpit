import { describe, expect, it } from 'vitest';
import { AirspaceIndex, groupStations, parseMetar } from '@remote-cockpit/domain';
import {
  MOCK_NETWORK_CID,
  MockAirspaceSource,
  MockMemberSource,
  MockMetarSource,
  MockNetworkFeed,
} from './mock-network';

const NOW = Date.UTC(2026, 10, 21, 19, 7, 20);

describe('mock online network', () => {
  it('staffs Paris and puts the mock pilot on the simulated aircraft', async () => {
    const feed = new MockNetworkFeed({
      now: () => NOW,
      ownAircraft: () => ({
        position: { lat: 49, lon: 2.5 },
        altitudeFt: 392.4,
        groundSpeedKt: 12.2,
        headingTrue: 268.7,
        transponder: '4721',
      }),
    });
    const result = await feed.fetchSnapshot();
    if (!result.ok) throw new Error('mock feed');
    const snapshot = result.value;
    expect(snapshot.updatedAt).toBe(Date.UTC(2026, 10, 21, 19, 7, 15));
    expect(snapshot.pilots.find((p) => p.cid === MOCK_NETWORK_CID)).toMatchObject({
      callsign: 'AFR1234',
      altitudeFt: 392,
      groundSpeedKt: 12,
      headingTrue: 269,
      transponder: '4721',
    });
    const reference = await new MockAirspaceSource().load();
    if (!reference.ok) throw new Error('mock airspace');
    const picture = groupStations(snapshot, new AirspaceIndex(reference.value));
    expect(
      picture.airports.find((a) => a.icao === 'LFPG')?.controllers.map((c) => c.facility),
    ).toEqual(['DEL', 'GND', 'TWR', 'APP', 'DEP']);
    expect(picture.enroute.map((e) => e.sector?.name)).toEqual(['Paris', 'London ACC (South)']);
  });

  it('has no own pilot without a simulated aircraft', async () => {
    const result = await new MockNetworkFeed({
      now: () => NOW,
      ownAircraft: () => null,
    }).fetchSnapshot();
    expect(result.ok && result.value.pilots.some((p) => p.cid === MOCK_NETWORK_CID)).toBe(false);
  });

  it('knows only the mock member', async () => {
    const members = new MockMemberSource(() => NOW);
    expect((await members.fetchMember(MOCK_NETWORK_CID)).ok).toBe(true);
    expect(await members.fetchMember(42)).toEqual({ ok: false, error: { kind: 'notFound' } });
  });

  it('issues decodable METARs on the half hour', async () => {
    const result = await new MockMetarSource(() => NOW).fetchMetars(['LFPG', 'EGLL', 'ZZZZ', 'x']);
    if (!result.ok) throw new Error('mock metar');
    expect([...result.value.keys()]).toEqual(['LFPG', 'EGLL']);
    const lfpg = parseMetar(result.value.get('LFPG') ?? '', NOW);
    expect(lfpg?.observedAt).toBe(Date.UTC(2026, 10, 21, 19, 0));
    expect(parseMetar(result.value.get('EGLL') ?? '', NOW)?.flightCategory).toBe('MVFR');
  });
});
