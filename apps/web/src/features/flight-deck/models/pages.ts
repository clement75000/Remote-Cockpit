import type { Capability } from '@remote-cockpit/domain';

export interface FlightDeckPage {
  /** Section the page lives in (docs/architecture/17-pilot-ux-redesign.md §3.1). */
  readonly section: 'flight' | 'aircraft' | 'airport';
  readonly path: string;
  readonly label: string;
  readonly title: string;
  /** Shown when the aircraft has any of these (FR-PLT-03); empty = always. */
  readonly needs: readonly Capability[];
}

/**
 * The flight deck control pages, one task per page, each one touch away. What the pilot sets
 * while flying (FCU, EFIS, RADIO) sits in Flight beside the navigation it drives; switches sit
 * in Aircraft; the doors are a ground service.
 */
export const FLIGHT_DECK_PAGES: readonly FlightDeckPage[] = [
  {
    section: 'flight',
    path: 'fcu',
    label: 'FCU',
    title: 'Autopilot / FCU',
    needs: ['fcu', 'autopilot'],
  },
  {
    section: 'flight',
    path: 'efis',
    label: 'EFIS',
    title: 'Baro, LS, ND mode and display brightness',
    needs: ['efis'],
  },
  {
    section: 'flight',
    path: 'radio',
    label: 'RADIO',
    title: 'COM, NAV and transponder',
    needs: ['radios'],
  },
  {
    section: 'aircraft',
    path: 'overhead',
    label: 'OVHD',
    title: 'ADIRS, electrical, fuel, air conditioning, anti-ice and wipers',
    needs: ['overhead', 'elecSystem', 'fuelSystem', 'bleedSystem'],
  },
  {
    section: 'aircraft',
    path: 'engines',
    label: 'ENG',
    title: 'Engines, APU and fire',
    needs: ['engines', 'apu'],
  },
  {
    section: 'aircraft',
    path: 'controls',
    label: 'F/CTL',
    title: 'Thrust levers, speed brake, flaps and trims',
    needs: ['flightControls'],
  },
  {
    section: 'aircraft',
    path: 'brakes',
    label: 'BRAKES',
    title: 'Parking brake, autobrake and anti-skid',
    needs: ['brakes'],
  },
  {
    section: 'aircraft',
    path: 'lighting',
    label: 'LIGHTS',
    title: 'Exterior lighting',
    needs: ['lighting'],
  },
  {
    section: 'aircraft',
    path: 'cabin',
    label: 'CABIN',
    title: 'Signs, cabin calls and crew oxygen',
    needs: ['lighting', 'overhead'],
  },
  {
    section: 'airport',
    path: 'services',
    label: 'SERVICES',
    title: 'Doors and ground services',
    needs: ['doors'],
  },
];

export const pageVisible = (
  page: Pick<FlightDeckPage, 'needs'>,
  can: (capability: Capability) => boolean,
): boolean => page.needs.length === 0 || page.needs.some(can);

export const visiblePages = (can: (capability: Capability) => boolean): readonly FlightDeckPage[] =>
  FLIGHT_DECK_PAGES.filter((page) => pageVisible(page, can));
