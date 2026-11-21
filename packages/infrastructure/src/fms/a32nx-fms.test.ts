import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TOD_TOLERANCE_NM, buildFlightPlan, computeVerticalProfile } from '@remote-cockpit/domain';
import { flightPlanDtoSchema } from '@remote-cockpit/shared';
import { mapA32nxSnapshot, type A32nxSnapshot } from './a32nx-fms-reader';

/** Recorded from a FlyByWire A32NX MCDU in MSFS 2020 (EDDM 26R → LFPG 09L, 2026-11-20). */
const RECORDED = JSON.parse(
  readFileSync(new URL('./fixtures/a32nx-eddm-lfpg.json', import.meta.url), 'utf8'),
) as A32nxSnapshot;

function mapped(snapshot: A32nxSnapshot = RECORDED) {
  const result = mapA32nxSnapshot(snapshot, 1_000);
  if (result.status !== 'connected') throw new Error(result.detail);
  return { ...result, plan: buildFlightPlan(result.input) };
}

describe('A32NX FMS snapshot mapping (recorded)', () => {
  it('reads origin, destination, procedures, cruise level and the route', () => {
    const { plan } = mapped();
    expect(plan).toMatchObject({
      source: 'fms',
      callsign: 'AF7755',
      cruiseAltitudeFt: 38_000,
      sid: 'MERS6N',
      star: 'MOPI9X',
      approach: 'ILS09L via LOR1E',
      origin: { icao: 'EDDM', runway: '26R' },
      destination: { icao: 'LFPG', runway: '09L' },
      alternate: { icao: 'EBBR' },
      pendingRevision: false,
    });
    // The route starts at the 26R threshold, not the airport reference point.
    expect(plan.origin.runwayThreshold).toEqual({
      lat: 48.366886397846216,
      lon: 11.821166817977526,
    });
    expect(plan.route).toBe(
      'MERS6N GIVMI Y101 INBED REKDI LOHRE BOMBI RUDUS BETEX IDOSA TOLVU RAPOR VEDUS MOPI9X',
    );
    expect(flightPlanDtoSchema.safeParse(plan).success).toBe(true);
  });

  it('keeps every leg with its segment, leg type and discontinuities', () => {
    const { plan } = mapped();
    expect(plan.legs).toHaveLength(35); // 39 FMS entries − origin runway − 3 discontinuities
    expect(plan.legs.map((l) => l.to.ident).slice(0, 6)).toEqual([
      '1900',
      'MNE',
      'DM061',
      'AMPEG',
      'MERSI',
      'GIVMI',
    ]);
    expect(plan.legs.filter((l) => l.discontinuityAfter).map((l) => l.to.ident)).toEqual([
      'MERSI',
      'VEDUS',
      'MANUAL',
    ]);
    expect(plan.legs[0]).toMatchObject({ legType: 'CA', segment: 'sid', via: 'C261°' });
    expect(plan.legs.find((l) => l.to.ident === 'MANUAL')?.legType).toBe('FM');
    const segments = [...new Set(plan.legs.map((l) => l.segment))];
    expect(segments).toEqual(['sid', 'enroute', 'star', 'approach', 'missedApproach']);
    // The missed approach is not part of the distance to destination.
    const missed = plan.legs
      .filter((l) => l.segment === 'missedApproach')
      .reduce((t, l) => t + l.distanceNm, 0);
    const all = plan.legs.reduce((t, l) => t + l.distanceNm, 0);
    expect(plan.totalDistanceNm).toBeCloseTo(all - missed, 0);
  });

  it('maps published speed and altitude constraints (ARINC 424 descriptors)', () => {
    const { plan } = mapped();
    const at = (ident: string) => plan.legs.find((l) => l.to.ident === ident)?.constraints;
    expect(at('1900')).toEqual([{ kind: 'altAtOrAbove', altitudeFt: 1900 }]);
    expect(at('MNE')).toEqual([{ kind: 'speedAtOrBelow', speedKt: 220 }]);
    expect(at('DM061')).toEqual([
      { kind: 'altAtOrAbove', altitudeFt: 7000 },
      { kind: 'speedAtOrBelow', speedKt: 250 },
    ]);
    expect(at('DEVIM')).toEqual([{ kind: 'altAtOrBelow', altitudeFt: 18000 }]);
    expect(at('LORNI')).toEqual([
      { kind: 'altWindow', lowerFt: 11000, upperFt: 15000 },
      { kind: 'speedAtOrBelow', speedKt: 300 },
    ]);
    expect(at('PNE11')).toEqual([{ kind: 'altAt', altitudeFt: 4000 }]); // G: glideslope intercept
    expect(at('LFPG09L')).toEqual([{ kind: 'altAt', altitudeFt: 432 }]);
  });

  it('translates the FMS active leg past the origin entry and discontinuities', () => {
    expect(mapped().activeLegIndex).toBe(0); // FMS leg 1 (the 1900 climb) = first plan leg
    const gimvi = RECORDED.legs.findIndex((l) => 'ident' in l && l.ident === 'GIVMI');
    expect(mapped({ ...RECORDED, activeLegIndex: gimvi }).activeLegIndex).toBe(5);
    // Pointing at a discontinuity means the next real leg.
    expect(mapped({ ...RECORDED, activeLegIndex: gimvi - 1 }).activeLegIndex).toBe(5);
  });

  it('prefers pilot-entered constraints, reads T/C and T/D, and flags a pending revision', () => {
    const legs = RECORDED.legs.map((leg) =>
      'ident' in leg && leg.ident === 'TALAL'
        ? { ...leg, altDesc: '@', alt1: 24000, alt2: null, speedDesc: '@', speed: 280, pilot: true }
        : leg,
    );
    const ermel = RECORDED.legs.find((l) => 'ident' in l && l.ident === 'ERMEL');
    const at = ermel && 'fix' in ermel ? ermel.fix : null;
    const { plan } = mapped({
      ...RECORDED,
      legs,
      temporary: true,
      pseudo: [
        { ident: '(T/C)', at, legIndex: 9 },
        { ident: '(T/D)', at, legIndex: 22 },
        { ident: '(DECEL)', at, legIndex: 30 },
        { ident: '(T/D)', at: null, legIndex: 22 },
      ],
    });
    expect(plan.legs.find((l) => l.to.ident === 'TALAL')).toMatchObject({
      pilotEntered: true,
      constraints: [
        { kind: 'altAt', altitudeFt: 24000 },
        { kind: 'speedAt', speedKt: 280 },
      ],
    });
    expect(plan.markers.map((m) => m.kind)).toEqual(['toc', 'tod']);
    expect(plan.pendingRevision).toBe(true);
  });

  it('reports a plan without origin, destination or legs as empty', () => {
    expect(mapA32nxSnapshot({ ...RECORDED, origin: null }, 0)).toMatchObject({ status: 'empty' });
    expect(mapA32nxSnapshot({ ...RECORDED, legs: [] }, 0)).toMatchObject({
      status: 'empty',
      detail: 'The MCDU flight plan has no legs yet.',
    });
  });
});

/**
 * Phase 6 (ADR-0013): the VNAV profile on the recorded FMS route. The recording has no T/D (no
 * performance data entered), so the reference is the A320 descent planning cross-check: 3 NM
 * per 1,000 ft back from the constraint that limits the descent, LORNI at or below 15,000 ft.
 */
describe('VNAV profile on the recorded A32NX route (EDDM → LFPG)', () => {
  it('computes TOC, TOD within ±2 NM of the reference, and meets the STAR constraints', () => {
    const { plan } = mapped();
    const result = computeVerticalProfile(plan);
    if (!result.ok) throw new Error(result.error.kind);
    const profile = result.value;
    const routeLegs = plan.legs.filter((l) => l.segment !== 'missedApproach');
    const lorniIndex = routeLegs.findIndex((l) => l.to.ident === 'LORNI');
    const lorniNm = routeLegs.slice(0, lorniIndex + 1).reduce((sum, l) => sum + l.distanceNm, 0);
    const referenceTodNm = lorniNm - (3 * (38_000 - 15_000)) / 1_000;

    expect(Math.abs(profile.tod.distanceFromOriginNm - referenceTodNm)).toBeLessThanOrEqual(
      TOD_TOLERANCE_NM,
    );
    expect(profile.cruiseAltitudeFt).toBe(38_000);
    // The final approach starts at the ILS 09L approach fix altitude (PNE11 at 4,000 ft).
    expect(profile.bod.altitudeFt).toBe(4_000);
    const descent = profile.constraints.filter((c) => c.phase === 'descent');
    expect(descent.map((c) => c.ident)).toEqual([
      'DEVIM',
      'LORNI',
      'IG09L',
      'PNE11',
      'PNE05',
      'LFPG09L',
    ]);
    expect(descent.every((c) => c.met)).toBe(true);
    expect(profile.reference).toBeNull(); // no T/D in this recording
  });
});
