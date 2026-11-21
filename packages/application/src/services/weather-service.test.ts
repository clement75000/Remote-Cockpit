import { describe, expect, it } from 'vitest';
import { ManualClock } from '../testing/fakes';
import { FakeMetarSource } from '../testing/network-fakes';
import { METAR_TTL_MS, WeatherService } from './weather-service';

const LFPG = 'LFPG 211830Z 09006KT 9999 SCT036 09/07 Q1016 NOSIG';
const EGLL = 'EGLL 211820Z 10009KT 9999 FEW048 08/05 Q1015 NOSIG';

function setup() {
  const clock = new ManualClock(Date.UTC(2026, 10, 21, 19, 0));
  const source = new FakeMetarSource(
    new Map([
      ['LFPG', LFPG],
      ['EGLL', EGLL],
    ]),
  );
  const errors: string[] = [];
  const service = new WeatherService({ source, clock, onError: (e) => errors.push(e.reason) });
  return { clock, source, service, errors };
}

describe('WeatherService', () => {
  it('decodes reports and keeps stations without one', async () => {
    const { service } = setup();
    const result = await service.metars(['lfpg', ' EGLL ', 'ZZZZ', 'LFPG', '']);
    if (!result.ok) throw new Error('expected reports');
    expect(result.value.map((r) => [r.station, r.raw !== null, r.metar?.qnhHpa ?? null])).toEqual([
      ['LFPG', true, 1016],
      ['EGLL', true, 1015],
      ['ZZZZ', false, null],
    ]);
  });

  it('serves cached reports within the TTL and refetches only the due ones', async () => {
    const { service, source, clock } = setup();
    await service.metars(['LFPG']);
    await service.metars(['LFPG']);
    expect(source.requests).toEqual([['LFPG']]);
    await service.metars(['LFPG', 'EGLL']);
    expect(source.requests[1]).toEqual(['EGLL']);
    clock.advance(METAR_TTL_MS);
    await service.metars(['LFPG', 'EGLL']);
    expect(source.requests[2]).toEqual(['LFPG', 'EGLL']);
  });

  it('falls back on cached reports when the source is down, else fails', async () => {
    const { service, source, clock, errors } = setup();
    await service.metars(['LFPG']);
    source.failure = { kind: 'unavailable', reason: 'offline' };
    clock.advance(METAR_TTL_MS);
    const stale = await service.metars(['LFPG']);
    expect(stale.ok && stale.value[0]?.raw).toBe(LFPG);
    expect(errors).toEqual(['offline']);
    const none = await service.metars(['EGLL']);
    expect(none).toEqual({ ok: false, error: { kind: 'unavailable', reason: 'offline' } });
  });
});
