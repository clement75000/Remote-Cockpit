import { describe, expect, it } from 'vitest';
import { activeWaypoint } from '../models/flight-plan-format';

const plan = {
  id: 'p1',
  legs: [
    { to: { ident: '1900' }, legType: 'CA' },
    { to: { ident: 'LACOU' }, legType: 'TF' },
  ],
};
const progress = {
  planId: 'p1',
  activeLegIndex: 1,
  distanceToNextNm: 12.44,
  timeToNextS: 125,
  complete: false,
};

describe('activeWaypoint', () => {
  it('gives the TO waypoint, distance and ETE', () => {
    expect(activeWaypoint(plan, progress)).toEqual({
      ident: 'LACOU',
      distanceNm: 12.44,
      ete: '2:05',
    });
  });
  it('brackets pseudo fixes', () => {
    expect(activeWaypoint(plan, { ...progress, activeLegIndex: 0 })?.ident).toBe('(1900)');
  });
  it('is null without a matching, unfinished plan', () => {
    expect(activeWaypoint(null, progress)).toBeNull();
    expect(activeWaypoint(plan, null)).toBeNull();
    expect(activeWaypoint(plan, { ...progress, planId: 'other' })).toBeNull();
    expect(activeWaypoint(plan, { ...progress, complete: true })).toBeNull();
  });
});
