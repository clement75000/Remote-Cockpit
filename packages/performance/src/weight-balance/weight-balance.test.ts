import { describe, expect, it } from 'vitest';
import { kilograms } from '@remote-cockpit/domain';
import {
  A320NEO_WEIGHT_BALANCE as A320,
  JET_A_KG_PER_US_GALLON,
  apportion,
  buildLoadPlan,
  cgLimitsAt,
  computeLoadsheet,
  describeViolation,
  distributeCargo,
  distributeFuel,
  distributePassengers,
  fuelCapacity,
  isWithinEnvelope,
  percentMac,
  seatCount,
  weightBalanceDefinitionFor,
  type LoadPlan,
  type LoadsheetViolation,
} from '../index';

/**
 * Reference: the aircraft's own CG computation, in its own units (feet forward of the datum, as
 * the A32NX computes ZFW CG): CG = -100 × (Σm·z / Σm − LEMAC) / MAC, with LEMAC -5.383 ft and
 * MAC 13.464 ft. Station and tank positions as in its flight_model.cfg.
 */
const REF = {
  lemacFt: -5.383,
  macFt: 13.464,
  empty: { kg: 42_500, ft: -9.42 },
  zonesFt: [20.5, 1.5, -16.6, -35.6],
  holdsFt: [17.3, -24.1, -34.1, -42.4],
  // Outer, inner, centre (gallons, feet).
  tanks: [
    { gal: 228 * 2, ft: -16.9 },
    { gal: 1_816 * 2, ft: -8 },
    { gal: 2_179, ft: -4.5 },
  ],
};

interface RefLoad {
  readonly pax: readonly number[];
  readonly paxKg: number;
  readonly cargo: readonly number[];
  readonly fuelKg: number;
}

function referenceCg(load: RefLoad, withFuel: boolean): { weight: number; cg: number } {
  let weight = REF.empty.kg;
  let moment = REF.empty.kg * REF.empty.ft;
  load.pax.forEach((n, i) => {
    weight += n * load.paxKg;
    moment += n * load.paxKg * (REF.zonesFt[i] ?? 0);
  });
  load.cargo.forEach((kg, i) => {
    weight += kg;
    moment += kg * (REF.holdsFt[i] ?? 0);
  });
  if (withFuel) {
    let gallonsLeft = load.fuelKg / JET_A_KG_PER_US_GALLON;
    for (const tank of REF.tanks) {
      const gal = Math.min(gallonsLeft, tank.gal);
      gallonsLeft -= gal;
      weight += gal * JET_A_KG_PER_US_GALLON;
      moment += gal * JET_A_KG_PER_US_GALLON * tank.ft;
    }
  }
  return { weight, cg: (-100 * (moment / weight - REF.lemacFt)) / REF.macFt };
}

const plan = (load: RefLoad, taxi = 0, trip = 0): LoadPlan => ({
  passengers: load.pax,
  passengerMass: kilograms(load.paxKg),
  cargo: load.cargo.map(kilograms),
  blockFuel: kilograms(load.fuelKg),
  taxiFuel: kilograms(taxi),
  tripFuel: kilograms(trip),
});

/** Reference loadsheets (exit criterion of Phase 10: within 0.1 % MAC). */
const REFERENCE_LOADS: readonly (RefLoad & { readonly name: string })[] = [
  { name: 'ferry, no payload', pax: [0, 0, 0, 0], paxKg: 84, cargo: [0, 0, 0, 0], fuelKg: 6_000 },
  {
    name: 'typical full flight',
    pax: [31, 36, 42, 41],
    paxKg: 84,
    cargo: [1_660, 1_420, 1_235, 876],
    fuelKg: 9_800,
  },
  {
    name: 'forward-loaded cabin, empty aft holds',
    pax: [36, 42, 10, 0],
    paxKg: 84,
    cargo: [3_000, 0, 0, 0],
    fuelKg: 12_500,
  },
  {
    name: 'aft-heavy load',
    pax: [0, 10, 48, 48],
    paxKg: 90,
    cargo: [0, 2_426, 2_110, 1_497],
    fuelKg: 4_200,
  },
  {
    name: 'full tanks',
    pax: [20, 25, 30, 30],
    paxKg: 84,
    cargo: [800, 600, 500, 300],
    fuelKg: 18_900,
  },
];

describe('A320neo W&B definition', () => {
  it('is registered for the A32NX only', () => {
    expect(weightBalanceDefinitionFor('FBW_A32NX')).toBe(A320);
    expect(weightBalanceDefinitionFor('GENERIC')).toBeNull();
  });

  it('has the cabin, holds and tanks of the aircraft', () => {
    expect(seatCount(A320)).toBe(174);
    expect(A320.holds.reduce((t, h) => t + h.maxLoad, 0)).toBe(9_435);
    // 6267 US gal at 6.7 lb/gal.
    expect(fuelCapacity(A320)).toBeCloseTo(19_046, 0);
  });

  it('puts the dry operating CG at 30 % MAC, as the aircraft does', () => {
    const sheet = computeLoadsheet(
      A320,
      plan({ pax: [0, 0, 0, 0], paxKg: 84, cargo: [0, 0, 0, 0], fuelKg: 0 }),
    );
    expect(sheet.zeroFuel.weight).toBe(42_500);
    expect(sheet.zeroFuel.cg).toBeCloseTo(29.98, 2);
  });
});

describe('reference loadsheets', () => {
  it.each(REFERENCE_LOADS)('$name: ZFW, TOW and their CGs within 0.1 % MAC', (load) => {
    const sheet = computeLoadsheet(A320, plan(load));
    const zfw = referenceCg(load, false);
    const tow = referenceCg(load, true);
    expect(sheet.zeroFuel.weight).toBeCloseTo(zfw.weight, 3);
    expect(Math.abs(sheet.zeroFuel.cg - zfw.cg)).toBeLessThan(0.1);
    expect(sheet.takeoff.weight).toBeCloseTo(tow.weight, 3);
    expect(Math.abs(sheet.takeoff.cg - tow.cg)).toBeLessThan(0.1);
  });

  it('typical flight: weights, fuel figures and underload', () => {
    const sheet = computeLoadsheet(A320, plan(REFERENCE_LOADS[1] as RefLoad, 200, 6_100));
    expect(sheet.passengers).toBe(150);
    expect(sheet.passengerWeight).toBe(12_600);
    expect(sheet.cargo).toBe(5_191);
    expect(sheet.payload).toBe(17_791);
    expect(sheet.zeroFuel.weight).toBe(60_291);
    expect(sheet.ramp.weight).toBe(70_091);
    expect(sheet.takeoffFuel).toBe(9_600);
    expect(sheet.takeoff.weight).toBe(69_891);
    expect(sheet.landingFuel).toBe(3_500);
    expect(sheet.landing.weight).toBe(63_791);
    // MLW - LW = 3609, MZFW - ZFW = 4009, MTOW - TOW = 9109.
    expect(sheet.underload).toBe(3_609);
    expect(sheet.limitedBy).toBe('landing');
    expect(sheet.violations).toEqual([]);
    expect(sheet.landing.cg).toBeCloseTo(
      referenceCg({ ...(REFERENCE_LOADS[1] as RefLoad), fuelKg: 3_500 }, true).cg,
      1,
    );
  });
});

describe('limits', () => {
  const kinds = (violations: readonly LoadsheetViolation[]) => violations.map((v) => v.kind);

  it('reports every structural limit exceeded', () => {
    const sheet = computeLoadsheet(
      A320,
      plan(
        { pax: [36, 42, 48, 48], paxKg: 84, cargo: [3_402, 2_426, 2_110, 1_497], fuelKg: 19_046 },
        200,
        2_000,
      ),
    );
    const overweight = sheet.violations.flatMap((v) =>
      v.kind === 'overweight' ? [v.condition] : [],
    );
    expect(overweight).toEqual(['ramp', 'zeroFuel', 'takeoff', 'landing']);
    expect(sheet.underload).toBeLessThan(0);
  });

  it('reports seats, holds and fuel beyond capacity', () => {
    const sheet = computeLoadsheet(
      A320,
      plan({ pax: [40, 0, 0, 0], paxKg: 84, cargo: [3_500, 0, 0, 0], fuelKg: 20_000 }),
    );
    expect(kinds(sheet.violations)).toEqual(
      expect.arrayContaining(['seatsExceeded', 'holdOverloaded', 'fuelOverCapacity']),
    );
  });

  it('reports block fuel below taxi plus trip fuel', () => {
    const sheet = computeLoadsheet(
      A320,
      plan({ pax: [0, 0, 0, 0], paxKg: 84, cargo: [0, 0, 0, 0], fuelKg: 3_000 }, 200, 3_500),
    );
    expect(kinds(sheet.violations)).toContain('fuelBelowRequired');
    expect(sheet.landingFuel).toBe(0);
  });

  it('reports a CG outside the envelope', () => {
    // Everything aft: rows 22-29 full, aft holds full, no fuel.
    const sheet = computeLoadsheet(
      A320,
      plan({ pax: [0, 0, 48, 48], paxKg: 100, cargo: [0, 2_426, 2_110, 1_497], fuelKg: 0 }),
    );
    const cg = sheet.violations.find((v) => v.kind === 'cgOutOfLimits');
    expect(cg).toMatchObject({ condition: 'zeroFuel' });
    expect(sheet.zeroFuel.cg).toBeGreaterThan(37);
  });

  it('rejects malformed plans', () => {
    const good = plan({ pax: [0, 0, 0, 0], paxKg: 84, cargo: [0, 0, 0, 0], fuelKg: 0 });
    expect(() => computeLoadsheet(A320, { ...good, passengers: [1, 2] })).toThrow(RangeError);
    expect(() => computeLoadsheet(A320, { ...good, passengers: [1.5, 0, 0, 0] })).toThrow(
      RangeError,
    );
    expect(() => computeLoadsheet(A320, { ...good, cargo: [-1, 0, 0, 0].map(kilograms) })).toThrow(
      RangeError,
    );
    expect(() => computeLoadsheet(A320, { ...good, cargo: [kilograms(0)] })).toThrow(RangeError);
    expect(() => computeLoadsheet(A320, { ...good, tripFuel: kilograms(-5) })).toThrow(RangeError);
  });

  it('describes each violation in one sentence', () => {
    const all: LoadsheetViolation[] = [
      {
        kind: 'overweight',
        condition: 'landing',
        weight: kilograms(68_000),
        limit: kilograms(67_400),
      },
      {
        kind: 'cgOutOfLimits',
        condition: 'takeoff',
        weight: kilograms(70_000),
        cg: percentMac(41.23),
      },
      { kind: 'seatsExceeded', zone: 'ROWS 1-6', passengers: 40, seats: 36 },
      {
        kind: 'holdOverloaded',
        hold: 'AFT BULK/LOOSE',
        load: kilograms(1_600),
        limit: kilograms(1_497),
      },
      { kind: 'fuelOverCapacity', fuel: kilograms(20_000), capacity: kilograms(19_046) },
      { kind: 'fuelBelowRequired', blockFuel: kilograms(3_000), required: kilograms(3_700) },
    ];
    expect(all.map(describeViolation)).toEqual([
      'LW 68,000 kg exceeds MLW 67,400 kg.',
      'TOW CG 41.2 % MAC is outside the envelope.',
      'ROWS 1-6: 40 passengers for 36 seats.',
      'AFT BULK/LOOSE: 1,600 kg exceeds its 1,497 kg limit.',
      'Block fuel 20,000 kg exceeds the tank capacity of 19,046 kg.',
      'Block fuel 3,000 kg is less than taxi plus trip fuel (3,700 kg).',
    ]);
  });
});

describe('CG envelope', () => {
  const env = A320.envelopes.zeroFuel;
  const point = (cg: number, weight: number) => ({ cg: percentMac(cg), weight: kilograms(weight) });

  it('tests points inside, outside and on the edge', () => {
    expect(isWithinEnvelope(env, point(28, 55_000))).toBe(true);
    expect(isWithinEnvelope(env, point(14, 50_000))).toBe(false);
    expect(isWithinEnvelope(env, point(28, 65_000))).toBe(false);
    expect(isWithinEnvelope(env, point(38, 50_000))).toBe(false);
    expect(isWithinEnvelope(env, point(39.5, 64_300))).toBe(true); // vertex
    expect(isWithinEnvelope(env, point(25, 64_300))).toBe(true); // MZFW edge
    expect(isWithinEnvelope(env, point(35, 44_000))).toBe(true); // aft edge
  });

  it('gives the forward and aft limits at a weight', () => {
    const limits = cgLimitsAt(A320.envelopes.takeoff, 79_000);
    expect(limits).toEqual({ forward: 27, aft: 36 });
    const mid = cgLimitsAt(A320.envelopes.takeoff, 75_500);
    expect(mid?.forward).toBeCloseTo(22, 5);
    expect(mid?.aft).toBeCloseTo(38 + 6 / 11, 5);
    expect(cgLimitsAt(A320.envelopes.takeoff, 80_000)).toBeNull();
  });
});

describe('fuel distribution', () => {
  it('fills the outer cells, then the inner cells, then the centre tank', () => {
    const outer = 228 * JET_A_KG_PER_US_GALLON;
    const inner = 1_816 * JET_A_KG_PER_US_GALLON;
    const [lo, ro, li, ri, c] = distributeFuel(A320, kilograms(1_000));
    expect([lo, ro, li, ri, c]).toEqual([500, 500, 0, 0, 0]);
    const some = distributeFuel(A320, kilograms(2 * outer + 2_000));
    expect(some[2]).toBeCloseTo(1_000, 6);
    expect(some[4]).toBe(0);
    const most = distributeFuel(A320, kilograms(2 * outer + 2 * inner + 1_234));
    expect(most[4]).toBeCloseTo(1_234, 6);
    const over = distributeFuel(A320, kilograms(25_000));
    expect(over.reduce((a, b) => a + b, 0)).toBeCloseTo(fuelCapacity(A320), 6);
    expect(() => distributeFuel(A320, kilograms(-1))).toThrow(RangeError);
  });
});

describe('building a plan from the entries', () => {
  it('apportions whole parts that add up', () => {
    expect(apportion(150, [36, 42, 48, 48])).toEqual([31, 36, 42, 41]);
    expect(apportion(10, [1, 1, 1])).toEqual([4, 3, 3]);
    expect(apportion(5, [0, 0])).toEqual([0, 0]);
    expect(apportion(-3, [1, 2])).toEqual([0, 0]);
  });

  it('seats passengers in proportion to the zones', () => {
    expect(distributePassengers(A320, 174)).toEqual([36, 42, 48, 48]);
    expect(distributePassengers(A320, 0)).toEqual([0, 0, 0, 0]);
  });

  it('spreads baggage over every hold and freight over its compartment', () => {
    const loads = distributeCargo(A320, kilograms(3_000), {
      forward: kilograms(500),
      aft: kilograms(1_000),
    });
    expect(loads.reduce((a, b) => a + b, 0)).toBe(4_500);
    // Forward hold: 3402/9435 of the bags (1082) + all the forward freight.
    expect(loads[0]).toBe(1_582);
    expect(loads.slice(1).reduce((a, b) => a + b, 0)).toBe(2_918);
  });

  it('builds the full plan', () => {
    const built = buildLoadPlan(A320, {
      passengers: 150,
      passengerMass: kilograms(84),
      baggageMass: kilograms(20),
      freight: { forward: kilograms(1_000), aft: kilograms(1_191) },
      blockFuel: kilograms(9_800),
      taxiFuel: kilograms(200),
      tripFuel: kilograms(6_100),
    });
    expect(built.passengers).toEqual([31, 36, 42, 41]);
    expect(built.cargo.reduce((a, b) => a + b, 0)).toBe(150 * 20 + 2_191);
    const sheet = computeLoadsheet(A320, built);
    expect(sheet.violations).toEqual([]);
    expect(sheet.zeroFuel.cg).toBeGreaterThan(20);
    expect(sheet.zeroFuel.cg).toBeLessThan(35);
  });
});
