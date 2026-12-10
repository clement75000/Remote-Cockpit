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
import { declaredDistances, type RunwayEntry } from './conditions';
import { computeLanding, type LandingInputs } from './landing';
import { computeTakeoff, type TakeoffInputs } from './takeoff';

/** ADR-0018 amendment 1: clearway, stopway and displaced threshold. */

const runway = (length: number, extra: Partial<RunwayEntry> = {}): RunwayEntry => ({
  length: meters(length),
  headingTrue: degreesTrue(90),
  elevation: feet(0),
  slopePercent: 0,
  condition: 6,
  ...extra,
});

const weather = {
  windDirectionTrue: degreesTrue(90),
  windSpeed: knots(0),
  oat: celsius(15),
  qnh: hectopascals(1013),
};

const takeoff = (entry: RunwayEntry, weight = 79_000) => {
  const inputs: TakeoffInputs = {
    weight: kilograms(weight),
    conf: '1+F',
    runway: entry,
    weather,
    antiIce: 'off',
    packs: true,
  };
  return computeTakeoff(A320, inputs);
};

const landing = (entry: RunwayEntry) => {
  const inputs: LandingInputs = {
    weight: kilograms(64_000),
    conf: 'FULL',
    braking: 'MED',
    reversers: true,
    runway: entry,
    weather,
  };
  return computeLanding(A320, inputs);
};

describe('declaredDistances', () => {
  it('is the length alone without clearway, stopway or displaced threshold', () => {
    expect(declaredDistances(runway(2_500))).toEqual({
      tora: 2_500,
      toda: 2_500,
      asda: 2_500,
      lda: 2_500,
    });
  });

  it('adds the clearway (at most half the TORA) and the stopway, and takes off the threshold', () => {
    const declared = declaredDistances(
      runway(2_000, {
        clearway: meters(300),
        stopway: meters(60),
        displacedThreshold: meters(400),
      }),
    );
    expect(declared).toEqual({ tora: 2_000, toda: 2_300, asda: 2_060, lda: 1_600 });
    expect(declaredDistances(runway(1_000, { clearway: meters(800) })).toda).toBe(1_500);
  });
});

describe('takeoff with declared distances', () => {
  it('gives the same result when they are absent or zero', () => {
    const plain = takeoff(runway(2_000));
    const zeros = takeoff(
      runway(2_000, { clearway: meters(0), stopway: meters(0), displacedThreshold: meters(0) }),
    );
    expect(zeros).toEqual(plain);
    expect(plain.torr).toBeLessThanOrEqual(plain.todr);
    expect(plain.liftoff).toBeLessThan(plain.torr);
    expect(plain.declared.toda).toBe(2_000);
  });

  it('credits a stopway against the accelerate-stop distance', () => {
    const plain = takeoff(runway(1_700), 76_000);
    const shortfall = plain.asdr - plain.declared.asda;
    expect(shortfall).toBeGreaterThan(0);
    const withStopway = takeoff(runway(1_700, { stopway: meters(shortfall + 400) }), 76_000);
    expect(withStopway.declared.asda).toBeGreaterThan(plain.declared.asda);
    expect(withStopway.asdr).toBeLessThanOrEqual(withStopway.declared.asda);
  });

  it('credits a clearway against the takeoff distance, but the run stays within the TORA', () => {
    const base = runway(1_700);
    const plain = takeoff(base, 76_000);
    const generous = takeoff(
      runway(1_700, { clearway: meters(850), stopway: meters(1_000) }),
      76_000,
    );
    expect(generous.declared.toda).toBe(2_550);
    // Heavier for the same TORA: the margin grows until the takeoff run limits.
    expect(generous.margin).toBeGreaterThan(plain.margin);
    expect(generous.margin).toBeLessThanOrEqual(1_700 - generous.torr);
  });

  it('names the limiting distance in the runway-too-short warning', () => {
    const short = takeoff(runway(1_400, { clearway: meters(700), stopway: meters(1_000) }));
    const warning = short.warnings.find((w) => w.kind === 'runwayTooShort');
    expect(warning).toMatchObject({ kind: 'runwayTooShort', distance: 'TORR', available: 1_400 });
    expect(short.margin).toBe(1_400 - short.torr);
  });

  it('lets a clearway and a stopway raise the FLEX temperature', () => {
    const plain = takeoff(runway(2_000), 70_000);
    const longer = takeoff(runway(2_000, { clearway: meters(400), stopway: meters(400) }), 70_000);
    const flex = (value: typeof plain.flex): number => (value === 'TOGA' ? -1 : value);
    expect(flex(longer.flex)).toBeGreaterThanOrEqual(flex(plain.flex));
  });
});

describe('landing with a displaced threshold', () => {
  it('checks the landing distance against the LDA, not the whole runway', () => {
    const plain = landing(runway(2_000));
    expect(plain.lda).toBe(2_000);
    expect(plain.selected.airDistance).toBeGreaterThan(0);
    expect(plain.selected.airDistance).toBeLessThan(plain.selected.distance);
    const displaced = landing(runway(2_000, { displacedThreshold: meters(500) }));
    expect(displaced.lda).toBe(1_500);
    expect(displaced.margin).toBe(plain.margin - 500);
    expect(displaced.selected.distance).toBe(plain.selected.distance);
  });

  it('warns against the LDA when the displaced threshold leaves too little', () => {
    const plain = landing(runway(1_600));
    const short = landing(runway(1_600, { displacedThreshold: meters(1_000) }));
    expect(plain.possible).toBe(true);
    expect(short.possible).toBe(false);
    expect(short.warnings.find((w) => w.kind === 'landingDistance')).toMatchObject({
      available: 600,
    });
  });
});
