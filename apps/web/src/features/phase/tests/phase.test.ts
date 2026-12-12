import { describe, expect, it } from 'vitest';
import type { SystemsDto } from '@remote-cockpit/shared';
import { FLIGHT_PHASES } from '@remote-cockpit/domain';
import { AUTOFLIGHT, SYSTEMS } from '../../flight-deck/tests/fixtures';
import {
  OPERATIONAL_PHASES,
  OPERATIONAL_PHASE_LABELS,
  TIMELINE,
  operationalPhase,
  timelineIndex,
} from '../models/operational-phase';
import {
  PHASE_PROFILES,
  SHORTCUT_TARGETS,
  pendingSuggestions,
  type SuggestionState,
} from '../models/phase-profile';

type Systems = NonNullable<SystemsDto>;

const systems = (patch: (s: Systems) => Systems = (s) => s): Systems =>
  patch(structuredClone(SYSTEMS));

const dark = systems((s) => ({
  ...s,
  apu: { ...s.apu, available: false },
  overhead: {
    ...s.overhead,
    batteries: { bat1: false, bat2: false },
    batteryVoltage: { bat1: 28, bat2: 27.6 },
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
    lights: {
      batteries: { bat1: { upper: false, lower: false }, bat2: { upper: false, lower: false } },
      fuelPumps: {
        l1: { upper: false, lower: false },
        l2: { upper: false, lower: false },
        c1: { upper: false, lower: false },
        c2: { upper: false, lower: false },
        r1: { upper: false, lower: false },
        r2: { upper: false, lower: false },
      },
      crossfeed: { upper: false, lower: false },
      externalPower: { upper: false, lower: false },
      packs: { pack1: { upper: false, lower: false }, pack2: { upper: false, lower: false } },
      antiIce: {
        wing: { upper: false, lower: false },
        eng1: { upper: false, lower: false },
        eng2: { upper: false, lower: false },
      },
      probeWindowHeat: { upper: false, lower: false },
      crewOxygen: { upper: false, lower: false },
      pressModeSel: { upper: false, lower: false },
      ditching: { upper: false, lower: false },
      pushbuttons: {
        gen1: { upper: false, lower: false },
        gen2: { upper: false, lower: false },
        apuGen: { upper: false, lower: false },
        busTie: { upper: false, lower: false },
        acEssFeed: { upper: false, lower: false },
        commercial: { upper: false, lower: false },
        galyCab: { upper: false, lower: false },
        hydEng1Pump: { upper: false, lower: false },
        hydEng2Pump: { upper: false, lower: false },
        hydBlueElecPump: { upper: false, lower: false },
        hydYellowElecPump: { upper: false, lower: false },
        hydPtu: { upper: false, lower: false },
        fuelModeSel: { upper: false, lower: false },
        adirsIr1: { upper: false, lower: false },
        adirsIr2: { upper: false, lower: false },
        adirsIr3: { upper: false, lower: false },
        adirsAdr1: { upper: false, lower: false },
        adirsAdr2: { upper: false, lower: false },
        adirsAdr3: { upper: false, lower: false },
        engBleed1: { upper: false, lower: false },
        engBleed2: { upper: false, lower: false },
        hotAir: { upper: false, lower: false },
        ramAir: { upper: false, lower: false },
        idg1: { upper: false, lower: false },
        idg2: { upper: false, lower: false },
        adirsOnBat: { upper: false, lower: false },
        apuBleed: { upper: false, lower: false },
      },
    },
    externalPower: { available: true, on: false },
  },
}));

describe('operationalPhase', () => {
  it('is unknown without a procedural phase', () => {
    expect(operationalPhase(null, { systems: SYSTEMS, groundSpeed: 0 })).toBeNull();
  });

  it('splits preflight into COLD & DARK and TURNAROUND by electrical power', () => {
    expect(operationalPhase('preflight', { systems: dark, groundSpeed: 0 })).toBe('coldDark');
    const extPower = systems(() => ({
      ...dark,
      overhead: { ...dark.overhead, externalPower: { available: true, on: true } },
    }));
    expect(operationalPhase('preflight', { systems: extPower, groundSpeed: 0 })).toBe('turnaround');
    expect(operationalPhase('preflight', { systems: null, groundSpeed: null })).toBe('turnaround');
  });

  it('reads PUSHBACK from the tug', () => {
    const tug = systems((s) => ({
      ...s,
      ground: { ...s.ground, pushback: true },
      engines: { ...s.engines, engine2: { master: true, state: 'running', n1: 19.5 } },
    }));
    expect(operationalPhase('taxiOut', { systems: tug, groundSpeed: 2 })).toBe('pushback');
  });

  it('infers PUSHBACK from moving, brake off, engines not both running', () => {
    const starting = systems((s) => ({
      ...s,
      ground: { ...s.ground, parkingBrake: false },
      engines: { ...s.engines, engine2: { master: true, state: 'starting', n1: 0 } },
    }));
    expect(operationalPhase('taxiOut', { systems: starting, groundSpeed: 3 })).toBe('pushback');
    expect(operationalPhase('taxiOut', { systems: starting, groundSpeed: 0 })).toBe('taxiOut');
    const running = systems((s) => ({
      ...s,
      engines: { ...s.engines, engine2: { master: true, state: 'running', n1: 19.5 } },
    }));
    expect(operationalPhase('taxiOut', { systems: running, groundSpeed: 12 })).toBe('taxiOut');
    expect(operationalPhase('taxiOut', { systems: null, groundSpeed: 12 })).toBe('taxiOut');
  });

  it('maps every other procedural phase one to one, parked to PARKING', () => {
    for (const phase of FLIGHT_PHASES.filter((p) => p !== 'preflight' && p !== 'taxiOut')) {
      const result = operationalPhase(phase, { systems: SYSTEMS, groundSpeed: 0 });
      expect(result).toBe(phase === 'parked' ? 'parking' : phase);
    }
  });

  it('places every phase on the timeline and labels it', () => {
    for (const phase of OPERATIONAL_PHASES) {
      expect(timelineIndex(phase)).toBeGreaterThanOrEqual(0);
      expect(OPERATIONAL_PHASE_LABELS[phase]).toMatch(/^[A-Z &/]+$/);
    }
    expect(TIMELINE).toHaveLength(11);
  });
});

describe('phase profiles', () => {
  const state = (patch: Partial<SuggestionState> = {}): SuggestionState => ({
    systems: SYSTEMS,
    autoflight: AUTOFLIGHT,
    hasFlightPlan: false,
    ...patch,
  });

  it('gives every phase four distinct shortcut keys to real pages', () => {
    for (const phase of OPERATIONAL_PHASES) {
      const { shortcuts } = PHASE_PROFILES[phase];
      expect(new Set(shortcuts).size).toBe(4);
      for (const id of shortcuts) expect(SHORTCUT_TARGETS[id].to).toMatch(/^\/[a-z]/);
    }
  });

  it('gives every phase four strip keys to distinct pages, never the checklist or radios', () => {
    for (const phase of OPERATIONAL_PHASES) {
      const { quickKeys } = PHASE_PROFILES[phase];
      const pages = quickKeys.map((id) => SHORTCUT_TARGETS[id].to);
      expect(new Set(pages).size, phase).toBe(4);
      // The checklist (clipboard) and the radios (COM1) already have their key in the strip.
      expect(quickKeys, phase).not.toContain('checklist');
      expect(quickKeys, phase).not.toContain('radio');
    }
  });

  it('puts the pedestal one tap away when the gear, flaps and thrust are worked', () => {
    for (const phase of ['takeoff', 'approach', 'landing'] as const) {
      expect(PHASE_PROFILES[phase].quickKeys, phase).toContain('controls');
      expect(PHASE_PROFILES[phase].shortcuts, phase).toContain('controls');
    }
    expect(PHASE_PROFILES.pushback.quickKeys).toContain('services');
    expect(PHASE_PROFILES.pushback.shortcuts).toContain('services');
  });

  it('puts the taxi page one tap away from the pushback on, where the clearance comes', () => {
    for (const phase of ['pushback', 'taxiOut', 'landing', 'taxiIn'] as const) {
      expect(PHASE_PROFILES[phase].quickKeys, phase).toContain('taxi');
    }
  });

  it('keeps takeoff and landing sterile: no suggestions', () => {
    expect(pendingSuggestions(PHASE_PROFILES.takeoff, state())).toEqual([]);
    expect(pendingSuggestions(PHASE_PROFILES.landing, state())).toEqual([]);
  });

  it('hides suggestions the read-back says are done', () => {
    const cold = pendingSuggestions(PHASE_PROFILES.coldDark, state({ systems: dark }));
    expect(cold.map((s) => s.id)).toEqual(['batteries', 'extPower', 'plan']);
    const powered = pendingSuggestions(PHASE_PROFILES.coldDark, state({ hasFlightPlan: true }));
    expect(powered.map((s) => s.id)).toEqual([]);
  });

  it('shows every suggestion when the cockpit cannot be read, limited to three', () => {
    const shown = pendingSuggestions(PHASE_PROFILES.turnaround, state({ systems: null }));
    expect(shown.map((s) => s.id)).toEqual(['plan', 'loadsheet', 'perf']);
  });

  it('checks each sensed suggestion against the fixture without throwing', () => {
    for (const phase of OPERATIONAL_PHASES)
      for (const suggestion of PHASE_PROFILES[phase].suggestions) {
        expect(typeof (suggestion.done?.(state()) ?? false)).toBe('boolean');
        expect(
          typeof (suggestion.done?.(state({ systems: null, autoflight: null })) ?? false),
        ).toBe('boolean');
      }
  });
});
