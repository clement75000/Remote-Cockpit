import type { SimVarValue } from '../session';
import {
  A32NX_COCKPIT_VARIABLES,
  type A32nxVariableKey,
} from '../profiles/a32nx/a32nx-cockpit-state';

/** Raw values of a parked A32NX, engines running (variable → value, A32NX encoding). */
const PARKED: Readonly<Record<A32nxVariableKey, number>> = {
  speedSelected: -1,
  speedDashes: 1,
  speedDashesAfs: 0,
  speedDot: 1,
  speedDotAfs: 0,
  speedInMach: 0,
  machModeAfs: 0,
  headingSelected: 270,
  headingDashes: 0,
  headingDashesAfs: 0,
  headingDot: 0,
  headingDotAfs: 0,
  altitudeSelected: 5000,
  altitudeDisplay: 0,
  altitudeManaged: 0,
  altitudeManagedAfs: 0,
  vsSelected: 0,
  vsDashes: 1,
  vsDashesAfs: 0,
  ap1: 0,
  ap1Light: 0,
  ap2: 0,
  ap2Light: 0,
  autothrust: 0,
  loc: 0,
  appr: 0,
  exped: 0,
  expedLight: 0,
  flightDirector: 1,
  beacon: 1,
  wing: 0,
  nav: 1,
  runwayTurnoff: 0,
  landing: 2,
  nose: 2,
  strobe: 1,
  seatBelts: 1,
  noSmoking: 1,
  emerExit: 1,
  eng1Master: 1,
  eng2Master: 1,
  eng1State: 1,
  eng2State: 1,
  engMode: 1,
  apuMaster: 0,
  apuStart: 0,
  apuAvailable: 0,
  apuBleed: 0,
  fireEng1: 0,
  fireEng2: 0,
  fireApu: 0,
  com1Active: 121_800,
  com1Standby: 118_150,
  com2Active: 121_500,
  com2Standby: 122_800,
  nav1Active: 108_000,
  nav1Standby: 110_300,
  nav2Active: 108_000,
  nav2Standby: 113_850,
  transponder: 0x2000,
  parkingBrake: 1,
  doorMain: 0,
  doorCatering: 0,
  doorCargo: 0,
};

/** A raw A32NX cockpit sample in subscription order, as the simulator would deliver it. */
export function a32nxCockpitValues(
  overrides: Partial<Record<A32nxVariableKey, number>> = {},
): SimVarValue[] {
  return A32NX_COCKPIT_VARIABLES.map(([key]) => overrides[key] ?? PARKED[key]);
}

/** Name of the first cockpit variable: `FakeSimConnectSession.push` addresses it by this name. */
export const A32NX_COCKPIT_FIRST_VARIABLE = A32NX_COCKPIT_VARIABLES[0][1].name;
