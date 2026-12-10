import { feet, knots, METERS_PER_FOOT, percentMac, trimAngle } from '@remote-cockpit/domain';
import { A320NEO_WEIGHT_BALANCE } from '../weight-balance/a320neo';
import { NEWTONS_PER_POUND_FORCE } from './atmosphere';
import type { PerformanceDefinition } from './definition';

const SQUARE_METERS_PER_SQUARE_FOOT = 0.09290304;
/** `flight_model.cfg` [AIRPLANE_GEOMETRY]. */
const WING_AREA_FT2 = 1317.47;
const WING_SPAN_FT = 117.454;
const wingArea = WING_AREA_FT2 * SQUARE_METERS_PER_SQUARE_FOOT;
const span = WING_SPAN_FT * METERS_PER_FOOT;

/**
 * FlyByWire A32NX: Airbus A320-251N, LEAP-1A26 engines.
 *
 * Three kinds of numbers, none of them code (ADR-0018):
 * - **facts of the aircraft as installed**: wing area and span, Oswald factor and zero-lift drag
 *   (`flight_model.cfg`), static thrust per engine (`engines.cfg`, 27,120 lbf), weights (the W&B
 *   definition, ADR-0017);
 * - **regulatory definitions**, public: V2 ≥ 1.13 VS1g and 1.10 VMCA, VLS = 1.23 VS1g, the
 *   2.4 % second segment, 25 % maximum FLEX reduction, wind factoring (in the model itself);
 * - **calibration constants** (CLmax per configuration, thrust lapse, VMC, segment times,
 *   friction): physically plausible values, tuned so that the model meets the simulated
 *   aircraft's own flyPad outputs on the reference cases (`reference-cases.ts`).
 *
 * The takeoff trim line is the simulated aircraft's own: its flyPad gives UP 3.8° at 17 % MAC and
 * DN 2.5° at 40 % MAC, in a straight line between them.
 */
export const A320NEO_PERFORMANCE: PerformanceDefinition = {
  aircraftType: 'FBW_A32NX',
  model: 'A320-251N (LEAP-1A26)',
  engines: 2,
  wingArea,
  aspectRatio: (span * span) / wingArea,
  // The cfg's 0.70 is the sim's clean-wing input (its induced drag is scaled per flap setting):
  // calibrated for the takeoff and approach configurations.
  oswaldEfficiency: 0.78,
  zeroLiftDrag: 0.01873,
  gearDrag: 0.016,
  engineOutDrag: 0.004,
  spoilerDrag: 0.08,
  confs: {
    '1+F': { clMax: 2.1, flapDrag: 0.012, groundLift: 0.55 },
    '2': { clMax: 2.25, flapDrag: 0.022, groundLift: 0.65 },
    '3': { clMax: 2.5, flapDrag: 0.034, groundLift: 0.75 },
    FULL: { clMax: 2.8, flapDrag: 0.075, groundLift: 0.9 },
  },
  thrust: {
    staticPerEngine: 27_120 * NEWTONS_PER_POUND_FORCE,
    flatRatedIsaDeviation: 15,
    lapsePerDegree: 0.0065,
    mach1: -1.1,
    mach2: 0.7,
    altitudeExponent: 0.6,
    maxFlexIsaDeviation: 55,
    antiIceLoss: { off: 0, engine: 0.015, engineAndWing: 0.035 },
    packsLoss: 0.02,
    reverseFraction: 0.3,
  },
  speeds: {
    vmcg: knots(110),
    vmca: knots(112),
    vmcPerThousandFeet: 1,
    rotationIncrement: knots(4),
  },
  takeoff: {
    rotationTime: 3,
    airborneTimeAllEngines: 2.5,
    airborneTimeOneEngineOut: 4,
    liftOffIncrement: knots(3),
  },
  landing: {
    airborneTime: 6,
    touchdownDecrement: knots(6),
    brakingDelay: 2,
    autobrake: { LO: 1.7, MED: 3 },
  },
  runwayConditions: {
    6: { brakingFriction: 0.4, rollingFriction: 0.02, maxCrosswind: knots(38), flexAllowed: true },
    5: { brakingFriction: 0.25, rollingFriction: 0.02, maxCrosswind: knots(38), flexAllowed: true },
    4: {
      brakingFriction: 0.2,
      rollingFriction: 0.025,
      maxCrosswind: knots(29),
      flexAllowed: false,
    },
    3: {
      brakingFriction: 0.15,
      rollingFriction: 0.03,
      maxCrosswind: knots(25),
      flexAllowed: false,
    },
    2: { brakingFriction: 0.1, rollingFriction: 0.05, maxCrosswind: knots(20), flexAllowed: false },
    1: {
      brakingFriction: 0.06,
      rollingFriction: 0.02,
      maxCrosswind: knots(15),
      flexAllowed: false,
    },
  },
  limits: {
    maxTakeoffWeight: A320NEO_WEIGHT_BALANCE.limits.maxTakeoff,
    maxLandingWeight: A320NEO_WEIGHT_BALANCE.limits.maxLanding,
    maxTakeoffTailwind: knots(15),
    maxLandingTailwind: knots(10),
    maxPressureAltitude: feet(9_200),
    maxTemperature: 55,
    minSecondSegmentGradient: 0.024,
    maxFlexReduction: 0.25,
  },
  takeoffTrim: {
    forward: { cg: percentMac(17), trim: trimAngle(3.8) },
    aft: { cg: percentMac(40), trim: trimAngle(-2.5) },
  },
};
