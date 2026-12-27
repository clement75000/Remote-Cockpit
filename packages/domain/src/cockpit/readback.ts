import { assertNever } from '@remote-cockpit/shared';
import type { CockpitState } from './cockpit-state';
import type { AircraftCommand, AutoflightButton } from './commands';
import { cameraViewMode, sameCameraView } from './camera';
import { CAMERA_TRAVEL_PLAN_BY_ID } from './camera-travel';
import { TUG_FACTOR_TOLERANCE } from './pushback';

/** True once the aircraft shows the state a command asked for. */
export type ReadbackPredicate = (state: CockpitState) => boolean;

const MACH_TOLERANCE = 0.005;
/** The window rounds to 1 hPa or 0.01 inHg (0.34 hPa). */
const BARO_TOLERANCE_HPA = 0.6;
/** Potentiometers read back as floats. */
const BRIGHTNESS_TOLERANCE = 1;
const TLA_TOLERANCE = 0.5;
/** The LDG ELEV knob reads back to the nearest 100 ft. */
const LDG_ELEV_TOLERANCE_FT = 50;
const SPEEDBRAKE_TOLERANCE = 2;
/** Trims move at about 1°/s: arrived, or already moving towards the target. */
const TRIM_TOLERANCE = 0.1;
/** Hold loads are written in kg; fuel targets in gallons, at the aircraft's fuel density. */
const CARGO_TOLERANCE_KG = 1;
const FUEL_TOLERANCE_KG = 15;
const MASS_TOLERANCE_KG = 0.5;
const towards = (target: number, before: number) => (now: number) =>
  Math.abs(now - target) < TRIM_TOLERANCE ||
  Math.abs(now - target) < Math.abs(before - target) - TRIM_TOLERANCE / 2;

function buttonOn(state: CockpitState, button: AutoflightButton): boolean {
  const a = state.autoflight;
  switch (button) {
    case 'ap1':
      return a.ap1;
    case 'ap2':
      return a.ap2;
    case 'athr':
      return a.autothrust !== 'off';
    case 'loc':
      return a.loc;
    case 'appr':
      return a.appr;
    case 'exped':
      return a.exped;
    case 'fd':
      return a.flightDirector;
    default:
      return assertNever(button);
  }
}

/**
 * Why an aircraft commonly ignores a command, added to a read-back timeout so the pilot knows what
 * to check. `null` when there is no typical cause beyond the command not reaching the aircraft.
 */
export function readbackHint(command: AircraftCommand): string | null {
  switch (command.type) {
    case 'fcu.setAltitude':
      return 'If the FCU shows a rounded value, check the ALT increment switch (100 / 1000).';
    case 'fcu.push':
      switch (command.knob) {
        case 'speed':
          return 'Managed speed needs a flight plan and performance data (V2) in the MCDU.';
        case 'heading':
          return 'NAV needs an active flight plan in the MCDU.';
        case 'altitude':
          return 'Managed altitude needs an active flight plan in the MCDU.';
        case 'verticalSpeed':
          return null;
        default:
          return assertNever(command.knob);
      }
    case 'thrust.set':
      return 'A hardware throttle connected to the simulator overrides the tablet when it moves.';
    case 'trim.pitch':
      return 'The pitch trim needs hydraulic pressure (green or yellow system).';
    case 'brakes.autobrake':
      return 'The autobrake arms only with green hydraulic pressure and A/SKID on; MAX only on the ground.';
    case 'efis.setBaro':
      return 'The baro window shows hPa or inHg: check the unit selector on that EFIS panel.';
    case 'loading.loadsheet':
      return 'Check that the aircraft is powered; boarding set from the flyPad at the same time overrides it.';
    case 'fcu.setSpeed':
    case 'fcu.setMach':
    case 'fcu.setSpeedUnit':
    case 'fcu.setTrkFpa':
    case 'fcu.setAltitudeIncrement':
    case 'fcu.setHeading':
    case 'fcu.setVerticalSpeed':
    case 'fcu.setFlightPathAngle':
    case 'fcu.pull':
    case 'autoflight.set':
    case 'lighting.set':
    case 'engine.master':
    case 'engine.mode':
    case 'apu.master':
    case 'apu.start':
    case 'apu.bleed':
    case 'fire.pushButton':
    case 'fire.guard':
    case 'fire.agent':
    case 'fire.test':
    case 'radio.setStandby':
    case 'radio.swap':
    case 'transponder.setCode':
    case 'ground.parkingBrake':
    case 'door.set':
    case 'speedbrake.set':
    case 'speedbrake.arm':
    case 'flaps.set':
    case 'gear.lever':
    case 'trim.rudder':
    case 'brakes.antiskid':
    case 'fuel.pump':
    case 'fuel.crossfeed':
    case 'adirs.mode':
    case 'elec.battery':
    case 'elec.externalPower':
    case 'overhead.pushbutton':
    case 'oxygen.crewSupply':
    case 'calls.press':
    case 'wiper.set':
    case 'antiIce.set':
    case 'antiIce.probeWindowHeat':
    case 'aircond.pack':
    case 'aircond.packFlow':
    case 'aircond.xBleed':
    case 'aircond.zoneTemp':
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
    case 'panelLight.brightness':
    case 'transponder.mode':
    case 'transponder.system':
    case 'transponder.altReporting':
    case 'tcas.mode':
    case 'tcas.traffic':
    case 'press.modeSel':
    case 'press.landingElevation':
    case 'press.manVs':
    case 'press.ditching':
    case 'ecam.press':
    case 'master.press':
    case 'groundService.toggle':
      return null;
    case 'pushback.tug':
      return 'The tug comes only when the aircraft is stopped with the parking brake set or released.';
    case 'pushback.speed':
    case 'pushback.steer':
      return 'The tug obeys only once attached, with the aircraft pushback system enabled.';
    case 'camera.setMode':
    case 'camera.selectView':
    case 'camera.reset':
    case 'camera.travel':
    case 'camera.stopTravel':
      return 'Cameras do not switch while a menu, the pause screen or the replay is shown.';
    case 'transponder.ident':
      return 'IDENT needs the selected transponder system powered.';
    default:
      return assertNever(command);
  }
}

/**
 * The expected read-back of a command (ADR-0007): what the aircraft must show for the command to
 * count as confirmed. It is aircraft-agnostic, because it reads the domain `CockpitState`; each
 * aircraft profile only maps its variables into that state. `baseline` is the state when the
 * command was sent, for commands whose effect is relative (swap, a door that starts moving).
 */
export function expectedReadback(
  command: AircraftCommand,
  baseline: CockpitState,
): ReadbackPredicate {
  switch (command.type) {
    case 'fcu.setSpeed':
      return ({ autoflight: a }) => a.speedUnit === 'kt' && a.selectedSpeed === command.speed;
    case 'fcu.setMach':
      return ({ autoflight: a }) =>
        a.speedUnit === 'mach' &&
        a.selectedMach !== null &&
        Math.abs(a.selectedMach - command.mach) < MACH_TOLERANCE;
    case 'fcu.setSpeedUnit':
      return ({ autoflight: a }) => a.speedUnit === command.unit;
    case 'fcu.setTrkFpa':
      return ({ autoflight: a }) => a.trkFpa === command.on;
    case 'fcu.setAltitudeIncrement':
      return ({ autoflight: a }) => a.altitudeIncrement === command.increment;
    case 'fcu.setHeading':
      return ({ autoflight: a }) => a.selectedHeading === command.heading;
    case 'fcu.setAltitude':
      return ({ autoflight: a }) => a.selectedAltitude === command.altitude;
    case 'fcu.setVerticalSpeed':
      return ({ autoflight: a }) => a.selectedVerticalSpeed === command.verticalSpeed;
    case 'fcu.setFlightPathAngle':
      return ({ autoflight: a }) => a.selectedFlightPathAngle === command.flightPathAngle;
    case 'fcu.push':
      switch (command.knob) {
        case 'speed':
          return ({ autoflight: a }) => a.speedManaged;
        case 'heading':
          return ({ autoflight: a }) => a.headingManaged;
        case 'altitude':
          return ({ autoflight: a }) => a.altitudeManaged;
        case 'verticalSpeed':
          // Pushing the V/S knob levels off: V/S 0, or FPA 0 in TRK-FPA mode.
          return ({ autoflight: a }) =>
            a.selectedVerticalSpeed === 0 || a.selectedFlightPathAngle === 0;
        default:
          return assertNever(command.knob);
      }
    case 'fcu.pull':
      switch (command.knob) {
        case 'speed':
          return ({ autoflight: a }) => !a.speedManaged;
        case 'heading':
          return ({ autoflight: a }) => !a.headingManaged && a.selectedHeading !== null;
        case 'altitude':
          return ({ autoflight: a }) => !a.altitudeManaged;
        case 'verticalSpeed':
          return ({ autoflight: a }) =>
            a.selectedVerticalSpeed !== null || a.selectedFlightPathAngle !== null;
        default:
          return assertNever(command.knob);
      }
    case 'autoflight.set':
      return (state) => buttonOn(state, command.button) === command.on;
    case 'lighting.set':
      return (state) => state.lighting[command.light] === command.position;
    case 'engine.master':
      return (state) =>
        (command.engine === 1 ? state.engines.engine1 : state.engines.engine2).master ===
        command.on;
    case 'engine.mode':
      return (state) => state.engines.mode === command.mode;
    case 'apu.master':
      return (state) => state.apu.master === command.on;
    case 'apu.start':
      return (state) => state.apu.startPushed || state.apu.available;
    case 'apu.bleed':
      return (state) => state.apu.bleed === command.on;
    case 'fire.pushButton':
      return (state) => state.fire[command.zone] === command.released;
    case 'fire.guard':
      return (state) => state.firePanel.guards[command.zone] === command.open;
    case 'fire.agent':
      return (state) => state.firePanel.agentsDischarged[command.agent];
    case 'fire.test':
      // Momentary: confirmed once the FIRE pushbutton lights up for the test.
      return (state) => state.firePanel.lights.handles[command.zone];
    case 'radio.setStandby':
      return (state) => state.radios[command.radio].standby === command.frequency;
    case 'radio.swap': {
      const before = baseline.radios[command.radio];
      return (state) =>
        state.radios[command.radio].active === before.standby &&
        state.radios[command.radio].standby === before.active;
    }
    case 'transponder.setCode':
      return (state) => state.radios.transponderCode === command.code;
    case 'transponder.mode':
      return (state) => state.radios.atc.mode === command.mode;
    case 'transponder.system':
      return (state) => state.radios.atc.system === command.system;
    case 'transponder.altReporting':
      return (state) => state.radios.atc.altReporting === command.on;
    case 'transponder.ident':
      return (state) => state.radios.atc.ident;
    case 'tcas.mode':
      return (state) => state.radios.tcas.mode === command.mode;
    case 'tcas.traffic':
      return (state) => state.radios.tcas.traffic === command.traffic;
    case 'press.modeSel':
      return (state) => state.overhead.cabinPressure.modeSelAuto === command.auto;
    case 'press.landingElevation':
      return ({ overhead: { cabinPressure: p } }) =>
        command.elevation === null
          ? p.landingElevation === null
          : p.landingElevation !== null &&
            Math.abs(p.landingElevation - command.elevation) < LDG_ELEV_TOLERANCE_FT;
    case 'press.manVs':
      // Momentary: confirmed once the aircraft shows it held (it springs back right after).
      return (state) => state.overhead.cabinPressure.manVs === command.direction;
    case 'press.ditching':
      return (state) => state.overhead.cabinPressure.ditching === command.on;
    case 'ground.parkingBrake':
      return (state) => state.ground.parkingBrake === command.on;
    case 'door.set':
      // Doors take seconds to travel: the read-back is the door leaving its end position.
      return (state) => state.ground.doors[command.door] !== (command.open ? 'closed' : 'open');
    case 'brakes.autobrake':
      return (state) => state.ground.autobrake === command.mode;
    case 'brakes.antiskid':
      return (state) => state.ground.antiskid === command.on;
    case 'fuel.pump':
      return (state) => state.overhead.fuelPumps[command.pump] === command.on;
    case 'fuel.crossfeed':
      return (state) => state.overhead.fuelCrossfeed === command.on;
    case 'adirs.mode':
      return (state) => state.overhead.adirs[command.adirs] === command.mode;
    case 'elec.battery':
      return (state) => state.overhead.batteries[command.battery] === command.on;
    case 'elec.externalPower':
      return (state) => state.overhead.externalPower.on === command.on;
    case 'overhead.pushbutton':
      return (state) => state.overhead.pushbuttons[command.button] === command.on;
    case 'oxygen.crewSupply':
      return (state) => state.overhead.crewOxygen === command.on;
    case 'calls.press':
      // Momentary: confirmed once the aircraft shows it held (it is released right after).
      return (state) => state.overhead.calls[command.call];
    case 'wiper.set':
      return (state) => state.overhead.wipers[command.wiper] === command.speed;
    case 'antiIce.set':
      return (state) => state.overhead.antiIce[command.system] === command.on;
    case 'antiIce.probeWindowHeat':
      return (state) => state.overhead.probeWindowHeat === command.on;
    case 'aircond.pack':
      return (state) => state.overhead.packs[command.pack] === command.on;
    case 'aircond.packFlow':
      return (state) => state.overhead.airCond.packFlow === command.flow;
    case 'aircond.xBleed':
      return (state) => state.overhead.airCond.xBleed === command.position;
    case 'aircond.zoneTemp':
      // The knob moves in 5/300 steps (0.2 °C): within one step.
      return (state) =>
        Math.abs(state.overhead.airCond.zoneTemps[command.zone] - command.temperature) < 0.25;
    case 'efis.setBaro':
      return (state) => {
        const { baro } = state.efis[command.side];
        return baro !== null && Math.abs(baro - command.pressure) < BARO_TOLERANCE_HPA;
      };
    case 'efis.baroMode':
      return (state) => state.efis[command.side].baroMode === command.mode;
    case 'efis.baroUnit':
      return (state) => state.efis[command.side].baroUnit === command.unit;
    case 'efis.ls':
      return (state) => state.efis[command.side].ls === command.on;
    case 'efis.ndMode':
      return (state) => state.efis[command.side].ndMode === command.mode;
    case 'efis.ndRange':
      return (state) => state.efis[command.side].ndRange === command.range;
    case 'efis.navaid':
      return (state) => state.efis[command.side].navaids[command.navaid - 1] === command.mode;
    case 'efis.ndFilter':
      return (state) => state.efis[command.side].ndFilter === command.filter;
    case 'efis.arpt':
      return (state) => state.efis[command.side].arpt === command.on;
    case 'efis.terrOnNd':
      return (state) => state.efis[command.side].terrOnNd === command.on;
    case 'radar.sys':
      return (state) => state.radar.sys === command.sys;
    case 'radar.mode':
      return (state) => state.radar.mode === command.mode;
    case 'radar.gcs':
      return (state) => state.radar.gcs === command.auto;
    case 'radar.multiscan':
      return (state) => state.radar.multiscan === command.auto;
    case 'radar.pws':
      return (state) => state.radar.pws === command.auto;
    case 'display.brightness':
      return (state) =>
        Math.abs(state.displays[command.display] - command.brightness) < BRIGHTNESS_TOLERANCE;
    case 'panelLight.brightness':
      return (state) =>
        Math.abs(state.panelLights[command.light] - command.brightness) < BRIGHTNESS_TOLERANCE;
    case 'thrust.set':
      return ({ flightControls: { thrustLevers: t } }) =>
        (command.lever === 2 || Math.abs(t.lever1 - command.angle) < TLA_TOLERANCE) &&
        (command.lever === 1 || Math.abs(t.lever2 - command.angle) < TLA_TOLERANCE);
    case 'speedbrake.set':
      return ({ flightControls: { speedbrake } }) =>
        Math.abs(speedbrake.handle - command.handle) < SPEEDBRAKE_TOLERANCE;
    case 'speedbrake.arm':
      return (state) => state.flightControls.speedbrake.groundSpoilersArmed === command.armed;
    case 'flaps.set':
      return (state) => state.flightControls.flaps === command.position;
    case 'gear.lever':
      // The lever moves at once; the legs take seconds and are shown, not awaited.
      return (state) => state.flightControls.landingGear.leverDown === command.down;
    case 'trim.pitch': {
      const reached = towards(command.angle, baseline.flightControls.pitchTrim);
      return (state) => reached(state.flightControls.pitchTrim);
    }
    case 'trim.rudder': {
      const reached = towards(command.angle, baseline.flightControls.rudderTrim);
      return (state) => reached(state.flightControls.rudderTrim);
    }
    case 'camera.setMode':
      return ({ camera }) => camera?.mode === command.mode;
    case 'camera.selectView':
      return ({ camera }) =>
        camera?.mode === cameraViewMode(command.view) &&
        sameCameraView(camera.view, { type: command.view, index: command.index });
    case 'ecam.press':
    case 'master.press':
      // A momentary pushbutton the state does not show: done once the simulator took it. (A
      // MASTER light can stay on after the press when the FWS keeps a warning that is not cleared.)
      return () => true;
    case 'camera.reset':
      // Recentring changes nothing the state shows: done once the simulator took it.
      return () => true;
    case 'camera.travel': {
      // A view sequence starts on its first view; a move's 6DOF camera reads as no selectable mode.
      const first = CAMERA_TRAVEL_PLAN_BY_ID[command.plan].views?.[0]?.view ?? null;
      return first
        ? ({ camera }) => camera !== null && sameCameraView(camera.view, first)
        : ({ camera }) => camera?.mode === 'other';
    }
    case 'camera.stopTravel':
      return ({ camera }) => camera !== null && camera.mode !== 'other';
    case 'groundService.toggle':
      // A request: the vehicle takes tens of seconds to come or go, and the simulator does not
      // report the jet bridge or the trucks. Done once the simulator took it.
      return () => true;
    case 'pushback.tug':
      // The simulator's pushback state flips at once; the tug then drives up (IN TRANSIT).
      return ({ ground }) => ground.pushback === command.attached;
    case 'pushback.speed':
      return ({ ground }) =>
        Math.abs(ground.tug.speedFactor - command.factor) <= TUG_FACTOR_TOLERANCE;
    case 'pushback.steer':
      return ({ ground }) =>
        Math.abs(ground.tug.steerFactor - command.factor) <= TUG_FACTOR_TOLERANCE;
    case 'loading.loadsheet':
      return ({ loading }) =>
        loading?.targetPassengers.length === command.passengers.length &&
        loading.targetPassengers.every((n, i) => n === command.passengers[i]) &&
        loading.targetCargo.length === command.cargo.length &&
        loading.targetCargo.every(
          (kg, i) => Math.abs(kg - (command.cargo[i] ?? 0)) <= CARGO_TOLERANCE_KG,
        ) &&
        Math.abs(loading.targetFuel - command.fuel) <= FUEL_TOLERANCE_KG &&
        Math.abs(loading.passengerMass - command.passengerMass) <= MASS_TOLERANCE_KG;
    default:
      return assertNever(command);
  }
}
