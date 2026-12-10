import {
  degreesMagnetic,
  feet,
  hectopascals,
  kilograms,
  kilohertz,
  percent,
  timestamp,
  type AircraftCapabilities,
  type CockpitState,
  type DetectedAircraft,
} from '@remote-cockpit/domain';
import { coldAndDarkCockpit } from '@remote-cockpit/domain/testing';

type CockpitOverrides = { readonly sampledAt?: number } & Partial<Omit<CockpitState, 'sampledAt'>>;

/** An A32NX at the gate, engines running, ready to taxi. Override any group for a test. */
export function sampleCockpitState(overrides: CockpitOverrides = {}): CockpitState {
  const { sampledAt, ...groups } = overrides;
  const cold = coldAndDarkCockpit();
  const efisSide = {
    ...cold.efis.capt,
    baroMode: 'qnh',
    baro: hectopascals(1013),
  } as const satisfies CockpitState['efis']['capt'];
  return {
    ...cold,
    sampledAt: timestamp(sampledAt ?? 0),
    autoflight: {
      ...cold.autoflight,
      selectedHeading: degreesMagnetic(270),
      selectedAltitude: feet(5000),
      flightDirector: true,
    },
    lighting: {
      ...cold.lighting,
      beacon: 'on',
      navLogo: 'sys1',
      strobe: 'auto',
      seatBelts: 'on',
      noSmoking: 'auto',
      emerExit: 'arm',
      dome: 'dim',
    },
    engines: {
      ...cold.engines,
      engine1: { master: true, state: 'running', n1: percent(19.5) },
      engine2: { master: true, state: 'running', n1: percent(19.5) },
    },
    radios: {
      ...cold.radios,
      com1: { active: kilohertz(121_800), standby: kilohertz(118_150) },
      com2: { active: kilohertz(121_500), standby: kilohertz(122_800) },
      nav1: { active: kilohertz(108_000), standby: kilohertz(110_300) },
      nav2: { active: kilohertz(108_000), standby: kilohertz(113_850) },
      atc: { ...cold.radios.atc, mode: 'auto' },
      tcas: { ...cold.radios.tcas, mode: 'taRa' },
    },
    ground: { ...cold.ground, doors: { main: 'closed', catering: 'closed', cargo: 'closed' } },
    overhead: {
      ...cold.overhead,
      fuelPumps: { l1: true, l2: true, c1: true, c2: true, r1: true, r2: true },
      adirs: { ir1: 'nav', ir2: 'nav', ir3: 'nav' },
      batteries: { bat1: true, bat2: true },
      externalPower: { available: false, on: false },
      crewOxygen: true,
    },
    efis: { capt: efisSide, fo: efisSide },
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
    // Boarded and fuelled for the flight; nothing loading.
    loading: {
      boardingActive: false,
      refuelActive: false,
      passengerMass: kilograms(84),
      baggageMass: kilograms(20),
      targetPassengers: [31, 36, 42, 41],
      targetCargo: [1_660, 1_420, 1_235, 876].map(kilograms),
      targetFuel: kilograms(9_800),
    },
    ...groups,
  };
}

/** Every Flight Deck capability, as the A32NX profile declares them. */
export const flightDeckCapabilities = (): AircraftCapabilities => ({
  aircraftType: 'FBW_A32NX',
  capabilities: new Set([
    'fcu',
    'autopilot',
    'lighting',
    'engines',
    'apu',
    'radios',
    'doors',
    'brakes',
    'mcdu',
    'fuelSystem',
    'elecSystem',
    'bleedSystem',
    'overhead',
    'efis',
    'flightControls',
    'boarding',
  ]),
});

export const sampleDetectedA32nxWithControls = (): DetectedAircraft => ({
  identity: { typeId: 'FBW_A32NX', title: 'FlyByWire A320neo (LEAP)' },
  capabilities: flightDeckCapabilities(),
});
