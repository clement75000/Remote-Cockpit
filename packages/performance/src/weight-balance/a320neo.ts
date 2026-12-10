import {
  kilograms,
  meters,
  type Kilograms,
  type Meters,
  METERS_PER_FOOT,
} from '@remote-cockpit/domain';
import { percentMac, type CgEnvelope, type WeightBalanceDefinition } from './definition';

/**
 * Simulator positions are in feet from the model's datum, forward positive (`flight_model.cfg`);
 * balance arms are metres aft of the datum.
 */
const armFromSimFeet = (feetForward: number): Meters => meters(-feetForward * METERS_PER_FOOT);
const lengthFromFeet = (value: number): Meters => meters(value * METERS_PER_FOOT);

/** Jet A in MSFS: 6.7 lb per US gallon. The aircraft reads it as `FUEL WEIGHT PER GALLON`. */
export const JET_A_KG_PER_US_GALLON = 6.7 * 0.45359237;
const gallons = (value: number): Kilograms => kilograms(value * JET_A_KG_PER_US_GALLON);

const envelope = (points: readonly (readonly [number, number])[]): CgEnvelope =>
  points.map(([cg, weight]) => ({ cg: percentMac(cg), weight: kilograms(weight) }));

/**
 * FlyByWire A32NX: Airbus A320-251N, weight variant WV055, 174 economy seats.
 *
 * Facts, not code, from the aircraft as installed (fs2020-master, 2026-11): the station and tank
 * positions and the empty-weight CG of its `flight_model.cfg`, the MAC of its own CG computation
 * (leading edge -5.383 ft, length 13.464 ft), and the design limits and CG envelopes of its
 * `airframe.json5`. Using the simulated aircraft's numbers makes the loadsheet agree with what the
 * aircraft computes and flies; they are not an airline's or Airbus's document (ADR-0017).
 */
export const A320NEO_WEIGHT_BALANCE: WeightBalanceDefinition = {
  aircraftType: 'FBW_A32NX',
  model: 'A320-251N',
  weightVariant: 'WV055',
  mac: { leadingEdgeArm: armFromSimFeet(-5.383), length: lengthFromFeet(13.464) },
  dryOperating: { weight: kilograms(42_500), arm: armFromSimFeet(-9.42) },
  limits: {
    maxZeroFuel: kilograms(64_300),
    maxTakeoff: kilograms(79_000),
    maxLanding: kilograms(67_400),
    maxRamp: kilograms(79_400),
  },
  cabin: [
    { id: 'A', name: 'ROWS 1-6', seats: 36, arm: armFromSimFeet(20.5) },
    { id: 'B', name: 'ROWS 7-13', seats: 42, arm: armFromSimFeet(1.5) },
    { id: 'C', name: 'ROWS 14-21', seats: 48, arm: armFromSimFeet(-16.6) },
    { id: 'D', name: 'ROWS 22-29', seats: 48, arm: armFromSimFeet(-35.6) },
  ],
  holds: [
    {
      id: 'FWD',
      name: 'FWD BAGGAGE/CONTAINER',
      compartment: 'forward',
      maxLoad: kilograms(3_402),
      arm: armFromSimFeet(17.3),
    },
    {
      id: 'AFT_CONT',
      name: 'AFT CONTAINER',
      compartment: 'aft',
      maxLoad: kilograms(2_426),
      arm: armFromSimFeet(-24.1),
    },
    {
      id: 'AFT_BAG',
      name: 'AFT BAGGAGE',
      compartment: 'aft',
      maxLoad: kilograms(2_110),
      arm: armFromSimFeet(-34.1),
    },
    {
      id: 'AFT_BULK',
      name: 'AFT BULK/LOOSE',
      compartment: 'aft',
      maxLoad: kilograms(1_497),
      arm: armFromSimFeet(-42.4),
    },
  ],
  // Refuelling fills the outer cells, then the inner cells, then the centre tank.
  tanks: [
    {
      id: 'L_OUTER',
      name: 'LEFT OUTER',
      capacity: gallons(228),
      fillRank: 0,
      arm: armFromSimFeet(-16.9),
    },
    {
      id: 'R_OUTER',
      name: 'RIGHT OUTER',
      capacity: gallons(228),
      fillRank: 0,
      arm: armFromSimFeet(-16.9),
    },
    {
      id: 'L_INNER',
      name: 'LEFT INNER',
      capacity: gallons(1_816),
      fillRank: 1,
      arm: armFromSimFeet(-8),
    },
    {
      id: 'R_INNER',
      name: 'RIGHT INNER',
      capacity: gallons(1_816),
      fillRank: 1,
      arm: armFromSimFeet(-8),
    },
    {
      id: 'CENTER',
      name: 'CENTER',
      capacity: gallons(2_179),
      fillRank: 2,
      arm: armFromSimFeet(-4.5),
    },
  ],
  envelopes: {
    zeroFuel: envelope([
      [15, 42_500],
      [17, 64_300],
      [39.5, 64_300],
      [37, 50_000],
      [35, 46_000],
      [35, 42_500],
    ]),
    takeoff: envelope([
      [15, 42_500],
      [15, 53_000],
      [17, 63_000],
      [17, 72_000],
      [27, 79_000],
      [36, 79_000],
      [40, 73_500],
      [40, 67_400],
      [37, 50_000],
      [33, 42_500],
    ]),
    landing: envelope([
      [15, 42_500],
      [15, 53_000],
      [17, 63_000],
      [17, 67_400],
      [40, 67_400],
      [37, 50_000],
      [35, 46_000],
      [35, 42_500],
    ]),
  },
  standardMasses: { passenger: kilograms(84), baggage: kilograms(20) },
};
