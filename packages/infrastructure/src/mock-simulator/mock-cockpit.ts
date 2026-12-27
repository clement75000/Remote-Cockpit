import {
  degreesMagnetic,
  feet,
  feetPerMinute,
  flightPathAngle,
  flightPathAngleOf,
  hectopascals,
  kilohertz,
  knots,
  leverAngle,
  mach,
  percent,
  trimAngle,
  cameraViewMode,
  CAMERA_TRAVEL_PLAN_BY_ID,
  type AircraftCommand,
  type CockpitState,
  type EfisSide,
  type EfisState,
  type EngineState,
  type PositionState,
  type Timestamp,
  GEAR_DOWN_LOCKED,
  type OverheadPushbuttonId,
  celsius,
  volts,
  ECAM_LIGHTS_OFF,
  MASTER_LIGHTS_OFF,
  ECAM_PAGE_KEYS,
  NO_TUG,
} from '@remote-cockpit/domain';
import { assertNever } from '@remote-cockpit/shared';
import { initialMockLoading } from './mock-load';

/** The mock A32NX at the start of its scenario: engines running, taxiing out of the gate. */
export function initialMockCockpit(sampledAt: Timestamp): CockpitState {
  return {
    sampledAt,
    autoflight: {
      speedUnit: 'kt',
      selectedSpeed: null,
      selectedMach: null,
      speedManaged: true,
      selectedHeading: null,
      headingManaged: true,
      selectedAltitude: feet(5000),
      altitudeManaged: true,
      selectedVerticalSpeed: null,
      selectedFlightPathAngle: null,
      ap1: false,
      ap2: false,
      autothrust: 'off',
      loc: false,
      appr: false,
      exped: false,
      flightDirector: true,
      trkFpa: false,
      altitudeIncrement: 1000,
    },
    lighting: {
      beacon: 'on',
      wing: 'off',
      navLogo: 'sys1',
      runwayTurnoff: 'on',
      landing: 'retract',
      nose: 'taxi',
      strobe: 'auto',
      seatBelts: 'on',
      noSmoking: 'auto',
      emerExit: 'arm',
      iceIndStbyCompass: 'off',
      dome: 'dim',
      annunciator: 'brt',
    },
    engines: {
      engine1: { master: true, state: 'running', n1: percent(19.5) },
      engine2: { master: true, state: 'running', n1: percent(19.5) },
      mode: 'norm',
    },
    apu: { master: false, startPushed: false, available: false, bleed: false },
    fire: { eng1: false, eng2: false, apu: false },
    firePanel: {
      guards: { eng1: false, eng2: false, apu: false },
      agentsDischarged: {
        eng1Agent1: false,
        eng1Agent2: false,
        apuAgent: false,
        eng2Agent1: false,
        eng2Agent2: false,
      },
      lights: {
        handles: { eng1: false, eng2: false, apu: false },
        agents: {
          eng1Agent1: { upper: false, lower: false },
          eng1Agent2: { upper: false, lower: false },
          apuAgent: { upper: false, lower: false },
          eng2Agent1: { upper: false, lower: false },
          eng2Agent2: { upper: false, lower: false },
        },
      },
    },
    radios: {
      com1: { active: kilohertz(121_805), standby: kilohertz(119_255) },
      com2: { active: kilohertz(121_500), standby: kilohertz(122_800) },
      nav1: { active: kilohertz(108_700), standby: kilohertz(110_300) },
      nav2: { active: kilohertz(115_350), standby: kilohertz(113_850) },
      transponderCode: '1000',
      atc: { system: 1, mode: 'auto', altReporting: true, ident: false },
      tcas: { mode: 'taRa', traffic: 'all' },
    },
    ground: {
      parkingBrake: false,
      doors: { main: 'closed', catering: 'closed', cargo: 'closed' },
      autobrake: 'max',
      antiskid: true,
      pushback: false,
      tug: NO_TUG,
    },
    overhead: {
      fuelPumps: { l1: true, l2: true, c1: true, c2: true, r1: true, r2: true },
      fuelCrossfeed: false,
      adirs: { ir1: 'nav', ir2: 'nav', ir3: 'nav' },
      batteries: { bat1: true, bat2: true },
      batteryVoltage: { bat1: volts(28), bat2: volts(27.6) },
      pushbuttons: {
        gen1: true,
        gen2: true,
        apuGen: true,
        busTie: true,
        acEssFeed: true,
        commercial: true,
        galyCab: true,
        hydEng1Pump: true,
        hydEng2Pump: true,
        hydBlueElecPump: true,
        hydYellowElecPump: true,
        hydPtu: true,
        fuelModeSel: true,
        adirsIr1: true,
        adirsIr2: true,
        adirsIr3: true,
        adirsAdr1: true,
        adirsAdr2: true,
        adirsAdr3: true,
        engBleed1: true,
        engBleed2: true,
        hotAir: true,
        ramAir: true,
      },
      externalPower: { available: false, on: false },
      crewOxygen: true,
      calls: { mech: false, all: false, fwd: false, aft: false },
      wipers: { left: 'off', right: 'off' },
      antiIce: { wing: false, eng1: false, eng2: false },
      probeWindowHeat: false,
      packs: { pack1: true, pack2: true },
      airCond: {
        packFlow: 'norm',
        xBleed: 'auto',
        zoneTemps: { cockpit: celsius(24), fwdCabin: celsius(24), aftCabin: celsius(24) },
      },
      cabinPressure: { modeSelAuto: true, landingElevation: null, manVs: null, ditching: false },
      lights: mockLights({
        batteries: { bat1: true, bat2: true },
        fuelPumps: { l1: true, l2: true, c1: true, c2: true, r1: true, r2: true },
        fuelCrossfeed: false,
        externalPower: { available: false, on: false },
        packs: { pack1: true, pack2: true },
        antiIce: { wing: false, eng1: false, eng2: false },
        probeWindowHeat: false,
        crewOxygen: true,
        pushbuttons: {
          gen1: true,
          gen2: true,
          apuGen: true,
          busTie: true,
          acEssFeed: true,
          commercial: true,
          galyCab: true,
          hydEng1Pump: true,
          hydEng2Pump: true,
          hydBlueElecPump: true,
          hydYellowElecPump: true,
          hydPtu: true,
          fuelModeSel: true,
          adirsIr1: true,
          adirsIr2: true,
          adirsIr3: true,
          adirsAdr1: true,
          adirsAdr2: true,
          adirsAdr3: true,
          engBleed1: true,
          engBleed2: true,
          hotAir: true,
          ramAir: true,
        },
        cabinPressure: { modeSelAuto: true, landingElevation: null, manVs: null, ditching: false },
      }),
    },
    efis: {
      capt: {
        baroMode: 'qnh',
        baroUnit: 'hPa',
        baro: hectopascals(1018),
        ls: false,
        ndMode: 'arc',
        ndRange: 40,
        navaids: ['off', 'off'],
        ndFilter: 'none',
        arpt: false,
        terrOnNd: false,
      },
      fo: {
        baroMode: 'qnh',
        baroUnit: 'hPa',
        baro: hectopascals(1018),
        ls: false,
        ndMode: 'arc',
        ndRange: 40,
        navaids: ['off', 'off'],
        ndFilter: 'none',
        arpt: false,
        terrOnNd: false,
      },
    },
    radar: { sys: 'sys1', mode: 'wx', gcs: true, multiscan: true, pws: true },
    displays: {
      captPfd: percent(100),
      captNd: percent(100),
      foPfd: percent(100),
      foNd: percent(100),
      ecamUpper: percent(100),
      ecamLower: percent(100),
    },
    panelLights: {
      floodMainPanel: percent(50),
      integMainPanel: percent(50),
      floodPedestal: percent(50),
      ovhdInteg: percent(50),
    },
    ecamLights: ECAM_LIGHTS_OFF,
    toConfigNormal: false,
    cabinReady: false,
    masterLights: MASTER_LIGHTS_OFF,
    flightControls: {
      thrustLevers: { lever1: leverAngle(0), lever2: leverAngle(0) },
      speedbrake: { handle: percent(0), groundSpoilersArmed: false },
      flaps: '1',
      flapsSurface: percent(25),
      pitchTrim: trimAngle(2.5),
      rudderTrim: trimAngle(0),
      landingGear: GEAR_DOWN_LOCKED,
    },
    loading: initialMockLoading(),
    simQnh: hectopascals(1018),
    camera: {
      mode: 'cockpit',
      view: { type: 'pilot', index: 2 },
      viewCounts: { pilot: 5, instrument: 8, quickview: 8, externalQuickview: 8, fixed: 19 },
    },
  };
}

const roundTo = (value: number, step: number) => Math.round(value / step) * step;

const engine = (master: boolean, current: EngineState): EngineState => ({
  master,
  state: master ? (current.state === 'running' ? 'running' : 'starting') : 'off',
  n1: master ? current.n1 : percent(0),
});

/**
 * How the simulated A32NX reacts to a command: the FCU and switch logic, simplified. Pure, so
 * the Mock stays deterministic. Slow processes (engine and APU spool-up) are finished by the
 * provider's timers.
 */
export function applyMockCommand(
  state: CockpitState,
  command: AircraftCommand,
  flight: PositionState,
): CockpitState {
  const a = state.autoflight;
  const with_ = (patch: Partial<Omit<CockpitState, 'sampledAt'>>): CockpitState => ({
    ...state,
    ...patch,
  });
  const fcu = (patch: Partial<CockpitState['autoflight']>) =>
    with_({ autoflight: { ...a, ...patch } });
  /** The V/S-FPA window in the given mode: the vertical path being flown, or dashes. */
  const verticalWindow = (trkFpa: boolean, shown: boolean) => ({
    selectedVerticalSpeed:
      shown && !trkFpa ? feetPerMinute(roundTo(flight.verticalSpeed, 100)) : null,
    selectedFlightPathAngle:
      shown && trkFpa
        ? (flightPathAngleOf(flight.verticalSpeed, flight.groundSpeed) ?? flightPathAngle(0))
        : null,
  });
  const o = state.overhead;
  const fc = state.flightControls;
  const controls = (patch: Partial<CockpitState['flightControls']>) =>
    with_({ flightControls: { ...fc, ...patch } });
  const ovhd = (patch: Partial<CockpitState['overhead']>) => {
    const next = { ...o, ...patch };
    const lights = mockLights(next);
    // APU BLEED's lens follows `apu.bleed`, outside the overhead state: keep it as it is.
    return with_({
      overhead: {
        ...next,
        lights: {
          ...lights,
          pushbuttons: { ...lights.pushbuttons, apuBleed: o.lights.pushbuttons.apuBleed },
        },
      },
    });
  };
  const efis = (side: EfisSide, patch: Partial<EfisState>) =>
    with_({ efis: { ...state.efis, [side]: { ...state.efis[side], ...patch } } });
  const r = state.radios;
  const atc = (patch: Partial<CockpitState['radios']['atc']>) =>
    with_({ radios: { ...r, atc: { ...r.atc, ...patch } } });
  const tcas = (patch: Partial<CockpitState['radios']['tcas']>) =>
    with_({ radios: { ...r, tcas: { ...r.tcas, ...patch } } });
  const ground = (patch: Partial<CockpitState['ground']>) =>
    with_({ ground: { ...state.ground, ...patch } });
  const tug = (patch: Partial<CockpitState['ground']['tug']>) =>
    ground({ tug: { ...state.ground.tug, ...patch } });
  const cabin = (patch: Partial<CockpitState['overhead']['cabinPressure']>) =>
    ovhd({ cabinPressure: { ...o.cabinPressure, ...patch } });
  const radar = (patch: Partial<CockpitState['radar']>) =>
    with_({ radar: { ...state.radar, ...patch } });
  switch (command.type) {
    case 'fcu.setSpeed':
      return fcu({ selectedSpeed: command.speed });
    case 'fcu.setMach':
      return fcu({ selectedMach: command.mach });
    case 'fcu.setSpeedUnit':
      return command.unit === a.speedUnit
        ? state
        : fcu({
            speedUnit: command.unit,
            selectedSpeed: command.unit === 'kt' && !a.speedManaged ? knots(280) : null,
            selectedMach: command.unit === 'mach' && !a.speedManaged ? mach(0.78) : null,
          });
    case 'fcu.setTrkFpa':
      // The window keeps its selection across the change, as the vertical path being flown.
      return fcu({
        trkFpa: command.on,
        ...verticalWindow(
          command.on,
          a.selectedVerticalSpeed !== null || a.selectedFlightPathAngle !== null,
        ),
      });
    case 'fcu.setAltitudeIncrement':
      return fcu({ altitudeIncrement: command.increment });
    case 'fcu.setHeading':
      return fcu({ selectedHeading: command.heading });
    case 'fcu.setAltitude':
      return fcu({ selectedAltitude: command.altitude });
    case 'fcu.setVerticalSpeed':
      return fcu({ selectedVerticalSpeed: command.verticalSpeed });
    case 'fcu.setFlightPathAngle':
      return fcu({ selectedFlightPathAngle: command.flightPathAngle });
    case 'fcu.push':
      switch (command.knob) {
        case 'speed':
          return fcu({ speedManaged: true, selectedSpeed: null, selectedMach: null });
        case 'heading':
          return fcu({ headingManaged: true, selectedHeading: null });
        case 'altitude':
          return fcu({ altitudeManaged: true });
        case 'verticalSpeed':
          return fcu(
            a.trkFpa
              ? { selectedFlightPathAngle: flightPathAngle(0) }
              : { selectedVerticalSpeed: feetPerMinute(0) },
          );
        default:
          return assertNever(command.knob);
      }
    case 'fcu.pull':
      switch (command.knob) {
        case 'speed':
          return fcu({
            speedManaged: false,
            selectedSpeed:
              a.speedUnit === 'kt'
                ? (a.selectedSpeed ?? knots(Math.max(100, Math.round(flight.indicatedAirspeed))))
                : null,
            selectedMach: a.speedUnit === 'mach' ? (a.selectedMach ?? mach(0.78)) : null,
          });
        case 'heading':
          return fcu({
            headingManaged: false,
            selectedHeading: a.selectedHeading ?? degreesMagnetic(Math.round(flight.heading)),
          });
        case 'altitude':
          return fcu({ altitudeManaged: false });
        case 'verticalSpeed':
          return a.selectedVerticalSpeed !== null || a.selectedFlightPathAngle !== null
            ? state
            : fcu(verticalWindow(a.trkFpa, true));
        default:
          return assertNever(command.knob);
      }
    case 'autoflight.set': {
      const { button } = command;
      switch (button) {
        case 'ap1':
          return fcu({ ap1: command.on });
        case 'ap2':
          return fcu({ ap2: command.on });
        case 'athr':
          return fcu({ autothrust: command.on ? (flight.onGround ? 'armed' : 'active') : 'off' });
        case 'loc':
          return fcu({ loc: command.on, appr: command.on ? false : a.appr });
        case 'appr':
          return fcu({ appr: command.on, loc: command.on ? false : a.loc });
        case 'exped':
          return fcu({ exped: command.on });
        case 'fd':
          return fcu({ flightDirector: command.on });
        default:
          return assertNever(button);
      }
    }
    case 'lighting.set': {
      const lighting = { ...state.lighting, [command.light]: command.position };
      if (command.light !== 'annunciator') return with_({ lighting });
      // ANN LT TEST lights both attention getters; leaving TEST puts them out.
      const testing = command.position === 'test';
      return testing === (state.lighting.annunciator === 'test')
        ? with_({ lighting })
        : with_({ lighting, masterLights: { warning: testing, caution: testing } });
    }
    case 'engine.master':
      return with_({
        engines:
          command.engine === 1
            ? { ...state.engines, engine1: engine(command.on, state.engines.engine1) }
            : { ...state.engines, engine2: engine(command.on, state.engines.engine2) },
      });
    case 'engine.mode':
      return with_({ engines: { ...state.engines, mode: command.mode } });
    case 'apu.master':
      return with_({
        apu: command.on
          ? { ...state.apu, master: true }
          : { master: false, startPushed: false, available: false, bleed: state.apu.bleed },
      });
    case 'apu.start':
      return state.apu.master ? with_({ apu: { ...state.apu, startPushed: true } }) : state;
    case 'apu.bleed':
      return with_({
        apu: { ...state.apu, bleed: command.on },
        overhead: {
          ...o,
          lights: {
            ...o.lights,
            pushbuttons: { ...o.lights.pushbuttons, apuBleed: { upper: false, lower: command.on } },
          },
        },
      });
    case 'fire.pushButton': {
      const fire = { ...state.fire, [command.zone]: command.released };
      return with_({ fire, firePanel: mockFirePanel(state.firePanel, fire) });
    }
    case 'fire.guard':
      return with_({
        firePanel: mockFirePanel(
          {
            ...state.firePanel,
            guards: { ...state.firePanel.guards, [command.zone]: command.open },
          },
          state.fire,
        ),
      });
    case 'fire.agent':
      return with_({
        firePanel: mockFirePanel(
          {
            ...state.firePanel,
            agentsDischarged: { ...state.firePanel.agentsDischarged, [command.agent]: true },
          },
          state.fire,
        ),
      });
    case 'fire.test': // lit while held; the provider releases it after a moment
      // The test raises the ENG / APU FIRE warning: MASTER WARN lights until pressed or released.
      return with_({
        firePanel: mockFirePanel(state.firePanel, state.fire, command.zone),
        masterLights: { ...state.masterLights, warning: true },
      });
    case 'radio.setStandby':
      return with_({
        radios: {
          ...state.radios,
          [command.radio]: { ...state.radios[command.radio], standby: command.frequency },
        },
      });
    case 'radio.swap': {
      const radio = state.radios[command.radio];
      return with_({
        radios: {
          ...state.radios,
          [command.radio]: { active: radio.standby, standby: radio.active },
        },
      });
    }
    case 'transponder.setCode':
      return with_({ radios: { ...r, transponderCode: command.code } });
    case 'transponder.mode':
      return atc({ mode: command.mode });
    case 'transponder.system':
      return atc({ system: command.system });
    case 'transponder.altReporting':
      return atc({ altReporting: command.on });
    case 'transponder.ident': // reset by the provider after a moment
      return atc({ ident: true });
    case 'tcas.mode':
      return tcas({ mode: command.mode });
    case 'tcas.traffic':
      return tcas({ traffic: command.traffic });
    case 'press.modeSel':
      return cabin({ modeSelAuto: command.auto });
    case 'press.landingElevation':
      return cabin({ landingElevation: command.elevation });
    case 'press.manVs': // released by the provider after a moment
      return cabin({ manVs: command.direction });
    case 'press.ditching':
      return cabin({ ditching: command.on });
    case 'panelLight.brightness':
      return with_({
        panelLights: { ...state.panelLights, [command.light]: percent(command.brightness) },
      });
    case 'ground.parkingBrake':
      return ground({ parkingBrake: command.on });
    case 'door.set':
      return ground({ doors: { ...state.ground.doors, [command.door]: 'moving' } });
    case 'groundService.toggle':
      // The vehicle comes or goes after a while (MockSimulatorProvider).
      return state;
    case 'pushback.tug':
      // The tug drives up or away, then attaches or is gone (MockSimulatorProvider).
      return state.ground.pushback === command.attached
        ? state
        : ground({
            pushback: command.attached,
            tug: { status: 'inTransit', systemEnabled: true, speedFactor: 0, steerFactor: 0 },
          });
    case 'pushback.speed':
      return tug({ speedFactor: command.factor });
    case 'pushback.steer':
      return tug({ steerFactor: command.factor });
    case 'brakes.autobrake':
      return ground({ autobrake: command.mode });
    case 'brakes.antiskid':
      return ground({ antiskid: command.on });
    case 'fuel.pump':
      return ovhd({ fuelPumps: { ...o.fuelPumps, [command.pump]: command.on } });
    case 'fuel.crossfeed':
      return ovhd({ fuelCrossfeed: command.on });
    case 'adirs.mode':
      return ovhd({ adirs: { ...o.adirs, [command.adirs]: command.mode } });
    case 'elec.battery':
      return ovhd({ batteries: { ...o.batteries, [command.battery]: command.on } });
    case 'overhead.pushbutton':
      return ovhd({ pushbuttons: { ...o.pushbuttons, [command.button]: command.on } });
    case 'elec.externalPower':
      return o.externalPower.available
        ? ovhd({ externalPower: { available: true, on: command.on } })
        : state;
    case 'oxygen.crewSupply':
      return ovhd({ crewOxygen: command.on });
    case 'calls.press': {
      // Released by the provider after a moment. A cabin call latches CABIN READY, as the FWS does.
      const pressed = ovhd({ calls: { ...o.calls, [command.call]: true } });
      return command.call === 'mech' ? pressed : { ...pressed, cabinReady: true };
    }
    case 'wiper.set':
      return ovhd({ wipers: { ...o.wipers, [command.wiper]: command.speed } });
    case 'antiIce.set':
      return ovhd({ antiIce: { ...o.antiIce, [command.system]: command.on } });
    case 'antiIce.probeWindowHeat':
      return ovhd({ probeWindowHeat: command.on });
    case 'aircond.pack':
      return ovhd({ packs: { ...o.packs, [command.pack]: command.on } });
    case 'aircond.packFlow':
      return ovhd({ airCond: { ...o.airCond, packFlow: command.flow } });
    case 'aircond.xBleed':
      return ovhd({ airCond: { ...o.airCond, xBleed: command.position } });
    case 'aircond.zoneTemp':
      return ovhd({
        airCond: {
          ...o.airCond,
          zoneTemps: { ...o.airCond.zoneTemps, [command.zone]: command.temperature },
        },
      });
    case 'efis.setBaro':
      return efis(command.side, { baro: hectopascals(Math.round(command.pressure)) });
    case 'efis.baroMode':
      return efis(command.side, {
        baroMode: command.mode,
        baro: command.mode === 'std' ? null : (state.efis[command.side].baro ?? hectopascals(1013)),
      });
    case 'efis.baroUnit':
      return efis(command.side, { baroUnit: command.unit });
    case 'efis.ls':
      return efis(command.side, { ls: command.on });
    case 'efis.ndMode':
      return efis(command.side, { ndMode: command.mode });
    case 'efis.ndRange':
      return efis(command.side, { ndRange: command.range });
    case 'efis.navaid': {
      const [one, two] = state.efis[command.side].navaids;
      return efis(command.side, {
        navaids: command.navaid === 1 ? [command.mode, two] : [one, command.mode],
      });
    }
    case 'efis.ndFilter':
      return efis(command.side, { ndFilter: command.filter });
    case 'efis.arpt':
      return efis(command.side, { arpt: command.on });
    case 'efis.terrOnNd':
      return efis(command.side, { terrOnNd: command.on });
    case 'thrust.set':
      return controls({
        thrustLevers: {
          lever1: command.lever === 2 ? fc.thrustLevers.lever1 : command.angle,
          lever2: command.lever === 1 ? fc.thrustLevers.lever2 : command.angle,
        },
      });
    case 'speedbrake.set':
      return controls({
        speedbrake: {
          handle: command.handle,
          groundSpoilersArmed: command.handle > 0 ? false : fc.speedbrake.groundSpoilersArmed,
        },
      });
    case 'speedbrake.arm':
      return controls({
        speedbrake: {
          handle: command.armed ? percent(0) : fc.speedbrake.handle,
          groundSpoilersArmed: command.armed,
        },
      });
    case 'flaps.set':
      return controls({ flaps: command.position });
    case 'gear.lever':
      // The legs travel; the provider locks them after the travel time.
      return fc.landingGear.leverDown === command.down
        ? state
        : controls({
            // The lever moves at once; the provider then drives each leg's extension.
            landingGear: { ...fc.landingGear, leverDown: command.down },
          });
    case 'trim.pitch':
      return controls({ pitchTrim: command.angle });
    case 'trim.rudder':
      return controls({ rudderTrim: command.angle });
    case 'camera.setMode':
      return state.camera
        ? with_({
            camera: {
              ...state.camera,
              mode: command.mode,
              view: command.mode === 'cockpit' ? { type: 'pilot', index: 2 } : null,
            },
          })
        : state;
    case 'camera.selectView':
      return state.camera
        ? with_({
            camera: {
              ...state.camera,
              mode: cameraViewMode(command.view),
              view: { type: command.view, index: command.index },
            },
          })
        : state;
    case 'camera.reset':
      return state;
    // A travelling move shows as the 6DOF camera ('other') until stopped, a view sequence as its
    // first view; the mock does not fly the camera, and STOP brings back the pilot's seat.
    case 'camera.travel': {
      if (!state.camera) return state;
      const first = CAMERA_TRAVEL_PLAN_BY_ID[command.plan].views?.[0]?.view;
      return with_({
        camera: first
          ? { ...state.camera, mode: cameraViewMode(first.type), view: first }
          : { ...state.camera, mode: 'other', view: null },
      });
    }
    case 'camera.stopTravel':
      return state.camera
        ? with_({ camera: { ...state.camera, mode: 'cockpit', view: { type: 'pilot', index: 2 } } })
        : state;
    case 'ecam.press':
      // The simulated aircraft is always in takeoff configuration: the test passes.
      if (command.button === 'toConfig') return with_({ toConfigNormal: true });
      // A page key shows its page (lit) or, pressed again, goes back to the automatic page.
      if (!ECAM_PAGE_KEYS.has(command.button)) return state;
      return with_({
        ecamLights: { ...ECAM_LIGHTS_OFF, [command.button]: !state.ecamLights[command.button] },
      });
    case 'master.press':
      // The press puts the light out (the simulated FWS has no warning it keeps), except under
      // ANN LT TEST, which holds both lit.
      return state.lighting.annunciator === 'test'
        ? state
        : with_({ masterLights: { ...state.masterLights, [command.light]: false } });
    case 'loading.loadsheet':
      // The provider then boards and refuels at the aircraft's rates.
      return with_({
        loading: {
          boardingActive: true,
          refuelActive: true,
          passengerMass: command.passengerMass,
          baggageMass: command.baggageMass,
          targetPassengers: command.passengers,
          targetCargo: command.cargo,
          targetFuel: command.fuel,
        },
      });
    case 'radar.sys':
      return radar({ sys: command.sys });
    case 'radar.mode':
      return radar({ mode: command.mode });
    case 'radar.gcs':
      return radar({ gcs: command.auto });
    case 'radar.multiscan':
      return radar({ multiscan: command.auto });
    case 'radar.pws':
      return radar({ pws: command.auto });
    case 'display.brightness':
      return with_({
        displays: { ...state.displays, [command.display]: percent(command.brightness) },
      });
    default:
      return assertNever(command);
  }
}

/** Seeded PRNG (mulberry32): the Mock's command latency is varied but reproducible. */
export function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** The simulated aircraft: every bus powered, no fault, ANN LT not on TEST, valves move at once. */
export function mockLights(
  overhead: Pick<
    CockpitState['overhead'],
    | 'batteries'
    | 'fuelPumps'
    | 'fuelCrossfeed'
    | 'externalPower'
    | 'packs'
    | 'antiIce'
    | 'probeWindowHeat'
    | 'crewOxygen'
    | 'cabinPressure'
    | 'pushbuttons'
  >,
): CockpitState['overhead']['lights'] {
  const off = (on: boolean) => ({ upper: false, lower: !on });
  const { batteries: b, fuelPumps: f } = overhead;
  return {
    batteries: { bat1: off(b.bat1), bat2: off(b.bat2) },
    fuelPumps: {
      l1: off(f.l1),
      l2: off(f.l2),
      c1: off(f.c1),
      c2: off(f.c2),
      r1: off(f.r1),
      r2: off(f.r2),
    },
    crossfeed: { upper: overhead.fuelCrossfeed, lower: overhead.fuelCrossfeed },
    externalPower: {
      upper: overhead.externalPower.available && !overhead.externalPower.on,
      lower: overhead.externalPower.available && overhead.externalPower.on,
    },
    packs: { pack1: off(overhead.packs.pack1), pack2: off(overhead.packs.pack2) },
    antiIce: {
      wing: { upper: false, lower: overhead.antiIce.wing },
      eng1: { upper: false, lower: overhead.antiIce.eng1 },
      eng2: { upper: false, lower: overhead.antiIce.eng2 },
    },
    probeWindowHeat: { upper: false, lower: overhead.probeWindowHeat },
    crewOxygen: off(overhead.crewOxygen),
    pressModeSel: off(overhead.cabinPressure.modeSelAuto),
    ditching: { upper: false, lower: overhead.cabinPressure.ditching },
    pushbuttons: {
      ...mapPushbuttons(overhead.pushbuttons, off),
      idg1: { upper: false, lower: false },
      idg2: { upper: false, lower: false },
      adirsOnBat: { upper: false, lower: false },
      apuBleed: { upper: false, lower: false },
    },
  };
}

function mapPushbuttons(
  p: CockpitState['overhead']['pushbuttons'],
  light: (on: boolean) => { readonly upper: boolean; readonly lower: boolean },
): Record<OverheadPushbuttonId, { readonly upper: boolean; readonly lower: boolean }> {
  return {
    gen1: light(p.gen1),
    gen2: light(p.gen2),
    apuGen: light(p.apuGen),
    busTie: light(p.busTie),
    acEssFeed: light(p.acEssFeed),
    commercial: light(p.commercial),
    galyCab: light(p.galyCab),
    hydEng1Pump: light(p.hydEng1Pump),
    hydEng2Pump: light(p.hydEng2Pump),
    hydBlueElecPump: light(p.hydBlueElecPump),
    hydYellowElecPump: light(p.hydYellowElecPump),
    hydPtu: light(p.hydPtu),
    fuelModeSel: light(p.fuelModeSel),
    adirsIr1: light(p.adirsIr1),
    adirsIr2: light(p.adirsIr2),
    adirsIr3: light(p.adirsIr3),
    adirsAdr1: light(p.adirsAdr1),
    adirsAdr2: light(p.adirsAdr2),
    adirsAdr3: light(p.adirsAdr3),
    engBleed1: light(p.engBleed1),
    engBleed2: light(p.engBleed2),
    hotAir: light(p.hotAir),
    ramAir: light(p.ramAir),
  };
}

/**
 * The simulated aircraft: SQUIB once the FIRE pushbutton is released, DISCH once discharged; the
 * zone under TEST (`testing`) lights its FIRE pushbutton and both its agents' lights.
 */
export function mockFirePanel(
  panel: CockpitState['firePanel'],
  fire: CockpitState['fire'],
  testing: keyof CockpitState['fire'] | null = null,
): CockpitState['firePanel'] {
  const agent = (zone: keyof CockpitState['fire'], discharged: boolean) => ({
    upper: fire[zone] || testing === zone,
    lower: discharged || testing === zone,
  });
  const d = panel.agentsDischarged;
  return {
    ...panel,
    lights: {
      handles: { eng1: testing === 'eng1', eng2: testing === 'eng2', apu: testing === 'apu' },
      agents: {
        eng1Agent1: agent('eng1', d.eng1Agent1),
        eng1Agent2: agent('eng1', d.eng1Agent2),
        apuAgent: agent('apu', d.apuAgent),
        eng2Agent1: agent('eng2', d.eng2Agent1),
        eng2Agent2: agent('eng2', d.eng2Agent2),
      },
    },
  };
}
