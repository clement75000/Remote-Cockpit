import type { AutoflightDto, SystemsDto } from '@remote-cockpit/shared';
import type { IconName } from '../../../shared/icons';
import type { OperationalPhase } from './operational-phase';

/**
 * What each phase drives (docs/architecture/17-pilot-ux-redesign.md §5.2): the dashboard hero,
 * the four shortcut keys, the NEXT suggestions. One table, so a phase cannot be forgotten
 * (`satisfies Record<OperationalPhase, …>`). Suggestions only: nothing here navigates or acts.
 */

/** Pages a shortcut or a suggestion can open (stable URLs, docs §3.3). */
export const SHORTCUT_TARGETS = {
  fcu: { label: 'FCU', to: '/flight/fcu', name: 'Flight control unit' },
  efis: { label: 'EFIS', to: '/flight/efis', name: 'EFIS control panel' },
  radio: { label: 'RADIO', to: '/flight/radio', name: 'Radios' },
  plan: { label: 'F-PLN', to: '/flight/plan', name: 'Flight plan' },
  vnav: { label: 'VNAV', to: '/flight/vnav', name: 'Vertical profile' },
  map: { label: 'MAP', to: '/flight/map', name: 'Moving map' },
  overhead: { label: 'OVHD', to: '/overhead/elec-air', name: 'Overhead ELEC/AIR' },
  engines: { label: 'ENG', to: '/aircraft/controls', name: 'Engines' },
  controls: { label: 'F/CTL', to: '/aircraft/controls', name: 'Flight controls' },
  brakes: { label: 'BRAKES', to: '/aircraft/controls', name: 'Brakes' },
  lighting: { label: 'LIGHTS', to: '/overhead/press-lt', name: 'Overhead lights' },
  taxi: { label: 'TAXI', to: '/airport/taxi', name: 'Taxi map' },
  services: { label: 'SERVICES', to: '/airport/services', name: 'Ground services' },
  checklist: { label: 'CHECKLIST', to: '/ops/checklists', name: 'Checklists' },
  perf: { label: 'PERF', to: '/ops/performance', name: 'Performance' },
  wb: { label: 'W&B', to: '/ops/weight-balance', name: 'Weight and balance' },
  weather: { label: 'WX', to: '/ops/weather', name: 'Weather' },
  atis: { label: 'ATIS', to: '/online/atis', name: 'ATIS' },
} as const;
export type ShortcutId = keyof typeof SHORTCUT_TARGETS;

/** The icon of each shortcut target: the same as on its page key and cards. */
export const SHORTCUT_ICONS: Readonly<Record<ShortcutId, IconName>> = {
  fcu: 'fcu',
  efis: 'efis',
  radio: 'radio',
  plan: 'flightPlan',
  vnav: 'vnav',
  map: 'map',
  overhead: 'overhead',
  engines: 'engines',
  controls: 'flightControls',
  brakes: 'brakes',
  lighting: 'lighting',
  taxi: 'taxi',
  services: 'services',
  checklist: 'checklist',
  perf: 'performance',
  wb: 'weightBalance',
  weather: 'weather',
  atis: 'atis',
};

export type HeroWidget = 'power' | 'loadsheet' | 'engines' | 'taxi' | 'autoflight' | 'progress';

/** The read-back a suggestion is checked against: a suggestion already done is not shown. */
export interface SuggestionState {
  readonly systems: NonNullable<SystemsDto> | null;
  readonly autoflight: NonNullable<AutoflightDto> | null;
  readonly hasFlightPlan: boolean;
}

export interface Suggestion {
  readonly id: string;
  readonly text: string;
  readonly target: ShortcutId;
  /** `true`: already done (hidden). `null` predicate: cannot be sensed, always shown. */
  readonly done: ((state: SuggestionState) => boolean) | null;
}

export interface PhaseProfile {
  readonly hero: HeroWidget;
  readonly shortcuts: readonly [ShortcutId, ShortcutId, ShortcutId, ShortcutId];
  /**
   * The status strip's four one-tap keys in this phase: the pages the phase's flows work on. The
   * checklist and the radios have their own keys in the strip (clipboard, COM1): never here.
   */
  readonly quickKeys: readonly [ShortcutId, ShortcutId, ShortcutId, ShortcutId];
  readonly suggestions: readonly Suggestion[];
  /** Takeoff and landing: no suggestions, no secondary widgets (fewer things on screen). */
  readonly sterile: boolean;
}

const both = (s: SuggestionState, test: (sys: NonNullable<SystemsDto>) => boolean): boolean =>
  s.systems !== null && test(s.systems);

export const PHASE_PROFILES = {
  coldDark: {
    hero: 'power',
    shortcuts: ['overhead', 'plan', 'wb', 'services'],
    quickKeys: ['overhead', 'lighting', 'services', 'plan'],
    sterile: false,
    suggestions: [
      {
        id: 'batteries',
        text: 'Batteries ON',
        target: 'overhead',
        done: (s) => both(s, (sys) => sys.overhead.batteries.bat1 && sys.overhead.batteries.bat2),
      },
      {
        id: 'extPower',
        text: 'External power or APU ON',
        target: 'overhead',
        done: (s) => both(s, (sys) => sys.overhead.externalPower.on || sys.apu.available),
      },
      { id: 'plan', text: 'Load the flight plan', target: 'plan', done: (s) => s.hasFlightPlan },
    ],
  },
  turnaround: {
    hero: 'loadsheet',
    shortcuts: ['wb', 'perf', 'services', 'checklist'],
    quickKeys: ['services', 'wb', 'perf', 'overhead'],
    sterile: false,
    suggestions: [
      { id: 'plan', text: 'Load the flight plan', target: 'plan', done: (s) => s.hasFlightPlan },
      { id: 'loadsheet', text: 'Prepare the loadsheet', target: 'wb', done: null },
      { id: 'perf', text: 'Compute takeoff performance', target: 'perf', done: null },
      {
        id: 'doors',
        text: 'Close the doors',
        target: 'services',
        done: (s) =>
          both(s, (sys) => Object.values(sys.ground.doors).every((door) => door === 'closed')),
      },
    ],
  },
  pushback: {
    hero: 'engines',
    shortcuts: ['services', 'engines', 'overhead', 'checklist'],
    // TAXI: the clearance often comes during the push, before the phase turns to taxi out.
    quickKeys: ['services', 'engines', 'lighting', 'taxi'],
    sterile: false,
    suggestions: [
      {
        id: 'beacon',
        text: 'BEACON ON',
        target: 'lighting',
        done: (s) => both(s, (sys) => sys.lighting.beacon !== 'off'),
      },
      {
        id: 'engMode',
        text: 'ENG MODE IGN/START',
        target: 'engines',
        done: (s) =>
          both(
            s,
            (sys) =>
              sys.engines.mode === 'ignStart' ||
              (sys.engines.engine1.state === 'running' && sys.engines.engine2.state === 'running'),
          ),
      },
      {
        id: 'masters',
        text: 'ENG 1 and 2 MASTER ON',
        target: 'engines',
        done: (s) => both(s, (sys) => sys.engines.engine1.master && sys.engines.engine2.master),
      },
    ],
  },
  taxiOut: {
    hero: 'taxi',
    shortcuts: ['taxi', 'lighting', 'controls', 'checklist'],
    quickKeys: ['taxi', 'lighting', 'controls', 'efis'],
    sterile: false,
    suggestions: [
      { id: 'clearance', text: 'Enter the taxi clearance', target: 'taxi', done: null },
      {
        id: 'flaps',
        text: 'FLAPS for takeoff',
        target: 'controls',
        done: (s) => both(s, (sys) => sys.flightControls.flaps !== '0'),
      },
      {
        id: 'autobrake',
        text: 'AUTO BRK MAX',
        target: 'brakes',
        done: (s) => both(s, (sys) => sys.ground.autobrake === 'max'),
      },
    ],
  },
  takeoff: {
    hero: 'autoflight',
    shortcuts: ['controls', 'fcu', 'lighting', 'checklist'],
    quickKeys: ['controls', 'fcu', 'lighting', 'efis'],
    sterile: true,
    suggestions: [],
  },
  climb: {
    hero: 'autoflight',
    shortcuts: ['fcu', 'map', 'plan', 'radio'],
    quickKeys: ['fcu', 'map', 'lighting', 'efis'],
    sterile: false,
    suggestions: [
      { id: 'alt', text: 'Set the cleared altitude', target: 'fcu', done: null },
      {
        id: 'landingLights',
        text: 'Landing lights RETRACT above FL100',
        target: 'lighting',
        done: (s) => both(s, (sys) => sys.lighting.landing === 'retract'),
      },
    ],
  },
  cruise: {
    hero: 'progress',
    shortcuts: ['fcu', 'plan', 'weather', 'atis'],
    quickKeys: ['fcu', 'map', 'plan', 'efis'],
    sterile: false,
    suggestions: [
      { id: 'atis', text: 'Get the destination ATIS', target: 'atis', done: null },
      { id: 'ldgPerf', text: 'Compute landing performance', target: 'perf', done: null },
      { id: 'arrival', text: 'Prepare the arrival', target: 'plan', done: null },
    ],
  },
  descent: {
    hero: 'progress',
    shortcuts: ['fcu', 'vnav', 'plan', 'radio'],
    quickKeys: ['fcu', 'vnav', 'controls', 'lighting'],
    sterile: false,
    suggestions: [
      { id: 'profile', text: 'Check the descent profile', target: 'vnav', done: null },
      {
        id: 'autobrake',
        text: 'Arm the autobrake',
        target: 'brakes',
        done: (s) => both(s, (sys) => sys.ground.autobrake !== 'off'),
      },
    ],
  },
  approach: {
    hero: 'autoflight',
    shortcuts: ['fcu', 'controls', 'lighting', 'checklist'],
    quickKeys: ['fcu', 'controls', 'lighting', 'efis'],
    sterile: false,
    suggestions: [
      {
        id: 'appr',
        text: 'APPR when cleared',
        target: 'fcu',
        done: (s) => s.autoflight?.appr ?? false,
      },
      {
        id: 'landingLights',
        text: 'Landing lights ON',
        target: 'lighting',
        done: (s) => both(s, (sys) => sys.lighting.landing === 'on'),
      },
    ],
  },
  landing: {
    hero: 'autoflight',
    shortcuts: ['controls', 'fcu', 'taxi', 'checklist'],
    quickKeys: ['controls', 'fcu', 'lighting', 'taxi'],
    sterile: true,
    suggestions: [],
  },
  taxiIn: {
    hero: 'taxi',
    shortcuts: ['taxi', 'lighting', 'controls', 'checklist'],
    quickKeys: ['taxi', 'lighting', 'controls', 'efis'],
    sterile: false,
    suggestions: [
      {
        id: 'flapsUp',
        text: 'FLAPS UP',
        target: 'controls',
        done: (s) => both(s, (sys) => sys.flightControls.flaps === '0'),
      },
      {
        id: 'strobe',
        text: 'STROBE AUTO or OFF',
        target: 'lighting',
        done: (s) => both(s, (sys) => sys.lighting.strobe !== 'on'),
      },
    ],
  },
  parking: {
    hero: 'power',
    shortcuts: ['services', 'checklist', 'engines', 'overhead'],
    quickKeys: ['controls', 'lighting', 'overhead', 'services'],
    sterile: false,
    suggestions: [
      {
        id: 'parkingBrake',
        text: 'PARKING BRAKE ON',
        target: 'brakes',
        done: (s) => both(s, (sys) => sys.ground.parkingBrake),
      },
      {
        id: 'enginesOff',
        text: 'ENG 1 and 2 MASTER OFF',
        target: 'engines',
        done: (s) => both(s, (sys) => !sys.engines.engine1.master && !sys.engines.engine2.master),
      },
      { id: 'doors', text: 'Open the doors', target: 'services', done: null },
    ],
  },
} as const satisfies Record<OperationalPhase, PhaseProfile>;

/** The strip's keys before the phase is known (no aircraft yet): the glareshield and the maps. */
export const DEFAULT_QUICK_KEYS = [
  'fcu',
  'map',
  'efis',
  'taxi',
] as const satisfies readonly ShortcutId[];

/** The suggestions still to do, at most `limit`. */
export function pendingSuggestions(
  profile: PhaseProfile,
  state: SuggestionState,
  limit = 3,
): readonly Suggestion[] {
  if (profile.sterile) return [];
  return profile.suggestions.filter((s) => !(s.done?.(state) ?? false)).slice(0, limit);
}
