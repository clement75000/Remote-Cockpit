import {
  degreesMagnetic,
  feet,
  feetPerMinute,
  hectopascals,
  kilohertz,
  knots,
  leverAngle,
  mach,
  percent,
  trimAngle,
  landingGear,
  PITCH_TRIM_RANGE,
  RUDDER_TRIM_LIMIT,
  type AdirsMode,
  type AutobrakeMode,
  type AutothrustStatus,
  type BaroMode,
  type DisplayId,
  type EfisState,
  type FlapsPosition,
  type NdFilter,
  type RadarMode,
  type RadarSys,
  type NdMode,
  type NdRange,
  type NavaidMode,
  type WiperSpeed,
  type CockpitState,
  type DoorPosition,
  type EngineModeSelector,
  type EngineRunState,
  type LightPosition,
  type ManVsDirection,
  type PanelLightId,
  type Timestamp,
  TCAS_MODES,
  TCAS_TRAFFIC,
  TRANSPONDER_MODES,
  PACK_FLOW_POSITIONS,
  X_BLEED_POSITIONS,
  ZONE_TEMP_RANGE,
  celsius,
  type Celsius,
  volts,
  type FirePanelState,
  type LensLights,
  type OverheadIndicatorId,
  type OverheadLights,
  type OverheadPushbuttonId,
  type TugStatus,
} from '@remote-cockpit/domain';
import type { SimVarDefinition, SimVarValue } from '../../session';
import { A32NX_LOADING_VARIABLES, toA32nxLoadingState } from './a32nx-loading';

const lvar = (name: string, epsilon?: number): SimVarDefinition => ({
  name: `L:${name}`,
  unit: 'number',
  type: 'float64',
  ...(epsilon === undefined ? {} : { epsilon }),
});
const simvar = (name: string, unit: string, epsilon?: number): SimVarDefinition => ({
  name,
  unit,
  type: 'float64',
  ...(epsilon === undefined ? {} : { epsilon }),
});

/**
 * Change thresholds for the analog values that drift every frame on their own (engines running,
 * fuel burning). Without them the on-change cockpit block is re-sent at the simulator's frame rate
 * (≈ 280 variables, 30-60 times a second). Values moved only by the pilot (trims, levers, knobs)
 * keep 0: their read-back tolerances are tighter than any useful threshold.
 */
const N1_EPSILON = 0.2; // %
const FUEL_WEIGHT_EPSILON_LB = 10;
const FUEL_LINE_EPSILON_PSI = 0.5; // pump FAULT threshold is 6 psi
const VOLTS_EPSILON = 0.05;

/** `PUSHBACK STATE`: 3 = no pushback; anything else = the tug is pushing. */
const pushbackActive = (state: number | undefined): boolean =>
  state !== undefined && Math.round(state) !== 3;

/**
 * The tug as the FBW flyPad sees it: called (pushback state below 3), then driving up until
 * `PUSHBACK ATTACHED` agrees with the NW STRG DISC memo, which the A32NX raises once the tug holds
 * the nose wheel. Released, it drives away the same way.
 */
export function tugStatus(pushing: boolean, attached: boolean, nwStrgDisc: boolean): TugStatus {
  if (attached !== nwStrgDisc) return 'inTransit';
  return pushing && attached ? 'attached' : 'none';
}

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
/** `A32NX_LIGHTS_NAV_LOGO`: 0 off, 1 system 1, 2 system 2. */
export const NAV_LOGO_POSITIONS = [
  'off',
  'sys1',
  'sys2',
] as const satisfies readonly LightPosition[];
/** `A32NX_FLAPS_HANDLE_INDEX`: 0 … 4 (FULL). */
export const FLAPS_HANDLE = [
  '0',
  '1',
  '2',
  '3',
  'full',
] as const satisfies readonly FlapsPosition[];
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

/** `A32NX_AUTOBRAKES_ARMED_MODE`: 0 = DISARM, 1 = LO, 2 = MED, 3 = MAX. */
export const AUTOBRAKE_MODES = [
  'off',
  'lo',
  'med',
  'max',
] as const satisfies readonly AutobrakeMode[];
/** ADIRS mode selector knobs: 0 = OFF, 1 = NAV, 2 = ATT. */
export const ADIRS_MODES = ['off', 'nav', 'att'] as const satisfies readonly AdirsMode[];
/** `A32NX_FCU_EFIS_x_EFIS_MODE`: 0 = ROSE LS … 4 = PLAN. */
export const ND_MODE_POSITIONS = [
  'roseLs',
  'roseVor',
  'roseNav',
  'arc',
  'plan',
] as const satisfies readonly NdMode[];
/** `A32NX_FCU_EFIS_x_EFIS_RANGE`: 0 = 10 NM … 5 = 320 NM. */
export const ND_RANGE_POSITIONS = [10, 20, 40, 80, 160, 320] as const satisfies readonly NdRange[];
/** `A32NX_FCU_EFIS_x_NAVAID_n_MODE`: 0 = OFF, 1 = ADF, 2 = VOR. */
export const NAVAID_POSITIONS = ['off', 'adf', 'vor'] as const satisfies readonly NavaidMode[];
/** `XMLVAR_A320_WEATHERRADAR_SYS`: 0 = SYS 1, 1 = OFF, 2 = SYS 2. */
export const RADAR_SYS_POSITIONS = ['sys1', 'off', 'sys2'] as const satisfies readonly RadarSys[];
/** `XMLVAR_A320_WEATHERRADAR_MODE`: 0 = WX, 1 = WX+T, 2 = TURB, 3 = MAP. */
export const RADAR_MODE_POSITIONS = [
  'wx',
  'wxT',
  'turb',
  'map',
] as const satisfies readonly RadarMode[];
/** CSTR / WPT / VOR.D / NDB with the FCU's button name (`A32NX_FCU_EFIS_x_<NAME>_LIGHT_ON`, `A32NX.FCU_EFIS_x_<NAME>_PUSH`). */
export const ND_FILTER_BUTTONS = {
  cstr: 'CSTR',
  wpt: 'WPT',
  vord: 'VORD',
  ndb: 'NDB',
} as const satisfies Readonly<Record<Exclude<NdFilter, 'none'>, string>>;
/** `A32NX_FCU_EFIS_x_DISPLAY_BARO_MODE`. */
const BARO_MODES = ['std', 'qnh', 'qfe'] as const satisfies readonly BaroMode[];
/** `A32NX_FCU_EFIS_x_DISPLAY_BARO_VALUE_MODE`: what the baro window shows (1 = hPa). */
const BARO_VALUE_STD = 0;
const BARO_VALUE_INHG = 2;
export const HPA_PER_INHG = 33.8639;

/** FUEL panel: tank pumps are `FUELSYSTEM PUMP SWITCH:n`, the centre tank transfer valves `VALVE`. */
export const FUEL_TANK_PUMPS = { l1: 2, l2: 5, r1: 3, r2: 6 } as const;
export const FUEL_CENTRE_VALVES = { c1: 9, c2: 10 } as const;
/** Fuel line read by each tank pump's FAULT legend (A320_NEO_INTERIOR.xml, FUEL_LINE). */
export const FUEL_PUMP_LINES = { l1: 7, l2: 9, r1: 8, r2: 10 } as const;
/** FUEL X FEED: `FUELSYSTEM VALVE:3` (A32NX_Interior_Misc.xml, FBW_Airbus_Fuel_Crossfeed). */
export const FUEL_CROSSFEED_VALVE = 3;
/** Wiper selectors are electrical circuits; the power setting is the speed (75 = SLOW). */
export const WIPER_CIRCUITS = { left: 77, right: 80 } as const;
export const WIPER_POWER = { slow: 75, fast: 100 } as const;
/** Display brightness knobs: `LIGHT POTENTIOMETER:n`. */
export const DISPLAY_POTENTIOMETERS: Readonly<Record<DisplayId, number>> = {
  captPfd: 88,
  captNd: 89,
  foPfd: 90,
  foNd: 91,
  ecamUpper: 92,
  ecamLower: 93,
};

const pot = (display: DisplayId) =>
  simvar(`LIGHT POTENTIOMETER:${String(DISPLAY_POTENTIOMETERS[display])}`, 'percent');

/** Panel lighting knobs: `LIGHT POTENTIOMETER:n` (A320_NEO_INTERIOR.xml, LIGHTING). */
export const PANEL_LIGHT_POTENTIOMETERS: Readonly<Record<PanelLightId, number>> = {
  floodMainPanel: 83,
  integMainPanel: 85,
  floodPedestal: 76,
  ovhdInteg: 86,
};
const panelPot = (light: PanelLightId) =>
  simvar(`LIGHT POTENTIOMETER:${String(PANEL_LIGHT_POTENTIOMETERS[light])}`, 'percent');

/** INT LT DOME: cabin light 1 on, potentiometer 7 at 100 (BRT), 20 (DIM) or 0 (OFF). */
export const DOME_POTENTIOMETER = 7;
export const DOME_LEVELS = { off: 0, dim: 20, brt: 100 } as const;
/** `A32NX_OVHD_INTLT_ANN`: 0 TEST, 1 BRT, 2 DIM. */
export const ANN_LT_POSITIONS = ['test', 'brt', 'dim'] as const satisfies readonly LightPosition[];

/**
 * CABIN PRESS LDG ELEV knob: `XMLVAR_KNOB_OVHD_CABINPRESS_LDGELEV` 0 = AUTO, 2 … 18 = -2000 …
 * 14000 ft; the aircraft copies (knob - 4) × 1000 into `A32NX_OVHD_PRESS_LDG_ELEV_KNOB`.
 */
export const LDG_ELEV_KNOB_AUTO = 0;
export const LDG_ELEV_KNOB_OFFSET = 4;
/** `A32NX_OVHD_PRESS_MAN_VS_CTL_SWITCH`: 0 UP, 1 neutral, 2 DN. */
export const MAN_VS_POSITIONS = { up: 0, neutral: 1, dn: 2 } as const;
const manVs = (value: number): ManVsDirection | null => {
  const position = Math.round(value);
  return position === MAN_VS_POSITIONS.up ? 'up' : position === MAN_VS_POSITIONS.dn ? 'dn' : null;
};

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
  // HDG-V/S / TRK-FPA pushbutton and the ALT knob increment selector (docs/architecture/17 §8.2.4).
  ['trkFpa', lvar('A32NX_TRK_FPA_MODE_ACTIVE')],
  // The installed FBW build stores the selector as a bool (1 = 1000 ft); the old
  // XMLVAR_AUTOPILOT_ALTITUDE_INCREMENT is no longer updated.
  ['altIncrement1000', lvar('A32NX_FCU_ALT_INCREMENT_1000')],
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
  ['stbyCompass', lvar('A32NX_STBY_COMPASS_LIGHT_TOGGLE')],
  ['domeOn', simvar('LIGHT CABIN:1', 'bool')],
  ['domeLevel', simvar(`LIGHT POTENTIOMETER:${String(DOME_POTENTIOMETER)}`, 'percent')],
  ['annLt', lvar('A32NX_OVHD_INTLT_ANN')],
  // Engines, APU, fire (FR-FD-05)
  ['eng1Master', simvar('FUELSYSTEM VALVE SWITCH:1', 'bool')],
  ['eng2Master', simvar('FUELSYSTEM VALVE SWITCH:2', 'bool')],
  ['eng1State', lvar('A32NX_ENGINE_STATE:1')],
  ['eng2State', lvar('A32NX_ENGINE_STATE:2')],
  ['eng1N1', lvar('A32NX_ENGINE_N1:1', N1_EPSILON)],
  ['eng2N1', lvar('A32NX_ENGINE_N1:2', N1_EPSILON)],
  ['engMode', lvar('XMLVAR_ENG_MODE_SEL')],
  ['apuMaster', lvar('A32NX_OVHD_APU_MASTER_SW_PB_IS_ON')],
  ['apuStart', lvar('A32NX_OVHD_APU_START_PB_IS_ON')],
  ['apuAvailable', lvar('A32NX_OVHD_APU_START_PB_IS_AVAILABLE')],
  ['apuBleed', lvar('A32NX_OVHD_PNEU_APU_BLEED_PB_IS_ON')],
  ['fireEng1', lvar('A32NX_FIRE_BUTTON_ENG1')],
  ['fireEng2', lvar('A32NX_FIRE_BUTTON_ENG2')],
  ['fireApu', lvar('A32NX_FIRE_BUTTON_APU')],
  // FIRE panel (A32NX_Interior_Fire.xml): guards, bottles, TEST, and the fire itself.
  ['fireGuardEng1', lvar('A32NX_FIRE_GUARD_ENG1')],
  ['fireGuardEng2', lvar('A32NX_FIRE_GUARD_ENG2')],
  ['fireGuardApu', lvar('A32NX_FIRE_GUARD_APU')],
  ['fireTestEng1', lvar('A32NX_FIRE_TEST_ENG1')],
  ['fireTestEng2', lvar('A32NX_FIRE_TEST_ENG2')],
  ['fireTestApu', lvar('A32NX_FIRE_TEST_APU')],
  ['eng1Agent1', lvar('A32NX_FIRE_ENG1_AGENT1_Discharge')],
  ['eng1Agent2', lvar('A32NX_FIRE_ENG1_AGENT2_Discharge')],
  ['apuAgent', lvar('A32NX_FIRE_APU_AGENT1_Discharge')],
  ['eng2Agent1', lvar('A32NX_FIRE_ENG2_AGENT1_Discharge')],
  ['eng2Agent2', lvar('A32NX_FIRE_ENG2_AGENT2_Discharge')],
  ['eng1OnFire', simvar('ENG ON FIRE:1', 'bool')],
  ['eng2OnFire', simvar('ENG ON FIRE:2', 'bool')],
  ['apuOnFire', simvar('APU ON FIRE DETECTED', 'bool')],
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
  // ATC / TCAS panel (A32NX_Interior_ATC.xml)
  ['xpdrMode', lvar('A32NX_TRANSPONDER_MODE')],
  ['xpdrSystem', lvar('A32NX_TRANSPONDER_SYSTEM')],
  ['xpdrAltRptg', lvar('A32NX_SWITCH_ATC_ALT')],
  ['xpdrIdent', simvar('TRANSPONDER IDENT:1', 'bool')],
  ['tcasMode', lvar('A32NX_SWITCH_TCAS_Position')],
  ['tcasTraffic', lvar('A32NX_SWITCH_TCAS_Traffic_Position')],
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
  ['autobrake', lvar('A32NX_AUTOBRAKES_ARMED_MODE')],
  ['antiskid', simvar('ANTISKID BRAKES ACTIVE', 'bool')],
  // 0 straight, 1 left, 2 right while pushing; 3 = no pushback.
  ['pushback', simvar('PUSHBACK STATE', 'enum')],
  ['pushbackAttached', simvar('PUSHBACK ATTACHED', 'bool')],
  ['nwStrgDisc', lvar('A32NX_HYD_NW_STRG_DISC_ECAM_MEMO')],
  ['pushbackSystem', lvar('A32NX_PUSHBACK_SYSTEM_ENABLED')],
  ['tugSpeedFactor', lvar('A32NX_PUSHBACK_SPD_FACTOR')],
  ['tugSteerFactor', lvar('A32NX_PUSHBACK_HDG_FACTOR')],
  // Overhead panel
  ['fuelL1', simvar(`FUELSYSTEM PUMP SWITCH:${String(FUEL_TANK_PUMPS.l1)}`, 'number')],
  ['fuelL2', simvar(`FUELSYSTEM PUMP SWITCH:${String(FUEL_TANK_PUMPS.l2)}`, 'number')],
  ['fuelC1', simvar(`FUELSYSTEM VALVE SWITCH:${String(FUEL_CENTRE_VALVES.c1)}`, 'bool')],
  ['fuelC2', simvar(`FUELSYSTEM VALVE SWITCH:${String(FUEL_CENTRE_VALVES.c2)}`, 'bool')],
  ['fuelR1', simvar(`FUELSYSTEM PUMP SWITCH:${String(FUEL_TANK_PUMPS.r1)}`, 'number')],
  ['fuelR2', simvar(`FUELSYSTEM PUMP SWITCH:${String(FUEL_TANK_PUMPS.r2)}`, 'number')],
  ['fuelXfeed', simvar(`FUELSYSTEM VALVE SWITCH:${String(FUEL_CROSSFEED_VALVE)}`, 'bool')],
  ['adirs1', lvar('A32NX_OVHD_ADIRS_IR_1_MODE_SELECTOR_KNOB')],
  ['adirs2', lvar('A32NX_OVHD_ADIRS_IR_2_MODE_SELECTOR_KNOB')],
  ['adirs3', lvar('A32NX_OVHD_ADIRS_IR_3_MODE_SELECTOR_KNOB')],
  ['bat1', lvar('A32NX_OVHD_ELEC_BAT_1_PB_IS_AUTO')],
  ['bat2', lvar('A32NX_OVHD_ELEC_BAT_2_PB_IS_AUTO')],
  ['bat1Volts', lvar('A32NX_ELEC_BAT_1_POTENTIAL', VOLTS_EPSILON)],
  // Pushbutton lens lights (ModelBehaviorDefs/A32NX/Airbus.xml, FBW_Push_Toggle): ANN LT on TEST
  // (0) with DC 2 powered lights every legend; each legend also needs its own bus.
  ['dc2Powered', lvar('A32NX_ELEC_DC_2_BUS_IS_POWERED')],
  ['dcBatPowered', lvar('A32NX_ELEC_DC_BAT_BUS_IS_POWERED')],
  ['acEssShedPowered', lvar('A32NX_ELEC_AC_ESS_SHED_BUS_IS_POWERED')],
  ['acStatInvPowered', lvar('A32NX_ELEC_AC_STAT_INV_BUS_IS_POWERED')],
  ['ac1Powered', lvar('A32NX_ELEC_AC_1_BUS_IS_POWERED')],
  ['pack1Fault', lvar('A32NX_OVHD_COND_PACK_1_PB_HAS_FAULT')],
  ['pressModeSelFault', lvar('A32NX_OVHD_PRESS_MODE_SEL_PB_HAS_FAULT')],
  // ELEC / HYD / fuel MODE SEL pushbuttons (A320_NEO_INTERIOR.xml and their templates).
  ['gen1', simvar('GENERAL ENG MASTER ALTERNATOR:1', 'bool')],
  ['gen2', simvar('GENERAL ENG MASTER ALTERNATOR:2', 'bool')],
  ['apuGen', simvar('APU GENERATOR SWITCH:1', 'bool')],
  ['busTie', lvar('A32NX_OVHD_ELEC_BUS_TIE_PB_IS_AUTO')],
  ['acEssFeed', lvar('A32NX_OVHD_ELEC_AC_ESS_FEED_PB_IS_NORMAL')],
  ['commercial', lvar('A32NX_OVHD_ELEC_COMMERCIAL_PB_IS_ON')],
  ['galyCab', lvar('A32NX_OVHD_ELEC_GALY_AND_CAB_PB_IS_AUTO')],
  ['hydEng1Pump', lvar('A32NX_OVHD_HYD_ENG_1_PUMP_PB_IS_AUTO')],
  ['hydEng2Pump', lvar('A32NX_OVHD_HYD_ENG_2_PUMP_PB_IS_AUTO')],
  ['hydBlueElecPump', lvar('A32NX_OVHD_HYD_EPUMPB_PB_IS_AUTO')],
  ['hydYellowElecPump', lvar('A32NX_OVHD_HYD_EPUMPY_PB_IS_AUTO')],
  ['hydPtu', lvar('A32NX_OVHD_HYD_PTU_PB_IS_AUTO')],
  ['fuelModeSelManual', lvar('A32NX_OVHD_FUEL_MODESEL_MANUAL')],
  // ADIRS IR / ADR pushbuttons (FBW_Airbus_ADIRS_IR_/ADR_Button) and the ON BAT light.
  ['adirsIr1', lvar('A32NX_OVHD_ADIRS_IR_1_PB_IS_ON')],
  ['adirsIr1Fault', lvar('A32NX_OVHD_ADIRS_IR_1_PB_HAS_FAULT')],
  ['adirsAdr1', lvar('A32NX_OVHD_ADIRS_ADR_1_PB_IS_ON')],
  ['adirsAdr1Fault', lvar('A32NX_OVHD_ADIRS_ADR_1_PB_HAS_FAULT')],
  ['adirsIr2', lvar('A32NX_OVHD_ADIRS_IR_2_PB_IS_ON')],
  ['adirsIr2Fault', lvar('A32NX_OVHD_ADIRS_IR_2_PB_HAS_FAULT')],
  ['adirsAdr2', lvar('A32NX_OVHD_ADIRS_ADR_2_PB_IS_ON')],
  ['adirsAdr2Fault', lvar('A32NX_OVHD_ADIRS_ADR_2_PB_HAS_FAULT')],
  ['adirsIr3', lvar('A32NX_OVHD_ADIRS_IR_3_PB_IS_ON')],
  ['adirsIr3Fault', lvar('A32NX_OVHD_ADIRS_IR_3_PB_HAS_FAULT')],
  ['adirsAdr3', lvar('A32NX_OVHD_ADIRS_ADR_3_PB_IS_ON')],
  ['adirsAdr3Fault', lvar('A32NX_OVHD_ADIRS_ADR_3_PB_HAS_FAULT')],
  ['adirsOnBat', lvar('A32NX_OVHD_ADIRS_ON_BAT_IS_ILLUMINATED')],
  // AIR COND pushbuttons (FBW_Airbus_Engine_/APU_Bleed_Switch, HOT AIR, RAM AIR).
  ['engBleed1', lvar('A32NX_OVHD_PNEU_ENG_1_BLEED_PB_IS_AUTO')],
  ['engBleed1Fault', lvar('A32NX_OVHD_PNEU_ENG_1_BLEED_PB_HAS_FAULT')],
  ['engBleed2', lvar('A32NX_OVHD_PNEU_ENG_2_BLEED_PB_IS_AUTO')],
  ['engBleed2Fault', lvar('A32NX_OVHD_PNEU_ENG_2_BLEED_PB_HAS_FAULT')],
  ['apuBleedFault', lvar('A32NX_OVHD_PNEU_APU_BLEED_PB_HAS_FAULT')],
  ['hotAir', lvar('A32NX_OVHD_COND_HOT_AIR_PB_IS_ON')],
  ['hotAirFault', lvar('A32NX_OVHD_COND_HOT_AIR_PB_HAS_FAULT')],
  ['ramAir', lvar('A32NX_AIRCOND_RAMAIR_TOGGLE')],
  ['ramAirFault', lvar('A32NX_AIRCOND_RAMAIR_FAULT')],
  // AIR COND knobs: 3-position selectors (A32NX_AIRBUS_PACK_SELECTOR_TEMPLATE) and the zone
  // temperature knobs, 0-300 for COLD 18 °C to HOT 30 °C (FBW_AIRLINER_Aircond_Knob_SubTemplate).
  ['packFlow', lvar('A32NX_KNOB_OVHD_AIRCOND_PACKFLOW_Position')],
  ['xBleed', lvar('A32NX_KNOB_OVHD_AIRCOND_XBLEED_Position')],
  ['zoneCockpit', lvar('A32NX_OVHD_COND_CKPT_SELECTOR_KNOB')],
  ['zoneFwdCabin', lvar('A32NX_OVHD_COND_FWD_SELECTOR_KNOB')],
  ['zoneAftCabin', lvar('A32NX_OVHD_COND_AFT_SELECTOR_KNOB')],
  ['gen1Fault', lvar('A32NX_OVHD_ELEC_ENG_GEN_1_PB_HAS_FAULT')],
  ['gen2Fault', lvar('A32NX_OVHD_ELEC_ENG_GEN_2_PB_HAS_FAULT')],
  ['apuGenFault', lvar('A32NX_OVHD_ELEC_APU_GEN_PB_HAS_FAULT')],
  ['acEssFeedFault', lvar('A32NX_OVHD_ELEC_AC_ESS_FEED_PB_HAS_FAULT')],
  ['galyCabFault', lvar('A32NX_OVHD_ELEC_GALY_AND_CAB_PB_HAS_FAULT')],
  ['idg1Fault', lvar('A32NX_OVHD_ELEC_IDG_1_PB_HAS_FAULT')],
  ['idg2Fault', lvar('A32NX_OVHD_ELEC_IDG_2_PB_HAS_FAULT')],
  ['hydEng1PumpFault', lvar('A32NX_OVHD_HYD_ENG_1_PUMP_PB_HAS_FAULT')],
  ['hydEng2PumpFault', lvar('A32NX_OVHD_HYD_ENG_2_PUMP_PB_HAS_FAULT')],
  ['hydBlueElecPumpFault', lvar('A32NX_OVHD_HYD_EPUMPB_PB_HAS_FAULT')],
  ['hydYellowElecPumpFault', lvar('A32NX_OVHD_HYD_EPUMPY_PB_HAS_FAULT')],
  ['hydPtuFault', lvar('A32NX_OVHD_HYD_PTU_PB_HAS_FAULT')],
  // Fuel MODE SEL FAULT: centre tank > 550 lb while a wing tank is < 11 000 lb.
  ['fuelTankCentreLb', simvar('FUELSYSTEM TANK WEIGHT:1', 'pound', FUEL_WEIGHT_EPSILON_LB)],
  ['fuelTankLeftLb', simvar('FUELSYSTEM TANK WEIGHT:2', 'pound', FUEL_WEIGHT_EPSILON_LB)],
  ['fuelTankRightLb', simvar('FUELSYSTEM TANK WEIGHT:3', 'pound', FUEL_WEIGHT_EPSILON_LB)],
  ['pack2Fault', lvar('A32NX_OVHD_COND_PACK_2_PB_HAS_FAULT')],
  ['wingAntiIceFault', lvar('A32NX_PNEU_WING_ANTI_ICE_HAS_FAULT')],
  ['wingAntiIceSelected', lvar('A32NX_PNEU_WING_ANTI_ICE_SYSTEM_SELECTED')],
  ['ac2Powered', lvar('A32NX_ELEC_AC_2_BUS_IS_POWERED')],
  // Tank pump FAULT: pump on and its line under 6 psi (FUEL_LINE in A320_NEO_INTERIOR.xml).
  [
    'fuelLineL1',
    simvar(
      `FUELSYSTEM LINE FUEL PRESSURE:${String(FUEL_PUMP_LINES.l1)}`,
      'psi',
      FUEL_LINE_EPSILON_PSI,
    ),
  ],
  [
    'fuelLineL2',
    simvar(
      `FUELSYSTEM LINE FUEL PRESSURE:${String(FUEL_PUMP_LINES.l2)}`,
      'psi',
      FUEL_LINE_EPSILON_PSI,
    ),
  ],
  [
    'fuelLineR1',
    simvar(
      `FUELSYSTEM LINE FUEL PRESSURE:${String(FUEL_PUMP_LINES.r1)}`,
      'psi',
      FUEL_LINE_EPSILON_PSI,
    ),
  ],
  [
    'fuelLineR2',
    simvar(
      `FUELSYSTEM LINE FUEL PRESSURE:${String(FUEL_PUMP_LINES.r2)}`,
      'psi',
      FUEL_LINE_EPSILON_PSI,
    ),
  ],
  ['bat1Fault', lvar('A32NX_OVHD_ELEC_BAT_1_PB_HAS_FAULT')],
  ['bat2Fault', lvar('A32NX_OVHD_ELEC_BAT_2_PB_HAS_FAULT')],
  ['fuelXfeedOpen', simvar(`FUELSYSTEM VALVE OPEN:${String(FUEL_CROSSFEED_VALVE)}`, 'bool')],
  ['bat2Volts', lvar('A32NX_ELEC_BAT_2_POTENTIAL', VOLTS_EPSILON)],
  ['extPwrAvailable', lvar('A32NX_EXT_PWR_AVAIL:1')],
  ['extPwrOn', lvar('A32NX_OVHD_ELEC_EXT_PWR_PB_IS_ON')],
  // 1 = pushbutton out (OFF light): no oxygen to the crew masks.
  ['crewOxygenOff', lvar('PUSH_OVHD_OXYGEN_CREW')],
  ['callMech', lvar('PUSH_OVHD_CALLS_MECH')],
  ['callAll', lvar('PUSH_OVHD_CALLS_ALL')],
  ['callFwd', lvar('PUSH_OVHD_CALLS_FWD')],
  ['callAft', lvar('PUSH_OVHD_CALLS_AFT')],
  ['wiperLeftOn', simvar(`CIRCUIT SWITCH ON:${String(WIPER_CIRCUITS.left)}`, 'bool')],
  ['wiperLeftPower', simvar(`CIRCUIT POWER SETTING:${String(WIPER_CIRCUITS.left)}`, 'percent')],
  ['wiperRightOn', simvar(`CIRCUIT SWITCH ON:${String(WIPER_CIRCUITS.right)}`, 'bool')],
  ['wiperRightPower', simvar(`CIRCUIT POWER SETTING:${String(WIPER_CIRCUITS.right)}`, 'percent')],
  ['antiIceWing', lvar('A32NX_BUTTON_OVHD_ANTI_ICE_WING_POSITION')],
  ['antiIceEng1', lvar('A32NX_BUTTON_OVHD_ANTI_ICE_ENG_1_POSITION')],
  ['antiIceEng2', lvar('A32NX_BUTTON_OVHD_ANTI_ICE_ENG_2_POSITION')],
  ['probeWindowHeat', lvar('A32NX_MAN_PITOT_HEAT')],
  ['pack1', lvar('A32NX_OVHD_COND_PACK_1_PB_IS_ON')],
  ['pack2', lvar('A32NX_OVHD_COND_PACK_2_PB_IS_ON')],
  // CABIN PRESS
  ['pressModeSelAuto', lvar('A32NX_OVHD_PRESS_MODE_SEL_PB_IS_AUTO')],
  ['pressLdgElevKnob', lvar('XMLVAR_KNOB_OVHD_CABINPRESS_LDGELEV')],
  ['pressManVs', lvar('A32NX_OVHD_PRESS_MAN_VS_CTL_SWITCH')],
  ['pressDitching', lvar('A32NX_OVHD_PRESS_DITCHING_PB_IS_ON')],
  // Simulator weather: the QNH the simulator's "set altimeter" key (B) would set
  ['seaLevelPressure', simvar('SEA LEVEL PRESSURE', 'millibars', 0.1)],
  // EFIS control panels (L = captain, R = first officer)
  ['efisLBaroMode', lvar('A32NX_FCU_EFIS_L_DISPLAY_BARO_MODE')],
  ['efisLBaroValueMode', lvar('A32NX_FCU_EFIS_L_DISPLAY_BARO_VALUE_MODE')],
  ['efisLBaroValue', lvar('A32NX_FCU_EFIS_L_DISPLAY_BARO_VALUE')],
  ['efisLInHg', lvar('A32NX_FCU_EFIS_L_BARO_IS_INHG')],
  ['efisLLs', lvar('A32NX_FCU_EFIS_L_LS_LIGHT_ON')],
  ['efisLNdMode', lvar('A32NX_FCU_EFIS_L_EFIS_MODE')],
  ['efisLCstr', lvar('A32NX_FCU_EFIS_L_CSTR_LIGHT_ON')],
  ['efisLWpt', lvar('A32NX_FCU_EFIS_L_WPT_LIGHT_ON')],
  ['efisLVord', lvar('A32NX_FCU_EFIS_L_VORD_LIGHT_ON')],
  ['efisLNdb', lvar('A32NX_FCU_EFIS_L_NDB_LIGHT_ON')],
  ['efisLArpt', lvar('A32NX_FCU_EFIS_L_ARPT_LIGHT_ON')],
  ['efisLOption', lvar('A32NX_EFIS_L_OPTION')],
  ['efisLTerr', lvar('A32NX_EFIS_TERR_L_ACTIVE')],
  ['efisLRange', lvar('A32NX_FCU_EFIS_L_EFIS_RANGE')],
  ['efisLNavaid1', lvar('A32NX_FCU_EFIS_L_NAVAID_1_MODE')],
  ['efisLNavaid2', lvar('A32NX_FCU_EFIS_L_NAVAID_2_MODE')],
  ['efisRBaroMode', lvar('A32NX_FCU_EFIS_R_DISPLAY_BARO_MODE')],
  ['efisRBaroValueMode', lvar('A32NX_FCU_EFIS_R_DISPLAY_BARO_VALUE_MODE')],
  ['efisRBaroValue', lvar('A32NX_FCU_EFIS_R_DISPLAY_BARO_VALUE')],
  ['efisRInHg', lvar('A32NX_FCU_EFIS_R_BARO_IS_INHG')],
  ['efisRLs', lvar('A32NX_FCU_EFIS_R_LS_LIGHT_ON')],
  ['efisRNdMode', lvar('A32NX_FCU_EFIS_R_EFIS_MODE')],
  ['efisRCstr', lvar('A32NX_FCU_EFIS_R_CSTR_LIGHT_ON')],
  ['efisRWpt', lvar('A32NX_FCU_EFIS_R_WPT_LIGHT_ON')],
  ['efisRVord', lvar('A32NX_FCU_EFIS_R_VORD_LIGHT_ON')],
  ['efisRNdb', lvar('A32NX_FCU_EFIS_R_NDB_LIGHT_ON')],
  ['efisRArpt', lvar('A32NX_FCU_EFIS_R_ARPT_LIGHT_ON')],
  ['efisROption', lvar('A32NX_EFIS_R_OPTION')],
  ['efisRTerr', lvar('A32NX_EFIS_TERR_R_ACTIVE')],
  ['efisRRange', lvar('A32NX_FCU_EFIS_R_EFIS_RANGE')],
  ['efisRNavaid1', lvar('A32NX_FCU_EFIS_R_NAVAID_1_MODE')],
  ['efisRNavaid2', lvar('A32NX_FCU_EFIS_R_NAVAID_2_MODE')],
  // Weather radar panel
  ['radarSys', lvar('XMLVAR_A320_WEATHERRADAR_SYS')],
  ['radarMode', lvar('XMLVAR_A320_WEATHERRADAR_MODE')],
  ['radarGcs', lvar('A32NX_RADAR_GCS_AUTO')],
  ['radarMultiscan', lvar('A32NX_RADAR_MULTISCAN_AUTO')],
  ['radarPws', lvar('A32NX_SWITCH_RADAR_PWS_POSITION')],
  // Display brightness
  ['brtCaptPfd', pot('captPfd')],
  ['brtCaptNd', pot('captNd')],
  ['brtFoPfd', pot('foPfd')],
  ['brtFoNd', pot('foNd')],
  ['brtEcamUpper', pot('ecamUpper')],
  ['brtEcamLower', pot('ecamLower')],
  // Panel lighting
  ['floodMainPanel', panelPot('floodMainPanel')],
  ['integMainPanel', panelPot('integMainPanel')],
  ['floodPedestal', panelPot('floodPedestal')],
  ['ovhdInteg', panelPot('ovhdInteg')],
  // ECAM control panel key lights: their brightness, 0 when off (FBW SystemsHost, LitEcpKey).
  ['ecpEng', lvar('A32NX_ECP_LIGHT_ENG')],
  ['ecpBleed', lvar('A32NX_ECP_LIGHT_BLEED')],
  ['ecpPress', lvar('A32NX_ECP_LIGHT_PRESS')],
  ['ecpElec', lvar('A32NX_ECP_LIGHT_ELEC')],
  ['ecpHyd', lvar('A32NX_ECP_LIGHT_HYD')],
  ['ecpFuel', lvar('A32NX_ECP_LIGHT_FUEL')],
  ['ecpApu', lvar('A32NX_ECP_LIGHT_APU')],
  ['ecpCond', lvar('A32NX_ECP_LIGHT_COND')],
  ['ecpDoor', lvar('A32NX_ECP_LIGHT_DOOR')],
  ['ecpWheel', lvar('A32NX_ECP_LIGHT_BRAKES')],
  ['ecpFctl', lvar('A32NX_ECP_LIGHT_FLT_CTL')],
  ['ecpSts', lvar('A32NX_ECP_LIGHT_STS')],
  ['ecpClr', lvar('A32NX_ECP_LIGHT_CLR_1')],
  // T.O CONFIG NORMAL memo: set by the FWS once a T.O CONFIG test passes (FBW SystemsHost).
  ['toConfigNormal', lvar('A32NX_TO_CONFIG_NORMAL')],
  // Glareshield attention getters, lit by the FWS (FBW PseudoFWC) on both sides together.
  ['masterWarning', lvar('A32NX_MASTER_WARNING')],
  ['masterCaution', lvar('A32NX_MASTER_CAUTION')],
  // Flight controls (pedestal)
  ['tla1', lvar('A32NX_AUTOTHRUST_TLA:1')],
  ['tla2', lvar('A32NX_AUTOTHRUST_TLA:2')],
  ['speedbrakeHandle', lvar('A32NX_SPOILERS_HANDLE_POSITION')],
  ['spoilersArmed', lvar('A32NX_SPOILERS_ARMED')],
  ['flapsHandle', lvar('A32NX_FLAPS_HANDLE_INDEX')],
  ['flapsSurface', lvar('A32NX_LEFT_FLAPS_POSITION_PERCENT')],
  ['trimWheel', lvar('A32NX_HYD_TRIM_WHEEL_PERCENT')],
  ['rudderTrim', simvar('RUDDER TRIM PCT', 'percent over 100')],
  // Landing gear: lever, and each leg's extension (0 = up and locked, 100 = down and locked).
  // FBW's gear hydraulics drive these LVars (the 3D model animates from them); the native
  // GEAR LEFT/RIGHT POSITION simvars don't follow the main legs, so they read UNLK when up.
  // The lever is FBW's too (0 = up … 1 = down, animated): its systems catch GEAR_UP/DOWN and
  // the native GEAR HANDLE POSITION lags behind, past the 1 s read-back window.
  ['gearHandle', lvar('A32NX_GEAR_HANDLE_POSITION')],
  ['gearNose', lvar('A32NX_GEAR_CENTER_POSITION')],
  ['gearLeft', lvar('A32NX_GEAR_LEFT_POSITION')],
  ['gearRight', lvar('A32NX_GEAR_RIGHT_POSITION')],
  // Throttle calibration (flyPad › Settings › Throttle), per lever: detents as axis values -1…1.
  // Not flight deck state: the command translation reads it to put the levers in a detent.
  ['thr1RevOnAxis', lvar('A32NX_THROTTLE_MAPPING_USE_REVERSE_ON_AXIS:1')],
  ['thr1TogaOnAxis', lvar('A32NX_THROTTLE_MAPPING_USE_TOGA_ON_AXIS:1')],
  ['thr1RevLo', lvar('A32NX_THROTTLE_MAPPING_REVERSE_LOW:1')],
  ['thr1RevHi', lvar('A32NX_THROTTLE_MAPPING_REVERSE_HIGH:1')],
  ['thr1RevIdleLo', lvar('A32NX_THROTTLE_MAPPING_REVERSE_IDLE_LOW:1')],
  ['thr1RevIdleHi', lvar('A32NX_THROTTLE_MAPPING_REVERSE_IDLE_HIGH:1')],
  ['thr1IdleLo', lvar('A32NX_THROTTLE_MAPPING_IDLE_LOW:1')],
  ['thr1IdleHi', lvar('A32NX_THROTTLE_MAPPING_IDLE_HIGH:1')],
  ['thr1ClbLo', lvar('A32NX_THROTTLE_MAPPING_CLIMB_LOW:1')],
  ['thr1ClbHi', lvar('A32NX_THROTTLE_MAPPING_CLIMB_HIGH:1')],
  ['thr1FlxLo', lvar('A32NX_THROTTLE_MAPPING_FLEXMCT_LOW:1')],
  ['thr1FlxHi', lvar('A32NX_THROTTLE_MAPPING_FLEXMCT_HIGH:1')],
  ['thr1TogaLo', lvar('A32NX_THROTTLE_MAPPING_TOGA_LOW:1')],
  ['thr1TogaHi', lvar('A32NX_THROTTLE_MAPPING_TOGA_HIGH:1')],
  ['thr2RevOnAxis', lvar('A32NX_THROTTLE_MAPPING_USE_REVERSE_ON_AXIS:2')],
  ['thr2TogaOnAxis', lvar('A32NX_THROTTLE_MAPPING_USE_TOGA_ON_AXIS:2')],
  ['thr2RevLo', lvar('A32NX_THROTTLE_MAPPING_REVERSE_LOW:2')],
  ['thr2RevHi', lvar('A32NX_THROTTLE_MAPPING_REVERSE_HIGH:2')],
  ['thr2RevIdleLo', lvar('A32NX_THROTTLE_MAPPING_REVERSE_IDLE_LOW:2')],
  ['thr2RevIdleHi', lvar('A32NX_THROTTLE_MAPPING_REVERSE_IDLE_HIGH:2')],
  ['thr2IdleLo', lvar('A32NX_THROTTLE_MAPPING_IDLE_LOW:2')],
  ['thr2IdleHi', lvar('A32NX_THROTTLE_MAPPING_IDLE_HIGH:2')],
  ['thr2ClbLo', lvar('A32NX_THROTTLE_MAPPING_CLIMB_LOW:2')],
  ['thr2ClbHi', lvar('A32NX_THROTTLE_MAPPING_CLIMB_HIGH:2')],
  ['thr2FlxLo', lvar('A32NX_THROTTLE_MAPPING_FLEXMCT_LOW:2')],
  ['thr2FlxHi', lvar('A32NX_THROTTLE_MAPPING_FLEXMCT_HIGH:2')],
  ['thr2TogaLo', lvar('A32NX_THROTTLE_MAPPING_TOGA_LOW:2')],
  ['thr2TogaHi', lvar('A32NX_THROTTLE_MAPPING_TOGA_HIGH:2')],
  // Boarding and refuelling targets (Phase 10).
  ...A32NX_LOADING_VARIABLES,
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

/**
 * Lens lights exactly as the A32NX model lights them: FBW_Push_Toggle (ModelBehaviorDefs/A32NX/
 * Airbus.xml) lights a legend when (its condition OR ANN LT TEST with DC 2) AND its bus is powered.
 * Conditions come from the templates in A32NX_Interior_Elec.xml / _Misc.xml, and each button's bus
 * (SEQ_POWERED) from its instance in SimObjects/.../model/A320_NEO_INTERIOR.xml.
 */
function overheadLights(
  on: (key: VariableKey) => boolean,
  v: (key: VariableKey) => number,
): OverheadLights {
  const test = Math.round(v('annLt')) === 0 && on('dc2Powered');
  const lit = (condition: boolean, powered: boolean) => (condition || test) && powered;
  const acEssShed = on('acEssShedPowered');
  /** CABIN PRESS pushbuttons: AC ESS SHED or the static inverter. */
  const pressBus = acEssShed || on('acStatInvPowered');
  const batteryFaultBus = acEssShed || on('acStatInvPowered');
  const battery = (auto: VariableKey, fault: VariableKey): LensLights => ({
    upper: lit(on(fault), batteryFaultBus),
    lower: lit(!on(auto), on('dcBatPowered')),
  });
  /** FBW_Airbus_Fuel_Pump: FAULT = on with its line under 6 psi; OFF = switched off. */
  const pump = (key: VariableKey, line: VariableKey, powered: boolean): LensLights => ({
    upper: lit(on(key) && v(line) < 6, powered),
    lower: lit(!on(key), powered),
  });
  /** FBW_Airbus_Fuel_Jet_Pump (centre tank transfer valves): OFF only. */
  const transfer = (key: VariableKey, powered: boolean): LensLights => ({
    upper: lit(false, powered),
    lower: lit(!on(key), powered),
  });
  return {
    batteries: { bat1: battery('bat1', 'bat1Fault'), bat2: battery('bat2', 'bat2Fault') },
    fuelPumps: {
      l1: pump('fuelL1', 'fuelLineL1', acEssShed),
      l2: pump('fuelL2', 'fuelLineL2', on('ac2Powered')),
      c1: transfer('fuelC1', on('ac2Powered')),
      c2: transfer('fuelC2', on('ac1Powered')),
      r1: pump('fuelR1', 'fuelLineR1', acEssShed),
      r2: pump('fuelR2', 'fuelLineR2', on('ac2Powered')),
    },
    crossfeed: {
      upper: lit(on('fuelXfeedOpen'), acEssShed),
      lower: lit(on('fuelXfeed'), acEssShed),
    },
    // FBW_Airbus_External_Power_Switch: AVAIL unpowered by default, ON on AC 1.
    externalPower: {
      upper: lit(on('extPwrAvailable') && !on('extPwrOn'), true),
      lower: lit(on('extPwrAvailable') && on('extPwrOn'), on('ac1Powered')),
    },
    packs: {
      pack1: { upper: lit(on('pack1Fault'), acEssShed), lower: lit(!on('pack1'), acEssShed) },
      pack2: {
        upper: lit(on('pack2Fault'), acEssShed || on('acStatInvPowered')),
        lower: lit(!on('pack2'), acEssShed || on('acStatInvPowered')),
      },
    },
    antiIce: {
      wing: {
        upper: lit(on('wingAntiIceFault'), acEssShed),
        lower: lit(on('wingAntiIceSelected'), acEssShed),
      },
      eng1: {
        upper: lit(false, on('ac1Powered')),
        lower: lit(on('antiIceEng1'), on('ac1Powered')),
      },
      eng2: {
        upper: lit(false, on('ac2Powered')),
        lower: lit(on('antiIceEng2'), on('ac2Powered')),
      },
    },
    probeWindowHeat: { upper: false, lower: lit(on('probeWindowHeat'), on('ac2Powered')) },
    // OXYGEN CREW SUPPLY: OFF from PUSH_OVHD_OXYGEN_CREW itself (FBW_Push_Toggle TOGGLE_SIMVAR).
    crewOxygen: { upper: lit(false, acEssShed), lower: lit(on('crewOxygenOff'), acEssShed) },
    pressModeSel: {
      upper: lit(on('pressModeSelFault'), pressBus),
      lower: lit(!on('pressModeSelAuto'), pressBus),
    },
    ditching: { upper: false, lower: lit(on('pressDitching'), pressBus) },
    pushbuttons: overheadPushbuttonLights(on, v, lit, acEssShed, pressBus),
  };
}

/**
 * ELEC, HYD and fuel MODE SEL lenses: the lower legend (OFF/ALTN/MAN) lights out of the normal
 * position, the upper one on the button's FAULT variable; each on its SEQ_POWERED bus.
 */
function overheadPushbuttonLights(
  on: (key: VariableKey) => boolean,
  v: (key: VariableKey) => number,
  lit: (condition: boolean, powered: boolean) => boolean,
  acEssShed: boolean,
  essOrInv: boolean,
): Readonly<Record<OverheadPushbuttonId | OverheadIndicatorId, LensLights>> {
  const ac1 = on('ac1Powered');
  const ac2 = on('ac2Powered');
  const button = (normal: boolean, fault: boolean, powered: boolean): LensLights => ({
    upper: lit(fault, powered),
    lower: lit(!normal, powered),
  });
  const modeSelFault =
    v('fuelTankCentreLb') > 550 && (v('fuelTankLeftLb') < 11_000 || v('fuelTankRightLb') < 11_000);
  return {
    gen1: button(on('gen1'), on('gen1Fault'), essOrInv),
    gen2: button(on('gen2'), on('gen2Fault'), essOrInv),
    apuGen: button(on('apuGen'), on('apuGenFault'), essOrInv),
    busTie: button(on('busTie'), false, essOrInv),
    acEssFeed: button(on('acEssFeed'), on('acEssFeedFault'), ac2),
    commercial: button(on('commercial'), false, ac2),
    galyCab: button(on('galyCab'), on('galyCabFault'), acEssShed),
    hydEng1Pump: button(on('hydEng1Pump'), on('hydEng1PumpFault'), ac1),
    hydEng2Pump: button(on('hydEng2Pump'), on('hydEng2PumpFault'), ac2),
    hydBlueElecPump: button(on('hydBlueElecPump'), on('hydBlueElecPumpFault'), acEssShed),
    hydYellowElecPump: button(on('hydYellowElecPump'), on('hydYellowElecPumpFault'), ac2),
    hydPtu: button(on('hydPtu'), on('hydPtuFault'), ac2),
    fuelModeSel: button(!on('fuelModeSelManual'), modeSelFault, ac1),
    // IR/ADR 1 and 3 on AC 1, 2 on AC 2 (A320_NEO_INTERIOR.xml).
    adirsIr1: button(on('adirsIr1'), on('adirsIr1Fault'), ac1),
    adirsIr2: button(on('adirsIr2'), on('adirsIr2Fault'), ac2),
    adirsIr3: button(on('adirsIr3'), on('adirsIr3Fault'), ac1),
    adirsAdr1: button(on('adirsAdr1'), on('adirsAdr1Fault'), ac1),
    adirsAdr2: button(on('adirsAdr2'), on('adirsAdr2Fault'), ac2),
    adirsAdr3: button(on('adirsAdr3'), on('adirsAdr3Fault'), ac1),
    adirsOnBat: { upper: lit(on('adirsOnBat'), true), lower: false },
    engBleed1: button(on('engBleed1'), on('engBleed1Fault'), ac1),
    engBleed2: button(on('engBleed2'), on('engBleed2Fault'), ac2),
    hotAir: button(on('hotAir'), on('hotAirFault'), essOrInv),
    // RAM AIR: normal is off; its blue ON lights when selected.
    ramAir: button(!on('ramAir'), on('ramAirFault'), acEssShed),
    apuBleed: { upper: lit(on('apuBleedFault'), acEssShed), lower: lit(on('apuBleed'), acEssShed) },
    idg1: { upper: lit(on('idg1Fault'), essOrInv), lower: lit(false, essOrInv) },
    idg2: { upper: lit(on('idg2Fault'), essOrInv), lower: lit(false, essOrInv) },
  };
}

/** MASTER WARN / CAUT: lit by the FWS, and by ANN LT TEST with DC 2 powered (A320_NEO_INTERIOR.xml). */
function masterLights(
  on: (key: VariableKey) => boolean,
  v: (key: VariableKey) => number,
): CockpitState['masterLights'] {
  const annTest = Math.round(v('annLt')) === 0 && on('dc2Powered');
  return { warning: on('masterWarning') || annTest, caution: on('masterCaution') || annTest };
}

/**
 * FIRE panel as the A32NX lights it (A32NX_Interior_Fire.xml): the red FIRE pushbutton on TEST or
 * a fire; each AGENT's SQUIB once its FIRE pushbutton is released and DISCH once discharged, both
 * on TEST too. ANN LT TEST lights everything; each light needs its buses (A320_NEO_INTERIOR.xml).
 */
function firePanelState(
  on: (key: VariableKey) => boolean,
  v: (key: VariableKey) => number,
): FirePanelState {
  const annTest = Math.round(v('annLt')) === 0 && on('dc2Powered');
  const essOrInv = on('acEssShedPowered') || on('acStatInvPowered');
  const ac1 = on('ac1Powered');
  const ac2 = on('ac2Powered');
  const handle = (test: VariableKey, fire: VariableKey, powered: boolean) =>
    (on(test) || on(fire) || annTest) && powered;
  const agent = (
    test: VariableKey,
    released: VariableKey,
    discharged: VariableKey,
    powered: boolean,
  ): LensLights => ({
    upper: (on(test) || on(released) || annTest) && powered,
    lower: (on(test) || on(discharged) || annTest) && powered,
  });
  return {
    guards: { eng1: on('fireGuardEng1'), eng2: on('fireGuardEng2'), apu: on('fireGuardApu') },
    agentsDischarged: {
      eng1Agent1: on('eng1Agent1'),
      eng1Agent2: on('eng1Agent2'),
      apuAgent: on('apuAgent'),
      eng2Agent1: on('eng2Agent1'),
      eng2Agent2: on('eng2Agent2'),
    },
    lights: {
      handles: {
        eng1: handle('fireTestEng1', 'eng1OnFire', essOrInv || ac2),
        eng2: handle('fireTestEng2', 'eng2OnFire', essOrInv || ac2),
        apu: handle('fireTestApu', 'apuOnFire', essOrInv || ac1),
      },
      agents: {
        eng1Agent1: agent('fireTestEng1', 'fireEng1', 'eng1Agent1', essOrInv),
        eng1Agent2: agent('fireTestEng1', 'fireEng1', 'eng1Agent2', ac2),
        apuAgent: agent('fireTestApu', 'fireApu', 'apuAgent', essOrInv),
        eng2Agent1: agent('fireTestEng2', 'fireEng2', 'eng2Agent1', ac2),
        eng2Agent2: agent('fireTestEng2', 'fireEng2', 'eng2Agent2', essOrInv),
      },
    },
  };
}

/** Zone knob (0-300) to its temperature: COLD 18 °C to HOT 30 °C. */
export const zoneTemp = (knob: number): Celsius =>
  celsius(Math.round((ZONE_TEMP_RANGE.min + (knob / ZONE_KNOB_MAX) * 12) * 10) / 10);
/** Full travel of a zone temperature knob. */
export const ZONE_KNOB_MAX = 300;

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
  const autobrake = pick(AUTOBRAKE_MODES, v('autobrake'));
  const adirs1 = pick(ADIRS_MODES, v('adirs1'));
  const adirs2 = pick(ADIRS_MODES, v('adirs2'));
  const adirs3 = pick(ADIRS_MODES, v('adirs3'));
  const navLogo = pick(NAV_LOGO_POSITIONS, v('nav'));
  const flaps = pick(FLAPS_HANDLE, v('flapsHandle'));
  const annunciator = pick(ANN_LT_POSITIONS, v('annLt'));
  const xpdrMode = pick(TRANSPONDER_MODES, v('xpdrMode'));
  const tcasMode = pick(TCAS_MODES, v('tcasMode'));
  const tcasTraffic = pick(TCAS_TRAFFIC, v('tcasTraffic'));
  if (!annunciator || !xpdrMode || !tcasMode || !tcasTraffic) return null;
  if (!strobe || !landing || !nose || !noSmoking || !emerExit || !mode || !eng1 || !eng2)
    return null;
  if (!autothrust || !autobrake || !adirs1 || !adirs2 || !adirs3) return null;
  if (!navLogo || !flaps) return null;
  const capt = efisPanel(v, EFIS_KEYS.L);
  const fo = efisPanel(v, EFIS_KEYS.R);
  if (!capt || !fo) return null;
  const wiper = (onKey: VariableKey, powerKey: VariableKey): WiperSpeed => {
    if (!on(onKey)) return 'off';
    return v(powerKey) < (WIPER_POWER.slow + WIPER_POWER.fast) / 2 ? 'slow' : 'fast';
  };
  const brightness = (key: VariableKey) => percent(Math.round(v(key)));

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
      trkFpa: on('trkFpa'),
      // The selector is 100 or 1000 (L:A32NX_FCU_ALT_INCREMENT_1000).
      altitudeIncrement: on('altIncrement1000') ? 1000 : 100,
    },
    lighting: {
      beacon: onOff('beacon'),
      wing: onOff('wing'),
      navLogo,
      runwayTurnoff: onOff('runwayTurnoff'),
      landing,
      nose,
      strobe,
      seatBelts: onOff('seatBelts'),
      noSmoking,
      emerExit,
      iceIndStbyCompass: onOff('stbyCompass'),
      dome:
        !on('domeOn') || v('domeLevel') < DOME_LEVELS.dim / 2
          ? 'off'
          : v('domeLevel') < (DOME_LEVELS.dim + DOME_LEVELS.brt) / 2
            ? 'dim'
            : 'brt',
      annunciator,
    },
    engines: {
      engine1: { master: on('eng1Master'), state: eng1, n1: percent(v('eng1N1')) },
      engine2: { master: on('eng2Master'), state: eng2, n1: percent(v('eng2N1')) },
      mode,
    },
    apu: {
      master: on('apuMaster'),
      startPushed: on('apuStart'),
      available: on('apuAvailable'),
      bleed: on('apuBleed'),
    },
    fire: { eng1: on('fireEng1'), eng2: on('fireEng2'), apu: on('fireApu') },
    firePanel: firePanelState(on, v),
    radios: {
      com1: { active: khz('com1Active'), standby: khz('com1Standby') },
      com2: { active: khz('com2Active'), standby: khz('com2Standby') },
      nav1: { active: khz('nav1Active'), standby: khz('nav1Standby') },
      nav2: { active: khz('nav2Active'), standby: khz('nav2Standby') },
      transponderCode: decodeSquawk(Math.round(v('transponder'))),
      atc: {
        system: Math.round(v('xpdrSystem')) === 1 ? 2 : 1,
        mode: xpdrMode,
        altReporting: on('xpdrAltRptg'),
        ident: on('xpdrIdent'),
      },
      tcas: { mode: tcasMode, traffic: tcasTraffic },
    },
    ground: {
      parkingBrake: on('parkingBrake'),
      doors: {
        main: doorPosition(v('doorMain')),
        catering: doorPosition(v('doorCatering')),
        cargo: doorPosition(v('doorCargo')),
      },
      autobrake,
      antiskid: on('antiskid'),
      // Unread (older sim) = not pushing: 0 would mean "pushing straight".
      pushback: pushbackActive(raw.get('pushback')),
      tug: {
        status: tugStatus(
          pushbackActive(raw.get('pushback')),
          on('pushbackAttached'),
          on('nwStrgDisc'),
        ),
        systemEnabled: on('pushbackSystem'),
        speedFactor: v('tugSpeedFactor'),
        steerFactor: v('tugSteerFactor'),
      },
    },
    overhead: {
      fuelPumps: {
        l1: on('fuelL1'),
        l2: on('fuelL2'),
        c1: on('fuelC1'),
        c2: on('fuelC2'),
        r1: on('fuelR1'),
        r2: on('fuelR2'),
      },
      fuelCrossfeed: on('fuelXfeed'),
      adirs: { ir1: adirs1, ir2: adirs2, ir3: adirs3 },
      batteries: { bat1: on('bat1'), bat2: on('bat2') },
      batteryVoltage: { bat1: volts(v('bat1Volts')), bat2: volts(v('bat2Volts')) },
      pushbuttons: {
        gen1: on('gen1'),
        gen2: on('gen2'),
        apuGen: on('apuGen'),
        busTie: on('busTie'),
        acEssFeed: on('acEssFeed'),
        commercial: on('commercial'),
        galyCab: on('galyCab'),
        hydEng1Pump: on('hydEng1Pump'),
        hydEng2Pump: on('hydEng2Pump'),
        hydBlueElecPump: on('hydBlueElecPump'),
        hydYellowElecPump: on('hydYellowElecPump'),
        hydPtu: on('hydPtu'),
        fuelModeSel: !on('fuelModeSelManual'),
        adirsIr1: on('adirsIr1'),
        adirsIr2: on('adirsIr2'),
        adirsIr3: on('adirsIr3'),
        adirsAdr1: on('adirsAdr1'),
        adirsAdr2: on('adirsAdr2'),
        adirsAdr3: on('adirsAdr3'),
        engBleed1: on('engBleed1'),
        engBleed2: on('engBleed2'),
        hotAir: on('hotAir'),
        ramAir: !on('ramAir'),
      },
      lights: overheadLights(on, v),
      externalPower: { available: on('extPwrAvailable'), on: on('extPwrOn') },
      crewOxygen: !on('crewOxygenOff'),
      calls: { mech: on('callMech'), all: on('callAll'), fwd: on('callFwd'), aft: on('callAft') },
      wipers: {
        left: wiper('wiperLeftOn', 'wiperLeftPower'),
        right: wiper('wiperRightOn', 'wiperRightPower'),
      },
      antiIce: { wing: on('antiIceWing'), eng1: on('antiIceEng1'), eng2: on('antiIceEng2') },
      probeWindowHeat: on('probeWindowHeat'),
      packs: { pack1: on('pack1'), pack2: on('pack2') },
      airCond: {
        packFlow: pick(PACK_FLOW_POSITIONS, v('packFlow')) ?? 'norm',
        xBleed: pick(X_BLEED_POSITIONS, v('xBleed')) ?? 'auto',
        zoneTemps: {
          cockpit: zoneTemp(v('zoneCockpit')),
          fwdCabin: zoneTemp(v('zoneFwdCabin')),
          aftCabin: zoneTemp(v('zoneAftCabin')),
        },
      },
      cabinPressure: {
        modeSelAuto: on('pressModeSelAuto'),
        landingElevation:
          v('pressLdgElevKnob') < (LDG_ELEV_KNOB_AUTO + 2) / 2
            ? null
            : feet(Math.round((v('pressLdgElevKnob') - LDG_ELEV_KNOB_OFFSET) * 10) * 100),
        manVs: manVs(v('pressManVs')),
        ditching: on('pressDitching'),
      },
    },
    efis: { capt, fo },
    radar: {
      sys: pick(RADAR_SYS_POSITIONS, v('radarSys')) ?? 'off',
      mode: pick(RADAR_MODE_POSITIONS, v('radarMode')) ?? 'wx',
      gcs: v('radarGcs') > 0.5,
      multiscan: v('radarMultiscan') > 0.5,
      pws: v('radarPws') > 0.5,
    },
    displays: {
      captPfd: brightness('brtCaptPfd'),
      captNd: brightness('brtCaptNd'),
      foPfd: brightness('brtFoPfd'),
      foNd: brightness('brtFoNd'),
      ecamUpper: brightness('brtEcamUpper'),
      ecamLower: brightness('brtEcamLower'),
    },
    panelLights: {
      floodMainPanel: brightness('floodMainPanel'),
      integMainPanel: brightness('integMainPanel'),
      floodPedestal: brightness('floodPedestal'),
      ovhdInteg: brightness('ovhdInteg'),
    },
    ecamLights: {
      toConfig: false,
      emerCanc: false,
      eng: v('ecpEng') > 0,
      bleed: v('ecpBleed') > 0,
      press: v('ecpPress') > 0,
      elec: v('ecpElec') > 0,
      hyd: v('ecpHyd') > 0,
      fuel: v('ecpFuel') > 0,
      apu: v('ecpApu') > 0,
      cond: v('ecpCond') > 0,
      door: v('ecpDoor') > 0,
      wheel: v('ecpWheel') > 0,
      fctl: v('ecpFctl') > 0,
      all: false,
      clr: v('ecpClr') > 0,
      sts: v('ecpSts') > 0,
      rcl: false,
    },
    toConfigNormal: v('toConfigNormal') > 0.5,
    masterLights: masterLights(on, v),
    flightControls: {
      thrustLevers: { lever1: leverAngle(v('tla1')), lever2: leverAngle(v('tla2')) },
      speedbrake: {
        handle: percent(Math.round(v('speedbrakeHandle') * 100)),
        groundSpoilersArmed: on('spoilersArmed'),
      },
      flaps,
      flapsSurface: percent(v('flapsSurface')),
      pitchTrim: trimAngle(
        PITCH_TRIM_RANGE.min +
          (v('trimWheel') / 100) * (PITCH_TRIM_RANGE.max - PITCH_TRIM_RANGE.min),
      ),
      rudderTrim: trimAngle(v('rudderTrim') * RUDDER_TRIM_LIMIT),
      landingGear: landingGear(on('gearHandle'), {
        nose: v('gearNose'),
        left: v('gearLeft'),
        right: v('gearRight'),
      }),
    },
    loading: toA32nxLoadingState(v),
    simQnh: v('seaLevelPressure') > 0 ? hectopascals(v('seaLevelPressure')) : null,
    camera: null, // simulator cameras: added by `withCamera`
  };
}

const VARIABLE_INDEX = new Map<VariableKey, number>(
  A32NX_COCKPIT_VARIABLES.map(([key], index) => [key, index]),
);

/** One raw variable of a sample by key (`NaN` when missing), for what is not flight deck state. */
export function a32nxRawValue(values: readonly SimVarValue[], key: A32nxVariableKey): number {
  const value = values[VARIABLE_INDEX.get(key) ?? -1];
  return typeof value === 'number' ? value : Number.NaN;
}

interface EfisKeys {
  readonly baroMode: VariableKey;
  readonly valueMode: VariableKey;
  readonly value: VariableKey;
  readonly inHg: VariableKey;
  readonly ls: VariableKey;
  readonly ndMode: VariableKey;
  readonly filters: Readonly<Record<Exclude<NdFilter, 'none'>, VariableKey>>;
  readonly arpt: VariableKey;
  /** Deprecated `A32NX_EFIS_x_OPTION` flags; 16 = airports. */
  readonly option: VariableKey;
  readonly terr: VariableKey;
  readonly range: VariableKey;
  readonly navaids: readonly [VariableKey, VariableKey];
}

const EFIS_KEYS: Readonly<Record<'L' | 'R', EfisKeys>> = {
  L: {
    baroMode: 'efisLBaroMode',
    valueMode: 'efisLBaroValueMode',
    value: 'efisLBaroValue',
    inHg: 'efisLInHg',
    ls: 'efisLLs',
    ndMode: 'efisLNdMode',
    filters: {
      cstr: 'efisLCstr',
      wpt: 'efisLWpt',
      vord: 'efisLVord',
      ndb: 'efisLNdb',
    },
    arpt: 'efisLArpt',
    option: 'efisLOption',
    terr: 'efisLTerr',
    range: 'efisLRange',
    navaids: ['efisLNavaid1', 'efisLNavaid2'],
  },
  R: {
    baroMode: 'efisRBaroMode',
    valueMode: 'efisRBaroValueMode',
    value: 'efisRBaroValue',
    inHg: 'efisRInHg',
    ls: 'efisRLs',
    ndMode: 'efisRNdMode',
    filters: {
      cstr: 'efisRCstr',
      wpt: 'efisRWpt',
      vord: 'efisRVord',
      ndb: 'efisRNdb',
    },
    arpt: 'efisRArpt',
    option: 'efisROption',
    terr: 'efisRTerr',
    range: 'efisRRange',
    navaids: ['efisRNavaid1', 'efisRNavaid2'],
  },
};

const OPTION_AIRPORTS = 16;
const hasFlag = (value: number, flag: number): boolean =>
  Number.isFinite(value) && Math.floor(value / flag) % 2 === 1;

const FILTERS = ['cstr', 'wpt', 'vord', 'ndb'] as const satisfies readonly NdFilter[];

/** One EFIS control panel. The baro window shows hPa or inHg; the domain keeps hPa. */
function efisPanel(v: (key: VariableKey) => number, keys: EfisKeys): EfisState | null {
  const baroMode = pick(BARO_MODES, v(keys.baroMode));
  const ndMode = pick(ND_MODE_POSITIONS, v(keys.ndMode));
  const ndRange = pick(ND_RANGE_POSITIONS, v(keys.range));
  const navaid1 = pick(NAVAID_POSITIONS, v(keys.navaids[0]));
  const navaid2 = pick(NAVAID_POSITIONS, v(keys.navaids[1]));
  if (!baroMode || !ndMode || ndRange === null || !navaid1 || !navaid2) return null;
  const valueMode = Math.round(v(keys.valueMode));
  const value = v(keys.value);
  return {
    baroMode,
    baroUnit: v(keys.inHg) > 0.5 ? 'inHg' : 'hPa',
    baro:
      valueMode === BARO_VALUE_STD
        ? null
        : hectopascals(valueMode === BARO_VALUE_INHG ? value * HPA_PER_INHG : value),
    ls: v(keys.ls) > 0.5,
    ndMode,
    ndRange,
    navaids: [navaid1, navaid2],
    ndFilter: FILTERS.find((filter) => v(keys.filters[filter]) > 0.5) ?? 'none',
    arpt: v(keys.arpt) > 0.5 || hasFlag(v(keys.option), OPTION_AIRPORTS),
    terrOnNd: v(keys.terr) > 0.5,
  };
}
