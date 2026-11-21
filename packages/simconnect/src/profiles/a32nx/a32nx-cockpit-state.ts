import {
  degreesMagnetic,
  feet,
  feetPerMinute,
  kilohertz,
  knots,
  mach,
  type AutothrustStatus,
  type CockpitState,
  type DoorPosition,
  type EngineModeSelector,
  type EngineRunState,
  type LightPosition,
  type Timestamp,
} from '@remote-cockpit/domain';
import type { SimVarDefinition, SimVarValue } from '../../session';

const lvar = (name: string): SimVarDefinition => ({
  name: `L:${name}`,
  unit: 'number',
  type: 'float64',
});
const simvar = (name: string, unit: string): SimVarDefinition => ({
  name,
  unit,
  type: 'float64',
});

/**
 * Multi-position switches: the A32NX stores the position index, top of the panel first. Shared
 * with the command translation so reads and writes can never disagree.
 */
export const STROBE_POSITIONS = ['on', 'auto', 'off'] as const satisfies readonly LightPosition[];
export const LANDING_POSITIONS = [
  'on',
  'off',
  'retract',
] as const satisfies readonly LightPosition[];
export const NOSE_POSITIONS = [
  'takeoff',
  'taxi',
  'off',
] as const satisfies readonly LightPosition[];
export const NO_SMOKING_POSITIONS = [
  'on',
  'auto',
  'off',
] as const satisfies readonly LightPosition[];
export const EMER_EXIT_POSITIONS = ['on', 'arm', 'off'] as const satisfies readonly LightPosition[];
export const ENG_MODE_POSITIONS = [
  'crank',
  'norm',
  'ignStart',
] as const satisfies readonly EngineModeSelector[];
const ENGINE_STATES = [
  'off',
  'running',
  'starting',
  'starting', // restarting
  'shuttingDown',
] as const satisfies readonly EngineRunState[];
const AUTOTHRUST = ['off', 'armed', 'active'] as const satisfies readonly AutothrustStatus[];

/** Exits as `TOGGLE_AIRCRAFT_EXIT` numbers them (1-based) and `INTERACTIVE POINT OPEN` indexes. */
export const DOOR_EXITS = { main: 1, catering: 4, cargo: 6 } as const;

/**
 * Every variable read for the A32NX flight deck, by key. FlyByWire names (risk R2): verify against
 * the release in `verifiedWith` before bumping the profile version.
 *
 * FCU flags are read twice and OR-ed: the `A32NX_FCU_AFS_DISPLAY_*` / `*_LIGHT_ON` variables
 * documented in fbw-a32nx/docs/a320-simvars.md, and the older names it lists as deprecated. An
 * L-var the installed version does not have reads 0, so either generation works.
 */
export const A32NX_COCKPIT_VARIABLES = [
  // FCU (FR-FD-01/02)
  ['speedSelected', lvar('A32NX_AUTOPILOT_SPEED_SELECTED')],
  ['speedDashes', lvar('A32NX_FCU_SPD_MANAGED_DASHES')],
  ['speedDashesAfs', lvar('A32NX_FCU_AFS_DISPLAY_SPD_MACH_DASHES')],
  ['speedDot', lvar('A32NX_FCU_SPD_MANAGED_DOT')],
  ['speedDotAfs', lvar('A32NX_FCU_AFS_DISPLAY_SPD_MACH_MANAGED')],
  ['speedInMach', simvar('AUTOPILOT MANAGED SPEED IN MACH', 'bool')],
  ['machModeAfs', lvar('A32NX_FCU_AFS_DISPLAY_MACH_MODE')],
  ['headingSelected', lvar('A32NX_AUTOPILOT_HEADING_SELECTED')],
  ['headingDashes', lvar('A32NX_FCU_HDG_MANAGED_DASHES')],
  ['headingDashesAfs', lvar('A32NX_FCU_AFS_DISPLAY_HDG_TRK_DASHES')],
  ['headingDot', lvar('A32NX_FCU_HDG_MANAGED_DOT')],
  ['headingDotAfs', lvar('A32NX_FCU_AFS_DISPLAY_HDG_TRK_MANAGED')],
  ['altitudeSelected', simvar('AUTOPILOT ALTITUDE LOCK VAR:3', 'feet')],
  // What the FCU window shows; 0 when the installed version does not publish it.
  ['altitudeDisplay', lvar('A32NX_FCU_AFS_DISPLAY_ALT_VALUE')],
  ['altitudeManaged', lvar('A32NX_FCU_ALT_MANAGED')],
  ['altitudeManagedAfs', lvar('A32NX_FCU_AFS_DISPLAY_LVL_CH_MANAGED')],
  ['vsSelected', lvar('A32NX_AUTOPILOT_VS_SELECTED')],
  ['vsDashes', lvar('A32NX_FCU_VS_MANAGED')],
  ['vsDashesAfs', lvar('A32NX_FCU_AFS_DISPLAY_VS_FPA_DASHES')],
  ['ap1', lvar('A32NX_AUTOPILOT_1_ACTIVE')],
  ['ap1Light', lvar('A32NX_FCU_AP_1_LIGHT_ON')],
  ['ap2', lvar('A32NX_AUTOPILOT_2_ACTIVE')],
  ['ap2Light', lvar('A32NX_FCU_AP_2_LIGHT_ON')],
  ['autothrust', lvar('A32NX_AUTOTHRUST_STATUS')],
  // No LOC/APPR mode L-var exists: the pushbutton lights are the documented state.
  ['loc', lvar('A32NX_FCU_LOC_LIGHT_ON')],
  ['appr', lvar('A32NX_FCU_APPR_LIGHT_ON')],
  ['exped', lvar('A32NX_FMA_EXPEDITE_MODE')],
  ['expedLight', lvar('A32NX_FCU_EXPED_LIGHT_ON')],
  ['flightDirector', simvar('AUTOPILOT FLIGHT DIRECTOR ACTIVE:1', 'bool')],
  // Lighting (FR-FD-04)
  ['beacon', simvar('LIGHT BEACON', 'bool')],
  ['wing', simvar('LIGHT WING', 'bool')],
  // NAV & LOGO switch: 0 off, 1 system 1, 2 system 2 (a320-simvars.md, Lighting).
  ['nav', lvar('A32NX_LIGHTS_NAV_LOGO')],
  ['runwayTurnoff', simvar('CIRCUIT SWITCH ON:21', 'bool')],
  ['landing', lvar('LIGHTING_LANDING_2')],
  ['nose', lvar('LIGHTING_LANDING_1')],
  ['strobe', lvar('LIGHTING_STROBE_0')],
  ['seatBelts', simvar('CABIN SEATBELTS ALERT SWITCH', 'bool')],
  ['noSmoking', lvar('XMLVAR_SWITCH_OVHD_INTLT_NOSMOKING_Position')],
  ['emerExit', lvar('XMLVAR_SWITCH_OVHD_INTLT_EMEREXIT_Position')],
  // Engines, APU, fire (FR-FD-05)
  ['eng1Master', simvar('FUELSYSTEM VALVE SWITCH:1', 'bool')],
  ['eng2Master', simvar('FUELSYSTEM VALVE SWITCH:2', 'bool')],
  ['eng1State', lvar('A32NX_ENGINE_STATE:1')],
  ['eng2State', lvar('A32NX_ENGINE_STATE:2')],
  ['engMode', lvar('XMLVAR_ENG_MODE_SEL')],
  ['apuMaster', lvar('A32NX_OVHD_APU_MASTER_SW_PB_IS_ON')],
  ['apuStart', lvar('A32NX_OVHD_APU_START_PB_IS_ON')],
  ['apuAvailable', lvar('A32NX_OVHD_APU_START_PB_IS_AVAILABLE')],
  ['apuBleed', lvar('A32NX_OVHD_PNEU_APU_BLEED_PB_IS_ON')],
  ['fireEng1', lvar('A32NX_FIRE_BUTTON_ENG1')],
  ['fireEng2', lvar('A32NX_FIRE_BUTTON_ENG2')],
  ['fireApu', lvar('A32NX_FIRE_BUTTON_APU')],
  // Radios (FR-FD-07)
  ['com1Active', simvar('COM ACTIVE FREQUENCY:1', 'kHz')],
  ['com1Standby', simvar('COM STANDBY FREQUENCY:1', 'kHz')],
  ['com2Active', simvar('COM ACTIVE FREQUENCY:2', 'kHz')],
  ['com2Standby', simvar('COM STANDBY FREQUENCY:2', 'kHz')],
  ['nav1Active', simvar('NAV ACTIVE FREQUENCY:1', 'kHz')],
  ['nav1Standby', simvar('NAV STANDBY FREQUENCY:1', 'kHz')],
  ['nav2Active', simvar('NAV ACTIVE FREQUENCY:2', 'kHz')],
  ['nav2Standby', simvar('NAV STANDBY FREQUENCY:2', 'kHz')],
  ['transponder', simvar('TRANSPONDER CODE:1', 'Bco16')],
  // Ground (FR-FD-08)
  ['parkingBrake', lvar('A32NX_PARK_BRAKE_LEVER_POS')],
  ['doorMain', simvar(`INTERACTIVE POINT OPEN:${String(DOOR_EXITS.main - 1)}`, 'percent over 100')],
  [
    'doorCatering',
    simvar(`INTERACTIVE POINT OPEN:${String(DOOR_EXITS.catering - 1)}`, 'percent over 100'),
  ],
  [
    'doorCargo',
    simvar(`INTERACTIVE POINT OPEN:${String(DOOR_EXITS.cargo - 1)}`, 'percent over 100'),
  ],
] as const;

export type A32nxVariableKey = (typeof A32NX_COCKPIT_VARIABLES)[number][0];
type VariableKey = A32nxVariableKey;

export const A32NX_COCKPIT_SIMVARS: readonly SimVarDefinition[] = A32NX_COCKPIT_VARIABLES.map(
  ([, definition]) => definition,
);

/** Packed BCD (`Bco16`) ↔ four-digit squawk. */
export const decodeSquawk = (bcd: number): string =>
  [12, 8, 4, 0].map((shift) => String((bcd >> shift) & 0xf)).join('');
export const encodeSquawk = (code: string): number =>
  [0, 1, 2, 3].reduce((bcd, index) => (bcd << 4) | Number(code.charAt(index)), 0);

const doorPosition = (ratio: number): DoorPosition =>
  ratio <= 0.01 ? 'closed' : ratio >= 0.99 ? 'open' : 'moving';

function pick<T>(table: readonly T[], value: number): T | null {
  return table[Math.round(value)] ?? null;
}

/** Anti-corruption layer: A32NX variables → domain `CockpitState`. `null` if malformed. */
export function toA32nxCockpitState(
  values: readonly SimVarValue[],
  sampledAt: Timestamp,
): CockpitState | null {
  const raw = new Map<VariableKey, number>();
  for (const [index, [key]] of A32NX_COCKPIT_VARIABLES.entries()) {
    const value = values[index];
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    raw.set(key, value);
  }
  const v = (key: VariableKey): number => raw.get(key) ?? 0;
  const on = (key: VariableKey): boolean => v(key) > 0.5;

  const strobe = pick(STROBE_POSITIONS, v('strobe'));
  const landing = pick(LANDING_POSITIONS, v('landing'));
  const nose = pick(NOSE_POSITIONS, v('nose'));
  const noSmoking = pick(NO_SMOKING_POSITIONS, v('noSmoking'));
  const emerExit = pick(EMER_EXIT_POSITIONS, v('emerExit'));
  const mode = pick(ENG_MODE_POSITIONS, v('engMode'));
  const eng1 = pick(ENGINE_STATES, v('eng1State'));
  const eng2 = pick(ENGINE_STATES, v('eng2State'));
  const autothrust = pick(AUTOTHRUST, v('autothrust'));
  if (!strobe || !landing || !nose || !noSmoking || !emerExit || !mode || !eng1 || !eng2)
    return null;
  if (!autothrust) return null;

  const either = (deprecated: VariableKey, documented: VariableKey): boolean =>
    on(deprecated) || on(documented);
  const inMach = either('speedInMach', 'machModeAfs');
  const speedShown = !either('speedDashes', 'speedDashesAfs');
  const altitude = v('altitudeDisplay') > 0 ? v('altitudeDisplay') : v('altitudeSelected');
  const onOff = (key: VariableKey) => (on(key) ? 'on' : 'off');
  const khz = (key: VariableKey) => kilohertz(Math.round(v(key)));
  return {
    sampledAt,
    autoflight: {
      speedUnit: inMach ? 'mach' : 'kt',
      selectedSpeed: speedShown && !inMach ? knots(Math.round(v('speedSelected'))) : null,
      selectedMach: speedShown && inMach ? mach(Math.round(v('speedSelected') * 100) / 100) : null,
      speedManaged: either('speedDot', 'speedDotAfs'),
      selectedHeading: either('headingDashes', 'headingDashesAfs')
        ? null
        : degreesMagnetic(Math.round(v('headingSelected'))),
      headingManaged: either('headingDot', 'headingDotAfs'),
      selectedAltitude: feet(Math.round(altitude)),
      altitudeManaged: either('altitudeManaged', 'altitudeManagedAfs'),
      selectedVerticalSpeed: either('vsDashes', 'vsDashesAfs')
        ? null
        : feetPerMinute(Math.round(v('vsSelected'))),
      ap1: either('ap1', 'ap1Light'),
      ap2: either('ap2', 'ap2Light'),
      autothrust,
      loc: on('loc'),
      appr: on('appr'),
      exped: either('exped', 'expedLight'),
      flightDirector: on('flightDirector'),
    },
    lighting: {
      beacon: onOff('beacon'),
      wing: onOff('wing'),
      navLogo: onOff('nav'),
      runwayTurnoff: onOff('runwayTurnoff'),
      landing,
      nose,
      strobe,
      seatBelts: onOff('seatBelts'),
      noSmoking,
      emerExit,
    },
    engines: {
      engine1: { master: on('eng1Master'), state: eng1 },
      engine2: { master: on('eng2Master'), state: eng2 },
      mode,
    },
    apu: {
      master: on('apuMaster'),
      startPushed: on('apuStart'),
      available: on('apuAvailable'),
      bleed: on('apuBleed'),
    },
    fire: { eng1: on('fireEng1'), eng2: on('fireEng2'), apu: on('fireApu') },
    radios: {
      com1: { active: khz('com1Active'), standby: khz('com1Standby') },
      com2: { active: khz('com2Active'), standby: khz('com2Standby') },
      nav1: { active: khz('nav1Active'), standby: khz('nav1Standby') },
      nav2: { active: khz('nav2Active'), standby: khz('nav2Standby') },
      transponderCode: decodeSquawk(Math.round(v('transponder'))),
    },
    ground: {
      parkingBrake: on('parkingBrake'),
      doors: {
        main: doorPosition(v('doorMain')),
        catering: doorPosition(v('doorCatering')),
        cargo: doorPosition(v('doorCargo')),
      },
    },
  };
}
