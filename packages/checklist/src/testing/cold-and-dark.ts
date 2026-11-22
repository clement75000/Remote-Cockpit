import {
  degreesMagnetic,
  degreesTrue,
  feet,
  feetPerMinute,
  hectopascals,
  kilohertz,
  knots,
  leverAngle,
  percent,
  timestamp,
  trimAngle,
  type CockpitState,
  type PositionState,
} from '@remote-cockpit/domain';
import type { SensingState } from '../predicate';

/** An A320 cold & dark at the gate: everything off, parking brake set. Test fixture. */
export function coldAndDarkCockpit(): CockpitState {
  return {
    sampledAt: timestamp(0),
    autoflight: {
      speedUnit: 'kt',
      selectedSpeed: null,
      selectedMach: null,
      speedManaged: true,
      selectedHeading: degreesMagnetic(0),
      headingManaged: false,
      selectedAltitude: feet(100),
      altitudeManaged: false,
      selectedVerticalSpeed: null,
      ap1: false,
      ap2: false,
      autothrust: 'off',
      loc: false,
      appr: false,
      exped: false,
      flightDirector: false,
      trkFpa: false,
      altitudeIncrement: 1000,
    },
    lighting: {
      beacon: 'off',
      wing: 'off',
      navLogo: 'off',
      runwayTurnoff: 'off',
      landing: 'retract',
      nose: 'off',
      strobe: 'off',
      seatBelts: 'off',
      noSmoking: 'off',
      emerExit: 'off',
    },
    engines: {
      engine1: { master: false, state: 'off' },
      engine2: { master: false, state: 'off' },
      mode: 'norm',
    },
    apu: { master: false, startPushed: false, available: false, bleed: false },
    fire: { eng1: false, eng2: false, apu: false },
    radios: {
      com1: { active: kilohertz(122_800), standby: kilohertz(122_800) },
      com2: { active: kilohertz(122_800), standby: kilohertz(122_800) },
      nav1: { active: kilohertz(108_000), standby: kilohertz(108_000) },
      nav2: { active: kilohertz(108_000), standby: kilohertz(108_000) },
      transponderCode: '2000',
    },
    ground: {
      parkingBrake: true,
      doors: { main: 'open', catering: 'open', cargo: 'open' },
      autobrake: 'off',
      antiskid: true,
      pushback: false,
    },
    overhead: {
      fuelPumps: { l1: false, l2: false, c1: false, c2: false, r1: false, r2: false },
      adirs: { ir1: 'off', ir2: 'off', ir3: 'off' },
      batteries: { bat1: false, bat2: false },
      externalPower: { available: true, on: false },
      crewOxygen: false,
      calls: { mech: false, all: false, fwd: false, aft: false },
      wipers: { left: 'off', right: 'off' },
      antiIce: { wing: false, eng1: false, eng2: false },
      probeWindowHeat: false,
      packs: { pack1: true, pack2: true },
    },
    efis: {
      capt: { baroMode: 'std', baroUnit: 'hPa', baro: null, ls: false, ndMode: 'arc' },
      fo: { baroMode: 'qnh', baroUnit: 'hPa', baro: hectopascals(1013), ls: false, ndMode: 'arc' },
    },
    displays: {
      captPfd: percent(0),
      captNd: percent(0),
      foPfd: percent(0),
      foNd: percent(0),
      ecamUpper: percent(0),
      ecamLower: percent(0),
    },
    flightControls: {
      thrustLevers: { lever1: leverAngle(0), lever2: leverAngle(0) },
      speedbrake: { handle: percent(0), groundSpoilersArmed: false },
      flaps: '0',
      pitchTrim: trimAngle(0),
      rudderTrim: trimAngle(0),
    },
    loading: null,
  };
}

export const parkedPosition = (): PositionState => ({
  position: { lat: 49.0097, lon: 2.5479 },
  altitudeMsl: feet(392),
  heading: degreesTrue(270),
  track: degreesTrue(270),
  groundSpeed: knots(0),
  indicatedAirspeed: knots(0),
  verticalSpeed: feetPerMinute(0),
  onGround: true,
});

/** Cold & dark, with `change` applied to the cockpit. */
export const sensing = (
  change: (cockpit: CockpitState) => CockpitState = (c) => c,
): SensingState => ({
  cockpit: change(coldAndDarkCockpit()),
  position: parkedPosition(),
});
