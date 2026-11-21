import {
  celsius,
  degreesTrue,
  feet,
  hectopascals,
  kilograms,
  knots,
  meters,
} from '@remote-cockpit/domain';
import type { RunwayEntry, SurfaceWeather } from './conditions';
import type { LandingConf, RunwayConditionCode } from './definition';
import type { LandingInputs } from './landing';
import type { TakeoffInputs } from './takeoff';

/**
 * Reference cases of the takeoff and landing model (Phase 11 exit criterion, ADR-0018).
 *
 * The references are the simulated aircraft's own outputs: the FlyByWire A32NX flyPad
 * (EFB › Performance) run with these inputs by hand and its displayed results written down.
 * Only outputs are recorded, never the calculator's code or tables (GPL-3.0, risk R4).
 *
 * Every case runs the same: runway heading 090, QNH 1013, slope 0 %, packs ON, anti-ice OFF,
 * landing with reversers ON and no speed increment. A case with `expected: null` is still to be
 * recorded and shows as a "todo" test.
 */

/** Tolerances the model must meet against the references. */
export const REFERENCE_TOLERANCE = {
  /** V1, VR, V2, VLS, VAPP. */
  speedKt: 3,
  /** FLEX temperature (TOGA must match TOGA). */
  flexC: 3,
  /** Landing distances, as a fraction. */
  distance: 0.07,
} as const;

export interface TakeoffReferenceCase {
  readonly name: string;
  readonly inputs: TakeoffInputs;
  readonly expected: {
    readonly v1: number;
    readonly vr: number;
    readonly v2: number;
    readonly flex: number | 'TOGA';
  } | null;
  /** Where and when the expected values were read, e.g. "flyPad, A32NX 0.13, 2026-11-22". */
  readonly source: string | null;
}

export interface LandingReferenceCase {
  readonly name: string;
  /** The braking is not an input: the flyPad shows LO, MED and MAX together. */
  readonly inputs: Omit<LandingInputs, 'braking'>;
  readonly expected: {
    /** Unfactored landing distances, m. */
    readonly distance: { readonly LO: number; readonly MED: number; readonly MAX: number };
    /** When the flyPad shows them. */
    readonly vls: number | null;
    readonly vapp: number | null;
  } | null;
  readonly source: string | null;
}

const runway = (
  length: number,
  elevation: number,
  condition: RunwayConditionCode,
): RunwayEntry => ({
  length: meters(length),
  headingTrue: degreesTrue(90),
  elevation: feet(elevation),
  slopePercent: 0,
  condition,
});

/** Wind `headwind` kt straight down the runway (negative: tailwind). */
const weather = (oat: number, headwind: number): SurfaceWeather => ({
  windDirectionTrue: degreesTrue(headwind >= 0 ? 90 : 270),
  windSpeed: knots(Math.abs(headwind)),
  oat: celsius(oat),
  qnh: hectopascals(1013),
});

const takeoff = (
  name: string,
  weight: number,
  conf: TakeoffInputs['conf'],
  rwy: RunwayEntry,
  wx: SurfaceWeather,
): TakeoffReferenceCase => ({
  name,
  inputs: {
    weight: kilograms(weight),
    conf,
    runway: rwy,
    weather: wx,
    antiIce: 'off',
    packs: true,
  },
  expected: null,
  source: null,
});

const landing = (
  name: string,
  weight: number,
  conf: LandingConf,
  rwy: RunwayEntry,
  wx: SurfaceWeather,
): LandingReferenceCase => ({
  name,
  inputs: { weight: kilograms(weight), conf, reversers: true, runway: rwy, weather: wx },
  expected: null,
  source: null,
});

export const TAKEOFF_REFERENCE_CASES: readonly TakeoffReferenceCase[] = [
  takeoff(
    'T1 70 t CONF 1+F, 3000 m, SL, ISA, calm, dry',
    70_000,
    '1+F',
    runway(3_000, 0, 6),
    weather(15, 0),
  ),
  takeoff(
    'T2 79 t CONF 1+F, 3000 m, SL, ISA, calm, dry',
    79_000,
    '1+F',
    runway(3_000, 0, 6),
    weather(15, 0),
  ),
  takeoff(
    'T3 60 t CONF 2, 2500 m, SL, 25 °C, calm, dry',
    60_000,
    '2',
    runway(2_500, 0, 6),
    weather(25, 0),
  ),
  takeoff(
    'T4 70 t CONF 2, 3000 m, 5400 ft, 25 °C, calm, dry',
    70_000,
    '2',
    runway(3_000, 5_400, 6),
    weather(25, 0),
  ),
  takeoff(
    'T5 65 t CONF 1+F, 2800 m, SL, 10 °C, 15 kt headwind, wet',
    65_000,
    '1+F',
    runway(2_800, 0, 5),
    weather(10, 15),
  ),
  takeoff(
    'T6 72 t CONF 3, 2000 m, SL, 30 °C, 5 kt tailwind, dry',
    72_000,
    '3',
    runway(2_000, 0, 6),
    weather(30, -5),
  ),
];

export const LANDING_REFERENCE_CASES: readonly LandingReferenceCase[] = [
  landing(
    'L1 64 t CONF FULL, SL, 15 °C, calm, dry',
    64_000,
    'FULL',
    runway(3_000, 0, 6),
    weather(15, 0),
  ),
  landing('L2 55 t CONF 3, SL, 15 °C, calm, dry', 55_000, '3', runway(3_000, 0, 6), weather(15, 0)),
  landing(
    'L3 67.4 t CONF FULL, 2000 ft, 20 °C, 10 kt headwind, wet',
    67_400,
    'FULL',
    runway(3_000, 2_000, 5),
    weather(20, 10),
  ),
  landing(
    'L4 60 t CONF FULL, SL, −5 °C, calm, RWYCC 3',
    60_000,
    'FULL',
    runway(3_000, 0, 3),
    weather(-5, 0),
  ),
];
