import { percentMac, type AircraftTypeId } from '@remote-cockpit/domain';
import { takeoffTrimFor, type TakeoffConf } from '@remote-cockpit/performance';

/** The takeoff CG the trim is read for, and where it comes from. */
export interface TakeoffCg {
  /** % MAC. */
  readonly cg: number;
  readonly source: string;
}

/** The MCDU PERF TAKE OFF FLAPS/THS entry, and what it was computed from. */
export interface FlapsThs {
  /** e.g. "1/UP0.8"; the THS is "---" without a CG or trim data. */
  readonly value: string;
  readonly note: string;
}

/** The FLAPS lever position the MCDU takes: 1+F is entered as 1. */
const FLAPS_LEVER: Readonly<Record<TakeoffConf, string>> = { '1+F': '1', '2': '2', '3': '3' };

/** A THS setting as the MCDU writes it: "UP1.2", "DN0.5"; 0 is UP0.0. */
export const formatThs = (degrees: number): string =>
  `${degrees < 0 ? 'DN' : 'UP'}${Math.abs(degrees).toFixed(1)}`;

/** FLAPS/THS for the selected flaps and the takeoff CG. */
export function flapsThs(
  conf: TakeoffConf,
  takeoffCg: TakeoffCg | null,
  aircraftType: AircraftTypeId,
): FlapsThs {
  const flaps = FLAPS_LEVER[conf];
  if (!takeoffCg)
    return {
      value: `${flaps}/---`,
      note: 'THS needs the takeoff CG: prepare a loadsheet in W&B, or load the aircraft.',
    };
  const trim = takeoffTrimFor(aircraftType, percentMac(takeoffCg.cg));
  if (trim === null)
    return { value: `${flaps}/---`, note: 'No takeoff trim data for this aircraft.' };
  return {
    value: `${flaps}/${formatThs(trim)}`,
    note: `THS for CG ${takeoffCg.cg.toFixed(1)} % MAC (${takeoffCg.source})`,
  };
}
