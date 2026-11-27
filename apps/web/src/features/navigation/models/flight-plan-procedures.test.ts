import { describe, expect, it } from 'vitest';
import { procedureHeader, procedureMarks } from './flight-plan-procedures';

const plan = {
  sid: null,
  star: 'LOGA2H',
  origin: { icao: 'LFPG', runway: '27L' },
  destination: { icao: 'EGLL', runway: null },
};

describe('procedure brackets', () => {
  it('marks SID and STAR legs and where each block starts', () => {
    const marks = procedureMarks(
      (['sid', 'sid', 'enroute', 'star', 'approach', 'destination'] as const).map((segment) => ({
        segment,
      })),
    );
    expect(marks).toEqual([
      { kind: 'sid', first: true },
      { kind: 'sid', first: false },
      null,
      { kind: 'star', first: true },
      null,
      null,
    ]);
  });

  it('names the procedure from the plan, else from the leg', () => {
    expect(procedureHeader('sid', plan, 'OPAL5A')).toBe('SID OPAL5A · LFPG/27L');
    expect(procedureHeader('star', plan, 'OTHER')).toBe('STAR LOGA2H · EGLL');
    expect(procedureHeader('sid', { ...plan, origin: { icao: 'LFPG', runway: null } }, null)).toBe(
      'SID — · LFPG',
    );
  });
});
