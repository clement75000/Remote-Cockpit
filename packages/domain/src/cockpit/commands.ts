import { assertNever } from '@remote-cockpit/shared';
import type { Capability } from '../aircraft/capabilities';
import type {
  Celsius,
  DegreesMagnetic,
  Feet,
  FeetPerMinute,
  Hectopascals,
  Kilograms,
  Knots,
} from '../units';
import type {
  AdirsId,
  AdirsMode,
  AirCondZone,
  AntiIceId,
  AutobrakeMode,
  BaroUnit,
  BatteryId,
  OverheadPushbuttonId,
  CallId,
  MasterLight,
  EcamButton,
  DisplayId,
  DoorId,
  GroundServiceId,
  EfisSide,
  NdFilter,
  RadarMode,
  RadarSys,
  FlapsPosition,
  LeverAngle,
  TrimAngle,
  FlightPathAngle,
  EngineModeSelector,
  EngineNumber,
  FireAgentId,
  FireZone,
  Kilohertz,
  LightId,
  LightPosition,
  Mach,
  NdMode,
  NdRange,
  NavaidIndex,
  NavaidMode,
  PackFlow,
  PackId,
  XBleed,
  Percent,
  RadioId,
  SpeedUnit,
  AltitudeIncrement,
  WiperId,
  WiperSpeed,
  FuelPumpId,
  ManVsDirection,
  PanelLightId,
  TcasMode,
  TcasTraffic,
  TransponderMode,
  TransponderSystem,
} from './cockpit-state';
import type { CameraViewType, SelectableCameraMode } from './camera';
import type { CameraTravelPlanId } from './camera-travel';

export type FcuKnob = 'speed' | 'heading' | 'altitude' | 'verticalSpeed';
export type AutoflightButton = 'ap1' | 'ap2' | 'athr' | 'loc' | 'appr' | 'exped' | 'fd';

/**
 * Everything a client may ask the aircraft to do: a closed union of intents (ADR-0007). Each
 * command states the *desired* state, never a toggle, so its read-back is unambiguous and
 * sending it twice is harmless. Aircraft profiles translate commands into simulator actions.
 */
export type AircraftCommand =
  | { readonly type: 'fcu.setSpeed'; readonly speed: Knots }
  | { readonly type: 'fcu.setMach'; readonly mach: Mach }
  | { readonly type: 'fcu.setSpeedUnit'; readonly unit: SpeedUnit }
  | { readonly type: 'fcu.setTrkFpa'; readonly on: boolean }
  | { readonly type: 'fcu.setAltitudeIncrement'; readonly increment: AltitudeIncrement }
  | { readonly type: 'fcu.setHeading'; readonly heading: DegreesMagnetic }
  | { readonly type: 'fcu.setAltitude'; readonly altitude: Feet }
  | { readonly type: 'fcu.setVerticalSpeed'; readonly verticalSpeed: FeetPerMinute }
  /** The V/S-FPA window in TRK-FPA mode. */
  | { readonly type: 'fcu.setFlightPathAngle'; readonly flightPathAngle: FlightPathAngle }
  /** Push = managed (or level off, for V/S). */
  | { readonly type: 'fcu.push'; readonly knob: FcuKnob }
  /** Pull = selected. */
  | { readonly type: 'fcu.pull'; readonly knob: FcuKnob }
  | { readonly type: 'autoflight.set'; readonly button: AutoflightButton; readonly on: boolean }
  | { readonly type: 'lighting.set'; readonly light: LightId; readonly position: LightPosition }
  | { readonly type: 'engine.master'; readonly engine: EngineNumber; readonly on: boolean }
  | { readonly type: 'engine.mode'; readonly mode: EngineModeSelector }
  | { readonly type: 'apu.master'; readonly on: boolean }
  | { readonly type: 'apu.start' }
  | { readonly type: 'apu.bleed'; readonly on: boolean }
  | { readonly type: 'fire.pushButton'; readonly zone: FireZone; readonly released: boolean }
  /** Lifts (or closes) the guard over a FIRE pushbutton. */
  | { readonly type: 'fire.guard'; readonly zone: FireZone; readonly open: boolean }
  /** Discharges a fire bottle (AGENT pushbutton): only once its FIRE pushbutton is released. */
  | { readonly type: 'fire.agent'; readonly agent: FireAgentId }
  /** Holds the TEST pushbutton of a zone for a few seconds. */
  | { readonly type: 'fire.test'; readonly zone: FireZone }
  | { readonly type: 'radio.setStandby'; readonly radio: RadioId; readonly frequency: Kilohertz }
  | { readonly type: 'radio.swap'; readonly radio: RadioId }
  | { readonly type: 'transponder.setCode'; readonly code: string }
  | { readonly type: 'transponder.mode'; readonly mode: TransponderMode }
  | { readonly type: 'transponder.system'; readonly system: TransponderSystem }
  | { readonly type: 'transponder.altReporting'; readonly on: boolean }
  /** IDENT pushbutton: squawks IDENT, which resets by itself. */
  | { readonly type: 'transponder.ident' }
  | { readonly type: 'tcas.mode'; readonly mode: TcasMode }
  | { readonly type: 'tcas.traffic'; readonly traffic: TcasTraffic }
  | { readonly type: 'ground.parkingBrake'; readonly on: boolean }
  | { readonly type: 'door.set'; readonly door: DoorId; readonly open: boolean }
  /** Calls a ground service, or sends it away when it is there (as the flyPad buttons do). */
  | { readonly type: 'groundService.toggle'; readonly service: GroundServiceId }
  /** Calls the pushback tug (attached) or sends it away. */
  | { readonly type: 'pushback.tug'; readonly attached: boolean }
  /** Tug speed factor, -1 (full back) … 1 (full forward); 0 stops. */
  | { readonly type: 'pushback.speed'; readonly factor: number }
  /** Tug steering factor, -1 (full left) … 1 (full right). */
  | { readonly type: 'pushback.steer'; readonly factor: number }
  | { readonly type: 'brakes.autobrake'; readonly mode: AutobrakeMode }
  | { readonly type: 'brakes.antiskid'; readonly on: boolean }
  // Overhead panel
  | { readonly type: 'fuel.pump'; readonly pump: FuelPumpId; readonly on: boolean }
  | { readonly type: 'fuel.crossfeed'; readonly on: boolean }
  | { readonly type: 'adirs.mode'; readonly adirs: AdirsId; readonly mode: AdirsMode }
  | { readonly type: 'elec.battery'; readonly battery: BatteryId; readonly on: boolean }
  | { readonly type: 'elec.externalPower'; readonly on: boolean }
  /** An overhead pushbutton to its normal position (`on`) or out of it. */
  | {
      readonly type: 'overhead.pushbutton';
      readonly button: OverheadPushbuttonId;
      readonly on: boolean;
    }
  | { readonly type: 'oxygen.crewSupply'; readonly on: boolean }
  /** A momentary CALLS pushbutton: pressed, held briefly, released. */
  | { readonly type: 'calls.press'; readonly call: CallId }
  /**
   * A glareshield MASTER WARN or MASTER CAUT pushbutton: pressed, held briefly, released. It puts
   * the light out and silences the warning (FWS).
   */
  | { readonly type: 'master.press'; readonly light: MasterLight }
  | { readonly type: 'wiper.set'; readonly wiper: WiperId; readonly speed: WiperSpeed }
  | { readonly type: 'antiIce.set'; readonly system: AntiIceId; readonly on: boolean }
  | { readonly type: 'antiIce.probeWindowHeat'; readonly on: boolean }
  | { readonly type: 'aircond.packFlow'; readonly flow: PackFlow }
  | { readonly type: 'aircond.xBleed'; readonly position: XBleed }
  /** A zone temperature selector, in °C (COLD 18 to HOT 30). */
  | { readonly type: 'aircond.zoneTemp'; readonly zone: AirCondZone; readonly temperature: Celsius }
  | { readonly type: 'aircond.pack'; readonly pack: PackId; readonly on: boolean }
  // CABIN PRESS panel
  | { readonly type: 'press.modeSel'; readonly auto: boolean }
  /** LDG ELEV knob; `null` = AUTO. */
  | { readonly type: 'press.landingElevation'; readonly elevation: Feet | null }
  /** MAN V/S CTL: held UP or DN for a moment, then springs back to neutral. */
  | { readonly type: 'press.manVs'; readonly direction: ManVsDirection }
  | { readonly type: 'press.ditching'; readonly on: boolean }
  // EFIS control panels and displays
  | { readonly type: 'efis.setBaro'; readonly side: EfisSide; readonly pressure: Hectopascals }
  /** STD = pull the baro knob, QNH = push it. */
  | { readonly type: 'efis.baroMode'; readonly side: EfisSide; readonly mode: 'std' | 'qnh' }
  | { readonly type: 'efis.baroUnit'; readonly side: EfisSide; readonly unit: BaroUnit }
  | { readonly type: 'efis.ls'; readonly side: EfisSide; readonly on: boolean }
  | { readonly type: 'efis.ndMode'; readonly side: EfisSide; readonly mode: NdMode }
  | { readonly type: 'efis.ndRange'; readonly side: EfisSide; readonly range: NdRange }
  /** ADF / OFF / VOR switch 1 or 2: the needle it puts on the ND. */
  | {
      readonly type: 'efis.navaid';
      readonly side: EfisSide;
      readonly navaid: NavaidIndex;
      readonly mode: NavaidMode;
    }
  | { readonly type: 'efis.ndFilter'; readonly side: EfisSide; readonly filter: NdFilter }
  | { readonly type: 'efis.arpt'; readonly side: EfisSide; readonly on: boolean }
  | { readonly type: 'efis.terrOnNd'; readonly side: EfisSide; readonly on: boolean }
  // Weather radar panel on the pedestal
  | { readonly type: 'radar.sys'; readonly sys: RadarSys }
  | { readonly type: 'radar.mode'; readonly mode: RadarMode }
  | { readonly type: 'radar.gcs'; readonly auto: boolean }
  | { readonly type: 'radar.multiscan'; readonly auto: boolean }
  | { readonly type: 'radar.pws'; readonly auto: boolean }
  | {
      readonly type: 'display.brightness';
      readonly display: DisplayId;
      readonly brightness: Percent;
    }
  | {
      readonly type: 'panelLight.brightness';
      readonly light: PanelLightId;
      readonly brightness: Percent;
    }
  /** One thrust lever, or both together (no `lever`), as the pilot's hand moves them. */
  | { readonly type: 'thrust.set'; readonly angle: LeverAngle; readonly lever?: 1 | 2 }
  | { readonly type: 'speedbrake.set'; readonly handle: Percent }
  | { readonly type: 'speedbrake.arm'; readonly armed: boolean }
  | { readonly type: 'flaps.set'; readonly position: FlapsPosition }
  | { readonly type: 'gear.lever'; readonly down: boolean }
  | { readonly type: 'trim.pitch'; readonly angle: TrimAngle }
  | { readonly type: 'trim.rudder'; readonly angle: TrimAngle }
  // Simulator cameras
  | { readonly type: 'camera.setMode'; readonly mode: SelectableCameraMode }
  | { readonly type: 'camera.selectView'; readonly view: CameraViewType; readonly index: number }
  /** An ECAM control panel pushbutton: pressed, held briefly, released. */
  | { readonly type: 'ecam.press'; readonly button: EcamButton }
  /** Recentres the active camera (`CAMERA REQUEST ACTION` 1). */
  | { readonly type: 'camera.reset' }
  /** Plays a travelling plan with the 6DOF camera, then gives the pilot's view back (ADR-0024). */
  | {
      readonly type: 'camera.travel';
      readonly plan: CameraTravelPlanId;
      /** Seconds each shot lasts, for a plan of held shots (`holds`); the plan's own otherwise. */
      readonly holdSec?: number;
    }
  /** Ends the running travelling plan and gives the pilot's view back. */
  | { readonly type: 'camera.stopTravel' }
  /**
   * Phase 10 (FR-OPS-03): loads a loadsheet. Boards the passengers and the hold loads (baggage
   * included) station by station, in the W&B definition's order, and refuels to `fuel`. Replaces
   * whatever the aircraft was loading.
   */
  | {
      readonly type: 'loading.loadsheet';
      readonly passengers: readonly number[];
      readonly passengerMass: Kilograms;
      readonly baggageMass: Kilograms;
      readonly cargo: readonly Kilograms[];
      readonly fuel: Kilograms;
    };

export type AircraftCommandType = AircraftCommand['type'];

/**
 * The control a command acts on. A newer command on the same target supersedes a pending one,
 * and the UI shows each control's lifecycle by target.
 */
export function commandTarget(command: AircraftCommand): string {
  switch (command.type) {
    case 'fcu.setSpeed':
    case 'fcu.setMach':
      return 'fcu.speed';
    case 'fcu.setSpeedUnit':
      return 'fcu.speedUnit';
    case 'fcu.setTrkFpa':
      return 'fcu.trkFpa';
    case 'fcu.setAltitudeIncrement':
      return 'fcu.altitudeIncrement';
    case 'fcu.setHeading':
      return 'fcu.heading';
    case 'fcu.setAltitude':
      return 'fcu.altitude';
    case 'fcu.setVerticalSpeed':
      return 'fcu.verticalSpeed';
    case 'fcu.setFlightPathAngle':
      return 'fcu.flightPathAngle';
    case 'fcu.push':
    case 'fcu.pull':
      return `fcu.${command.knob}.mode`;
    case 'autoflight.set':
      return `autoflight.${command.button}`;
    case 'lighting.set':
      return `lighting.${command.light}`;
    case 'engine.master':
      return `engine${String(command.engine)}.master`;
    case 'engine.mode':
      return 'engine.mode';
    case 'apu.master':
      return 'apu.master';
    case 'apu.start':
      return 'apu.start';
    case 'apu.bleed':
      return 'apu.bleed';
    case 'fire.pushButton':
      return `fire.${command.zone}`;
    case 'fire.guard':
      return `fire.${command.zone}.guard`;
    case 'fire.agent':
      return `fire.${command.agent}`;
    case 'fire.test':
      return `fire.${command.zone}.test`;
    case 'radio.setStandby':
      return `radio.${command.radio}.standby`;
    case 'radio.swap':
      return `radio.${command.radio}.swap`;
    case 'transponder.setCode':
      return 'transponder.code';
    case 'transponder.mode':
    case 'transponder.system':
    case 'transponder.altReporting':
    case 'transponder.ident':
    case 'tcas.mode':
    case 'tcas.traffic':
      return command.type;
    case 'press.modeSel':
    case 'press.landingElevation':
    case 'press.manVs':
    case 'press.ditching':
      return command.type;
    case 'panelLight.brightness':
      return `panelLight.${command.light}`;
    case 'ground.parkingBrake':
      return 'ground.parkingBrake';
    case 'door.set':
      return `door.${command.door}`;
    case 'groundService.toggle':
      return `groundService.${command.service}`;
    case 'pushback.tug':
      return 'pushback.tug';
    case 'pushback.speed':
      return 'pushback.speed';
    case 'pushback.steer':
      return 'pushback.steer';
    case 'brakes.autobrake':
      return 'brakes.autobrake';
    case 'brakes.antiskid':
      return 'brakes.antiskid';
    case 'fuel.pump':
      return `fuel.${command.pump}`;
    case 'fuel.crossfeed':
      return 'fuel.crossfeed';
    case 'adirs.mode':
      return `adirs.${command.adirs}`;
    case 'elec.battery':
      return `elec.${command.battery}`;
    case 'elec.externalPower':
      return 'elec.externalPower';
    case 'overhead.pushbutton':
      return `overhead.${command.button}`;
    case 'oxygen.crewSupply':
      return 'oxygen.crewSupply';
    case 'calls.press':
      return `calls.${command.call}`;
    case 'wiper.set':
      return `wiper.${command.wiper}`;
    case 'antiIce.set':
      return `antiIce.${command.system}`;
    case 'antiIce.probeWindowHeat':
      return 'antiIce.probeWindowHeat';
    case 'aircond.pack':
      return `aircond.${command.pack}`;
    case 'aircond.packFlow':
      return 'aircond.packFlow';
    case 'aircond.xBleed':
      return 'aircond.xBleed';
    case 'aircond.zoneTemp':
      return `aircond.${command.zone}`;
    case 'efis.setBaro':
      return `efis.${command.side}.baro`;
    case 'efis.baroMode':
      return `efis.${command.side}.baroMode`;
    case 'efis.baroUnit':
      return `efis.${command.side}.baroUnit`;
    case 'efis.ls':
      return `efis.${command.side}.ls`;
    case 'efis.ndMode':
      return `efis.${command.side}.ndMode`;
    case 'efis.ndRange':
      return `efis.${command.side}.ndRange`;
    case 'efis.navaid':
      return `efis.${command.side}.navaid${String(command.navaid)}`;
    case 'efis.ndFilter':
      return `efis.${command.side}.ndFilter`;
    case 'efis.arpt':
      return `efis.${command.side}.arpt`;
    case 'efis.terrOnNd':
      return `efis.${command.side}.terrOnNd`;
    case 'radar.sys':
    case 'radar.mode':
    case 'radar.gcs':
    case 'radar.multiscan':
    case 'radar.pws':
      return `radar.${command.type.slice(6)}`;
    case 'display.brightness':
      return `display.${command.display}`;
    case 'thrust.set':
      return command.lever === undefined ? 'thrust.levers' : `thrust.lever${String(command.lever)}`;
    case 'speedbrake.set':
      return 'speedbrake.handle';
    case 'speedbrake.arm':
      return 'speedbrake.arm';
    case 'flaps.set':
      return 'flaps';
    case 'gear.lever':
      return 'gear.lever';
    case 'trim.pitch':
      return 'trim.pitch';
    case 'trim.rudder':
      return 'trim.rudder';
    case 'loading.loadsheet':
      return 'loading.loadsheet';
    case 'camera.setMode':
    case 'camera.selectView':
      return 'camera.view';
    case 'camera.reset':
      return 'camera.reset';
    case 'camera.travel':
    case 'camera.stopTravel':
      return 'camera.travel';
    case 'ecam.press':
      return `ecam.${command.button}`;
    case 'master.press':
      return `master.${command.light}`;
    default:
      return assertNever(command);
  }
}

/** The aircraft capability a command needs (FR-PLT-03): without it the command is rejected. */
export function requiredCapability(command: AircraftCommand): Capability {
  switch (command.type) {
    case 'fcu.setSpeed':
    case 'fcu.setMach':
    case 'fcu.setSpeedUnit':
    case 'fcu.setTrkFpa':
    case 'fcu.setAltitudeIncrement':
    case 'fcu.setHeading':
    case 'fcu.setAltitude':
    case 'fcu.setVerticalSpeed':
    case 'fcu.setFlightPathAngle':
    case 'fcu.push':
    case 'fcu.pull':
      return 'fcu';
    case 'autoflight.set':
      return 'autopilot';
    case 'lighting.set':
      return 'lighting';
    case 'engine.master':
    case 'engine.mode':
      return 'engines';
    case 'apu.master':
    case 'apu.start':
    case 'apu.bleed':
      return 'apu';
    case 'fire.pushButton':
    case 'fire.guard':
    case 'fire.test':
      return command.zone === 'apu' ? 'apu' : 'engines';
    case 'fire.agent':
      return command.agent === 'apuAgent' ? 'apu' : 'engines';
    case 'radio.setStandby':
    case 'radio.swap':
    case 'transponder.setCode':
    case 'transponder.mode':
    case 'transponder.system':
    case 'transponder.altReporting':
    case 'transponder.ident':
    case 'tcas.mode':
    case 'tcas.traffic':
      return 'radios';
    case 'panelLight.brightness':
      return 'lighting';
    case 'press.modeSel':
    case 'press.landingElevation':
    case 'press.manVs':
    case 'press.ditching':
      return 'overhead';
    case 'ground.parkingBrake':
    case 'brakes.autobrake':
    case 'brakes.antiskid':
      return 'brakes';
    case 'door.set':
      return 'doors';
    case 'groundService.toggle':
      return 'groundServices';
    case 'pushback.tug':
    case 'pushback.speed':
    case 'pushback.steer':
      return 'pushback';
    case 'fuel.pump':
    case 'fuel.crossfeed':
      return 'fuelSystem';
    case 'elec.battery':
    case 'elec.externalPower':
      return 'elecSystem';
    case 'overhead.pushbutton':
      return ['engBleed1', 'engBleed2', 'hotAir', 'ramAir'].includes(command.button)
        ? 'bleedSystem'
        : command.button === 'fuelModeSel'
          ? 'fuelSystem'
          : command.button.startsWith('hyd') || command.button.startsWith('adirs')
            ? 'overhead'
            : 'elecSystem';
    case 'aircond.pack':
    case 'aircond.packFlow':
    case 'aircond.xBleed':
    case 'aircond.zoneTemp':
      return 'bleedSystem';
    case 'adirs.mode':
    case 'oxygen.crewSupply':
    case 'calls.press':
    case 'wiper.set':
    case 'antiIce.set':
    case 'antiIce.probeWindowHeat':
      return 'overhead';
    case 'efis.setBaro':
    case 'efis.baroMode':
    case 'efis.baroUnit':
    case 'efis.ls':
    case 'efis.ndMode':
    case 'efis.ndRange':
    case 'efis.navaid':
    case 'efis.ndFilter':
    case 'efis.arpt':
    case 'efis.terrOnNd':
    case 'radar.sys':
    case 'radar.mode':
    case 'radar.gcs':
    case 'radar.multiscan':
    case 'radar.pws':
    case 'display.brightness':
    case 'ecam.press':
    case 'master.press':
      return 'efis';
    case 'thrust.set':
    case 'speedbrake.set':
    case 'speedbrake.arm':
    case 'flaps.set':
    case 'gear.lever':
    case 'trim.pitch':
    case 'trim.rudder':
      return 'flightControls';
    case 'loading.loadsheet':
      return 'boarding';
    case 'camera.setMode':
    case 'camera.selectView':
    case 'camera.reset':
    case 'camera.travel':
    case 'camera.stopTravel':
      return 'camera';
    default:
      return assertNever(command);
  }
}
