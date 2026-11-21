import { describe, expect, it } from 'vitest';
import { A320NEO_PERFORMANCE } from './a320neo';
import { computeLanding } from './landing';
import {
  LANDING_REFERENCE_CASES,
  REFERENCE_TOLERANCE,
  TAKEOFF_REFERENCE_CASES,
} from './reference-cases';
import { computeTakeoff } from './takeoff';
import { LANDING_BRAKINGS } from './definition';

/** Phase 11 exit criterion: within tolerance of the flyPad on the reference cases (ADR-0018). */
describe('A32NX performance against the flyPad reference cases', () => {
  for (const reference of TAKEOFF_REFERENCE_CASES) {
    const { expected } = reference;
    if (!expected) {
      it.todo(`${reference.name} (to record in the flyPad)`);
      continue;
    }
    it(reference.name, () => {
      const result = computeTakeoff(A320NEO_PERFORMANCE, reference.inputs);
      const speed = REFERENCE_TOLERANCE.speedKt;
      expect(Math.abs(result.v1 - expected.v1)).toBeLessThanOrEqual(speed);
      expect(Math.abs(result.vr - expected.vr)).toBeLessThanOrEqual(speed);
      expect(Math.abs(result.v2 - expected.v2)).toBeLessThanOrEqual(speed);
      if (expected.flex === 'TOGA' || result.flex === 'TOGA')
        expect(result.flex).toBe(expected.flex);
      else
        expect(Math.abs(result.flex - expected.flex)).toBeLessThanOrEqual(
          REFERENCE_TOLERANCE.flexC,
        );
    });
  }

  for (const reference of LANDING_REFERENCE_CASES) {
    const { expected } = reference;
    if (!expected) {
      it.todo(`${reference.name} (to record in the flyPad)`);
      continue;
    }
    it(reference.name, () => {
      const result = computeLanding(A320NEO_PERFORMANCE, { ...reference.inputs, braking: 'MED' });
      for (const braking of LANDING_BRAKINGS) {
        const row = result.table.find(
          (entry) => entry.conf === reference.inputs.conf && entry.braking === braking,
        );
        const want = expected.distance[braking];
        expect(Math.abs((row?.distance ?? 0) - want) / want).toBeLessThanOrEqual(
          REFERENCE_TOLERANCE.distance,
        );
      }
      const speed = REFERENCE_TOLERANCE.speedKt;
      if (expected.vls !== null)
        expect(Math.abs(result.selected.vls - expected.vls)).toBeLessThanOrEqual(speed);
      if (expected.vapp !== null)
        expect(Math.abs(result.selected.vapp - expected.vapp)).toBeLessThanOrEqual(speed);
    });
  }
});
