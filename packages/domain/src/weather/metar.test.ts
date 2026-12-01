import { describe, expect, it } from 'vitest';
import { flightCategory, parseMetar } from './metar';

const NOW = Date.UTC(2026, 10, 21, 19, 0);

const decode = (raw: string) => {
  const metar = parseMetar(raw, NOW);
  if (!metar) throw new Error('not decoded');
  return metar;
};

describe('parseMetar', () => {
  it('drops the trailing = of a bulletin, in linear time on a long run of =', () => {
    expect(decode('LFPG 211830Z 09006KT 9999 Q1016==').qnhHpa).toBe(1016);
    const crafted = `LFPG ${'='.repeat(100_000)} Q1016`;
    const started = Date.now();
    expect(parseMetar(crafted, NOW)?.station).toBe('LFPG');
    expect(Date.now() - started).toBeLessThan(500);
  });

  it('decodes a European report', () => {
    const metar = decode('LFPG 211830Z 09006KT 9999 SCT036 SCT260 09/07 Q1016 NOSIG');
    expect(metar).toMatchObject({
      station: 'LFPG',
      observedAt: Date.UTC(2026, 10, 21, 18, 30),
      automated: false,
      wind: { directionDeg: 90, speedKt: 6, gustKt: null, variableFromDeg: null },
      visibility: { meters: 10_000, orMore: true },
      clouds: [
        { cover: 'SCT', baseFt: 3600, convective: null },
        { cover: 'SCT', baseFt: 26_000, convective: null },
      ],
      temperatureC: 9,
      dewpointC: 7,
      qnhHpa: 1016,
      altimeterInHg: 30,
      ceilingFt: null,
      flightCategory: 'VFR',
      trend: 'NOSIG',
    });
  });

  it('decodes a US report with remarks, in inches of mercury and statute miles', () => {
    const metar = decode(
      'KJFK 211751Z 16005KT 10SM BKN250 18/04 A3035 RMK SLP275 T01780039 10183 20083 58015 $',
    );
    expect(metar.visibility).toEqual({ meters: 16_093, orMore: false });
    expect(metar.altimeterInHg).toBe(30.35);
    expect(metar.qnhHpa).toBe(1028);
    expect(metar.ceilingFt).toBe(25_000);
    expect(metar.trend).toBeNull();
  });

  it('reads AUTO, COR, the METAR prefix and a trailing =', () => {
    const metar = decode('METAR EGLL 211820Z COR AUTO 10009KT 9999 FEW048 08/05 Q1015 NOSIG=');
    expect(metar.station).toBe('EGLL');
    expect(metar.automated).toBe(true);
    expect(metar.weather).toEqual([]);
    expect(metar.raw.endsWith('=')).toBe(false);
  });

  it('decodes gusts, variable direction and CAVOK', () => {
    const metar = decode('LFMN 211800Z 27015G28KT 240V300 CAVOK M02/M08 Q1022');
    expect(metar.wind).toEqual({
      directionDeg: 270,
      speedKt: 15,
      gustKt: 28,
      variableFromDeg: 240,
      variableToDeg: 300,
    });
    expect(metar.cavok).toBe(true);
    expect(metar.visibility).toEqual({ meters: 10_000, orMore: true });
    expect(metar.temperatureC).toBe(-2);
    expect(metar.dewpointC).toBe(-8);
    expect(metar.flightCategory).toBe('VFR');
  });

  it('converts winds given in m/s and km/h, and reads variable light winds', () => {
    expect(decode('UUEE 211800Z 18005MPS 9999 OVC010 M01/M03 Q1008').wind?.speedKt).toBe(10);
    expect(decode('XXXX 211800Z 18020KMH 9999 15/10 Q1010').wind?.speedKt).toBe(11);
    expect(decode('LIRF 211800Z VRB02KT 9999 15/10 Q1010').wind?.directionDeg).toBeNull();
    expect(decode('LIRF 211800Z 00000KT 9999 15/10 Q1010').wind?.speedKt).toBe(0);
  });

  it('decodes weather, convective clouds and an IFR ceiling', () => {
    const metar = decode(
      'EHAM 211825Z 22012KT 3000 -RA BR TSRA BKN008 OVC015CB 10/09 Q0998 TEMPO 1500 +TSRA',
    );
    expect(metar.weather).toEqual(['-RA', 'BR', 'TSRA']);
    expect(metar.clouds[1]).toEqual({ cover: 'OVC', baseFt: 1500, convective: 'CB' });
    expect(metar.ceilingFt).toBe(800);
    expect(metar.flightCategory).toBe('IFR');
    expect(metar.trend).toBe('TEMPO 1500 +TSRA');
  });

  it('decodes fractional miles and vertical visibility (LIFR)', () => {
    expect(decode('KSFO 211756Z 00000KT 1 1/2SM BR OVC004 12/12 A2992').visibility?.meters).toBe(
      2414,
    );
    const fog = decode('KSFO 211756Z 00000KT M1/4SM FG VV001 12/12 A2992');
    expect(fog.visibility?.meters).toBe(402);
    expect(fog.clouds).toEqual([{ cover: 'VV', baseFt: 100, convective: null }]);
    expect(fog.flightCategory).toBe('LIFR');
    expect(decode('KSFO 211756Z 00000KT P6SM SKC 12/12 A2992').visibility).toEqual({
      meters: 9656,
      orMore: true,
    });
  });

  it('tolerates missing groups and unknown tokens', () => {
    const metar = decode('ZZZZ 211800Z ///// //// FEW/// 15/ Q1010 WHATEVER');
    expect(metar.wind).toBeNull();
    expect(metar.clouds).toEqual([{ cover: 'FEW', baseFt: null, convective: null }]);
    expect(metar.temperatureC).toBe(15);
    expect(metar.dewpointC).toBeNull();
    expect(metar.flightCategory).toBeNull();
    expect(decode('ZZZZ 999999Z 15/10').observedAt).toBeNull();
  });

  it('dates a report from the end of last month', () => {
    const now = Date.UTC(2026, 11, 1, 0, 10);
    expect(parseMetar('LFPG 302350Z 9999 Q1010', now)?.observedAt).toBe(
      Date.UTC(2026, 10, 30, 23, 50),
    );
  });

  it('rejects text without a station', () => {
    expect(parseMetar('', NOW)).toBeNull();
    expect(parseMetar('no metar', NOW)).toBeNull();
  });
});

describe('flightCategory', () => {
  it('follows the FAA limits', () => {
    expect(flightCategory(null, null)).toBeNull();
    expect(flightCategory(5000, 10_000)).toBe('VFR');
    expect(flightCategory(3000, 10_000)).toBe('MVFR');
    expect(flightCategory(null, 8000)).toBe('MVFR');
    expect(flightCategory(900, null)).toBe('IFR');
    expect(flightCategory(400, 10_000)).toBe('LIFR');
    expect(flightCategory(null, 1000)).toBe('LIFR');
  });
});
