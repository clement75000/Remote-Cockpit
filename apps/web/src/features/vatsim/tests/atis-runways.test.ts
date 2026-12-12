import { describe, expect, it } from 'vitest';
import { atisDepartureRunways, type AtisText } from '../models/atis-runways';

const atis = (lines: string[], kind: AtisText['kind'] = 'combined', code = 'K'): AtisText => ({
  kind,
  code,
  lines,
});

describe('atisDepartureRunways', () => {
  it.each([
    [
      ['DEP RWY 26R 27L', 'QNH 1016'],
      ['26R', '27L'],
    ],
    [['DEPARTURE RWY 26R ARRIVAL RWY 26L'], ['26R']],
    [['ARR RWY 26L, DEP RWY 26R.'], ['26R']],
    [['RUNWAY IN USE 27L FOR DEPARTURE'], ['27L']],
    [
      ['RWY 08L AND 08R IN USE', 'WIND 090/10KT'],
      ['08L', '08R'],
    ],
    [['EXPECT ILS APPROACH RWY 26L', 'TAKE-OFF RWY 26R'], ['26R']],
    [['RUNWAYS 26L/26R IN USE'], ['26L', '26R']],
    [['DEPARTURES RWY26R'], ['26R']],
  ])('reads %j', (lines, runways) => {
    expect(atisDepartureRunways([atis(lines)])?.runways).toEqual(runways);
  });

  it('gives nothing when no runway is named, or the ATIS is for arrivals only', () => {
    expect(atisDepartureRunways([atis(['QNH 1016 TRANSITION LEVEL 70'])])).toBeNull();
    expect(atisDepartureRunways([atis(['RWY 26L IN USE'], 'arrival')])).toBeNull();
    expect(atisDepartureRunways([])).toBeNull();
  });

  it('prefers the departure ATIS and keeps its letter', () => {
    expect(
      atisDepartureRunways([
        atis(['RWY 26L IN USE'], 'combined', 'A'),
        atis(['RWY 26R IN USE'], 'departure', 'D'),
      ]),
    ).toEqual({ code: 'D', runways: ['26R'] });
  });
});
