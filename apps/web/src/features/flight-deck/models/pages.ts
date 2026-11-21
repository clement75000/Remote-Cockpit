import type { Capability } from '@remote-cockpit/domain';

export interface FlightDeckPage {
  readonly path: string;
  readonly label: string;
  readonly title: string;
  /** Shown when the aircraft has any of these (FR-PLT-03); empty = always. */
  readonly needs: readonly Capability[];
}

/**
 * Flight Deck pages (docs/architecture/06-information-architecture.md §9): one task per page,
 * one touch away, instead of panels stacked on one scrolling page. FCU first: it is what the
 * pilot uses most in flight.
 */
export const FLIGHT_DECK_PAGES: readonly FlightDeckPage[] = [
  { path: 'fcu', label: 'FCU', title: 'Autopilot / FCU', needs: ['fcu', 'autopilot'] },
  {
    path: 'efis',
    label: 'EFIS',
    title: 'Baro, LS, ND mode and display brightness',
    needs: ['efis'],
  },
  {
    path: 'controls',
    label: 'F/CTL',
    title: 'Thrust levers, speed brake, flaps and trims',
    needs: ['flightControls'],
  },
  {
    path: 'overhead',
    label: 'OVHD',
    title: 'ADIRS, electrical, fuel, air conditioning, anti-ice and wipers',
    needs: ['overhead', 'elecSystem', 'fuelSystem', 'bleedSystem'],
  },
  { path: 'engines', label: 'ENG', title: 'Engines, APU and fire', needs: ['engines', 'apu'] },
  { path: 'lighting', label: 'LIGHTS', title: 'Exterior lighting', needs: ['lighting'] },
  {
    path: 'cabin',
    label: 'CABIN',
    title: 'Signs, cabin calls and crew oxygen',
    needs: ['lighting', 'overhead'],
  },
  { path: 'radios', label: 'RADIO', title: 'COM, NAV and transponder', needs: ['radios'] },
  { path: 'ground', label: 'GROUND', title: 'Brakes and doors', needs: ['brakes', 'doors'] },
  { path: 'status', label: 'STATUS', title: 'Aircraft status and command link', needs: [] },
];

export const visiblePages = (can: (capability: Capability) => boolean): readonly FlightDeckPage[] =>
  FLIGHT_DECK_PAGES.filter((page) => page.needs.length === 0 || page.needs.some(can));
