import { describe, expect, it } from 'vitest';
import {
  applyFiledDeparture,
  clearanceChecks,
  EMPTY_CLEARANCE,
  filedDeparture,
  NO_FILED_DEPARTURE,
  runwayIdent,
  sameSid,
} from '../models/clearance';

describe('filedDeparture', () => {
  it.each([
    ['MERSI5S/26L MERSI Y100 UMTEX', { sid: 'MERSI5S', runway: '26L' }],
    ['OPALE1A OPALE UL610 LAM LAM2A', { sid: 'OPALE1A', runway: null }],
    ['lfpg/27l OPALE UL610', { sid: null, runway: '27L' }],
    ['BIBTI1N/RWY09 BIBTI', { sid: 'BIBTI1N', runway: '09' }],
    ['DCT MERSI Y100', { sid: null, runway: null }],
    ['N0450F350 OPALE UL610', { sid: null, runway: null }],
    ['UN8 LAM', { sid: null, runway: null }],
    ['', { sid: null, runway: null }],
  ])('reads %j', (route, expected) => {
    expect(filedDeparture(route)).toEqual(expected);
  });
});

describe('runway and SID checks', () => {
  const aircraft = { transponder: null, fcuAltitudeFt: null, com1: null };
  const cleared = { ...EMPTY_CLEARANCE, runway: '26L', sid: 'MERSI5S' };

  it('reads runway idents and matches navigation-database SID names', () => {
    expect(runwayIdent('RWY26L')).toBe('26L');
    expect(runwayIdent('rw 09')).toBe('09');
    expect(runwayIdent('EDDM26R')).toBe('26R');
    expect(runwayIdent('taxiway')).toBeNull();
    expect(runwayIdent(null)).toBeNull();
    expect(sameSid('MERSI5S', 'mersi5s')).toBe(true);
    expect(sameSid('MERSI5S', 'MERS5S')).toBe(true);
    expect(sameSid('MERSI5S', 'MERSI5N')).toBe(false);
    expect(sameSid('MERSI5S', 'TURB5S')).toBe(false);
  });

  it('compares the clearance with the FMS departure', () => {
    const fms = { runway: 'EDDM26L', sid: 'MERS5S' };
    expect(clearanceChecks(cleared, { ...aircraft, fms }).map((c) => c.status)).toEqual([
      'ok',
      'ok',
    ]);
    const old = clearanceChecks(cleared, { ...aircraft, fms: { runway: '26R', sid: null } });
    expect(old.map((c) => [c.id, c.status, c.actual])).toEqual([
      ['runway', 'mismatch', '26R'],
      ['sid', 'mismatch', 'none'],
    ]);
    expect(clearanceChecks(cleared, aircraft).map((c) => c.status)).toEqual(['unknown', 'unknown']);
  });

  it('compares the cleared runway with the departure ATIS', () => {
    const atis = { code: 'K', runways: ['26R', '26L'] };
    const [, inUse] = clearanceChecks(cleared, aircraft, atis);
    expect(inUse).toMatchObject({ id: 'atisRunway', source: 'atis', status: 'ok' });
    const [, other] = clearanceChecks(cleared, aircraft, { code: null, runways: ['08R'] });
    expect(other).toMatchObject({ label: 'ATIS departure runway', status: 'mismatch' });
  });
});

describe('applyFiledDeparture', () => {
  const filed = { sid: 'MERSI5S', runway: '26L' };

  it('fills empty fields, follows an amended route, and keeps what the pilot typed', () => {
    const filled = applyFiledDeparture(EMPTY_CLEARANCE, NO_FILED_DEPARTURE, filed);
    expect(filled).toMatchObject(filed);
    const amended = { sid: 'MERSI5N', runway: '08R' };
    expect(applyFiledDeparture(filled, filed, amended)).toMatchObject(amended);
    const typed = { ...filled, runway: '26R' };
    expect(applyFiledDeparture(typed, filed, amended)).toMatchObject({
      sid: 'MERSI5N',
      runway: '26R',
    });
    // Cleared by the pilot: the same filed values do not come back.
    expect(applyFiledDeparture(EMPTY_CLEARANCE, filed, filed)).toEqual(EMPTY_CLEARANCE);
  });
});
