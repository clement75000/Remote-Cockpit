import type { SystemsDto } from '@remote-cockpit/shared';
import { describe, expect, it } from 'vitest';
import { SYSTEMS } from '../../features/flight-deck/tests/fixtures';
import { formatAltitude } from '../../shared/format/aviation-format';
import { slotWidth, flightIndicators, systemIndicators } from './instrument-bar-model';

type Systems = NonNullable<SystemsDto>;

const systems = (patch: {
  fire?: Partial<Systems['fire']>;
  parkingBrake?: boolean;
  handle?: number;
  armed?: boolean;
  running?: number;
  gear?: 'up' | 'transit' | 'down';
}): Systems => {
  const eng = (on: boolean) => ({
    master: on,
    state: on ? ('running' as const) : ('off' as const),
    n1: on ? 19.5 : 0,
  });
  const running = patch.running ?? 2;
  return {
    ...SYSTEMS,
    flightControls: {
      ...SYSTEMS.flightControls,
      speedbrake: { handle: patch.handle ?? 0, groundSpoilersArmed: patch.armed ?? false },
      landingGear: {
        leverDown: patch.gear !== 'up',
        extension: { nose: 100, left: 100, right: 100 },
        legs: {
          nose: patch.gear === 'transit' ? 'down' : (patch.gear ?? 'down'),
          left: patch.gear ?? 'down',
          right: patch.gear ?? 'down',
        },
      },
    },
    ground: { ...SYSTEMS.ground, parkingBrake: patch.parkingBrake ?? false },
    engines: { ...SYSTEMS.engines, engine1: eng(running >= 1), engine2: eng(running >= 2) },
    fire: { eng1: false, eng2: false, apu: false, ...patch.fire },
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
  };
};

const value = (list: ReturnType<typeof systemIndicators>, id: string) =>
  list.find((i) => i.id === id);

describe('instrument bar model', () => {
  it('shows dashes without data', () => {
    expect(flightIndicators(null).every((i) => i.value === null)).toBe(true);
    expect(systemIndicators(null, null).every((i) => i.value === null)).toBe(true);
  });

  it('formats the flight readouts', () => {
    const list = flightIndicators({
      sampledAt: 0,
      position: {
        lat: 0,
        lon: 0,
        altitudeMsl: 23_650, // true altitude, colder than ISA
        indicatedAltitude: 24_000, // what the PFD shows on STD
        heading: 90,
        track: 90,
        groundSpeed: 300,
        indicatedAirspeed: 250.4,
        verticalSpeed: -1000,
        onGround: false,
      },
    });
    expect(list.map((i) => i.label)).toEqual(['IAS', 'ALT', 'V/S', 'HDG', 'GS']);
    expect(list[0]?.value).toBe('250');
    expect(list[1]?.value).toBe(formatAltitude(24_000)); // the altimeter, not true altitude
  });

  it('puts a fire warning first', () => {
    const list = systemIndicators(systems({ fire: { eng2: true } }), false);
    expect(list[0]).toMatchObject({ id: 'fire', value: 'ENG2', severity: 'warning' });
  });

  it('warns on parking brake set in flight, cautions on ground', () => {
    expect(value(systemIndicators(systems({ parkingBrake: true }), false), 'brk')?.severity).toBe(
      'warning',
    );
    expect(value(systemIndicators(systems({ parkingBrake: true }), true), 'brk')?.severity).toBe(
      'caution',
    );
  });

  it('shows spoilers armed, extended, retracted', () => {
    expect(value(systemIndicators(systems({ armed: true }), false), 'splr')).toMatchObject({
      value: 'ARM',
      severity: 'normal',
    });
    expect(value(systemIndicators(systems({ handle: 50 }), false), 'splr')).toMatchObject({
      value: '50%',
      severity: 'caution',
    });
    expect(value(systemIndicators(systems({}), true), 'splr')?.value).toBe('RET');
  });

  it('shows the landing gear: green down, amber unlocked, up neutral in flight', () => {
    expect(value(systemIndicators(systems({}), true), 'gear')).toMatchObject({
      value: 'DOWN',
      severity: 'normal',
    });
    expect(value(systemIndicators(systems({ gear: 'transit' }), false), 'gear')).toMatchObject({
      value: 'UNLK',
      severity: 'caution',
    });
    expect(value(systemIndicators(systems({ gear: 'up' }), false), 'gear')?.severity).toBe(
      'neutral',
    );
    expect(value(systemIndicators(systems({ gear: 'up' }), true), 'gear')?.severity).toBe(
      'warning',
    );
  });

  it('warns on an engine out in flight only', () => {
    expect(value(systemIndicators(systems({ running: 1 }), false), 'eng')).toMatchObject({
      value: '1/2',
      severity: 'warning',
    });
    expect(value(systemIndicators(systems({ running: 0 }), true), 'eng')?.severity).toBe('neutral');
  });

  it('shows the N1 of both engines', () => {
    expect(value(systemIndicators(systems({ running: 1 }), true), 'n1')).toMatchObject({
      value: '19.5 0.0',
      severity: 'neutral',
    });
  });

  it('keeps each value slot fixed across signs and digit counts', () => {
    const at = (indicatedAirspeed: number, verticalSpeed: number) =>
      flightIndicators({
        sampledAt: 0,
        position: {
          lat: 0,
          lon: 0,
          altitudeMsl: 0,
          indicatedAltitude: 0,
          heading: 0,
          track: 0,
          groundSpeed: 0,
          indicatedAirspeed,
          verticalSpeed,
          onGround: false,
        },
      }).map(slotWidth);
    expect(at(95, 0)).toEqual(at(250, -6_000));
    expect(at(95, 700)).toEqual(at(250, -1_800));
  });
});
