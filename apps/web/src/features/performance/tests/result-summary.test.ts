import { describe, expect, it } from 'vitest';
import { DEFAULT_LANDING_DRAFT, DEFAULT_TAKEOFF_DRAFT } from '../models/performance-draft';
import { landingComputation, takeoffComputation } from '../models/performance-view';
import { landingSummary, takeoffSummary } from '../models/result-summary';

describe('result summary (the speed strip of one-column layouts)', () => {
  it('gives FLEX or TOGA, V1, VR and V2 with the takeoff verdict', () => {
    const summary = takeoffSummary(takeoffComputation(DEFAULT_TAKEOFF_DRAFT, 'FBW_A32NX'));
    expect(summary.readouts?.map((readout) => readout.label).slice(1)).toEqual(['V1', 'VR', 'V2']);
    expect(summary.status).toBe(summary.ok ? 'TAKEOFF POSSIBLE' : 'TAKEOFF NOT POSSIBLE');
  });

  it('gives VLS, VAPP and the LDR in the pilot unit with the landing verdict', () => {
    const summary = landingSummary(landingComputation(DEFAULT_LANDING_DRAFT, 'FBW_A32NX'), 'ft');
    expect(summary.readouts?.map((readout) => readout.label)).toEqual(['VLS', 'VAPP', 'LDR ft']);
    expect(summary.status).toMatch(/^LANDING DISTANCE (OK|EXCEEDS LDA)$/);
  });

  it('says why there is no result instead of showing numbers', () => {
    expect(takeoffSummary({ kind: 'invalid', message: 'Check TOW' })).toEqual({
      readouts: null,
      status: 'Check TOW',
      ok: false,
    });
    expect(landingSummary({ kind: 'noData' }, 'm')).toEqual({
      readouts: null,
      status: 'NO PERFORMANCE DATA FOR THIS AIRCRAFT',
      ok: false,
    });
  });
});
