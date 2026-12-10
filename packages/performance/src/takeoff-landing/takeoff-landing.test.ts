import { describe, expect, it } from 'vitest';
import {
  celsius,
  degreesTrue,
  feet,
  hectopascals,
  kilograms,
  knots,
  meters,
} from '@remote-cockpit/domain';
import { A320NEO_PERFORMANCE as A320 } from './a320neo';
import {
  densityAt,
  factoredHeadwind,
  isaTemperature,
  pressureAltitude,
  pressureAt,
  windComponents,
} from './atmosphere';
import { describeWarning, type PerformanceWarning, type RunwayEntry } from './conditions';
import type { RunwayConditionCode } from './definition';
import {
  approachCorrection,
  computeLanding,
  LANDING_DISTANCE_FACTOR,
  type LandingInputs,
} from './landing';
import { performanceDefinitionFor } from './registry';
import { stallSpeed } from './physics';
import { computeTakeoff, type TakeoffInputs } from './takeoff';

const runway = (
  length = 3_000,
  options: { elevation?: number; condition?: RunwayConditionCode; slope?: number } = {},
): RunwayEntry => ({
  length: meters(length),
  headingTrue: degreesTrue(90),
  elevation: feet(options.elevation ?? 0),
  slopePercent: options.slope ?? 0,
  condition: options.condition ?? 6,
});

const weather = (
  options: { oat?: number; windFrom?: number; wind?: number; qnh?: number } = {},
) => ({
  windDirectionTrue: degreesTrue(options.windFrom ?? 90),
  windSpeed: knots(options.wind ?? 0),
  oat: celsius(options.oat ?? 15),
  qnh: hectopascals(options.qnh ?? 1013),
});

const takeoffInputs = (overrides: Partial<TakeoffInputs> = {}): TakeoffInputs => ({
  weight: kilograms(70_000),
  conf: '1+F',
  runway: runway(),
  weather: weather(),
  antiIce: 'off',
  packs: true,
  ...overrides,
});

const landingInputs = (overrides: Partial<LandingInputs> = {}): LandingInputs => ({
  weight: kilograms(64_000),
  conf: 'FULL',
  braking: 'MED',
  reversers: true,
  runway: runway(),
  weather: weather(),
  ...overrides,
});

const flexOf = (inputs: TakeoffInputs): number => {
  const { flex } = computeTakeoff(A320, inputs);
  return flex === 'TOGA' ? Number.NEGATIVE_INFINITY : flex;
};
const kinds = (warnings: readonly PerformanceWarning[]) => warnings.map((warning) => warning.kind);

describe('atmosphere', () => {
  it('is the ISA at sea level and aloft', () => {
    expect(isaTemperature(0)).toBe(15);
    expect(isaTemperature(10_000)).toBeCloseTo(-4.8, 5);
    expect(pressureAt(0)).toBeCloseTo(101_325, 0);
    expect(pressureAt(10_000)).toBeCloseTo(69_682, -1);
    expect(densityAt(0, 15)).toBeCloseTo(1.225, 3);
    // Hot air is thinner.
    expect(densityAt(0, 35)).toBeLessThan(densityAt(0, 15));
  });

  it('takes the pressure altitude from the elevation and the QNH', () => {
    expect(pressureAltitude(1_000, 1013.25)).toBe(1_000);
    expect(pressureAltitude(0, 1003.25)).toBeCloseTo(270, 5);
  });

  it('splits the wind on the runway and factors it as CS-25 requires', () => {
    const head = windComponents(90, 90, 20);
    expect(head.headwind).toBeCloseTo(20, 5);
    expect(head.crosswind).toBeCloseTo(0, 5);
    const right = windComponents(90, 180, 20);
    expect(right.crosswind).toBeCloseTo(20, 5);
    expect(right.headwind).toBeCloseTo(0, 5);
    expect(windComponents(90, 270, 10).headwind).toBeCloseTo(-10, 5);
    expect(factoredHeadwind(20)).toBe(10);
    expect(factoredHeadwind(-10)).toBe(-15);
  });
});

describe('computeTakeoff', () => {
  const base = computeTakeoff(A320, takeoffInputs());

  it('gives FLEX and ordered V-speeds above the regulatory minimums', () => {
    expect(base.thrust).toBe('FLEX');
    expect(base.possible).toBe(true);
    expect(base.v1).toBeLessThanOrEqual(base.vr);
    expect(base.vr).toBeLessThan(base.v2);
    const vs1g = stallSpeed(A320, '1+F', 70_000) / (1852 / 3600);
    expect(base.v2).toBeGreaterThanOrEqual(Math.floor(1.13 * vs1g));
    expect(base.v1).toBeGreaterThanOrEqual(A320.speeds.vmcg - 1);
    expect(base.todr).toBeLessThanOrEqual(3_000);
    expect(base.asdr).toBeLessThanOrEqual(3_000);
    expect(base.margin).toBeGreaterThanOrEqual(0);
    expect(base.thrustReduction).toBeGreaterThan(0);
    expect(base.thrustReduction).toBeLessThanOrEqual(A320.limits.maxFlexReduction + 1e-9);
    expect(base.secondSegmentGradient).toBeGreaterThanOrEqual(0.024);
    expect(base.limitWeight).toBeNull();
    expect(base.warnings).toEqual([]);
  });

  it('is plausible for an A320neo at 70 t on a long sea-level runway', () => {
    expect(base.v2).toBeGreaterThan(135);
    expect(base.v2).toBeLessThan(155);
    expect(base.flex).not.toBe('TOGA');
    expect(base.flex).toBeGreaterThan(40);
  });

  it('flies faster and with less FLEX when heavier', () => {
    const heavy = computeTakeoff(A320, takeoffInputs({ weight: kilograms(78_000) }));
    expect(heavy.v2).toBeGreaterThan(base.v2);
    expect(flexOf(takeoffInputs({ weight: kilograms(78_000) }))).toBeLessThan(
      flexOf(takeoffInputs()),
    );
  });

  it('flies slower with more flaps', () => {
    const conf3 = computeTakeoff(A320, takeoffInputs({ conf: '3' }));
    expect(conf3.v2).toBeLessThan(base.v2);
  });

  it('reduces FLEX on a shorter or higher runway, with a tailwind or with anti-ice', () => {
    const reference = flexOf(takeoffInputs({ weight: kilograms(76_000), runway: runway(2_400) }));
    expect(
      flexOf(takeoffInputs({ weight: kilograms(76_000), runway: runway(2_150) })),
    ).toBeLessThan(reference);
    expect(
      flexOf(
        takeoffInputs({ weight: kilograms(76_000), runway: runway(2_400, { elevation: 4_000 }) }),
      ),
    ).toBeLessThan(reference);
    expect(
      flexOf(
        takeoffInputs({
          weight: kilograms(76_000),
          runway: runway(2_400),
          weather: weather({ windFrom: 270, wind: 8 }),
        }),
      ),
    ).toBeLessThan(reference);
    expect(
      flexOf(
        takeoffInputs({
          weight: kilograms(76_000),
          runway: runway(2_400),
          antiIce: 'engineAndWing',
        }),
      ),
    ).toBeLessThanOrEqual(reference);
    expect(
      flexOf(
        takeoffInputs({
          weight: kilograms(76_000),
          runway: runway(2_400),
          weather: weather({ wind: 15 }),
        }),
      ),
    ).toBeGreaterThanOrEqual(reference);
  });

  it('lowers V1 on a wet runway (longer stop)', () => {
    const wet = computeTakeoff(A320, takeoffInputs({ runway: runway(3_000, { condition: 5 }) }));
    expect(wet.v1).toBeLessThan(base.v1);
    expect(wet.vr).toBe(base.vr);
  });

  it('takes off at TOGA on a contaminated runway, and says why', () => {
    const snow = computeTakeoff(A320, takeoffInputs({ runway: runway(3_000, { condition: 3 }) }));
    expect(snow.flex).toBe('TOGA');
    expect(snow.thrustReduction).toBe(0);
    expect(kinds(snow.warnings)).toContain('flexNotAllowed');
  });

  it('reports a runway too short, with the heaviest weight it allows', () => {
    const short = computeTakeoff(
      A320,
      takeoffInputs({ weight: kilograms(79_000), runway: runway(1_600) }),
    );
    expect(short.possible).toBe(false);
    expect(short.flex).toBe('TOGA');
    expect(short.margin).toBeLessThan(0);
    const warning = short.warnings.find((w) => w.kind === 'runwayTooShort');
    expect(warning).toBeDefined();
    expect(short.limitWeight).not.toBeNull();
    expect(short.limitWeight ?? 0).toBeLessThan(79_000);
    expect(short.limitWeight ?? 0).toBeGreaterThan(50_000);
    // The limit weight takes off from that runway.
    const atLimit = computeTakeoff(
      A320,
      takeoffInputs({ weight: kilograms(short.limitWeight ?? 0), runway: runway(1_600) }),
    );
    expect(atLimit.possible).toBe(true);
  });

  it('reports a climb-limited takeoff on a hot, high field', () => {
    const hotHigh = computeTakeoff(
      A320,
      takeoffInputs({
        weight: kilograms(79_000),
        conf: '3',
        runway: runway(4_000, { elevation: 8_000 }),
        weather: weather({ oat: 30 }),
      }),
    );
    expect(hotHigh.possible).toBe(false);
    expect(kinds(hotHigh.warnings)).toContain('climbLimited');
  });

  it('warns of overweight, tailwind, crosswind and the envelope', () => {
    const result = computeTakeoff(
      A320,
      takeoffInputs({
        weight: kilograms(80_000),
        runway: runway(4_000, { elevation: 9_500 }),
        weather: weather({ oat: 56, windFrom: 200, wind: 60 }),
      }),
    );
    expect(kinds(result.warnings)).toEqual(
      expect.arrayContaining(['overweight', 'tailwind', 'crosswind', 'outsideEnvelope']),
    );
    expect(result.headwind).toBeLessThan(0);
    expect(result.pressureAltitude).toBeCloseTo(9_500 + 0.25 * 27, 5);
  });

  it('uses the pressure altitude and the ISA deviation of the field', () => {
    const result = computeTakeoff(
      A320,
      takeoffInputs({
        runway: runway(3_000, { elevation: 2_000 }),
        weather: weather({ oat: 21, qnh: 1003 }),
      }),
    );
    expect(result.pressureAltitude).toBeCloseTo(2_000 + 10.25 * 27, 3);
    expect(result.isaDeviation).toBeCloseTo(21 - isaTemperature(result.pressureAltitude), 5);
  });

  it('needs a longer run uphill', () => {
    const level = computeTakeoff(
      A320,
      takeoffInputs({ weight: kilograms(79_000), runway: runway(1_800) }),
    );
    const uphill = computeTakeoff(
      A320,
      takeoffInputs({ weight: kilograms(79_000), runway: runway(1_800, { slope: 1 }) }),
    );
    expect(uphill.todr).toBeGreaterThan(level.todr);
  });
});

describe('computeLanding', () => {
  const base = computeLanding(A320, landingInputs());

  it('gives VLS = 1.23 VS1g and VAPP = VLS + 5 kt in calm air', () => {
    const vs1g = stallSpeed(A320, 'FULL', 64_000) / (1852 / 3600);
    expect(Math.abs(base.selected.vls - 1.23 * vs1g)).toBeLessThanOrEqual(0.5);
    expect(base.selected.vapp - base.selected.vls).toBe(5);
    expect(approachCorrection(30)).toBe(10);
    expect(approachCorrection(90)).toBe(15);
    expect(approachCorrection(-10)).toBe(5);
  });

  it('computes every configuration and braking, firmer braking stopping shorter', () => {
    expect(base.table).toHaveLength(6);
    for (const conf of ['3', 'FULL'] as const) {
      const [lo, med, max] = (['LO', 'MED', 'MAX'] as const).map(
        (braking) =>
          base.table.find((row) => row.conf === conf && row.braking === braking)?.distance ?? 0,
      );
      expect(lo).toBeGreaterThan(med ?? 0);
      expect(med).toBeGreaterThan(max ?? 0);
    }
    const full = base.table.find((row) => row.conf === 'FULL' && row.braking === 'MED');
    const conf3 = base.table.find((row) => row.conf === '3' && row.braking === 'MED');
    expect(full?.distance ?? 0).toBeLessThan(conf3?.distance ?? 0);
    expect(base.selected.required).toBeCloseTo(
      base.selected.distance * LANDING_DISTANCE_FACTOR,
      -1,
    );
    expect(base.possible).toBe(true);
    expect(base.warnings).toEqual([]);
  });

  it('is plausible for an A320neo at 64 t, CONF FULL, autobrake MED', () => {
    expect(base.selected.vls).toBeGreaterThan(120);
    expect(base.selected.vls).toBeLessThan(140);
    expect(base.selected.distance).toBeGreaterThan(1_000);
    expect(base.selected.distance).toBeLessThan(1_700);
  });

  it('lands longer on a wet runway, with a tailwind, high or downhill', () => {
    const longer = (inputs: Partial<LandingInputs>) =>
      computeLanding(A320, landingInputs({ braking: 'MAX', ...inputs })).selected.distance;
    const reference = longer({});
    expect(longer({ runway: runway(3_000, { condition: 5 }) })).toBeGreaterThan(reference);
    expect(longer({ weather: weather({ windFrom: 270, wind: 10 }) })).toBeGreaterThan(reference);
    expect(longer({ runway: runway(3_000, { elevation: 5_000 }) })).toBeGreaterThan(reference);
    expect(longer({ runway: runway(3_000, { slope: -1 }) })).toBeGreaterThan(reference);
    expect(longer({ reversers: false })).toBeGreaterThan(reference);
    // A headwind raises VAPP but shortens the ground run.
    const windy = computeLanding(A320, landingInputs({ weather: weather({ wind: 24 }) }));
    expect(windy.selected.vapp - windy.selected.vls).toBe(8);
  });

  it('warns when the runway is too short and proposes what fits', () => {
    const lo = computeLanding(A320, landingInputs({ braking: 'LO', runway: runway(1_800) }));
    expect(lo.possible).toBe(false);
    expect(lo.margin).toBeLessThan(0);
    const warning = lo.warnings.find((w) => w.kind === 'landingDistance');
    expect(warning).toMatchObject({ alternative: { conf: 'FULL', braking: 'MED' } });
    expect(describeWarning(warning ?? lo.warnings[0]!)).toContain(
      'CONF FULL with autobrake MED fits',
    );

    const none = computeLanding(A320, landingInputs({ runway: runway(600) }));
    expect(none.warnings.find((w) => w.kind === 'landingDistance')).toMatchObject({
      alternative: null,
    });
  });

  it('warns of overweight, a friction-limited autobrake and the landing tailwind limit', () => {
    const result = computeLanding(
      A320,
      landingInputs({
        weight: kilograms(70_000),
        runway: runway(3_000, { condition: 2 }),
        weather: weather({ windFrom: 270, wind: 12 }),
      }),
    );
    expect(kinds(result.warnings)).toEqual(
      expect.arrayContaining(['overweight', 'autobrakeLimited', 'tailwind']),
    );
    expect(result.selected.brakingLimited).toBe(true);
  });
});

describe('describeWarning and the registry', () => {
  it('has a sentence for every warning', () => {
    const warnings: PerformanceWarning[] = [
      { kind: 'overweight', weight: kilograms(80_000), limit: kilograms(79_000) },
      {
        kind: 'runwayTooShort',
        distance: 'TODR',
        required: meters(2_100),
        available: meters(1_800),
        limitWeight: kilograms(72_300),
      },
      { kind: 'climbLimited', gradient: 0.019, required: 0.024 },
      { kind: 'tailwind', tailwind: knots(18), limit: knots(15) },
      { kind: 'crosswind', crosswind: knots(30), limit: knots(25) },
      { kind: 'flexNotAllowed', condition: 3 },
      { kind: 'outsideEnvelope', reason: 'pressureAltitude' },
      { kind: 'outsideEnvelope', reason: 'temperature' },
      {
        kind: 'landingDistance',
        required: meters(2_000),
        available: meters(1_800),
        alternative: null,
      },
      { kind: 'autobrakeLimited', braking: 'MED' },
    ];
    const sentences = warnings.map(describeWarning);
    expect(sentences[1]).toBe(
      'Runway too short: TODR 2100 m needed, TODA 1800 m available. Heaviest takeoff weight at TOGA: 72.3 t.',
    );
    expect(sentences[2]).toContain('1.9 %');
    expect(sentences[5]).toContain('TOGA');
    expect(sentences[8]).toContain('No configuration fits.');
    expect(new Set(sentences).size).toBe(sentences.length);
  });

  it('knows the A32NX only', () => {
    expect(performanceDefinitionFor('FBW_A32NX')).toBe(A320);
    expect(performanceDefinitionFor('PMDG_737')).toBeNull();
  });
});
