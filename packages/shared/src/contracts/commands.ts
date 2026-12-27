import { z } from 'zod';
import {
  adirsIdSchema,
  cameraModeSchema,
  cameraTravelPlanSchema,
  cameraViewTypeSchema,
  adirsModeSchema,
  antiIceIdSchema,
  autobrakeModeSchema,
  baroUnitSchema,
  batteryIdSchema,
  overheadPushbuttonIdSchema,
  callIdSchema,
  masterLightSchema,
  ecamButtonSchema,
  displayIdSchema,
  doorIdSchema,
  groundServiceIdSchema,
  efisSideSchema,
  flapsPositionSchema,
  fuelPumpIdSchema,
  ndModeSchema,
  ndRangeSchema,
  navaidModeSchema,
  ndFilterSchema,
  radarModeSchema,
  radarSysSchema,
  packIdSchema,
  packFlowSchema,
  xBleedSchema,
  airCondZoneSchema,
  wiperIdSchema,
  wiperSpeedSchema,
  engineModeSchema,
  fireZoneSchema,
  fireAgentIdSchema,
  lightIdSchema,
  lightPositionSchema,
  radioIdSchema,
  speedUnitSchema,
  altitudeIncrementSchema,
  manVsDirectionSchema,
  panelLightIdSchema,
  tcasModeSchema,
  tcasTrafficSchema,
  transponderModeSchema,
  transponderSystemSchema,
} from './cockpit';

const fcuKnobSchema = z.enum(['speed', 'heading', 'altitude', 'verticalSpeed']);
const autoflightButtonSchema = z.enum(['ap1', 'ap2', 'athr', 'loc', 'appr', 'exped', 'fd']);
/** zod 4 numbers are finite: NaN and ±Infinity are refused. */
const finite = z.number();

/**
 * The closed `AircraftCommand` union on the wire (ADR-0007). Structure only: value ranges are
 * domain invariants, checked by the server, which answers `422` with the rule's code.
 * Quantities: kt, Mach, °M, ft, ft/min, °, kHz, hPa, %, kg.
 */
export const aircraftCommandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('fcu.setSpeed'), speed: finite }),
  z.object({ type: z.literal('fcu.setMach'), mach: finite }),
  z.object({ type: z.literal('fcu.setSpeedUnit'), unit: speedUnitSchema }),
  z.object({ type: z.literal('fcu.setTrkFpa'), on: z.boolean() }),
  z.object({ type: z.literal('fcu.setAltitudeIncrement'), increment: altitudeIncrementSchema }),
  z.object({ type: z.literal('fcu.setHeading'), heading: finite.min(0).lt(360) }),
  z.object({ type: z.literal('fcu.setAltitude'), altitude: finite }),
  z.object({ type: z.literal('fcu.setVerticalSpeed'), verticalSpeed: finite }),
  z.object({ type: z.literal('fcu.setFlightPathAngle'), flightPathAngle: finite }),
  z.object({ type: z.literal('fcu.push'), knob: fcuKnobSchema }),
  z.object({ type: z.literal('fcu.pull'), knob: fcuKnobSchema }),
  z.object({ type: z.literal('autoflight.set'), button: autoflightButtonSchema, on: z.boolean() }),
  z.object({
    type: z.literal('lighting.set'),
    light: lightIdSchema,
    position: lightPositionSchema,
  }),
  z.object({
    type: z.literal('engine.master'),
    engine: z.union([z.literal(1), z.literal(2)]),
    on: z.boolean(),
  }),
  z.object({ type: z.literal('engine.mode'), mode: engineModeSchema }),
  z.object({ type: z.literal('apu.master'), on: z.boolean() }),
  z.object({ type: z.literal('apu.start') }),
  z.object({ type: z.literal('apu.bleed'), on: z.boolean() }),
  z.object({ type: z.literal('fire.pushButton'), zone: fireZoneSchema, released: z.boolean() }),
  z.object({ type: z.literal('fire.guard'), zone: fireZoneSchema, open: z.boolean() }),
  z.object({ type: z.literal('fire.agent'), agent: fireAgentIdSchema }),
  z.object({ type: z.literal('fire.test'), zone: fireZoneSchema }),
  z.object({ type: z.literal('radio.setStandby'), radio: radioIdSchema, frequency: finite }),
  z.object({ type: z.literal('radio.swap'), radio: radioIdSchema }),
  z.object({ type: z.literal('transponder.setCode'), code: z.string().max(8) }),
  z.object({ type: z.literal('transponder.mode'), mode: transponderModeSchema }),
  z.object({ type: z.literal('transponder.system'), system: transponderSystemSchema }),
  z.object({ type: z.literal('transponder.altReporting'), on: z.boolean() }),
  z.object({ type: z.literal('transponder.ident') }),
  z.object({ type: z.literal('tcas.mode'), mode: tcasModeSchema }),
  z.object({ type: z.literal('tcas.traffic'), traffic: tcasTrafficSchema }),
  z.object({ type: z.literal('ground.parkingBrake'), on: z.boolean() }),
  z.object({ type: z.literal('door.set'), door: doorIdSchema, open: z.boolean() }),
  z.object({ type: z.literal('groundService.toggle'), service: groundServiceIdSchema }),
  z.object({ type: z.literal('pushback.tug'), attached: z.boolean() }),
  z.object({ type: z.literal('pushback.speed'), factor: z.number() }),
  z.object({ type: z.literal('pushback.steer'), factor: z.number() }),
  z.object({ type: z.literal('brakes.autobrake'), mode: autobrakeModeSchema }),
  z.object({ type: z.literal('brakes.antiskid'), on: z.boolean() }),
  z.object({ type: z.literal('fuel.pump'), pump: fuelPumpIdSchema, on: z.boolean() }),
  z.object({ type: z.literal('fuel.crossfeed'), on: z.boolean() }),
  z.object({ type: z.literal('adirs.mode'), adirs: adirsIdSchema, mode: adirsModeSchema }),
  z.object({ type: z.literal('elec.battery'), battery: batteryIdSchema, on: z.boolean() }),
  z.object({ type: z.literal('elec.externalPower'), on: z.boolean() }),
  z.object({
    type: z.literal('overhead.pushbutton'),
    button: overheadPushbuttonIdSchema,
    on: z.boolean(),
  }),
  z.object({ type: z.literal('oxygen.crewSupply'), on: z.boolean() }),
  z.object({ type: z.literal('calls.press'), call: callIdSchema }),
  z.object({ type: z.literal('wiper.set'), wiper: wiperIdSchema, speed: wiperSpeedSchema }),
  z.object({ type: z.literal('antiIce.set'), system: antiIceIdSchema, on: z.boolean() }),
  z.object({ type: z.literal('antiIce.probeWindowHeat'), on: z.boolean() }),
  z.object({ type: z.literal('aircond.pack'), pack: packIdSchema, on: z.boolean() }),
  z.object({ type: z.literal('aircond.packFlow'), flow: packFlowSchema }),
  z.object({ type: z.literal('aircond.xBleed'), position: xBleedSchema }),
  z.object({ type: z.literal('aircond.zoneTemp'), zone: airCondZoneSchema, temperature: finite }),
  z.object({ type: z.literal('press.modeSel'), auto: z.boolean() }),
  /** ft; `null` = AUTO. */
  z.object({ type: z.literal('press.landingElevation'), elevation: finite.nullable() }),
  z.object({ type: z.literal('press.manVs'), direction: manVsDirectionSchema }),
  z.object({ type: z.literal('press.ditching'), on: z.boolean() }),
  /** Pressure in hPa, whatever unit the baro window shows. */
  z.object({ type: z.literal('efis.setBaro'), side: efisSideSchema, pressure: finite }),
  z.object({
    type: z.literal('efis.baroMode'),
    side: efisSideSchema,
    mode: z.enum(['std', 'qnh']),
  }),
  z.object({ type: z.literal('efis.baroUnit'), side: efisSideSchema, unit: baroUnitSchema }),
  z.object({ type: z.literal('efis.ls'), side: efisSideSchema, on: z.boolean() }),
  z.object({ type: z.literal('efis.ndMode'), side: efisSideSchema, mode: ndModeSchema }),
  z.object({ type: z.literal('efis.ndRange'), side: efisSideSchema, range: ndRangeSchema }),
  z.object({
    type: z.literal('efis.navaid'),
    side: efisSideSchema,
    navaid: z.union([z.literal(1), z.literal(2)]),
    mode: navaidModeSchema,
  }),
  z.object({ type: z.literal('efis.ndFilter'), side: efisSideSchema, filter: ndFilterSchema }),
  z.object({ type: z.literal('efis.arpt'), side: efisSideSchema, on: z.boolean() }),
  z.object({ type: z.literal('efis.terrOnNd'), side: efisSideSchema, on: z.boolean() }),
  z.object({ type: z.literal('radar.sys'), sys: radarSysSchema }),
  z.object({ type: z.literal('radar.mode'), mode: radarModeSchema }),
  z.object({ type: z.literal('radar.gcs'), auto: z.boolean() }),
  z.object({ type: z.literal('radar.multiscan'), auto: z.boolean() }),
  z.object({ type: z.literal('radar.pws'), auto: z.boolean() }),
  /** Brightness in %. */
  z.object({ type: z.literal('display.brightness'), display: displayIdSchema, brightness: finite }),
  z.object({
    type: z.literal('panelLight.brightness'),
    light: panelLightIdSchema,
    brightness: finite,
  }),
  /** Thrust lever angle (TLA) in degrees; one lever, or both without `lever`. */
  z.object({
    type: z.literal('thrust.set'),
    angle: finite,
    lever: z.union([z.literal(1), z.literal(2)]).optional(),
  }),
  /** Handle position in %. */
  z.object({ type: z.literal('speedbrake.set'), handle: finite }),
  z.object({ type: z.literal('speedbrake.arm'), armed: z.boolean() }),
  z.object({ type: z.literal('flaps.set'), position: flapsPositionSchema }),
  z.object({ type: z.literal('gear.lever'), down: z.boolean() }),
  /** Degrees. */
  z.object({ type: z.literal('trim.pitch'), angle: finite }),
  z.object({ type: z.literal('trim.rudder'), angle: finite }),
  z.object({ type: z.literal('camera.setMode'), mode: cameraModeSchema }),
  z.object({
    type: z.literal('camera.selectView'),
    view: cameraViewTypeSchema,
    index: z.number().int().nonnegative(),
  }),
  z.object({ type: z.literal('camera.reset') }),
  /** `holdSec`: how long each shot of a plan of held shots lasts (the pilot's setting). */
  z.object({
    type: z.literal('camera.travel'),
    plan: cameraTravelPlanSchema,
    holdSec: finite.optional(),
  }),
  z.object({ type: z.literal('camera.stopTravel') }),
  z.object({ type: z.literal('ecam.press'), button: ecamButtonSchema }),
  z.object({ type: z.literal('master.press'), light: masterLightSchema }),
  /** Masses in kg; stations in the aircraft's W&B order (Phase 10). */
  z.object({
    type: z.literal('loading.loadsheet'),
    passengers: z.array(finite).max(64).readonly(),
    passengerMass: finite,
    baggageMass: finite,
    cargo: z.array(finite).max(64).readonly(),
    fuel: finite,
  }),
]);
export type AircraftCommandDto = z.infer<typeof aircraftCommandSchema>;

/** `POST /api/v1/commands`. */
export const submitCommandRequestSchema = z.object({
  command: aircraftCommandSchema,
  /** The pilot confirmed a guarded command. */
  guardConfirmed: z.boolean().optional(),
});
export type SubmitCommandRequest = z.infer<typeof submitCommandRequestSchema>;

/** `202` answer to `POST /api/v1/commands`; the outcome follows on the `commands` channel. */
export const submitCommandResponseSchema = z.object({
  commandId: z.string(),
  status: z.literal('pending'),
});

export const commandStatusSchema = z.enum(['pending', 'confirmed', 'failed', 'rejected']);
export type CommandStatusDto = z.infer<typeof commandStatusSchema>;

/** `GET /api/v1/commands/:id`, and the items of the command log. */
export const commandExecutionDtoSchema = z.object({
  id: z.string(),
  command: aircraftCommandSchema,
  /** The control the command acts on, e.g. `fcu.altitude`. */
  target: z.string(),
  status: commandStatusSchema,
  guardConfirmed: z.boolean(),
  submittedAt: z.number(),
  settledAt: z.number().nullable(),
  roundTripMs: z.number().nullable(),
  outcome: z.object({ code: z.string(), detail: z.string() }).nullable(),
});
export type CommandExecutionDto = z.infer<typeof commandExecutionDtoSchema>;

/** Submit → read-back round trips of recently confirmed commands. */
export const commandLatencyDtoSchema = z.object({
  samples: z.number().int().nonnegative(),
  p50Ms: z.number().nullable(),
  p95Ms: z.number().nullable(),
  maxMs: z.number().nullable(),
});

/** `commands` WS channel and `GET /api/v1/commands`: recent executions, newest first. */
export const commandLogDtoSchema = z.object({
  recent: z.array(commandExecutionDtoSchema),
  latency: commandLatencyDtoSchema,
});
export type CommandLogDto = z.infer<typeof commandLogDtoSchema>;
