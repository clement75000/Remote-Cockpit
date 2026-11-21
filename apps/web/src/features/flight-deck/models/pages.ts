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
  { path: 'engines', label: 'ENG', title: 'Engines, APU and fire', needs: ['engines', 'apu'] },
  { path: 'lighting', label: 'LIGHTS', title: 'Lighting and signs', needs: ['lighting'] },
  { path: 'radios', label: 'RADIO', title: 'COM, NAV and transponder', needs: ['radios'] },
  { path: 'ground', label: 'GROUND', title: 'Parking brake and doors', needs: ['brakes', 'doors'] },
  { path: 'status', label: 'STATUS', title: 'Aircraft status and command link', needs: [] },
];

export const visiblePages = (can: (capability: Capability) => boolean): readonly FlightDeckPage[] =>
  FLIGHT_DECK_PAGES.filter((page) => page.needs.length === 0 || page.needs.some(can));
