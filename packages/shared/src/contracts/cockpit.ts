import { z } from 'zod';

/** Wire vocabulary of the flight deck (mirrors `@remote-cockpit/domain` cockpit types). */
/** Pushbutton lens halves as lit in the aircraft. */
const lensLightsSchema = z.object({ upper: z.boolean(), lower: z.boolean() });

export const speedUnitSchema = z.enum(['kt', 'mach']);
export const altitudeIncrementSchema = z.union([z.literal(100), z.literal(1000)]);
export const lightIdSchema = z.enum([
  'beacon',
  'wing',
  'navLogo',
  'runwayTurnoff',
  'landing',
  'nose',
  'strobe',
  'seatBelts',
  'noSmoking',
  'emerExit',
  'iceIndStbyCompass',
  'dome',
  'annunciator',
]);
export const lightPositionSchema = z.enum([
  'off',
  'on',
  'auto',
  'retract',
  'taxi',
  'takeoff',
  'arm',
  'sys1',
  'sys2',
  'dim',
  'brt',
  'test',
]);
export const engineModeSchema = z.enum(['crank', 'norm', 'ignStart']);
export const fireZoneSchema = z.enum(['eng1', 'eng2', 'apu']);
export const fireAgentIdSchema = z.enum([
  'eng1Agent1',
  'eng1Agent2',
  'apuAgent',
  'eng2Agent1',
  'eng2Agent2',
]);
export const radioIdSchema = z.enum(['com1', 'com2', 'nav1', 'nav2']);
export const doorIdSchema = z.enum(['main', 'catering', 'cargo']);
export const groundServiceIdSchema = z.enum(['jetway', 'gpu', 'baggage', 'catering']);
export const tugStatusSchema = z.enum(['none', 'inTransit', 'attached']);
export const autobrakeModeSchema = z.enum(['off', 'lo', 'med', 'max']);
export const fuelPumpIdSchema = z.enum(['l1', 'l2', 'c1', 'c2', 'r1', 'r2']);
export const adirsIdSchema = z.enum(['ir1', 'ir2', 'ir3']);
export const adirsModeSchema = z.enum(['off', 'nav', 'att']);
export const batteryIdSchema = z.enum(['bat1', 'bat2']);
/** Same list as the domain's OVERHEAD_PUSHBUTTON_IDS. */
export const overheadPushbuttonIdSchema = z.enum([
  'gen1',
  'gen2',
  'apuGen',
  'busTie',
  'acEssFeed',
  'commercial',
  'galyCab',
  'hydEng1Pump',
  'hydEng2Pump',
  'hydBlueElecPump',
  'hydYellowElecPump',
  'hydPtu',
  'fuelModeSel',
  'adirsIr1',
  'adirsIr2',
  'adirsIr3',
  'adirsAdr1',
  'adirsAdr2',
  'adirsAdr3',
  'engBleed1',
  'engBleed2',
  'hotAir',
  'ramAir',
]);
const overheadIndicatorIdSchema = z.enum(['idg1', 'idg2', 'adirsOnBat', 'apuBleed']);
export const packIdSchema = z.enum(['pack1', 'pack2']);
export const packFlowSchema = z.enum(['lo', 'norm', 'hi']);
export const xBleedSchema = z.enum(['shut', 'auto', 'open']);
export const airCondZoneSchema = z.enum(['cockpit', 'fwdCabin', 'aftCabin']);
export const antiIceIdSchema = z.enum(['wing', 'eng1', 'eng2']);
export const callIdSchema = z.enum(['mech', 'all', 'fwd', 'aft']);
export const masterLightSchema = z.enum(['warning', 'caution']);
export const ecamButtonSchema = z.enum([
  'toConfig',
  'emerCanc',
  'eng',
  'bleed',
  'press',
  'elec',
  'hyd',
  'fuel',
  'apu',
  'cond',
  'door',
  'wheel',
  'fctl',
  'all',
  'clr',
  'sts',
  'rcl',
]);
export const wiperIdSchema = z.enum(['left', 'right']);
export const wiperSpeedSchema = z.enum(['off', 'slow', 'fast']);
export const efisSideSchema = z.enum(['capt', 'fo']);
export const baroUnitSchema = z.enum(['hPa', 'inHg']);
export const ndModeSchema = z.enum(['roseLs', 'roseVor', 'roseNav', 'arc', 'plan']);
export const ndRangeSchema = z.union([
  z.literal(10),
  z.literal(20),
  z.literal(40),
  z.literal(80),
  z.literal(160),
  z.literal(320),
]);
export const navaidModeSchema = z.enum(['adf', 'off', 'vor']);
export const ndFilterSchema = z.enum(['none', 'cstr', 'wpt', 'vord', 'ndb']);
export const radarSysSchema = z.enum(['sys1', 'off', 'sys2']);
export const radarModeSchema = z.enum(['wx', 'wxT', 'turb', 'map']);
export const cameraModeSchema = z.enum([
  'cockpit',
  'external',
  'drone',
  'fixed',
  'environment',
  'showcase',
]);
export const cameraViewTypeSchema = z.enum([
  'pilot',
  'instrument',
  'quickview',
  'externalQuickview',
]);
export const flapsPositionSchema = z.enum(['0', '1', '2', '3', 'full']);
export const gearLegPositionSchema = z.enum(['up', 'transit', 'down']);
export const displayIdSchema = z.enum([
  'captPfd',
  'captNd',
  'foPfd',
  'foNd',
  'ecamUpper',
  'ecamLower',
]);
export const panelLightIdSchema = z.enum([
  'floodMainPanel',
  'integMainPanel',
  'floodPedestal',
  'ovhdInteg',
]);
export const transponderModeSchema = z.enum(['stby', 'auto', 'on']);
export const transponderSystemSchema = z.union([z.literal(1), z.literal(2)]);
export const tcasModeSchema = z.enum(['stby', 'ta', 'taRa']);
export const tcasTrafficSchema = z.enum(['thrt', 'all', 'abv', 'blw']);
export const manVsDirectionSchema = z.enum(['up', 'dn']);

/** `aircraft.autoflight` WS channel and `GET /api/v1/aircraft/autoflight`. `null` = no data. */
export const autoflightDtoSchema = z
  .object({
    sampledAt: z.number().int().nonnegative(),
    speedUnit: speedUnitSchema,
    selectedSpeed: z.number().nullable(),
    selectedMach: z.number().nullable(),
    speedManaged: z.boolean(),
    selectedHeading: z.number().nullable(),
    headingManaged: z.boolean(),
    selectedAltitude: z.number(),
    altitudeManaged: z.boolean(),
    selectedVerticalSpeed: z.number().nullable(),
    ap1: z.boolean(),
    ap2: z.boolean(),
    autothrust: z.enum(['off', 'armed', 'active']),
    loc: z.boolean(),
    appr: z.boolean(),
    exped: z.boolean(),
    flightDirector: z.boolean(),
    /** HDG-V/S (false) or TRK-FPA (true). */
    trkFpa: z.boolean(),
    /** ALT knob increment selector, ft. */
    altitudeIncrement: altitudeIncrementSchema,
  })
  .nullable();
export type AutoflightDto = z.infer<typeof autoflightDtoSchema>;

const engineDtoSchema = z.object({
  master: z.boolean(),
  state: z.enum(['off', 'starting', 'running', 'shuttingDown']),
  /** N1, percent. */
  n1: z.number(),
});
const radioDtoSchema = z.object({ active: z.number(), standby: z.number() });
const doorPositionSchema = z.enum(['closed', 'moving', 'open']);
const efisDtoSchema = z.object({
  baroMode: z.enum(['std', 'qnh', 'qfe']),
  baroUnit: baroUnitSchema,
  /** hPa; `null` on STD. */
  baro: z.number().nullable(),
  ls: z.boolean(),
  ndMode: ndModeSchema,
  ndRange: ndRangeSchema,
  /** ADF / OFF / VOR switches 1 and 2. */
  navaids: z.tuple([navaidModeSchema, navaidModeSchema]).readonly(),
  ndFilter: ndFilterSchema,
  arpt: z.boolean(),
  terrOnNd: z.boolean(),
});

/** `aircraft.systems` WS channel and `GET /api/v1/aircraft/systems`. `null` = no data. */
export const systemsDtoSchema = z
  .object({
    sampledAt: z.number().int().nonnegative(),
    lighting: z.record(lightIdSchema, lightPositionSchema),
    engines: z.object({
      engine1: engineDtoSchema,
      engine2: engineDtoSchema,
      mode: engineModeSchema,
    }),
    apu: z.object({
      master: z.boolean(),
      startPushed: z.boolean(),
      available: z.boolean(),
      bleed: z.boolean(),
    }),
    fire: z.record(fireZoneSchema, z.boolean()),
    firePanel: z.object({
      guards: z.record(fireZoneSchema, z.boolean()),
      agentsDischarged: z.record(fireAgentIdSchema, z.boolean()),
      lights: z.object({
        handles: z.record(fireZoneSchema, z.boolean()),
        agents: z.record(fireAgentIdSchema, lensLightsSchema),
      }),
    }),
    radios: z.object({
      /** Frequencies in kHz. */
      com1: radioDtoSchema,
      com2: radioDtoSchema,
      nav1: radioDtoSchema,
      nav2: radioDtoSchema,
      transponderCode: z.string(),
      atc: z.object({
        system: transponderSystemSchema,
        mode: transponderModeSchema,
        altReporting: z.boolean(),
        ident: z.boolean(),
      }),
      tcas: z.object({ mode: tcasModeSchema, traffic: tcasTrafficSchema }),
    }),
    ground: z.object({
      parkingBrake: z.boolean(),
      doors: z.record(doorIdSchema, doorPositionSchema),
      autobrake: autobrakeModeSchema,
      antiskid: z.boolean(),
      /** A pushback tug is attached and pushing. */
      pushback: z.boolean(),
      /** The pushback tug; factors are -1 … 1 (speed: negative = back; steer: negative = left). */
      tug: z.object({
        status: tugStatusSchema,
        systemEnabled: z.boolean(),
        speedFactor: z.number(),
        steerFactor: z.number(),
      }),
    }),
    overhead: z.object({
      fuelPumps: z.record(fuelPumpIdSchema, z.boolean()),
      fuelCrossfeed: z.boolean(),
      adirs: z.record(adirsIdSchema, adirsModeSchema),
      batteries: z.record(batteryIdSchema, z.boolean()),
      /** V. */
      batteryVoltage: z.record(batteryIdSchema, z.number()),
      externalPower: z.object({ available: z.boolean(), on: z.boolean() }),
      crewOxygen: z.boolean(),
      calls: z.record(callIdSchema, z.boolean()),
      wipers: z.record(wiperIdSchema, wiperSpeedSchema),
      antiIce: z.record(antiIceIdSchema, z.boolean()),
      probeWindowHeat: z.boolean(),
      packs: z.record(packIdSchema, z.boolean()),
      airCond: z.object({
        packFlow: packFlowSchema,
        xBleed: xBleedSchema,
        /** °C */
        zoneTemps: z.record(airCondZoneSchema, z.number()),
      }),
      cabinPressure: z.object({
        modeSelAuto: z.boolean(),
        /** ft; `null` = AUTO. */
        landingElevation: z.number().nullable(),
        manVs: manVsDirectionSchema.nullable(),
        ditching: z.boolean(),
      }),
      pushbuttons: z.record(overheadPushbuttonIdSchema, z.boolean()),
      lights: z.object({
        batteries: z.record(batteryIdSchema, lensLightsSchema),
        fuelPumps: z.record(fuelPumpIdSchema, lensLightsSchema),
        crossfeed: lensLightsSchema,
        externalPower: lensLightsSchema,
        packs: z.record(packIdSchema, lensLightsSchema),
        antiIce: z.record(antiIceIdSchema, lensLightsSchema),
        probeWindowHeat: lensLightsSchema,
        crewOxygen: lensLightsSchema,
        pressModeSel: lensLightsSchema,
        ditching: lensLightsSchema,
        pushbuttons: z.record(
          z.union([overheadPushbuttonIdSchema, overheadIndicatorIdSchema]),
          lensLightsSchema,
        ),
      }),
    }),
    efis: z.record(efisSideSchema, efisDtoSchema),
    radar: z.object({
      sys: radarSysSchema,
      mode: radarModeSchema,
      gcs: z.boolean(),
      multiscan: z.boolean(),
      pws: z.boolean(),
    }),
    /** Brightness, 0-100 %. */
    displays: z.record(displayIdSchema, z.number()),
    /** Panel lighting knobs, 0-100 %. */
    panelLights: z.record(panelLightIdSchema, z.number()),
    /** ECAM control panel key lights (SD page shown, STS, CLR); unlit keys are false. */
    ecamLights: z.record(ecamButtonSchema, z.boolean()),
    /** T.O CONFIG NORMAL memo: the last T.O CONFIG test passed and the configuration holds. */
    toConfigNormal: z.boolean(),
    /** Glareshield MASTER WARN and MASTER CAUT lights. */
    masterLights: z.record(masterLightSchema, z.boolean()),
    flightControls: z.object({
      /** Thrust lever angles (TLA), degrees: -20 MAX REV … 45 TOGA. */
      thrustLevers: z.object({ lever1: z.number(), lever2: z.number() }),
      /** Handle 0 (RET) … 100 % (FULL). */
      speedbrake: z.object({ handle: z.number(), groundSpoilersArmed: z.boolean() }),
      flaps: flapsPositionSchema,
      /** Flap surface, % of full travel (0 retracted … 100 FULL). */
      flapsSurface: z.number(),
      /** Degrees, positive = nose up. */
      pitchTrim: z.number(),
      /** Degrees, negative = nose left. */
      rudderTrim: z.number(),
      landingGear: z.object({
        leverDown: z.boolean(),
        legs: z.object({
          nose: gearLegPositionSchema,
          left: gearLegPositionSchema,
          right: gearLegPositionSchema,
        }),
        /** Extension of each leg, % (0 up … 100 down), live. */
        extension: z.object({ nose: z.number(), left: z.number(), right: z.number() }),
      }),
    }),
    /** Loadsheet targets (kg), stations in the W&B order; `null`: no boarding (Phase 10). */
    loading: z
      .object({
        boardingActive: z.boolean(),
        refuelActive: z.boolean(),
        passengerMass: z.number(),
        baggageMass: z.number(),
        targetPassengers: z.array(z.number().int().nonnegative()),
        targetCargo: z.array(z.number()),
        targetFuel: z.number(),
      })
      .nullable(),
    /** Sea-level pressure of the simulator's weather (hPa); `null` when it is not read. */
    simQnh: z.number().nullable(),
    /** Simulator cameras; `null` when they are not read. */
    camera: z
      .object({
        mode: z.union([cameraModeSchema, z.literal('other')]),
        view: z
          .object({ type: cameraViewTypeSchema, index: z.number().int().nonnegative() })
          .nullable(),
        viewCounts: z.record(cameraViewTypeSchema, z.number().int().nonnegative()),
      })
      .nullable(),
  })
  .nullable();
export type SystemsDto = z.infer<typeof systemsDtoSchema>;
